import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planningProfileFor,profileFor,suggestSpread} from '../src/features/menu-engineering/wpSmartModel.js';
import {buildStationWorkbook} from '../src/features/menu-engineering/wpStationExport.js';
import {projectStation} from '../src/features/menu-engineering/wpStationModel.js';
import * as XLSX from 'xlsx';
const food=(name,category='Starches / grains')=>({key:name,name,mrn:'0001.20',portion:'4 oz',menus:['Test'],category,serviceReasons:[]});
test('mixed foods do not inherit ambient from a bread or chip token',()=>{
 for(const name of ['Chips and Guacamole','Bread & Butter Pickles'])assert.deepEqual(planningProfileFor(food(name,'Unknown')).placements,['Cold']);
 for(const name of ['Country Gravy','Biscuits And Gravy','Fettuccine With Mushroom Cream Sauce','Garlic Knots With Sauce','Garlic Bread','Five Spice Plantains, Chili Lime Crema'])assert.deepEqual(planningProfileFor(food(name,'Unknown')).placements,['Hot']);
});
test('grains get hot planning placement and cold salads retain cold placement',()=>{
 for(const name of ['Farro','Bulgur','Millet','Couscous','Quinoa'])assert.deepEqual(planningProfileFor(food(name)).placements,['Hot']);
 assert.deepEqual(planningProfileFor(food('Quinoa salad')).placements,['Cold']);
 assert.deepEqual(planningProfileFor(food('Warm farro salad')).placements,['Hot']);
});
test('fallbacks are labeled and do not mutate source tags or exact identity',()=>{
 const f=food('House special','Unknown'),before=structuredClone(f),p=planningProfileFor(f);
 assert.deepEqual(p.placements,['Cold']);assert.equal(p.planningEstimate,true);
 assert.deepEqual(profileFor(f).placements,[]);assert.deepEqual(f,before);
 assert.match(p.planningBasis,/confirm/i);
});
test('reviewed placement wins and conflicts stay blocked from suggestions',()=>{
 const f={...food('Farro'),culinaryProfile:{reviewStatus:'Reviewed',placements:['Cold']}};
 assert.deepEqual(planningProfileFor(f).placements,['Cold']);
 const conflict={...food('Chicken salad'),culinaryProfile:{reviewStatus:'Reviewed',placements:['Ambient']}};
 assert.ok(planningProfileFor(conflict).conflicts.length);
 assert.equal(suggestSpread([conflict],[],{hot:0,cold:1,ambient:0}).entries.length,0);
});
test('unclassified prepared proteins and shelf-stable bread receive usable planning placements',()=>{
 assert.deepEqual(planningProfileFor(food('BBQ chicken thighs','Proteins')).placements,['Hot']);
 assert.deepEqual(planningProfileFor(food('Pita bread','Starches / grains')).placements,['Ambient']);
 const f=food('Farro');assert.equal(suggestSpread([f],[],{hot:1,cold:0,ambient:0}).entries.length,1);
});
test('staff export carries exact identity, planning temperature and its basis',()=>{
 const f=food('Farro'),projection=projectStation([{key:f.key,name:f.name,quantityMode:'pan',panSize:'half',totalPans:1}],[f],11.2,100,true);
 const book=buildStationWorkbook(projection,{rate:11.2,sellThrough:100,trusted:true});
 const row=XLSX.utils.sheet_to_json(book.Sheets['Staff plan'])[0];
 assert.equal(row.MRN,'0001.20');assert.equal(row['Hot / Cold / Ambient'],'Hot');assert.match(XLSX.utils.sheet_to_json(book.Sheets['Station selections'])[0]['Placement basis'],/Grains default Hot/);
});
