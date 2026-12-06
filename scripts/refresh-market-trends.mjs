import {writeFile,rename} from 'node:fs/promises';
import {buildMarketSnapshot} from './lib/marketSnapshotBuilder.mjs';
const flag=process.argv.indexOf('--ers-release');
const snapshot=await buildMarketSnapshot({ersRelease:flag>=0?process.argv[flag+1]:null});
const target=new URL('../api/data/marketTrends.json',import.meta.url);
const temporary=new URL('../api/data/marketTrends.pending.json',import.meta.url);
// Replace only after all sources and numeric contracts pass; never publish a partial refresh.
await writeFile(temporary,JSON.stringify(snapshot,null,2)+'\n');
await rename(temporary,target);
console.log(JSON.stringify({retrievedAt:snapshot.retrievedAt,series:snapshot.series.length,outlook:snapshot.outlook.length}));
