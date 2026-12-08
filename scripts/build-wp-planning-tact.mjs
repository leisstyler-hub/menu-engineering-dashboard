import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Offline preparation only. The emitted client data contains sensory proposals,
// exact identities and page references, never recipe ingredients or methods.
const [researchRoot,outputPath]=process.argv.slice(2);
if(!researchRoot||!outputPath)throw new Error('Usage: node scripts/build-wp-planning-tact.mjs <research-root> <new-output.json>');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const queue=read(join(researchRoot,'ALL_MENU_TACT_SOURCE_QUEUE_V2_2026_12_08.json'));
const books=new Map();
for(const folder of ['AMAZON_RECIPE_BOOKS_2026_11_03/MANIFESTS','PHO_RECIPE_INTAKE_2026_11_03/MANIFESTS']){
 const dir=join(researchRoot,folder);
 for(const file of readdirSync(dir).filter(f=>f.endsWith('.json'))){
  const book=read(join(dir,file));
  books.set(book.source_path,book);
 }
}
const rules={
 taste:[
  ['Sweet',/\b(honey|maple|molasses|brown sugar|sweet|agave|date syrup)\b/i],
  ['Sour/Acidic',/\b(lemon|lime|vinegar|pickled|tamarind|sour cream|citric acid)\b/i],
  ['Umami',/\b(beef|chicken|pork|turkey|mushroom|shiitake|parmesan|miso|soy sauce|fish sauce|anchov|shrimp|salmon|tuna)\b/i],
  ['Spicy',/\b(chil(?:i|e)|jalape[ñn]o|serrano|habanero|hot sauce|sriracha|harissa)\b/i]
 ],
 aroma:[
  ['Herbal',/\b(basil|cilantro|parsley|mint|rosemary|thyme|sage|tarragon|dill)\b/i],
  ['Citrus',/\b(lemon|lime|citrus|orange zest|grapefruit)\b/i],
  ['Warm Spice',/\b(cinnamon|clove|cardamom|allspice|nutmeg|star anise)\b/i],
  ['Earthy',/\b(mushroom|shiitake|truffle)\b/i],
  ['Meaty',/\b(beef|pork|chicken|turkey|lamb)\b/i],
  ['Smoky',/\b(smoked|smoky|smokehouse|liquid smoke)\b/i]
 ],
 color:[
  ['Green',/\bgreen\b/i],['Red',/\bred\b/i],['Orange',/\borange\b/i],
  ['Yellow',/\byellow\b/i],['Purple',/\bpurple\b/i],['Brown',/\bbrown\b/i],
  ['White/Cream',/\bwhite\b/i]
 ],
 texture:[
  ['Crisp/Crunchy',/\b(crispy|crisp|crunch|fried onion|fried shallot|crouton|sesame seed|nut)\b/i],
  ['Creamy',/\b(cream|creamy|puree|hummus|yogurt|mashed)\b/i],
  ['Tender',/\b(beef|chicken|pork|turkey|lamb|braised|stewed)\b/i],
  ['Chewy',/\b(noodle|pasta|rice|udon|gnocchi)\b/i],
  ['Firm',/\b(tofu|tempeh)\b/i],
  ['Soft',/\b(rice|polenta|porridge|mashed)\b/i]
 ]
};
const manual=read(join(researchRoot,'YAKISOBA_TACT_CHIEF_PROPOSALS_2026_12_08.json'));
const manualByKey=new Map(manual.profiles.map(p=>[p.itemKey,p]));
const records=[],missingBooks=[];
for(const row of queue.rows){
 const link=row.sourceLinks[0];if(!link)continue;
 const book=books.get(link.book),recipe=book?.recipes?.find(r=>r.variantKey===link.variantKey);
 if(!recipe){missingBooks.push({itemKey:row.itemKey,book:link.book,variantKey:link.variantKey});continue;}
 const hand=manualByKey.get(row.itemKey);
 const ingredients=(recipe.ingredients||[]).filter(i=>i.kind==='ingredient').map(i=>String(i.name||''));
 const text=[recipe.name,...ingredients].join(' | ');
 const tact={version:2};
 for(const [dimension,entries] of Object.entries(rules)){
  const proposalText=dimension==='color'?recipe.name:text;
  const values=hand?.tact?.[dimension]||(
   dimension==='color'?[]:entries.filter(([,pattern])=>pattern.test(proposalText)).map(([tag])=>tag).slice(0,3)
  );
  tact[dimension]={values,status:hand?'Planning':values.length?'Proposed':'Needs review',
   ...(hand?{reviewer:'Chief',reviewedAt:'2026-12-08'}:{}),
   evidence:values.map(tag=>({tag,source:'Recipe book',phrase:`Page ${hand?.sourcePage||recipe.sourcePages?.[0]||'unknown'}`})),
   basis:hand?'Chief source-page planning review':dimension==='color'?'Finished color not established by ingredients.':'Ingredient-list proposal; finished food needs confirmation.',issues:[]};
 }
 records.push({menu:row.menu,mrn:row.mrn,portion:row.portion,itemKey:row.itemKey,
  source:{file:book.source_path,sha256:book.sha256,variantKey:recipe.variantKey,pages:recipe.sourcePages},tact});
}
if(missingBooks.length)throw new Error(`Unresolved source links: ${JSON.stringify(missingBooks.slice(0,5))}`);
const output={version:1,state:'Planning proposals; not shared or chef-reviewed data',sourceCatalog:'2026-11-03 assembled read view',records};
writeFileSync(outputPath,JSON.stringify(output,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({records:records.length,menus:new Set(records.map(r=>r.menu)).size,manual:records.filter(r=>r.tact.taste.status==='Planning').length}));
