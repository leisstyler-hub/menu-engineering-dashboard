import test from 'node:test';
import assert from 'node:assert/strict';
import {marketHistoryWindow} from '../src/features/menu-cross-utilization/marketTrendModel.js';
test('history windows use actual calendar months and retain gaps without inventing points',()=>{
 const observations=[{period:'2026-10',value:110},{period:'2025-10',value:90},{period:'2025-11',value:95},{period:'2026-03',value:100}];
 assert.deepEqual(marketHistoryWindow(observations,12).map(row=>row.period),['2025-11','2026-03','2026-10']);
 assert.equal(observations[0].period,'2026-10');
 assert.equal(marketHistoryWindow(observations,24).length,4);
 assert.deepEqual(marketHistoryWindow([],12),[]);
 assert.deepEqual(marketHistoryWindow(observations,0),[]);
});
