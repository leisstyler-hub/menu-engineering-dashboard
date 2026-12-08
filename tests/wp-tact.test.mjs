import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tactProfile,TACT_VOCABULARY} from '../src/features/menu-engineering/wpTactProfile.js';
import {profileFor} from '../src/features/menu-engineering/wpSmartModel.js';
import {buildProfileManifest} from '../src/features/menu-engineering/wpProfileManifest.js';
import {buildMenuAnalysisSource} from '../src/features/menu-engineering/menuAnalysisSource.js';
import planning from '../src/data/wpPlanningTact.json' with {type:'json'};

test('planning proposals have exact unique identities and auditable sources without guessed finished colors',()=>{
 const identities=new Set();
 for(const record of planning.records){
  const identity=JSON.stringify([record.menu,record.mrn,record.portion]);
  assert.ok(!identities.has(identity),`duplicate ${identity}`);identities.add(identity);
  assert.match(record.source.sha256,/^[a-f0-9]{64}$/);
  assert.ok(record.source.file&&record.source.variantKey&&record.source.pages.length);
  if(record.tact.color.status!=='Planning')assert.deepEqual(record.tact.color.values,[]);
 }
 assert.equal(new Set(planning.records.map(record=>record.menu)).size,53);
});

test('ingredient names cannot establish a finished-food color',()=>{
 const t=tactProfile({name:'House special',ingredients:['red pepper','green peas']});
 assert.deepEqual(t.color.values,[]);assert.equal(t.color.status,'Needs review');
});

test('name-based planning colors are proposed and never replace reviewed colors',()=>{
 assert.deepEqual(tactProfile({name:'Spinach Dal'}).color.values,[]);
 const plain=tactProfile({name:'Spinach Dal'},{planningVisualization:true});
 assert.deepEqual(plain.color.values,['Green']);assert.equal(plain.color.status,'Proposed');
 assert.match(plain.color.basis,/not observed or chef-reviewed/);
 assert.deepEqual(tactProfile({name:'Tofu Jajangmyeon'},{planningVisualization:true}).color.values,['Brown']);
 assert.deepEqual(tactProfile({name:'Grilled Vegetables'},{planningVisualization:true}).color.values,[]);
 const reviewed=tactProfile({name:'Spinach Dal',culinaryProfile:{tact:{version:2,color:{values:['Brown'],status:'Reviewed',reviewer:'Chef',reviewedAt:'2026-12-08'}}}},{planningVisualization:true});
 assert.deepEqual(reviewed.color.values,['Brown']);assert.equal(reviewed.color.status,'Reviewed');
});

test('mixed-dish accent is limited to the exact catalog identity',()=>{
 const exact={name:'Fresh Fruit Cup',mrn:'13158.4',portion:'4 oz parfait',menus:['AMZ: Breakfast']};
 const proposed=tactProfile(exact,{planningVisualization:true}).color;
 assert.deepEqual(proposed.values,['Orange']);
 assert.equal(proposed.status,'Proposed');
 assert.match(proposed.basis,/Uncertain planning color estimate/);
 assert.deepEqual(tactProfile(exact).color.values,[]);
 assert.deepEqual(tactProfile({...exact,mrn:'other'},{planningVisualization:true}).color.values,[]);
 assert.deepEqual(tactProfile({name:'Grilled Vegetables'},{planningVisualization:true}).color.values,[]);
});

test('exact recipe-backed planning profile fills Yakisoba TACT without changing reviewed source fields',()=>{
 const food={name:'AMZ: Beef Yakisoba',mrn:'130282.1',portion:'1 plate',menus:['AMZ: Yakisoba']};
 const t=tactProfile(food);
 assert.deepEqual(t.color.values,['Brown','Orange','Green']);
 assert.equal(t.color.status,'Planning');
 assert.ok(t.color.evidence.some(e=>e.source==='Recipe book'));
 const reviewed=tactProfile({...food,culinaryProfile:{tact:{version:2,color:{values:['Purple'],status:'Reviewed',reviewer:'Chef',reviewedAt:'2026-12-08'}}}});
 assert.deepEqual(reviewed.color.values,['Purple']);
 assert.equal(reviewed.color.status,'Reviewed');
});

