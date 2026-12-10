import { failure } from './ssmtServer.js';

const screens = new Set(['menus','editor','pricing','assignments','home','members','history']);
const fields = new Set(['','Description','Item label','MRN','Fixy','Calories','SEA price','Category','Secondary category','Vegan or vegetarian','Scan and Pay UPC','Photo link','Modifier name','Modifier description','Modifier MRN','Modifier calories','Modifier price']);
export function presenceRecord(body, actor, now = new Date()) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.sessionId || '')) throw failure('Invalid presence session.');
  const location = body.location || {};
  if (!screens.has(location.screen)) throw failure('Invalid SSMT screen.');
  if (typeof location.menuId !== 'string' || !/^[a-z0-9_.:|-]{0,200}$/i.test(location.menuId)) throw failure('Invalid menu location.');
  if (!['viewing','editing','idle'].includes(body.activity)) throw failure('Invalid activity.');
  if (!fields.has(location.field || '')) throw failure('Invalid field location.');
  // Only structural location identifiers; no draft values, recipe text or emails.
  return {user_id:actor.user_id,session_id:body.sessionId,screen:location.screen,menu_id:location.menuId,field:location.field || '',
    activity:body.activity,updated_at:now.toISOString()};
}

export async function updatePresence(body, actor, service, now = new Date()) {
  if (process.env.SSMT_PRESENCE_ENABLED !== 'true') return {ok:true,enabled:false,peers:[]};
  const row = presenceRecord(body, actor, now);
  if (body.leaving) {
    await service(`ssmt_presence?user_id=eq.${actor.user_id}&session_id=eq.${encodeURIComponent(row.session_id)}`,{method:'DELETE'});
    return {ok:true,enabled:true,peers:[]};
  }
  await service('ssmt_presence?on_conflict=user_id,session_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify(row)});
  if (body.initialize === true) await service(`ssmt_presence?updated_at=lt.${encodeURIComponent(new Date(now.getTime()-86400000).toISOString())}`,{method:'DELETE'});
  const since = new Date(now.getTime()-60000).toISOString();
  const rows = await service(`ssmt_presence?updated_at=gte.${encodeURIComponent(since)}&select=user_id,session_id,screen,menu_id,field,activity,updated_at,ssmt_members!inner(display_name,active)&ssmt_members.active=eq.true&limit=200`);
  return {ok:true,enabled:true,peers:rows.map(peer=>({userId:peer.user_id,sessionId:peer.session_id,name:peer.ssmt_members.display_name,
    screen:peer.screen,menuId:peer.menu_id,field:peer.field,activity:peer.activity,updatedAt:peer.updated_at}))};
}
