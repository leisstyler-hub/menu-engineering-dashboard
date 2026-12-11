const AUTHOR_FIELDS = ['authorId', 'authorName', 'authorEmail'];
export const FLAG_RESPONSE_CC = 'tyler.leiss@compass-usa.com';
export const flagAuthorLabel = flag => flag.authorName || flag.authorEmail || 'Author unknown';
const validEmail = value => typeof value === 'string' && /^[^\s@,;?&#]+@[^\s@,;?&#]+\.[^\s@,;?&#]+$/.test(value);
export const flagAuthorEmails = flags => [...new Set(flags.map(flag => flag.authorEmail?.trim().toLowerCase()).filter(validEmail))];
export function buildFlagResponseMailto({menu = {}, flags = []} = {}) {
 const body = [`Menu: ${menu.name || 'Selected menu'}`, `Phase: ${menu.phase || ''}`, '', ...flags.flatMap((flag,index)=>[
  `Flag ${index+1} - ${flag.itemName || 'Selected row'}`,
  `MRN: ${menu.items?.find(item=>item.id===flag.itemId)?.mrn || 'Not recorded'}`,
  `Raised by: ${flagAuthorLabel(flag)}${flag.authorEmail ? ` <${flag.authorEmail}>` : ''}`,
  `Flagged at: ${flag.createdAt || 'Not recorded'}`, `Reason: ${flag.reason || ''}`, `Flag: ${flag.note || 'No note entered.'}`,
  `ANSWER TO FLAG ${index+1}:`, '[Type your answer here]', '',
 ])].join('\n');
 return `mailto:${flagAuthorEmails(flags).join(',')}?cc=${encodeURIComponent(FLAG_RESPONSE_CC)}&subject=${encodeURIComponent(`SSMT flag responses: ${menu.name || 'Selected menu'}`)}&body=${encodeURIComponent(body)}`;
}
// Attribution is checked on both server save paths; old clients may still create unattributed flags.
export function validateFlagAuthors(before, after, actor) {
 for (const menu of after.menus || []) {
  const prior = before.menus?.find(entry=>entry.id===menu.id);
  for (const flag of menu.flags || []) {
   const old = prior?.flags?.find(entry=>entry.id===flag.id);
   if (old) {
    if (AUTHOR_FIELDS.some(key=>(flag[key] ?? '') !== (old[key] ?? ''))) return 'Existing flag author cannot be changed.';
    if (old.authorId && old.authorId !== actor.user_id && ['reason','note'].some(key=>flag[key] !== old[key])) return "Add your own flag instead of replacing another author's note.";
   } else if (AUTHOR_FIELDS.some(key=>Object.hasOwn(flag,key))) {
    if (flag.authorId !== actor.user_id || flag.authorName !== (actor.display_name || actor.email || '') || flag.authorEmail !== (actor.email || '')) return 'New flag author must match your signed-in account.';
   }
  }
 }
 return '';
}
