import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectModifierType, resizeModifierGroup } from '../../src/features/ssmt/ssmtModifierDefaults.js';

const group = { name: 'Old', minQty: '1', maxQty: '1', choices: [
 { id: 'a', label:'sauce', description:'retain', price: '2.50', mrn: '0001.00', priceSelectorId:'linked', areaPrices:{SEA:'2.50',AUS:'',BOS:0}},
 { id: 'b', price: '', mrn:'', priceSelectorId:'', areaPrices:{SEA:'',AUS:'0.00'} },
 { id: 'c', price: 0, mrn:'0000', priceSelectorId:'', areaPrices:{SEA:0} },
] };
for (const type of ['Remove','Custom','Addition','Force']) test(`${type} selection preserves every existing choice value`,()=>{
 const original=structuredClone(group);
 const result=selectModifierType(group,type,'Burger',['SEA','AUS','BOS']);
 assert.deepEqual(result.choices,original.choices);
 assert.deepEqual(group,original);
 assert.equal(result.modifierType,type);
 assert.deepEqual(result,{...original,modifierType:type});
});
test('switching through every type and resizing cannot erase saved entries',()=>{
 let result=structuredClone(group);
 for(const type of ['Remove','Custom','Addition','Force','Remove']){
  result=resizeModifierGroup(selectModifierType(result,type,'Burger',['SEA','AUS']),['SEA','AUS']);
  assert.deepEqual(result.choices,group.choices);
 }
});
test('Remove resizing preserves unlinked prices and identifiers',()=>{
 const result=resizeModifierGroup({...group,modifierType:'Remove'},['SEA']);
 assert.deepEqual(result.choices,group.choices);
 assert.equal(result.maxQty,'1');
});

test('N/A is not a recipe identity for reuse lookup', async()=>{
 const {exactMrnMatches}=await import('../../src/features/ssmt/ssmtReuse.js');
 assert.deepEqual(exactMrnMatches(' N/A ',[{id:'source',phase:'IT complete',items:[{id:'i',mrn:'N/A'}]}],'target'),[]);
});

test('new Removal group initializes free prices and counts despite generated name',()=>{
 const fresh={name:'New modifier group',modifierType:'Custom',minQty:'0',maxQty:'2',defaultFields:{name:true,minQty:true,maxQty:true},choices:[{id:'n',label:'',priceDefault:true,price:'',priceSelectorId:'',mrn:'000123.00',areaPrices:{SEA:''}}]};
 const result=selectModifierType(fresh,'Remove','Bowl',['SEA','YVR']);assert.equal(result.minQty,'0');assert.equal(result.maxQty,'1');assert.equal(result.choices[0].priceSelectorId,'ssmt-modifier-zero');assert.equal(result.choices[0].price,'0.00');assert.equal(result.choices[0].mrn,'000123.00');assert.deepEqual(result.choices[0].areaPrices,{SEA:'0.00',YVR:'0.00'});
});
test('new non-removal defaults use twice the choices; explicit limits preserved',()=>{
 const fresh={modifierType:'Custom',minQty:'0',maxQty:'2',defaultFields:{minQty:true,maxQty:true},choices:[{},{}]};
 for(const type of ['Custom','Force','Addition'])assert.equal(selectModifierType(fresh,type,'Bowl',[]).maxQty,'4');
 const custom={...fresh,maxQty:'7',minQty:'2',defaultFields:{},modifierType:'Remove'};assert.equal(resizeModifierGroup(custom,[]).maxQty,'7');assert.equal(selectModifierType(custom,'Addition','Bowl',[]).minQty,'2');
});
test('user-cleared and existing prices remain unchanged when selecting Removal',()=>{
 const fresh={defaultFields:{name:true},choices:[{priceDefault:false,priceSelectorId:'',price:'',mrn:'0001'},{priceSelectorId:'linked',price:'2.50'}]};
 assert.deepEqual(selectModifierType(fresh,'Remove','Bowl',['SEA']).choices,fresh.choices);
});
import {loadGroups} from '../../src/features/ssmt/ssmtReuse.js';
import {modifierIsForced} from '../../src/features/ssmt/ssmtModifierDefaults.js';
test('copied groups protect selected names limits and prices from later type changes',()=>{
 const original={id:'g',name:'Customize',modifierType:'Remove',minQty:'0',maxQty:'1',defaultFields:{name:true,minQty:true,maxQty:true},choices:[{id:'c',priceDefault:true,price:'0.00',areaPrices:{SEA:'0.00'}}]};
 const copy=loadGroups([original],[],true)[0];const changed=selectModifierType(copy,'Addition','', ['SEA']);
 assert.equal(changed.name,'Customize');assert.equal(changed.maxQty,'1');assert.deepEqual(changed.choices,copy.choices);
 assert.equal(original.defaultFields.name,true);
});
test('Forced follows minimum rather than type name',()=>{
 assert.equal(modifierIsForced({modifierType:'Force',minQty:'0'}),false);
 assert.equal(modifierIsForced({modifierType:'Remove',minQty:'1'}),true);
});

test('Removal initializes untouched MRNs to N/A without replacing authored or copied identities',()=>{
 const choices=[{id:'new',mrn:'',mrnDefault:true},{id:'typed',mrn:'000123.00',mrnDefault:false},{id:'cleared',mrn:'',mrnDefault:false},{id:'legacy',mrn:'000456'}];
 const result=selectModifierType({choices},'Remove','',[]);
 assert.deepEqual(result.choices.map(c=>c.mrn),['N/A','000123.00','','000456']);
 assert.equal(choices[0].mrn,'');
 const copy=loadGroups([{id:'g',choices:[{id:'c',mrn:'000789',mrnDefault:true}]}],[],true)[0];
 assert.equal(selectModifierType(copy,'Remove','',[]).choices[0].mrn,'000789');
});
