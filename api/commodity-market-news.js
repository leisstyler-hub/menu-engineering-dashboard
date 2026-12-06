import {createAmsCatalogReader} from './_lib/amsMarketNews.js';
const read=createAmsCatalogReader();

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
  if(new URL(req.url||'/','https://local.invalid').search)return res.status(400).json({ok:false});
  // Account entitlement must explicitly permit this application before enabling access.
  const key=process.env.USDA_AMS_APPLICATION_ACCESS_APPROVED==='true'?process.env.USDA_AMS_API_KEY:null;
  const data=await read(key);
  return res.status(200).json({ok:true,data});
}
