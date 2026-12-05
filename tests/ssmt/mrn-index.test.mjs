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
