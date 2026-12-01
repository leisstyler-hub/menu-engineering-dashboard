import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTactWheel} from '../src/features/menu-engineering/wpTactWheelModel.js';
const row=(key,color,taste=['Umami'])=>({key,name:key,mrn:'001.20',food:{name:key},tactTags:{color,taste,aroma:['Herbal'],texture:['Tender']}});
test('color contributions get equal angles in food addition order, including repeats',()=>{
 const rows=[row('first',['Red','Green']),row('second',['White/Cream','Red'])],before=JSON.stringify(rows);
 const wheel=buildTactWheel(rows);
 assert.deepEqual(wheel.colors.map(s=>[s.foodKey,s.tag]),[['first','Red'],['first','Green'],['second','White/Cream'],['second','Red']]);
 for(const sector of wheel.colors)assert.equal(sector.end-sector.start,90);
 assert.equal(wheel.colors[0].start,-90);assert.equal(wheel.colors.at(-1).end,270);
 assert.equal(JSON.stringify(rows),before);
});
test('outer rings retain first appearance and connect repeated attributes to all foods',()=>{
 const rows=[row('first',['Red'],['Spicy','Umami']),row('second',['Green'],['Sweet','Umami'])];
 const ring=buildTactWheel(rows).rings.find(r=>r.dimension==='taste');
 assert.deepEqual(ring.segments.map(s=>s.tag),['Spicy','Umami','Sweet']);
 assert.deepEqual(ring.segments[1].contributors,['first','second']);
 assert.deepEqual(ring.segments.map(s=>s.end-s.start),[120,120,120]);
 assert.deepEqual(buildTactWheel([rows[1]]).colors.map(s=>s.foodKey),['second']);
});
test('unmapped colors remain explicit and never become invented contributions',()=>{
 const wheel=buildTactWheel([{key:'unknown',food:{name:'Mystery dish'}},row('known',['Green'])]);
 assert.equal(wheel.missingColors,1);assert.equal(wheel.colors.length,1);
 assert.equal(wheel.colors[0].end-wheel.colors[0].start,360);
 assert.equal(buildTactWheel([]).colors.length,0);
});
