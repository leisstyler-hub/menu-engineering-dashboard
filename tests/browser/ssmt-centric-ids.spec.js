import {test,expect} from "@playwright/test";
import XLSX from "xlsx";
for (const width of [1440,390]) test(`Centric IDs preview, apply, isolated save/reload and numeric export at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});
 let shared={menus:[{id:"local",name:"Blade Runner",type:"Core",phase:"Culinary draft",items:[{id:"cat",recordType:"divider",title:"GRILL"},{id:"dish",name:"BURGER",label:"BURGER",mrn:"00012.10",seaPrice:"12.50",modifierGroups:["sauce"]}]}],priceBook:[],modifierGroups:[{id:"sauce",name:"Sauce",modifierType:"Force",minQty:"0",maxQty:"1",choices:[{id:"hot",label:"hot",mrn:"00009",price:"0.50"}]}],selectedMenuId:"local"};
 const saves=[];await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear();});
 await page.route("**/api/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(!url.pathname.endsWith("/ssmt"))return route.fulfill({json:{ok:true,records:[]}});
  const body=req.method()==="POST"?req.postDataJSON():null,action=body?.action||url.searchParams.get("action");
  if(action==="save"){shared=structuredClone(body.workspace);saves.push(shared);return route.fulfill({json:{ok:true,revision:`save-${saves.length}`}});}
  return route.fulfill({json:({status:{ok:true,enabled:true},session:{ok:true,member:{id:"chef",role:"Chef",isAdmin:true}},calendar:{ok:true,menus:[]},workspace:{ok:true,workspace:shared,revision:"fixture"}})[action]||{ok:false}});
 });
 const open=async()=>{await page.goto("/");await page.getByRole("button",{name:/open ssmt/i}).click();await page.getByRole("button",{name:"Menu Selector / New Menu",exact:true}).click();await page.locator('[data-menu-name="Blade Runner"]').click();};
 await open();await page.getByRole("button",{name:"Import Centric IDs",exact:true}).click();
 const wb=XLSX.utils.book_new(),tables={
 Glossary:[["Centric reference"]],Brand:[["id","name"],["brand","Blade Runner"]],Menus:[["id","name"],["menu","BLADE RUNNER"]],Categories:[["id","name"],["cat","GRILL"]],
 Items:[["id","name","mrn","unique_id","posid"],["item","BURGER","00012.10","0","000123"]],
 "Modifier Groups":[["id","name"],["group","Sauce"]],Modifiers:[["id","name","mrn","posid"],["choice","hot","00009","000456"]],
 Relationships:[["Record Type","Record Name","Parent Name","Record ID","Parent ID"],["Menu","BLADE RUNNER","Blade Runner","menu","brand"],["Category","GRILL","BLADE RUNNER","cat","menu"],["Item","BURGER","GRILL","item","cat"],["Modifier Group","Sauce","BURGER","group","item"],["Modifier","hot","Sauce","choice","group"]]};
 for(const [name,rows] of Object.entries(tables))XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);
 wb.Sheets.Items.C2.v="WRONG";
 await page.getByLabel("Centric export workbook").setInputFiles({name:"Conflict.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:XLSX.write(wb,{type:"buffer",bookType:"xlsx"})});
 await expect(page.getByRole("alert")).toContainText("MRN must exactly match");
 await expect(page.getByRole("button",{name:"Apply matched IDs",exact:true})).toBeDisabled();
 wb.Sheets.Items.C2.v="00012.10";
 await page.getByLabel("Centric export workbook").setInputFiles({name:"Centric.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:XLSX.write(wb,{type:"buffer",bookType:"xlsx"})});
 await expect(page.getByText("6 matched identities")).toBeVisible();
 await page.screenshot({path:testInfo.outputPath("centric-preview.png"),fullPage:true});
 await page.getByRole("button",{name:"Apply matched IDs",exact:true}).click();
 await expect(page.getByText("✓ Centric ID",{exact:true}).first()).toBeVisible();
 const fixyCell=page.getByRole("textbox",{name:"Fixy for BURGER",exact:true}).locator("..");
 const itemBadge=fixyCell.getByText("✓ Centric ID",{exact:true});
 await expect(itemBadge).toBeVisible();
 await itemBadge.hover();
 await expect(itemBadge).toHaveAttribute("title","Centric ID: item\nPOS ID: 000123\nUnique ID: 0");
 await page.getByRole("button",{name:"Save SSMT workspace",exact:true}).click();
 await expect.poll(()=>saves.some(w=>w.menus[0].centricLink)).toBe(true);
 await open();await expect(page.getByText("✓ Centric ID",{exact:true}).first()).toBeVisible();
 await page.getByRole("button",{name:/View modifiers Mods/}).click();
 await expect(page.getByText("✓ Centric ID",{exact:true})).toHaveCount(3);
 await page.getByRole("button",{name:"Save modifiers",exact:true}).click();
 await page.getByRole("button",{name:"Close Modifier detail",exact:true}).click();
 const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"Export SSMT",exact:true}).click();const download=await downloadPromise;
 const exported=XLSX.readFile(await download.path());expect(exported.Sheets.Items.A2.v).toBe("item");expect(exported.Sheets.Items.C2.v).toBe("000123");expect(exported.Sheets.Items.J2.t).toBe("n");
 await page.screenshot({path:testInfo.outputPath("centric-ids.png"),fullPage:true});
});
