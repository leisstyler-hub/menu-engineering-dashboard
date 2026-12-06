import test from 'node:test';
import assert from 'node:assert/strict';
import {commonIngredientName,groupIngredientRows,commonGroupBenchmark} from '../src/features/menu-cross-utilization/ingredientCommonNames.js';

test('common-name drill-down groups simple prep variants and retains every original',()=>{
 assert.equal(commonIngredientName('Cilantro, Fresh Chopped'),'Cilantro');
 assert.equal(commonIngredientName('Fresh Cilantro, Finely Chopped'),'Cilantro');
 for(const name of ['Coriander Seed','Cilantro, Dried','Frozen Cilantro','Cilantro Paste','Cilantro Lime Sauce','Coriander'])assert.equal(commonIngredientName(name),name);
 const input=[{key:'a',label:'Cilantro',menus:['Andes']},{key:'b',label:'Cilantro, Fresh Chopped',menus:['Balti','Andes']}];
 const before=JSON.stringify(input),rows=groupIngredientRows(input);
 assert.equal(rows.length,1);assert.equal(rows[0].label,'Cilantro');
 assert.deepEqual(rows[0].menus,['Andes','Balti']);assert.equal(rows[0].variants.length,2);
 assert.equal(JSON.stringify(input),before);
});

test('unknown qualifiers, varieties and mixed foods never collapse into a known commodity',()=>{
 for(const name of ['Thai Basil','Red Onions','Green Onions','Cilantro Organic','Basil Oil','Chopped Chicken Thigh','English Cucumbers'])assert.equal(commonIngredientName(name),name);
 assert.equal(commonIngredientName('Onions, Fresh Diced'),'Onions');
});

test('movement requires current matching observations; missing is never steady',async()=>{
 const {ingredientMovement}=await import('../src/features/menu-cross-utilization/ingredientMovement.js');
 const benchmark={id:'fixture',title:'Vegetable category'},now='2026-12-06T12:00:00Z';
 const snapshot={retrievedAt:now,series:[{id:'fixture',observations:[{period:'2026-10',value:100},{period:'2026-11',value:110}]}]};
 assert.equal(ingredientMovement(benchmark,snapshot,1,now).direction,'Up');
 snapshot.series[0].observations[1].value=90;
 assert.equal(ingredientMovement(benchmark,snapshot,1,now).direction,'Down');
 snapshot.series[0].observations[1].value=100;
 assert.equal(ingredientMovement(benchmark,snapshot,1,now).direction,'Steady');
 assert.equal(ingredientMovement(null,snapshot,1,now).direction,'Unknown');
 assert.equal(ingredientMovement(benchmark,null,1,now).direction,'Unknown');
 snapshot.retrievedAt='2026-10-01';
 assert.equal(ingredientMovement(benchmark,snapshot,1,now).direction,'Unknown');
 snapshot.retrievedAt=now;snapshot.series[0].observations=[{period:'2026-05',value:100},{period:'2026-06',value:110}];
 assert.equal(ingredientMovement(benchmark,snapshot,1,now).direction,'Unknown');
});

test('conflicting or partly unknown original mappings do not acquire category authority',()=>{
 const a={id:'a'},b={id:'b'};
 assert.equal(commonGroupBenchmark({variants:[a,b]},v=>v),null);
 assert.equal(commonGroupBenchmark({variants:[a,null]},v=>v),null);
 assert.equal(commonGroupBenchmark({variants:[a,a]},v=>v),a);
});
