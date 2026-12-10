import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMrnMatchIndex,matchingMrnItems} from '../../src/features/ssmt/ssmtReuse.js';
test('indexed passive matches preserve exact MRNs, exclusions and menu order',()=>{
 const menus=[{id:'a',name:'A',items:[{id:'same',mrn:' 0001 '},{id:'divider',mrn:'0001',recordType:'divider'},{id:'n',mrn:'N/A'}]},{id:'b',name:'B',items:[{id:'same',mrn:'0001'},{id:'other',mrn:'1'},{id:'third',mrn:'0001'}]}];
 const index=buildMrnMatchIndex(menus);
 for(const mrn of ['0001',' 0001 ','1','','n / a','N/A','missing'])for(const menuId of [undefined,'a','b'])assert.deepEqual(matchingMrnItems(mrn,index,menuId,'same'),matchingMrnItems(mrn,menus,menuId,'same'));
 menus[1]={...menus[1],name:'Renamed',items:[{id:'fresh',mrn:'0001'}]};
 assert.deepEqual(matchingMrnItems('0001',buildMrnMatchIndex(menus)),matchingMrnItems('0001',menus));
});
import {updateMrnMatchIndex} from '../../src/features/ssmt/ssmtReuse.js';

test('incremental MRN lookup equals full lookup through edits removals copies and reorder',()=>{
 let menus=[{id:'a',name:'A',items:[{id:'a1',mrn:'0001',description:'old'},{id:'a2',mrn:'0001'}]},{id:'b',name:'B',items:[{id:'b1',mrn:'0001'},{id:'b2',mrn:'0002'}]}];
 let state=updateMrnMatchIndex(null,menus);const original=state;
 const steps=[
  rows=>rows.map(m=>m.id==='a'?{...m,items:m.items.map((i,n)=>n?i:{...i,description:'new'})}:m),
  rows=>rows.map(m=>m.id==='a'?{...m,name:'Renamed',items:[{...m.items[0],mrn:'0009'},m.items[1]]}:m),
  rows=>[...rows].reverse(),
  rows=>rows.filter(m=>m.id!=='a'),
  rows=>[...rows,{id:'c',name:'C',items:[{id:'c1',mrn:'0002'}]}],
  rows=>[],
 ];
 for(const change of steps){menus=change(menus);state=updateMrnMatchIndex(state,menus);assert.deepEqual(state.index,buildMrnMatchIndex(menus));}
 assert.equal(original.index.get('0001')[0].item.description,'old');
 assert.equal(original.index.get('0001').length,3);
});
