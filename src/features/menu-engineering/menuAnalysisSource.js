import {dietaryTags} from './wpPlanningModel.js';
import {measure} from './andesAnalysisModel.js';
import {portionWeightOz} from './weighPayModel.js';
import evidence from '../../data/wpSourceReconciliation.json' with {type:'json'};
import {reconcileRecipeEvidence} from './wpSourceReconciliation.js';

const preparedLibraries=new WeakMap();
const text = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
function samePortion(a,b) {
  const x=measure(a),y=measure(b);
  return text(a)===text(b)||Boolean(x&&y&&x.dimension===y.dimension&&Math.abs(x.amount-y.amount)<1e-9);
}
// Membership always comes from current shared rows. Books only supply analysis.
export function buildMenuAnalysisSource(menu,rows,library,trusted=false) {
  let prepared=preparedLibraries.get(library);
  if(!prepared){
    const hashes=Array.isArray(library?.sourceSha256)?library.sourceSha256:[library?.sourceSha256];
    const recipes=(library?.recipes||[]).map(r=>reconcileRecipeEvidence(r,evidence,measure,hashes));
    prepared={recipes,byId:new Map(recipes.map(r=>[r.id,r]))};
    if(library)preparedLibraries.set(library,prepared);
  }
  const {recipes,byId}=prepared;
  const selected=new Map(),dishes=[];
  function signature(r,seen=[]) {
    if(!r||seen.includes(r.id)||seen.length>=8)return 'unresolved';
    return JSON.stringify([r.mrn,r.portion,r.cost,r.massOz,r.batchServings,(r.components||[]).map(e=>[e.mrn,e.quantity,signature(byId.get(e.childId),[...seen,r.id])])]);
  }
  function include(id,seen=[]) {
    if(!id||selected.has(id)||seen.includes(id))return;
    const recipe=byId.get(id);if(!recipe)return;
    selected.set(id,{...recipe,topLevel:false});
    for(const edge of recipe.components||[])include(edge.childId,[...seen,id]);
  }
  rows.filter(row=>row.menu===menu).forEach((row,index)=>{
    const candidates=recipes.filter(r=>r.mrn===String(row.mrn??'')&&samePortion(r.portion,row.portion));
    const signatures=new Set(candidates.map(r=>signature(r)));
    const match=signatures.size===1?candidates[0]:null;
    const rawCost=row.trueCost??row.true_cost;
    const sharedCost=rawCost!==null&&rawCost!==undefined&&rawCost!==''&&Number.isFinite(Number(rawCost))&&Number(rawCost)>=0?Number(rawCost):null;
    const sharedMass=trusted?portionWeightOz(row):null;
    const id=`menu-item-${index}`;
    if(match)for(const edge of match.components||[])include(edge.childId);
    dishes.push({...match,id,mrn:String(row.mrn??''),name:String(row.item||row.displayName||'Unnamed item'),portion:String(row.portion||''),
      description:row.description??'',ingredients:row.ingredients??[],culinaryProfile:row.culinaryProfile,dietTags:dietaryTags(row),
      cost:match?.cost??(trusted?sharedCost:null),costBasis:match?.cost!=null?'Recipe snapshot':'Shared item data',
      massOz:sharedMass??match?.massOz??null,massBasis:sharedMass?'Shared item data':match?.massBasis||'Recipe snapshot',
      weightApproximate:sharedMass?false:Boolean(match?.weightApproximate),sourceRecipeId:match?.id,
      batchServings:match?.batchServings??null,components:match?.components||[],topLevel:true,
      linkStatus:match?'Recipe linked':candidates.length?'Ambiguous recipe variants; shared item economics only':'Recipe not linked; shared item economics only'});
  });
  return {concept:menu,basis:library?.basis,recipes:[...dishes,...selected.values()]};
}
