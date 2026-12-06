import test from 'node:test';
import assert from 'node:assert/strict';
import {compareIngredientPresence, suggestCommodityFamily} from '../src/features/menu-cross-utilization/commodityIntelligenceModel.js';

const data={source:'recipe-ingredient-presence',releaseVersion:'test',ingredientLabels:{'recipe-name:carrots':'Carrots','recipe-name:chicken thigh':'Chicken Thigh','recipe-name:sesame oil':'Sesame Oil'},menus:[
 {name:'Andes',hasIngredientData:true,matchKeys:['recipe-name:carrots','recipe-name:chicken thigh']},
 {name:'Balti',hasIngredientData:true,matchKeys:['recipe-name:carrots','recipe-name:sesame oil']},
 {name:'Missing',hasIngredientData:false,matchKeys:['recipe-name:carrots']},
]};
test('compares ingredient presence separately from commodity mapping and money',()=>{
 const result=compareIngredientPresence(data,'Andes','Balti');
 assert.equal(result.status,'available');assert.equal(result.rows.length,3);
 assert.deepEqual(result.rows.find(r=>r.label==='Carrots').menus,['Andes','Balti']);
 assert.deepEqual(result.rows.find(r=>r.label==='Chicken Thigh').menus,['Andes']);
 assert.ok(result.rows.every(r=>r.mappingStatus==='Unreviewed'&&r.marketChange===null));
 assert.match(result.coverageNote,/pantry/i);
});
test('unknown and historical cohorts cannot become zero-exposure comparisons',()=>{
 assert.equal(compareIngredientPresence(data,'Andes','Missing').status,'incomplete');
 assert.equal(compareIngredientPresence(data,'Andes','Unknown').status,'incomplete');
 assert.equal(compareIngredientPresence({...data,source:'shopping-lists'},'Andes','Balti').status,'unsupported');
 assert.equal(compareIngredientPresence(data,'Andes','Andes').status,'incomplete');
});
test('family suggestions are bounded extraction hints, with composite foods unresolved',()=>{
 assert.equal(suggestCommodityFamily('Chicken Thigh'),'Poultry');
 assert.equal(suggestCommodityFamily('Oil, Sesame'),'Oils');
 assert.equal(suggestCommodityFamily('Carrots, Fresh'),'Produce');
 assert.equal(suggestCommodityFamily('Chicken soup base'),null);
 assert.equal(suggestCommodityFamily('Beef and dairy sauce'),null);
 assert.equal(suggestCommodityFamily('Pineapple'),null);
 assert.equal(suggestCommodityFamily('Coconut Milk'),null);
 assert.equal(suggestCommodityFamily('Almond Milk'),null);
 assert.equal(suggestCommodityFamily('Peanut Butter'),null);
});