test('unseen incoming foods get the same evidence-labeled TACT dimensions',()=>{
 const food={mrn:'0001.20',name:'Crispy smoky lemon chicken with red peppers'};
 const before=JSON.stringify(food),t=tactProfile(food);
 assert.deepEqual(t.taste.values,['Sour/Acidic','Umami']);
 assert.deepEqual(t.aroma.values,['Citrus','Smoky']);
 assert.deepEqual(t.color.values,['Red']);
 assert.deepEqual(t.texture.values,['Crisp/Crunchy']);
 for(const d of ['taste','aroma','color','texture']){assert.equal(t[d].status,'Proposed');assert.ok(t[d].evidence.length);}
 assert.equal(JSON.stringify(food),before);
 assert.deepEqual(profileFor(food).tact,t);
});
test('unknown and substring names do not invent sensory coverage',()=>{
 for(const name of ['Mystery dish','Butterfly garnish']){
  const t=tactProfile({name});
  for(const d of ['taste','aroma','color','texture']){assert.deepEqual(t[d].values,[]);assert.equal(t[d].status,'Needs review');}
 }
});
test('legacy Reviewed does not certify new sensory fields',()=>{
 const t=tactProfile({name:'Creamy lemon rice',culinaryProfile:{reviewStatus:'Reviewed',flavors:['Bright'],textures:['Fresh']}});
 assert.equal(t.taste.status,'Proposed');assert.equal(t.texture.status,'Proposed');
});
test('reviewed sensory values including empty lists are preserved with provenance',()=>{
 const tact={version:1,taste:{values:[],status:'Reviewed',reviewer:'Chef',reviewedAt:'2026-11-06'},color:{values:['Purple'],status:'Reviewed',reviewer:'Chef',reviewedAt:'2026-11-06'}};
 const food={name:'Red lemon salad',culinaryProfile:{tact}},before=JSON.stringify(food),t=tactProfile(food);
 assert.deepEqual(t.taste.values,[]);assert.equal(t.taste.status,'Reviewed');assert.deepEqual(t.color.values,['Purple']);
 assert.equal(t.color.reviewer,'Chef');assert.equal(JSON.stringify(food),before);
});
test('reviewed unsupported tags remain visible with review required',()=>{
 const t=tactProfile({name:'Rice',culinaryProfile:{tact:{version:1,texture:{values:['Velvety'],status:'Reviewed'}}}});
 assert.deepEqual(t.texture.values,['Velvety']);assert.equal(t.texture.status,'Needs review');assert.ok(t.texture.issues.length);
 assert.ok(TACT_VOCABULARY.texture.includes('Creamy'));
});
test('intake accounts for every row, preserves exact MRNs and flags ambiguous identities',()=>{
 const rows=[{menu:'New menu',mrn:'001.20',portion:'1 cup',item:'Crispy lemon chicken'},
 {menu:'New menu',mrn:'001.20',portion:'1 cup',item:'Crispy lemon chicken'},
 {menu:'New menu',mrn:'001.2',portion:'2 cups',item:'Mystery dish'}];
 const before=JSON.stringify(rows),m=buildProfileManifest(rows,{source:'incoming menu',sourceSha256:'abc'});
 assert.equal(m.profiles.length,3);assert.equal(m.profiles[0].identity.mrn,'001.20');
 assert.match(m.profiles[0].identityStatus,/Ambiguous/);
 assert.equal(m.profiles[2].identity.mrn,'001.2');assert.equal(m.profiles[2].tact.taste.status,'Needs review');
 assert.equal(m.profiles[0].tact.taste.status,'Proposed');assert.equal(m.profiles[0].profileVersion,2);
 assert.equal(m.summary.rows,3);assert.equal(m.summary.tact.taste.proposed,2);
 assert.match(m.profiles[0].persistenceStatus,/Not written/);assert.equal(JSON.stringify(rows),before);
});
test('incoming exact identity carries reviewed profile from current catalog',()=>{
 const row={menu:'New menu',mrn:'001.20',portion:'1 cup',item:'Lemon rice'};
 const culinaryProfile={reviewStatus:'Reviewed',flavors:['Savory'],tact:{version:1,taste:{values:['Umami'],status:'Reviewed',reviewer:'Chef',reviewedAt:'2026-11-06'}}};
 const m=buildProfileManifest([row],{currentRows:[{...row,item_key:'exact',culinaryProfile}]});
 assert.deepEqual(m.profiles[0].flavor,['Savory']);assert.deepEqual(m.profiles[0].tact.taste.values,['Umami']);
 assert.equal(m.profiles[0].tact.taste.status,'Reviewed');assert.deepEqual(m.profiles[0].existingProfile,culinaryProfile);
 const conflict=buildProfileManifest([{...row,culinaryProfile:{reviewStatus:'Proposed'}}],{currentRows:[{...row,culinaryProfile}]});
 assert.equal(conflict.profiles[0].conflicts.length,1);assert.deepEqual(conflict.profiles[0].tact.taste.values,['Umami']);
});
test('menu source carries catalog sensory evidence and reviewed profile through analysis',()=>{
 const culinaryProfile={reviewStatus:'Reviewed',flavors:['Savory']};
 const rows=[{menu:'New menu',mrn:'001.20',portion:'1 cup',item:'Mystery dish',description:'Crispy and smoky',ingredients:['lemon'],culinaryProfile}];
 const source=buildMenuAnalysisSource('New menu',rows,{recipes:[]},true),dish=source.recipes[0];
 assert.equal(dish.description,'Crispy and smoky');assert.deepEqual(dish.culinaryProfile,culinaryProfile);
 assert.equal(profileFor(dish).tact.texture.values[0],'Crisp/Crunchy');
});

