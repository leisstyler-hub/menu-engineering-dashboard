import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tactProfile} from '../src/features/menu-engineering/wpTactProfile.js';
import {projectStation} from '../src/features/menu-engineering/wpStationModel.js';
import approved from '../src/data/wpApprovedTact.json' with {type:'json'};
test('Pho and Andes color profiles always pair brightness with a food hue',()=>{
 for(const record of approved.records){
  const color=tactProfile({mrn:record.mrn,portion:record.portion,menus:[record.menu]}).color;
  if(color.values.length)assert.ok(color.values.some(v=>!['Bright','Muted'].includes(v)),`${record.menu} ${record.mrn}`);
 }
});
test('approved exact Andes profile replaces text guesses without leaking into other menus',()=>{
 const food={mrn:'122251.4',portion:'8 ounce',menus:['AMZ: Andes'],name:'Tofu'};
 const p=tactProfile(food);assert.equal(p.taste.status,'Reviewed');assert.deepEqual(p.taste.values,['Umami','Spicy']);assert.deepEqual(p.aroma.values,[]);
 assert.notEqual(tactProfile({...food,menus:['Other']}).taste.status,'Reviewed');
});
test('Pho corrections use brothy bowl and neutral sprouts with low intensity',()=>{
 const p=tactProfile({mrn:'176645.3',portion:'1 bowl',menus:['AMZ: Pho']});assert.equal(p.texture.status,'Reviewed');assert.equal(p.texture.values[0],'Brothy');
 const sprouts=tactProfile({mrn:'178945',portion:'1/4 cup',menus:['AMZ: Pho']});assert.deepEqual(sprouts.taste.values,['Neutral']);assert.equal(sprouts.taste.weights.Neutral.intensity,1);
});
test('incomplete shared brightness uses exact corrected companion without changing shared data',()=>{
 const food={mrn:'122262',portion:'4 ounce',menus:['AMZ: Andes'],culinaryProfile:{tact:{version:2,color:{values:['Bright'],status:'Reviewed',reviewer:'Tyler',reviewedAt:'2026-12-01'}}}};
 const before=structuredClone(food);
 assert.deepEqual(tactProfile(food).color.values,['Purple','Bright']);assert.deepEqual(food,before);
 food.culinaryProfile.tact.color.values=['Green','Bright'];assert.deepEqual(tactProfile(food).color.values,['Green','Bright']);
 const unknown=tactProfile({...food,mrn:'unknown',culinaryProfile:before.culinaryProfile});assert.equal(unknown.color.status,'Needs review');
});
test('demo pan economics complete missing yield from a disclosed average without editing source',()=>{
 const f={key:'tofu',mrn:'122251.4',portion:'8 ounce',menus:['AMZ: Andes'],name:'Tofu',category:'Proteins',massOz:8,cost:1.5,costPerLb:3,serviceReasons:[]};
 const original=structuredClone(f);const e={key:'tofu',name:'Tofu',panSize:'half',quantityMode:'pan',totalPans:'1'};
 const p=projectStation([e],[f],11.2,'100',true);for(const k of ['pounds','cost','sales','foodCost','contribution'])assert.ok(Number.isFinite(p[k]),k);assert.match(p.rows[0].estimate.basis,/Planning average/);assert.deepEqual(f,original);
 assert.equal(projectStation([{...e,totalPans:'-1'}],[f],11.2,'100',true).pounds,null);
 assert.equal(projectStation([e],[{...f,menus:['Other']}],11.2,'100',true).pounds,null);
});
import {applySwap} from '../src/features/menu-engineering/wpSmartModel.js';
test('pending catalog tags cannot hide exact approved profile and approval does not cross portions',()=>{
 const f={mrn:'122251.4',portion:'8 ounce',menus:['AMZ: Andes'],culinaryProfile:{tact:{version:2,taste:{values:['Sweet'],status:'Proposed'}}}};
 assert.deepEqual(tactProfile(f).taste.values,['Umami','Spicy']);assert.notEqual(tactProfile({...f,portion:'different'}).taste.status,'Reviewed');
});
test('food swap clears prior demo yield and price',()=>{
 const next={key:'b',name:'Roasted chicken',mrn:'b',menus:['AMZ: Andes']};
 const result=applySwap([{key:'a',demoLbPerPan:'100',demoCostPerLb:'1'}],'a',next);
 assert.equal(result[0].demoLbPerPan,undefined);assert.equal(result[0].demoCostPerLb,undefined);
});

import {buildPlanningPortfolio} from '../src/features/menu-engineering/wpPortfolioModel.js';
test('selected menu source stays usable when global MRN has conflicting menu economics',()=>{
 const f={key:'selected',mrn:'122251.4',portion:'8 ounce',menus:['AMZ: Andes'],name:'Tofu',category:'Proteins',massOz:8,cost:1.5,costPerLb:3,serviceReasons:[]};
 const p=projectStation([{key:'selected',sourceFood:f,totalPans:'1',quantityMode:'pan',panSize:'half'}],[{...f,conflict:true,cost:null,massOz:null,costPerLb:null}],11.2,'100',true);
 assert.ok(Number.isFinite(p.cost));assert.ok(Number.isFinite(p.pounds));
});
