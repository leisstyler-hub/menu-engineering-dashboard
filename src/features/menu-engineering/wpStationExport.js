import {sellMethod} from './wpPlanningModel.js';
import XLSX from 'xlsx-js-style';
import {planningProfileFor as profileFor} from './wpSmartModel.js';
import {tactColumns} from './wpTactProfile.js';

export function buildStationWorkbook(projection, {rate, sellThrough, trusted}) {
  const workbook = XLSX.utils.book_new();
  const staff = projection.rows.map(r=>({Item:r.food?.name||r.name,Pan:({full:'Full pan',half:'Half pan',longhalf:'Lengthwise half',bullet:'Bullet (lengthwise half bay)'})[r.panSize]||r.panSize||'', 'Number of pans':r.totalPans??'',MRN:String(r.food?.mrn||r.mrn||''),'MRN serving size':r.food?.portion||'', 'Hot / Cold / Ambient':r.placement||profileFor(r.food||{}).placements?.[0]||'Needs review', 'Replacement for':projection.rows.filter(e=>e.replacementKey===r.key).map(e=>e.name).join('; ')}));
  const sheet=XLSX.utils.json_to_sheet(staff);sheet['!cols']=[{wch:45},{wch:18},{wch:18},{wch:24},{wch:24},{wch:22},{wch:40}];sheet['!autofilter']={ref:sheet['!ref']||'A1:G1'};
  for(const address of Object.keys(sheet).filter(k=>!k.startsWith('!'))){const header=XLSX.utils.decode_cell(address).r===0;sheet[address].s={font:{name:'Calibri',sz:header?11:10,bold:header,color:{rgb:header?'FFFFFF':'203D32'}},fill:{fgColor:{rgb:header?'294B3B':XLSX.utils.decode_cell(address).r%2?'F0F5ED':'FFFFFF'}},alignment:{vertical:'center',wrapText:true},border:{bottom:{style:'thin',color:{rgb:'D7E1D5'}}}};}
  sheet['!rows']=staff.map(()=>({hpt:32}));sheet['!rows'].unshift({hpt:28});
  XLSX.utils.book_append_sheet(workbook,sheet,'Staff plan');
  const rows = projection.rows.map(row => ({
    Food: row.food?.name || row.name, MRN: String(row.food?.mrn || row.mrn || ''),
    'Source menus': row.food?.menus?.join('; ') || row.menus?.join('; ') || 'Source no longer available',
    Category: row.food?.category || '', 'Planned finished lb': row.pounds ?? 'Invalid quantity',
    'Estimated cost per lb': row.cost!=null&&row.pounds>0?row.cost/row.pounds:'Unresolved',
    'Planned food cost': row.cost ?? 'Incomplete', 'Service review': row.food?.serviceReasons?.join('; ') || '',
    'Information needed':row.estimate?.reason||row.food?.informationReasons?.join('; ')||(row.cost==null?'Trusted compatible evidence and positive quantity required':''),
    'Approximate weight':row.estimate||row.food?.weightApproximate?'Yes':'No',
    'Cost source':row.estimate?.demoAverage?row.estimate.basis:row.estimate?.basis?.startsWith('Planning assumption')?'Unknown; serving-volume assumption only':row.estimate?'Menu Item Index source-file estimate':row.food?.costBasis||'', 'Weight source':row.estimate?.demoAverage?row.estimate.basis:row.estimate?.basis?.startsWith('Planning assumption')?'Unknown; serving-volume assumption only':row.estimate?'Menu Item Index portion weight and reference pan':row.food?.weightSource||'',
    'Pan size (4-inch deep)':row.panSize||'',
    'Total pans to prepare':row.totalPans??'',
    'Daily sell method':sellMethod(row), 'Scan and Pay price':row.scanPayPrice||'', 'Scan and Pay boxes':row.scanPayBoxes||'','Source portions per box':row.scanPayPortionsPerBox||'',
    'Lightning LTO':row.lightning?'Limited':'No','Lightning launch':row.lightning?`${row.launchHour||11}:00`:'','Lightning replacement':projection.rows.find(r=>r.key===row.replacementKey)?.name||'','Lightning pan limit':row.ltoPanLimit||'',
    'Replenishment plan':row.replenishmentNote||'', 'TACT scenario tags':JSON.stringify(row.tactTags||{}),'TACT scenario weights':JSON.stringify(row.tactWeights||{}),
    'Quantity mode':row.quantityMode||'', 'Expected portions':row.expectedPortions??'', 'Expected cups':row.expectedCups??'',
    'Reference low lb':row.referenceRange?.low??'', 'Reference high lb':row.referenceRange?.high??'', 'Reference basis':row.referenceRange?.basis||'',
    'Estimated source servings':row.servings??'Unavailable',
    'Estimate basis':row.estimate?.basis||row.estimate?.reason||'',
    'Source file SHA256':row.estimate?.sourceSha256||'',
    'LOCK ITEM FROM SUGGESTIONS':row.locked?'Yes':'No',
    'Tags':row.food?Object.values((({placements,role,cuisines,flavors,textures,seasons})=>({placements,role,cuisines,flavors,textures,seasons}))(profileFor(row.food))).flat().join('; '):'',
    'Profile status':row.food?profileFor(row.food).reviewStatus:'Needs review',
    'Placement basis':row.food?profileFor(row.food).planningBasis:'Source unavailable',
    'Placement conflicts':row.food?profileFor(row.food).conflicts.join('; '):'',
    ...(row.food?tactColumns(profileFor(row.food).tact):{}),
    'Source serving size':row.food?.portion||'',
    'Pan assumptions':'4-inch: full 14.2 qt; half 6.7 qt; bullet occupies a lengthwise half bay with 3.35 qt estimated volume; 80% usable fill',
    'Premium placement advice':row.food&&profileFor(row.food).premium?'Consider end of guest path after foundations/sides; suitable holding required':''

  }));
  const items = XLSX.utils.json_to_sheet(rows);
  items['!cols'] = [{wch:48},{wch:25},{wch:55},{wch:22},{wch:22},{wch:18},{wch:22},{wch:60},{wch:65},{wch:20},{wch:40},{wch:45}];
  items['!autofilter'] = {ref:items['!ref'] || 'A1:L1'};
  XLSX.utils.book_append_sheet(workbook, items, 'Station selections');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
    {Metric:'Exported at',Value:new Date().toISOString()},
    {Metric:'Data status',Value:trusted?'Shared source evidence':'Reference only; costs incomplete'},
    {Metric:'Price per lb',Value:rate ?? 'Invalid price'},
    {Metric:'Sell-through percent',Value:sellThrough},
    {Metric:'Finished pounds',Value:projection.pounds ?? 'Incomplete'},
    {Metric:'Planned food cost',Value:projection.cost ?? 'Incomplete'},
    {Metric:'Projected sales',Value:projection.sales ?? 'Incomplete'},
    {Metric:'Projected FC fraction',Value:projection.foodCost ?? 'Incomplete'},
    {Metric:'Remaining for labor & other costs',Value:projection.contribution ?? 'Incomplete'},
    {Metric:'Limits',Value:'Session scenario; cost includes unsold food. Remaining amount is projected sales minus all planned food cost, before labor, overhead and tax. Service review remains required.'}
  ]), 'Projection');
  workbook.Sheets.Projection['!cols']=[{wch:28},{wch:110}];
  return workbook;
}

export function downloadStationWorkbook(projection, options) {
  XLSX.writeFile(buildStationWorkbook(projection, options), 'wp-station-selections.xlsx');
}
