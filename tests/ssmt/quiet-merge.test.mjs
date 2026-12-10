import test from 'node:test';
import assert from 'node:assert/strict';
import { diffWorkspace, mergeWorkspaceChanges, compactChanges, expandChanges } from '../../src/features/ssmt/ssmtQuietMerge.js';
const fixture=()=>({menus:[{id:'a',name:'A',items:[{id:'dish',mrn:'000123.10',description:'Original',price:'5.00'}]},{id:'b',name:'B',items:[]}],priceBook:[],modifierGroups:[],deletedMenuKeys:[]});
test('independent menus and independent fields combine without changing exact identifiers',()=>{
 const base=fixture(), local=structuredClone(base), remote=structuredClone(base);
 local.menus[0].items[0].description='Leo';remote.menus[1].name='Tyler';remote.menus[0].items[0].price='6.00';
 const result=mergeWorkspaceChanges(remote,diffWorkspace(base,local));
 assert.deepEqual(result.conflicts,[]);assert.equal(result.workspace.menus[0].items[0].description,'Leo');assert.equal(result.workspace.menus[0].items[0].price,'6.00');assert.equal(result.workspace.menus[1].name,'Tyler');assert.equal(result.workspace.menus[0].items[0].mrn,'000123.10');
});
test('transport dependency guards are stored once for a large multi-field save',()=>{
 const base=fixture();base.modifierGroups=[{id:'g',note:'protected '.repeat(100000)}];const local=structuredClone(base);local.menus[0].name='Changed';local.menus[0].items[0].description='Changed';
 const packed=compactChanges(diffWorkspace(base,local));assert.ok(JSON.stringify(packed).length<1500000);assert.equal(mergeWorkspaceChanges(base,expandChanges(packed)).workspace.menus[0].name,'Changed');assert.throws(()=>expandChanges({changes:[{guards:[999]}],guards:[]}));
});
test('omitted legacy defaults and explicit empty defaults do not create false menu conflicts',()=>{
 const base=fixture(),draft=structuredClone(base),remote=structuredClone(base);draft.menus[1].name='Other menu';Object.assign(draft,{plannedPriceBook:null,priceBookEffectiveFrom:'',priceBookArchives:[]});Object.assign(remote,{plannedPriceBook:null,priceBookEffectiveFrom:'',priceBookArchives:[]});remote.menus[0].name='First user';
 assert.equal(mergeWorkspaceChanges(remote,diffWorkspace(base,draft)).conflicts.length,0);
});
test('adding a first price to an omitted legacy pricing list materializes the list safely',()=>{
 const base={menus:[{id:'m',items:[]}],modifierGroups:[]},next={...base,priceBook:[{id:'p',price:4}]};const result=mergeWorkspaceChanges(base,diffWorkspace(base,next));assert.deepEqual(result.conflicts,[]);assert.deepEqual(result.workspace.priceBook,[{id:'p',price:4}]);
});
test('same field conflict and delete versus edit preserve remote and local versions',()=>{
 const base=fixture(),local=structuredClone(base),remote=structuredClone(base);local.menus[0].items[0].price='7';remote.menus[0].items[0].price='8';
 const result=mergeWorkspaceChanges(remote,diffWorkspace(base,local));assert.equal(result.conflicts.length,1);assert.deepEqual(result.workspace,remote);assert.equal(result.conflicts[0].proposed.value,'7');assert.equal(result.conflicts[0].current.value,'8');
 remote.menus=[];assert.equal(mergeWorkspaceChanges(remote,diffWorkspace(base,local)).conflicts.length,1);
 const removed=structuredClone(base);removed.menus.splice(0,1);remote.menus=fixture().menus;remote.menus[0].name='New';assert.equal(mergeWorkspaceChanges(remote,diffWorkspace(base,removed)).conflicts.length,1);
});
test('same value replay converges and unknown fields survive',()=>{
 const base=fixture(),local=structuredClone(base);local.menus[0].name='Changed';const operations=diffWorkspace(base,local);local.serverExtension={safe:true};
 assert.deepEqual(mergeWorkspaceChanges(local,operations),{workspace:local,conflicts:[]});
});
test('adds in separate menus combine; reorder versus concurrent insertion conflicts safely',()=>{
 const base=fixture(),local=structuredClone(base),remote=structuredClone(base);local.menus[0].items.push({id:'new',mrn:'001'});remote.menus[1].items.push({id:'other',mrn:'002'});
 assert.equal(mergeWorkspaceChanges(remote,diffWorkspace(base,local)).conflicts.length,0);
 local.menus.reverse();remote.menus.push({id:'c',items:[]});assert.ok(mergeWorkspaceChanges(remote,diffWorkspace(base,local)).conflicts.length);
});
test('shared pricing changes and workflow transitions guard dependent content',()=>{
 const base=fixture();base.menus[0].items[0].modifierGroups=['g'];const local=structuredClone(base),remote=structuredClone(base);local.menus[0].name='Local';remote.modifierGroups.push({id:'g',choices:[]});
 assert.ok(mergeWorkspaceChanges(remote,diffWorkspace(base,local)).conflicts.length);
 remote.modifierGroups=[];local.menus[0].phase='IT programming';remote.menus[0].items[0].description='New';assert.ok(mergeWorkspaceChanges(remote,diffWorkspace(base,local)).conflicts.length);
});
test('diff rejects duplicate IDs and merge rejects unsafe or unbounded paths',()=>{
 const base=fixture(),local=structuredClone(base);local.menus.push(local.menus[0]);assert.throws(()=>diffWorkspace(base,local));
 for(const path of [['__proto__','polluted'],['menus',{id:'a'},'constructor'],['updatedAt'],[]])assert.throws(()=>mergeWorkspaceChanges(base,[{path,before:{exists:false},after:{exists:true,value:true}}]));
 assert.equal({}.polluted,undefined);
});
test('API dependency contract requires complete validated guards for menu, workflow and shared-price changes',async()=>{
 const {validateCommandGuards}=await import('../../src/features/ssmt/ssmtQuietMerge.js');
 for(const root of ['phase','reviewApprovals','priceBook','modifierGroups']){
  const base=fixture();base.menus[0].items[0].modifierGroups=['changed'];base.menus[0].items[0].priceSelectorId='changed';const local=structuredClone(base),remote=structuredClone(base);local.menus[0].items[0].price='9.00';
  if(root==='phase')remote.menus[0].phase='IT complete';else if(root==='reviewApprovals')remote.menus[0].reviewApprovals=[{id:'approved'}];else remote[root]=[{id:'changed'}];
  const changes=diffWorkspace(base,local);validateCommandGuards(changes);assert.ok(mergeWorkspaceChanges(remote,changes).conflicts.length);
  assert.throws(()=>validateCommandGuards(changes.map(({guards,...change})=>change)),/dependencies/);
  assert.throws(()=>validateCommandGuards(changes.map(change=>({...change,guards:change.guards.slice(1)}))),/dependencies/);
 }
 for(const edit of [draft=>{draft.menus[0].phase='Experience review';},draft=>{draft.priceBook=[{id:'p',price:8}];},draft=>{draft.modifierGroups=[{id:'g'}];},draft=>{draft.menus.push({id:'new',items:[]});}]){
  const base=fixture(),draft=fixture();edit(draft);validateCommandGuards(diffWorkspace(base,draft));
 }
});
