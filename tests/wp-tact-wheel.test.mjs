import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTactWheel} from '../src/features/menu-engineering/wpTactWheelModel.js';
const row=(key,color,taste=['Umami'])=>({key,name:key,mrn:'001.20',food:{name:key},tactTags:{color,taste,aroma:['Herbal'],texture:['Tender']}});
test('brightness alone never invents a food color',()=>{
 const wheel=buildTactWheel([row('unknown bright',['Bright']),row('unknown muted',['Muted'])]);
 assert.equal(wheel.colors.length,2);assert.equal(wheel.missingColors,2);
 assert.deepEqual(wheel.colors.map(c=>c.tag),['Unmapped color','Unmapped color']);
 assert.equal(buildTactWheel([row('red pepper',['Red','Bright'])]).colors[0].tag,'Bright red');
});
test('color contributions get equal angles in food addition order, including repeats',()=>{
 const rows=[row('first',['Red','Green']),row('second',['White/Cream','Red'])],before=JSON.stringify(rows);
 const wheel=buildTactWheel(rows);
 assert.deepEqual(wheel.colors.map(s=>[s.foodKey,s.tag]),[['first','Red'],['second','White/Cream']]);
 for(const sector of wheel.colors)assert.equal(sector.end-sector.start,180);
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
 assert.equal(wheel.missingColors,1);assert.equal(wheel.colors.length,2);
 assert.equal(wheel.colors[0].tag,'Unmapped color');
 assert.equal(wheel.colors[0].end-wheel.colors[0].start,180);
 assert.equal(wheel.colors[1].end-wheel.colors[1].start,180);
 assert.equal(buildTactWheel([]).colors.length,0);
});

test('single food shade distinguishes spinach, peas and muted yellow',()=>{
 const wheel=buildTactWheel([row('Cooked spinach',['Green','Muted']),row('Peas',['Green']),row('Yellow rice',['Yellow','Muted'])]);
 assert.equal(wheel.colors.length,3);assert.equal(wheel.colors[0].fill,'#285238');assert.equal(wheel.colors[1].fill,'#99c85b');assert.equal(wheel.colors[2].fill,'#c5ac58');
});

test('explicit spinach and pea shades work without generic color tags',()=>{const wheel=buildTactWheel([row('Cooked spinach',[]),row('Peas',[])]);assert.equal(wheel.colors.length,2);assert.equal(wheel.missingColors,0);});

test('explicit spinach and pea shades work without generic color tags',()=>{const wheel=buildTactWheel([row('Cooked spinach',[]),row('Peas',[])]);assert.equal(wheel.colors.length,2);assert.equal(wheel.missingColors,0);});


test('dish names never replace a selected non-green color with spinach green',()=>{
 const wheel=buildTactWheel([row('Spinach tomato curry',['Red']),row('Cooked spinach',['Green','Muted'])]);
 assert.equal(wheel.colors[0].fill,'#cd524b');assert.equal(wheel.colors[1].fill,'#285238');
});
