import test from "node:test";
import assert from "node:assert/strict";
import XLSX from "xlsx";
import {parseCentricIds,previewCentricIds,applyCentricIds,centricIdentity} from "../../src/features/ssmt/ssmtCentricIds.js";

test("keeps source-only records visible without copying their prices",()=>{
 const wb=XLSX.utils.book_new();
 for(const [name,rows] of Object.entries({
 Glossary:[["reference"]],Brand:[["id","name"],["b","Brand"]],Menus:[["id","name"],["m","BRAND"]],
 Categories:[["id","name"],["c","Food"]],Items:[["id","name","mrn","price"],["i","Dish","001","999"]],
 "Modifier Groups":[["id","name"]],Modifiers:[["id","name"]],
 Relationships:[["Record Type","Record Name","Parent Name","Record ID","Parent ID"],["Menu","BRAND","Brand","m","b"],["Category","Food","BRAND","c","m"],["Item","Dish","Food","i","c"]]})) XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);
 const source=parseCentricIds(wb), menu={id:"local",name:"Brand",items:[{id:"i",name:"Dish",mrn:"001",category:"Food",seaPrice:"1.00"},{id:"new",name:"New",category:"Food"}]};
 assert.equal(source.entities.Items[0].price,undefined);
 const p=previewCentricIds(menu,[],source);assert.equal(p.missing.length,1);
 const linked=applyCentricIds(menu,[],p);assert.equal(linked.items[0].seaPrice,"1.00");
 assert.equal(centricIdentity(linked,"Items","new").id,undefined);
});
