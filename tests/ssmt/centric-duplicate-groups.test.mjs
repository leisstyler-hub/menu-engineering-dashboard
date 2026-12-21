import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import {buildCentricExportWorkbook} from '../../src/features/ssmt/ssmtCentricExport.js';
const fixture=()=>({selectedMenu:{id:'winter',name:'Winter',items:[{id:'a',name:'MELT',label:'Melt',mrn:'001',modifierGroups:['g1']},{id:'b',name:'NAANINI',label:'Naanini',mrn:'002',modifierGroups:['g2']}]},modifierGroups:[{id:'g1',name:'Customize',minQty:'0',maxQty:'1',choices:[{id:'a',label:'No onion',mrn:'N/A',price:'0'}]},{id:'g2',name:'Customize',minQty:'0',maxQty:'2',choices:[{id:'b',label:'No tomato',mrn:'N/A',price:'0'}]}]});
const rows=(wb,s)=>XLSX.utils.sheet_to_json(wb.Sheets[s],{defval:''});
test('duplicate group names export distinct definitions and correct item/choice relationships without mutation',()=>{
 const input=fixture(),before=structuredClone(input),wb=buildCentricExportWorkbook(input);
 const groups=rows(wb,'Modifier Groups'),rels=rows(wb,'Relationships');
 assert.equal(groups.length,2);assert.equal(new Set(groups.map(g=>g.name.toLowerCase())).size,2);
 for(const [item,choice,max] of [['MELT','No onion',1],['NAANINI','No tomato',2]]){
  const link=rels.find(r=>r['Record Type']==='Modifier Group'&&r['Parent Name']===item);
  assert.equal(groups.find(g=>g.name===link['Record Name']).max,max);
  assert.deepEqual(rels.filter(r=>r['Record Type']==='Modifier'&&r['Parent Name']===link['Record Name']).map(r=>r['Record Name']),[choice]);
 }
 assert.deepEqual(input,before);
});
test('generated group names avoid authored names and stay stable when item order changes',()=>{
 const input=fixture();input.modifierGroups.push({id:'g3',name:'Customize (MELT)',choices:[]});input.selectedMenu.items[0].modifierGroups.push('g3');
 const names=rows(buildCentricExportWorkbook(input),'Modifier Groups').map(g=>g.name).sort();
 assert.equal(new Set(names.map(n=>n.toLowerCase())).size,3);
 input.selectedMenu.items.reverse();assert.deepEqual(rows(buildCentricExportWorkbook(input),'Modifier Groups').map(g=>g.name).sort(),names);
});
test('name-only ambiguous references still block instead of guessing a group',()=>{
 const input=fixture();input.selectedMenu.items[0].modifierGroups=['Customize'];
 assert.throws(()=>buildCentricExportWorkbook(input),/ambiguous/);
});
test('one reused group remains one export record with both item relationships',()=>{
 const input=fixture();input.selectedMenu.items[1].modifierGroups=['g1'];
 const wb=buildCentricExportWorkbook(input);assert.equal(rows(wb,'Modifier Groups').length,1);
 assert.equal(rows(wb,'Relationships').filter(r=>r['Record Type']==='Modifier Group').length,2);
});

test('different MRNs within the same group retain both choices and original display labels',()=>{
 const input=fixture();input.modifierGroups[0].choices=[{id:'x',label:'Potato salad',mrn:'001.20',price:'2.55'},{id:'y',label:'Potato salad',mrn:'00045',price:'2.55'}];
 const wb=buildCentricExportWorkbook(input),choices=rows(wb,'Modifiers').filter(c=>c.label==='Potato salad');
 assert.equal(choices.length,2);assert.notEqual(choices[0].name,choices[1].name);
 assert.deepEqual(choices.map(c=>c.mrn).sort(),['00045','001.20']);
 for(const choice of choices)for(const field of ['label','name_on_kds','name_on_receipt','name_on_pos'])assert.equal(choice[field],'Potato salad');
 const group=rows(wb,'Relationships').find(r=>r['Record Type']==='Modifier Group'&&r['Parent Name']==='MELT')['Record Name'];
 assert.deepEqual(rows(wb,'Relationships').filter(r=>r['Record Type']==='Modifier'&&r['Parent Name']===group).map(r=>r['Record Name']).sort(),choices.map(c=>c.name).sort());
 assert.equal(rows(wb,'Modifier Groups')[0].label,'Customize');
});

test('qualified groups and modifiers round trip through ID preview and keep identities after a sibling disappears',async()=>{
 const {parseCentricIds,previewCentricIds,applyCentricIds}=await import('../../src/features/ssmt/ssmtCentricIds.js');
 const input=fixture();input.modifierGroups[0].choices=[{id:'x',label:'Potato salad',mrn:'001.20',price:'2.55'},{id:'y',label:'Potato salad',mrn:'00045',price:'2.55'}];
 const wb=buildCentricExportWorkbook(input),maps={};
 for(const sheet of ['Brand','Menus','Categories','Items','Modifier Groups','Modifiers']){
  const data=rows(wb,sheet);maps[sheet]=new Map(data.map((r,i)=>[r.name,`${sheet}-${i}`]));
  for(const r of data)r.id=maps[sheet].get(r.name);
  wb.Sheets[sheet]=XLSX.utils.json_to_sheet(data);
 }
 const types={Menu:'Menus',Category:'Categories',Item:'Items','Modifier Group':'Modifier Groups',Modifier:'Modifiers'},parents={Menu:'Brand',Category:'Menus',Item:'Categories','Modifier Group':'Items',Modifier:'Modifier Groups'};
 const relations=rows(wb,'Relationships');for(const r of relations){r['Record ID']=maps[types[r['Record Type']]].get(r['Record Name']);r['Parent ID']=maps[parents[r['Record Type']]].get(r['Parent Name']);}
 wb.Sheets.Relationships=XLSX.utils.json_to_sheet(relations);
 const preview=previewCentricIds(input.selectedMenu,input.modifierGroups,parseCentricIds(wb));assert.deepEqual(preview.errors,[]);assert.deepEqual(preview.missing,[]);
 const linked=applyCentricIds(input.selectedMenu,input.modifierGroups,preview);
 const before=buildCentricExportWorkbook({...input,selectedMenu:linked});
 linked.items.pop();input.modifierGroups[0].choices.pop();
 const after=buildCentricExportWorkbook({...input,selectedMenu:linked});
 for(const sheet of ['Modifier Groups','Modifiers']){
  const old=rows(before,sheet)[0],current=rows(after,sheet)[0];assert.equal(current.id,old.id);assert.equal(current.name,old.name);
 }
});
