import test from 'node:test';
import assert from 'node:assert/strict';
import {diffWorkspace,mergeWorkspaceChanges,validateCommandGuards,equalJson} from '../../src/features/ssmt/ssmtQuietMerge.js';
const fixture=()=>({menus:[{id:'m',items:[{id:'i',mrn:'000123',description:'old'}]}],priceBook:[{id:'p',price:'1.00'}],modifierGroups:[{id:'g',choices:[{id:'c',price:'0.50'}]}]});
test('local cumulative replay stays small without weakening network guards',()=>{
 const base=fixture();base.menus[0].padding='x'.repeat(100000);
 for(const modify of [w=>w.menus[0].items[0].description='typed',w=>w.priceBook[0].price='2.00',w=>w.modifierGroups[0].choices[0].price='0.75']){
  const next=structuredClone(base);modify(next);
  const changes=diffWorkspace(base,next,{localJournal:true});
  assert.ok(JSON.stringify(changes).length<1000);
  assert.deepEqual(mergeWorkspaceChanges(base,changes).workspace,next);
  assert.throws(()=>validateCommandGuards(changes),/dependencies/);
  validateCommandGuards(diffWorkspace(base,next));
 }
});
test('local replay preserves exact row order, additions and removals',()=>{
 const base=fixture(),next=fixture();next.menus[0].items=[{id:'new',mrn:'0099'},...next.menus[0].items];delete next.priceBook[0].price;next.modifierGroups=[];
 assert.deepEqual(mergeWorkspaceChanges(base,diffWorkspace(base,next,{localJournal:true})).workspace,next);
});
test('allocation-free comparison preserves JSON value semantics',()=>{
 for(const [a,b] of [[{a:undefined},{}],[{a:NaN},{a:null}],[[undefined],[null]],[{a:[1,{b:'x'}]},{a:[1,{b:'x'}]}]])assert.equal(equalJson(a,b),true);
 for(const [a,b] of [[{a:undefined},{a:null}],[{a:1},{b:1}],[{a:[1]},{a:[1,2]}],[{a:1},{a:1,b:2}]])assert.equal(equalJson(a,b),false);
 assert.equal(equalJson(Object.assign(Object.create({inherited:'ignored'}),{a:1}),{a:1}),true);
});
