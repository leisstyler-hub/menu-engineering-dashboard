import {writeFile} from 'node:fs/promises';
import {collectShippingReport} from './lib/shippingReportCollector.mjs';
const report=await collectShippingReport();
const target=process.argv[2];if(!target)throw Error('Specify output path');
await writeFile(target,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({publishedAt:report.publishedAt,rows:report.rows.length,skipped:report.skipped,contentHash:report.contentHash}));
