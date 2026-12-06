// Display grouping only: source keys and pairwise scoring remain untouched.
const bases=['cilantro','parsley','basil','mint','chives','dill','onions','carrots','celery','garlic'];
export function commonIngredientName(label) {
  const original=String(label||'');
  const words=original.toLowerCase().replace(/,/g,' ').trim().split(/\s+/);
  const remaining=words.filter(word=>!['fresh','finely','chopped','diced','sliced','peeled'].includes(word));
  if(remaining.length!==1||!bases.includes(remaining[0]))return original;
  return remaining[0][0].toUpperCase()+remaining[0].slice(1);
}
export function groupIngredientRows(rows) {
  const groups=new Map();
  for(const row of rows){
    const label=commonIngredientName(row.label);
    const key=label!==row.label||bases.includes(label.toLowerCase())?`common:${label.toLowerCase()}`:`source:${row.key}`;
    if(!groups.has(key))groups.set(key,{...row,key,label,menus:[],variants:[]});
    const group=groups.get(key);
    group.variants.push({...row,menus:[...row.menus]});
    group.menus=[...new Set([...group.menus,...row.menus])];
  }
  return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label));
}

export function commonGroupBenchmark(row,resolve){
 const hints=row.variants.map(resolve);
 return hints.length&&hints.every(h=>h?.id===hints[0]?.id)?hints[0]:null;
}
