import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBlsHistory,parseErsOutlook,validateMarketSnapshot} from '../api/_lib/marketSources.js';
import {marketChange,sourceState,ingredientBenchmark} from '../src/features/menu-cross-utilization/marketTrendModel.js';
import snapshot from '../api/data/marketTrends.json' with {type:'json'};
const data=(rows)=>({status:'REQUEST_SUCCEEDED',Results:{series:[{seriesID:'WPU0222',data:rows}]}});
const row=(year,period,value)=>({year,period,value,footnotes:[]});
test('BLS parser orders months and preserves preliminary status without annual averages',()=>{
 const result=parseBlsHistory(data([{...row('2026','M02','110'),footnotes:[{code:'P',text:'Preliminary'}]},row('2026','M01','100'),row('2026','M13','105')]),['WPU0222']);
 assert.equal(result[0].observations.length,2);assert.equal(result[0].observations[0].period,'2026-01');assert.equal(result[0].observations[1].preliminary,true);
});
test('BLS invalid, blank, duplicate or unexpected series fail closed',()=>{
 for(const sample of [data([row('2026','M01','')]),data([row('2026','M01','NaN')]),data([row('2026','M01','-1')]),data([row('2026','M01','100'),row('2026','M01','101')]),{status:'REQUEST_NOT_PROCESSED'},data([])])assert.throws(()=>parseBlsHistory(sample,['WPU0222']));
 assert.throws(()=>parseBlsHistory(data([row('2026','M01','100')]),['WPU023']));
});
test('month changes require the exact comparison period and a positive baseline',()=>{
 const observations=[{period:'2025-01',value:80},{period:'2026-01',value:100},{period:'2026-02',value:110},{period:'2026-04',value:99}];
 assert.equal(marketChange(observations,1).change,null);assert.ok(Math.abs(marketChange(observations,3).change+1)<1e-8);
 assert.equal(marketChange(observations.slice(0,3),12).change,null);
 assert.equal(marketChange([{period:'2026-01',value:0},{period:'2026-02',value:10}],1).change,null);
 assert.equal(marketChange([{period:'2026-01',value:10},{period:'2026-02',value:10}],1).change,0);
});
test('ERS parser retains annual horizons/ranges, zero forecasts and blank unknowns',()=>{
 const csv='Producer Price Index item,Attribute,Unit,Value\nWholesale poultry,Lower bound of forecast interval 2027,Percent change,-2\nWholesale poultry,Midpoint of forecast interval 2027,Percent change,0\nWholesale poultry,Upper bound of forecast interval 2027,Percent change,3\nWholesale dairy,Midpoint of forecast interval 2027,Percent change,\n';
 const result=parseErsOutlook(csv,'2026-11-24');
 assert.deepEqual(result[0],{category:'Wholesale poultry',year:2027,low:-2,midpoint:0,high:3,publishedAt:'2026-11-24'});
 assert.equal(result[1].midpoint,null);
 assert.throws(()=>parseErsOutlook(csv.replace(',3\n',',-5\n'),'2026-11-24'));
 assert.throws(()=>parseErsOutlook('invalid','2026-11-24'));
 assert.throws(()=>parseErsOutlook(csv,'bad-date'));
});
test('retrieval freshness cannot hide old observations; food-family hints do not certify a mapping',()=>{
 assert.equal(sourceState('2026-12-05T00:00:00Z','2026-10','2026-12-06T00:00:00Z'),'Current snapshot');
 assert.equal(sourceState('2026-12-05T00:00:00Z','2025-10','2026-12-06T00:00:00Z'),'Older observations');
 assert.equal(sourceState('2026-09-01T00:00:00Z','2026-10','2026-12-06T00:00:00Z'),'Refresh overdue');
 assert.equal(ingredientBenchmark('Chicken Thigh')?.id,'WPU0222');
 assert.equal(ingredientBenchmark('Coconut Milk'),null);
 assert.equal(ingredientBenchmark('Beef Soup Base'),null);
});
test('snapshot validation rejects unknown structure and nonpublic additions',()=>{
 assert.throws(()=>validateMarketSnapshot({schemaVersion:1,privateRecipe:'secret'}));
 for(const mutate of [
  value=>value.sources.push(value.sources[0]),
  value=>value.sources=[],
  value=>value.series[0].observations[0].privateRecipe='secret',
  value=>value.series[0].observations[0].value=null,
  value=>value.outlook.push(value.outlook[0]),
  value=>value.outlook[0].publishedAt='2026-99-99',
 ]){const bad=structuredClone(snapshot);mutate(bad);assert.throws(()=>validateMarketSnapshot(bad));}
});
