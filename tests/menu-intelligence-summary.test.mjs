import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeMenuIntelligence} from '../src/features/menu-cross-utilization/menuIntelligenceSummary.js';

const data={source:'recipe-ingredient-presence',ingredientLabels:{c:'Chicken Thigh',s:'Coriander',b:'Beef'},menus:[
 {name:'Andes',hasIngredientData:true,matchKeys:['c','c','s']},
 {name:'Balti',hasIngredientData:true,matchKeys:['c','b']},
 {name:'Missing',hasIngredientData:false,matchKeys:['s','b']},
],pairs:[{a:'Andes',b:'Balti',overlapPercent:1/3,sharedCount:1},{a:'Andes',b:'Missing',overlapPercent:1,sharedCount:2}]};
const market={series:[{id:'WPU0222',title:'Processed poultry',observations:[{period:'2026-09',value:100},{period:'2026-10',value:110}]}]};
test('overview counts only usable scoped menus and distinct ingredient presence',()=>{
 const result=summarizeMenuIntelligence(data,market);
 assert.equal(result.menuCount,3);assert.equal(result.usableMenuCount,2);assert.equal(result.comparisonCount,1);
 assert.equal(result.averageOverlap,1/3);assert.equal(result.ingredients.length,3);assert.equal(result.sharedIngredientCount,1);
 assert.deepEqual(result.ingredients.find(row=>row.key==='c').menus,['Andes','Balti']);
 assert.equal(result.topPairs.length,1);assert.equal(result.unmatchedCount,1);
 const poultry=result.categories.find(row=>row.id==='WPU0222');assert.equal(poultry.ingredientCount,1);assert.equal(poultry.menuCount,2);assert.ok(Math.abs(poultry.change-10)<1e-9);assert.equal(poultry.period,'2026-10');
});
test('market failure keeps menu evidence and leaves movement missing rather than zero',()=>{
 const result=summarizeMenuIntelligence(data,null);
 assert.equal(result.sharedIngredientCount,1);assert.equal(result.categories.find(row=>row.id==='WPU0222').change,null);
 assert.equal(summarizeMenuIntelligence({...data,menus:[],pairs:[]},null).averageOverlap,null);
});
test('historical keys never become recipe commodity mappings; no comparisons is not zero overlap',()=>{
 const result=summarizeMenuIntelligence({...data,source:'shopping-lists',pairs:[]},market);
 assert.equal(result.recipeCoverage,false);assert.equal(result.ingredients.length,0);assert.equal(result.averageOverlap,null);
 assert.equal(result.categories.find(row=>row.id==='WPU0222').ingredientCount,0);
});
