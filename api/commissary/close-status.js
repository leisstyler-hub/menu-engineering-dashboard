import { service } from "../../lib/ssmtServer.js";
import { DIGEST_RECORD_PREFIX } from "../../lib/commissaryDigestIdentity.js";
import { cutoffWindow } from "../../lib/commissaryCutoffSchedule.js";

export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="GET")return res.status(405).json({ok:false});
  const week=String(req.query?.weekStart||"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(Date.parse(week+"T00:00:00Z"))||!cutoffWindow(week,new Date())){
    return res.status(200).json({ok:true,closing:false});
  }
  try {
    const qs=new URLSearchParams({record_id:"eq."+DIGEST_RECORD_PREFIX+week,select:"record_payload",limit:"1"});
    const [row]=await service("app_records?"+qs);
    return res.status(200).json({ok:true,closing:true,finalized:Boolean(row?.record_payload?.finalizedAt)});
  } catch { return res.status(503).json({ok:false}); }
}
