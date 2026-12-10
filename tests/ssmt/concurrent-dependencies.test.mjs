import test from 'node:test';
import assert from 'node:assert/strict';
import {diffWorkspace,mergeWorkspaceChanges,validateCommandGuards} from '../../src/features/ssmt/ssmtQuietMerge.js';
const clone=structuredClone;
const fixture=()=>({menus:['a','b'].map(id=>({id,name:id,phase:'Culinary',items:[{id:'dish',mrn:'000123.10',label:id,modifierGroups:['g'+id],priceSelectorId:'p'+id}]})),modifierGroups:['a','b'].map(id=>({id:'g'+id,name:'Group '+id,independentCopy:true,choices:[{id:'choice',mrn:'00002.0',priceSelectorId:'p'+id}]})),priceBook:['a','b'].map(id=>({id:'p'+id,areas:{SEA:2}}))});
function merge(base,local,remote){const changes=diffWorkspace(base,local);validateCommandGuards(changes);return mergeWorkspaceChanges(remote,changes);}
test('different-menu rows, group edits and handoffs pass unrelated shared edits in both save orders',()=>{
 for(const edit of [w=>w.menus[0].items[0].label='A edited',w=>w.modifierGroups[0].choices[0].mrn='00002.10',w=>w.menus[0].phase='Experience review']){
  const base=fixture(),a=clone(base),b=clone(base);edit(a);b.modifierGroups[1].choices[0].label='B edited';
  const first=merge(base,a,b);assert.deepEqual(first.conflicts,[]);assert.equal(first.workspace.modifierGroups[1].choices[0].label,'B edited');
  const reverse=merge(base,b,a);assert.deepEqual(reverse.conflicts,[]);assert.deepEqual(reverse.workspace,first.workspace);
 }
});
test('unrelated price rows do not block menu editing but linked prices still do',()=>{
 const base=fixture(),local=clone(base),remote=clone(base);local.menus[0].items[0].label='edited';remote.priceBook[1].areas.SEA=9;
 assert.equal(merge(base,local,remote).conflicts.length,0);remote.priceBook[0].areas.SEA=8;assert.ok(merge(base,local,remote).conflicts.length);
});
test('new selector and modifier references in the same command protect their newly chosen dependency',()=>{
 for(const field of ['priceSelectorId','modifierGroups']){
  const base=fixture(),local=clone(base),remote=clone(base);local.menus[0].items[0][field]=field==='priceSelectorId'?'pb':['gb'];
  if(field==='priceSelectorId')remote.priceBook[1].areas.SEA=9;else remote.modifierGroups[1].choices[0].mrn='changed';
  assert.ok(merge(base,local,remote).conflicts.length);
 }
});
test('new reverse reference, reference removal and attached-menu handoff block stale group edits',()=>{
 for(const remoteEdit of [w=>w.menus[1].items[0].modifierGroups.push('ga'),w=>w.menus[0].items[0].modifierGroups=[],w=>w.menus[0].phase='IT programming']){
  const base=fixture(),local=clone(base),remote=clone(base);local.modifierGroups[0].choices[0].label='edited';remoteEdit(remote);assert.ok(merge(base,local,remote).conflicts.length);
 }
});
test('same menu content and attached group changes block stale handoff, unrelated ones pass',()=>{
 for(const edit of [w=>w.menus[0].items[0].label='other',w=>w.modifierGroups[0].name='other']){
  const base=fixture(),local=clone(base),remote=clone(base);local.menus[0].phase='Experience review';edit(remote);assert.ok(merge(base,local,remote).conflicts.length);
 }
});
test('legacy name candidates and embedded attachments remain protected',()=>{
 const base=fixture();base.modifierGroups[0].independentCopy=false;base.menus[0].items[0].modifierGroups=['Group a'];
 const local=clone(base),remote=clone(base);local.menus[0].name='edited';remote.modifierGroups.push({id:'duplicate',name:'Group a',choices:[]});assert.ok(merge(base,local,remote).conflicts.length);
 remote.modifierGroups.pop();remote.modifierGroups[0].name='renamed';assert.ok(merge(base,local,remote).conflicts.length);
});
test('concurrent unique modifier additions preserve both links and append order',()=>{
 const base=fixture(),a=clone(base),b=clone(base);
 for(const [workspace,index,id] of [[a,0,'new-a'],[b,1,'new-b']]){workspace.modifierGroups.push({id,name:id,independentCopy:true,choices:[]});workspace.menus[index].items[0].modifierGroups.push(id);}
 for(const [local,remote] of [[a,b],[b,a]]){const result=merge(base,local,remote);assert.deepEqual(result.conflicts,[]);assert.equal(result.workspace.modifierGroups.length,4);assert.deepEqual(result.workspace.modifierGroups.slice(0,3),remote.modifierGroups);assert.deepEqual(result.workspace.menus[0],a.menus[0]);assert.deepEqual(result.workspace.menus[1],b.menus[1]);}
});
test('append versus reorder/delete or duplicate identity remains blocked',()=>{
 for(const edit of [w=>w.modifierGroups.reverse(),w=>w.modifierGroups.shift(),w=>w.modifierGroups.push({id:'new',name:'Different',choices:[]})]){
  const base=fixture(),local=clone(base),remote=clone(base);local.modifierGroups.push({id:'new',name:'New',choices:[]});edit(remote);assert.ok(merge(base,local,remote).conflicts.length);
 }
});
test('pricing administration still protects all consumers and forged guard omissions are rejected',()=>{
 const base=fixture(),local=clone(base),remote=clone(base);local.priceBook[0].areas.SEA=8;remote.menus[1].items[0].label='other';assert.ok(merge(base,local,remote).conflicts.length);
 local.modifierGroups[0].name='edit';const changes=diffWorkspace(base,local);assert.throws(()=>validateCommandGuards(changes.map(c=>({...c,guards:[]}))),/dependencies/);
});
test('equal fields in a mixed handoff command cannot bypass whole-menu dependency checks',()=>{
 const base=fixture(),local=clone(base),remote=clone(base);local.menus[0].phase='Experience review';local.menus[0].name='changed';remote.menus[0].phase='Experience review';remote.menus[0].items[0].label='new work';
 assert.ok(merge(base,local,remote).conflicts.length);
});
test('embedded references retain broad guards and new whole items protect linked choices',()=>{
 const base=fixture();base.menus[0].items[0].modifierGroups=[{id:'embedded',choices:[]}];const local=clone(base),remote=clone(base);local.menus[0].name='edit';remote.modifierGroups[1].name='remote';assert.ok(merge(base,local,remote).conflicts.length);
 for(const whole of ['item','menu']){
  const base=fixture(),local=clone(base),remote=clone(base);const item={id:'new',mrn:'0005',modifierGroups:['gb'],priceSelectorId:'pb'};
  if(whole==='item')local.menus[0].items.push(item);else local.menus.push({id:'new-menu',items:[item]});
  remote.priceBook[1].areas.SEA=9;assert.ok(merge(base,local,remote).conflicts.length);
 }
});
test('new modifier groups protect chosen prices and renamed groups protect new-name consumers',()=>{
 const base=fixture(),local=clone(base),remote=clone(base);local.modifierGroups.push({id:'new',name:'new',choices:[{id:'x',priceSelectorId:'pb'}]});remote.priceBook[1].areas.SEA=8;assert.ok(merge(base,local,remote).conflicts.length);
 const renamed=clone(base),other=clone(base);renamed.modifierGroups[0].name='New name';renamed.modifierGroups[0].independentCopy=false;other.menus[1].items[0].modifierGroups=['New name'];assert.ok(merge(base,renamed,other).conflicts.length);
});
