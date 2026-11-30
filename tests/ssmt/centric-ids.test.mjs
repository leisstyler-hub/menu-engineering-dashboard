import test from "node:test";
import assert from "node:assert/strict";
import XLSX from "xlsx";
import * as ids from "../../src/features/ssmt/ssmtCentricIds.js";
import {buildCentricExportWorkbook} from "../../src/features/ssmt/ssmtCentricExport.js";

const fixture=()=>{
 const menu={id:"local-menu",name:"Blade Runner",items:[{id:"divider",recordType:"divider",title:"GRILL"},{id:"dish",name:"BURGER",label:"BURGER",mrn:"00012.10",seaPrice:"12.50",modifierGroups:["sauce"]}]};
 const groups=[{id:"sauce",name:"Sauce",minQty:"0",maxQty:"1",choices:[{id:"hot",label:"hot",mrn:"00009",price:"0.50"}]}];
 const wb=XLSX.utils.book_new();
 const sheets={
 Brand:[["id","name"],["brand-id","Blade Runner"]],
 Menus:[["id","name"],["menu-id","BLADE RUNNER"]],
 Categories:[["id","name"],["category-id","GRILL"]],
 Items:[["id","unique_id","posid","name","mrn"],["item-id","0","000123","BURGER","00012.10"]],
 "Modifier Groups":[["id","name"],["group-id","Sauce"]],
 Modifiers:[["id","posid","unique_id","name","mrn"],["modifier-id","000456","0","hot","00009"]],
 Relationships:[["Record Type","Record Name","Parent Name","Record ID","Parent ID"],["Menu","BLADE RUNNER","Blade Runner","menu-id","brand-id"],["Category","GRILL","BLADE RUNNER","category-id","menu-id"],["Item","BURGER","GRILL","item-id","category-id"],["Modifier Group","Sauce","BURGER","group-id","item-id"],["Modifier","hot","Sauce","modifier-id","group-id"]],
 Glossary:[["Centric reference"]]};
 for(const [name,rows] of Object.entries(sheets))XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);
 return {menu,groups,wb};
};
export {fixture};
test("previews and applies exact destination IDs without changing operational fields",()=>{
 assert.equal(typeof ids.parseCentricIds,"function");
 const {menu,groups,wb}=fixture(),before=structuredClone({menu,groups});
 const preview=ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb));
 assert.deepEqual(preview.errors,[]);assert.equal(preview.matches.length,6);
 const linked=ids.applyCentricIds(menu,groups,preview);
 assert.deepEqual({...linked,centricLink:undefined},{...menu,centricLink:undefined});assert.deepEqual({menu,groups},before);
 assert.equal(ids.centricIdentity(linked,"Items","dish").posid,"000123");
 assert.equal(ids.centricIdentity({...linked,id:"copy"},"Items","dish").id,undefined);
 assert.equal(ids.centricIdentity(linked,"Modifiers","sauce/hot").id,"modifier-id");
});
test("blocks ambiguous MRNs, wrong parents, ID replacement and stale previews",()=>{
 const {menu,groups,wb}=fixture();const source=ids.parseCentricIds(wb);
 const dup=structuredClone(menu);dup.items.push({...dup.items[1],id:"duplicate"});
 assert.ok(ids.previewCentricIds(dup,groups,source).errors.length);
 const bad=structuredClone(source);bad.relationships.find(r=>r["Record Type"]==="Modifier")["Parent ID"]="item-id";
 assert.ok(ids.previewCentricIds(menu,groups,bad).errors.length);
 const p=ids.previewCentricIds(menu,groups,source);
 assert.throws(()=>ids.applyCentricIds({...menu,name:"Edited"},groups,p),/changed/i);
 const linked=ids.applyCentricIds(menu,groups,p);const other=structuredClone(source);other.entities.Items[0].id="replacement";
 assert.ok(ids.previewCentricIds(linked,groups,other).errors.length);
});
test("exports ID and parent columns with numeric prices and exact MRNs",()=>{
 const {menu,groups,wb}=fixture();const linked=ids.applyCentricIds(menu,groups,ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)));
 const out=buildCentricExportWorkbook({selectedMenu:linked,modifierGroups:groups,areaOrder:["SEA"]});
 const rows=name=>XLSX.utils.sheet_to_json(out.Sheets[name],{header:1,defval:""});
 assert.deepEqual(rows("Items")[1].slice(0,3),["item-id","0","000123"]);
 assert.equal(rows("Items")[1][9],12.5);assert.equal(rows("Items")[1][25],"00012.10");
 assert.deepEqual(rows("Modifiers")[1].slice(0,3),["modifier-id","000456","0"]);
 assert.deepEqual(rows("Relationships").find(r=>r[0]==="Modifier").slice(3,5),["modifier-id","group-id"]);
});
test("refuses item attachment without exact MRN evidence and conflicting source MRNs",()=>{
 const {menu,groups,wb}=fixture(),source=ids.parseCentricIds(wb);
 const blank=structuredClone(menu);blank.items[1].mrn="";
 assert.ok(ids.previewCentricIds(blank,groups,source).errors.length);
 const mismatch=structuredClone(menu);mismatch.items[1].mrn="DIFFERENT";
 assert.ok(ids.previewCentricIds(mismatch,groups,source).errors.length);
});
test("blocks contradictory current names for one shared destination modifier ID",()=>{
 const {menu,groups,wb}=fixture();const source=ids.parseCentricIds(wb);
 const linked=ids.applyCentricIds(menu,groups,ids.previewCentricIds(menu,groups,source));
 const copy=structuredClone(groups[0]);copy.id="second";copy.name="Other";copy.choices[0].label="renamed";
 const changed={...linked,items:linked.items.map(i=>i.id==="dish"?{...i,modifierGroups:["sauce","second"]}:i)};
 changed.centricLink.entities.Modifiers["second/hot"]=changed.centricLink.entities.Modifiers["sauce/hot"];
 assert.throws(()=>buildCentricExportWorkbook({selectedMenu:changed,modifierGroups:[...groups,copy]}),/conflict/i);
});
test("requires both destination anchors before partial attachment",()=>{
 const {menu,groups,wb}=fixture();menu.name="Wrong brand";menu.centricMenuName="BLADE RUNNER";
 assert.ok(ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)).errors.length);
});
test("blocks an item MRN changed after ID attachment",()=>{
 const {menu,groups,wb}=fixture();const linked=ids.applyCentricIds(menu,groups,ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)));
 linked.items[1].mrn="different";
 assert.throws(()=>buildCentricExportWorkbook({selectedMenu:linked,modifierGroups:groups}),/MRN/i);
});
test("checks ambiguity for every parent of a reused group",()=>{
 const {menu,groups,wb}=fixture();const source=ids.parseCentricIds(wb);
 menu.items.push({...structuredClone(menu.items[1]),id:"dish2",name:"SECOND",mrn:"00013"});
 source.entities.Items.push({id:"item2",name:"SECOND",mrn:"00013"});
 source.entities["Modifier Groups"].push({id:"group2",name:"Sauce"});
 source.relationships.push({"Record Type":"Item","Record Name":"SECOND","Parent Name":"GRILL","Record ID":"item2","Parent ID":"category-id"},{"Record Type":"Modifier Group","Record Name":"Sauce","Parent Name":"SECOND","Record ID":"group-id","Parent ID":"item2"},{"Record Type":"Modifier Group","Record Name":"Sauce","Parent Name":"SECOND","Record ID":"group2","Parent ID":"item2"});
 assert.ok(ids.previewCentricIds(menu,groups,source).errors.some(e=>/ambiguous/i.test(e)));
});
test("uses the matching menu name when the saved ticket name is an older alias",()=>{
 const {menu,groups,wb}=fixture();menu.centricMenuName="Old ticket alias";
 assert.deepEqual(ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)).errors,[]);
});
test("keeps category identity when its divider is renamed",()=>{
 const {menu,groups,wb}=fixture();const linked=ids.applyCentricIds(menu,groups,ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)));
 linked.items[0].title="NEW GRILL";
 const out=buildCentricExportWorkbook({selectedMenu:linked,modifierGroups:groups});
 assert.equal(out.Sheets.Categories.A2.v,"category-id");
});
test("leaves N/A calories blank rather than exporting invalid numeric text",()=>{
 const {menu,groups}=fixture();menu.items[1].calories="N/A";
 const out=buildCentricExportWorkbook({selectedMenu:menu,modifierGroups:groups});
 assert.equal(out.Sheets.Items.K2?.v ?? "","");
});
test("attached IDs do not turn unknown Centric settings into destructive defaults",()=>{
 const {menu,groups,wb}=fixture();const linked=ids.applyCentricIds(menu,groups,ids.previewCentricIds(menu,groups,ids.parseCentricIds(wb)));
 const out=buildCentricExportWorkbook({selectedMenu:linked,modifierGroups:groups});
 const row=name=>XLSX.utils.sheet_to_json(out.Sheets[name],{defval:""})[0];
 assert.equal(row("Items").is_featured,"");assert.equal(row("Items").is_active,"");
 assert.equal(row("Modifier Groups").is_incremental,"");
 assert.equal(row("Modifiers").price_for_none,"");assert.equal(row("Modifiers").price_for_more,"");
});
