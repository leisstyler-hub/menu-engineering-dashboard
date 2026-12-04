import test from 'node:test';
import assert from 'node:assert/strict';
import {QuietSaveSession} from '../../src/features/ssmt/ssmtQuietSession.js';
import {equalJson} from '../../src/features/ssmt/ssmtQuietMerge.js';

test('JSON equality preserves omitted values, array positions and exact identifiers',()=>{
 for(const [a,b,equal] of [
  [{a:1,b:{id:'000123'}},{b:{id:'000123'},a:1},true],
  [{a:undefined},{},true], [[undefined],[null],true],
  [undefined,null,false], [[1,2],[2,1],false],
  [{id:'000123'},{id:'123'},false], [{price:0},{price:null},false],
  [{a:[{id:'x',value:null}]},{a:[{id:'x'}]},false],
  [{a:NaN},{a:null},true], [{a:Infinity},{a:null},true],
 ])assert.equal(equalJson(a,b),equal);
});

test('large-workspace character edits capture every draft with session CPU below 50ms',async()=>{
 const workspace={menus:Array.from({length:102},(_,m)=>({id:`menu-${m}`,name:`Menu ${m}`,items:Array.from({length:25},(_,i)=>({id:`item-${m}-${i}`,mrn:`000${m}${i}`,description:'Synthetic description '.repeat(12),modifiers:Array.from({length:5},(_,j)=>({id:`modifier-${m}-${i}-${j}`,name:'Synthetic option',mrn:`000${j}`,price:'1.00'}))}))})),priceBook:[],modifierGroups:[]};
 let protectedDraft;
 const session=new QuietSaveSession({identity:{id:'synthetic'},journal:{recovered:[],put:async row=>{protectedDraft=row;},removeRecovered:async()=>{}},request:()=>{throw Error('Must not send while typing');}});
 await session.initialize(workspace,'fixture');
 const times=[];
 for(let i=0;i<8;i++){
  const next=structuredClone(workspace);next.menus[0].items[0].description=`Character ${i}`;
  const start=performance.now(),editing=session.edit(next);times.push(performance.now()-start);await editing;
  assert.equal(protectedDraft.draft.menus[0].items[0].description,`Character ${i}`);
  assert.equal(protectedDraft.draft.menus[101].items[24].mrn,'00010124');
 }
 const median=times.sort((a,b)=>a-b)[4];
 assert.ok(median<50,`Median synchronous edit ${median.toFixed(1)}ms exceeds 50ms input budget`);
});
