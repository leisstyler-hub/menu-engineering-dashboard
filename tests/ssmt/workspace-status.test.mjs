import test from 'node:test';
import assert from 'node:assert/strict';
import {createImmutableWorkspaceComparator,sameWorkspaceContent,diffWorkspace} from '../../src/features/ssmt/ssmtQuietMerge.js';

const fixture=()=>({menus:[{id:'first',items:[{id:'a',mrn:'000123',description:'A'}]},{id:'last',items:[{id:'z',mrn:'000456',description:'Z'}]}],modifierGroups:[],priceBook:[]});
test('immutable display comparison tracks late edits, undo, reorder and a newer saved baseline',()=>{
 const same=createImmutableWorkspaceComparator(),base=fixture(),shown=structuredClone(base);
 assert.equal(same(base,shown),true);
 const changed={...shown,menus:[shown.menus[0],{...shown.menus[1],items:[{...shown.menus[1].items[0],description:'Edited'}]}]};
 assert.equal(same(base,changed),false);
 const undone={...changed,menus:[changed.menus[0],{...changed.menus[1],items:[{...changed.menus[1].items[0],description:'Z'}]}]};
 assert.equal(same(base,undone),true);
 assert.equal(same(base,{...shown,menus:[...shown.menus].reverse()}),false);
 const saved=structuredClone(changed);
 assert.equal(same(saved,changed),true);assert.equal(same(saved,shown),false);
 assert.equal(same(base,{...shown,selectedMenuId:'last',updatedAt:'editor only'}),true);
 assert.equal(same(base,{...shown,menus:[shown.menus[0],{...shown.menus[1],items:[{...shown.menus[1].items[0],mrn:'456'}]}]}),false);
});
test('display caching preserves JSON semantics and never caches mutable save comparisons',()=>{
 const same=createImmutableWorkspaceComparator();
 assert.equal(same({menus:[],modifierGroups:[{id:'x',value:NaN}]},{menus:[],modifierGroups:[{value:null,id:'x',omitted:undefined}]}),true);
 assert.equal(same({menus:[],modifierGroups:[,1]},{menus:[],modifierGroups:[9,1]}),false);
 const base=fixture(),shown=structuredClone(base);
 assert.equal(same(base,shown),true);shown.menus[1].items[0].description='Mutable caller';
 assert.equal(sameWorkspaceContent(base,shown),false);
});
test('reference-first local deltas retain shared diff values and JSON equivalence',()=>{
 const base=fixture(),variants=[structuredClone(base),{...base,menus:[...base.menus].reverse()},
  {...base,priceBook:[{id:'p',price:'2.00'}]},
  {...base,menus:[base.menus[0],{...base.menus[1],items:[{...base.menus[1].items[0],description:'Changed',optional:undefined}]}]}];
 const values=changes=>changes.map(({path,before,after})=>({path,before,after}));
 for(const next of variants)assert.deepEqual(values(diffWorkspace(base,next,{localJournal:true})),values(diffWorkspace(base,next)));
 assert.deepEqual(diffWorkspace({menus:[],priceBookArchives:[{value:NaN}]},{menus:[],priceBookArchives:[{value:null,omitted:undefined}]},{localJournal:true}),[]);
 const duplicate={...base,priceBookArchives:[{id:'duplicate',value:1},{id:'duplicate',value:2}]};
 for(const localJournal of [false,true])assert.throws(()=>diffWorkspace(base,duplicate,{localJournal}),/Duplicate row IDs/);
});