import {weightedTact, buildTactBalance} from '../src/features/menu-engineering/wpTactBalance.js';
test('weighted TACT normalizes tag count, honors scenario intensity and excludes unknown mass',()=>{
 const f={key:'a',name:'Crispy lemon chicken',mrn:'0001'};
 const before=JSON.stringify(f),weighted=weightedTact(f,{tactWeights:{taste:{Umami:{importance:3,intensity:3},'Sour/Acidic':{importance:1,intensity:1}}}});
 assert.ok(weighted.taste.find(t=>t.tag==='Umami').share>.8);
 assert.ok(Math.abs(weighted.taste.reduce((s,t)=>s+t.share,0)-1)<1e-9);
 const b=buildTactBalance([{key:'a',food:f,pounds:null}], 'mass');
 assert.equal(b.coverage.included,0);assert.equal(b.coverage.missingMass,1);
 assert.equal(JSON.stringify(f),before);
});

test('mild Neutral contributes less than strong defining taste and scenario tags never certify review',()=>{
 const neutral={key:'n',name:'Plain rice'},spicy={key:'s',name:'Hot sauce'};
 const rows=[{key:'n',food:neutral,tactTags:{taste:['Neutral']},tactWeights:{taste:{Neutral:{importance:3,intensity:1}}}},{key:'s',food:spicy,tactTags:{taste:['Spicy']},tactWeights:{taste:{Spicy:{importance:3,intensity:3}}}}];
 const b=buildTactBalance(rows);assert.ok(b.dimensions.taste.find(t=>t.tag==='Neutral').value<b.dimensions.taste.find(t=>t.tag==='Spicy').value);
 assert.equal(b.coverage.proposed,2);
});
