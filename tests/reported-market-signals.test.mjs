import test from 'node:test';
import assert from 'node:assert/strict';
import {REPORTED_MARKET_SIGNALS,reportsForIngredient} from '../src/features/menu-cross-utilization/reportedMarketSignals.js';
test('report suggestions preserve commodity forms and do not manufacture price observations',()=>{
 assert.deepEqual(reportsForIngredient('Tomatoes, Fresh').map(row=>row.direction),['Up','Down']);
 assert.equal(reportsForIngredient('Apple Slices, Fresh').length,3);
 assert.equal(reportsForIngredient('All Purpose Flour')[0].country,'PK');
 for(const name of ['Pineapple, Fresh','Applewood Bacon','Apple Cider','Tomato Sauce','Tomato Paste','Tomatoes, Canned','Rice Flour','Almond Flour','Wheat Flour Mix'])assert.deepEqual(reportsForIngredient(name),[],name);
 assert.equal(new Set(REPORTED_MARKET_SIGNALS.map(row=>row.id)).size,REPORTED_MARKET_SIGNALS.length);
 for(const row of REPORTED_MARKET_SIGNALS){assert.ok(['Up','Down','Steady'].includes(row.direction));assert.ok(row.geography&&row.basis&&row.period);assert.match(row.publishedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(['mymarketnews.ams.usda.gov','www.fao.org'].includes(new URL(row.url).hostname));assert.equal(row.priceChange,undefined);}
});
