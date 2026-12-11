import test from 'node:test';
import assert from 'node:assert/strict';
import { ssmtTicketForPhase } from '../../src/features/ssmt/ssmtTicketForms.js';

for (const [year,month,day,expected] of [
  [2026,12,11,'2026-12-25'],
  [2026,12,25,'2027-01-08'],
  [2028,2,20,'2028-03-05'],
  [2026,3,1,'2026-03-15'],
]) test(`Experience requested completion is 14 calendar days after ${year}-${month}-${day}`,()=>{
 const now=new Date(year,month-1,day,23,45);
 const original=now.getTime();
 const menu={id:'fixture',name:'Fixture',activeStart:'2026-11-04'};
 const ticket=ssmtTicketForPhase(menu,'Experience review',now);
 assert.equal(new URL(ticket.href).searchParams.get('Requested Project Completion Date'),expected);
 assert.equal(now.getTime(),original);
 assert.equal(menu.activeStart,'2026-11-04');
 const it=new URL(ssmtTicketForPhase(menu,'IT programming',now).href);
 assert.equal(it.searchParams.get('Menu Change Launch Date'),'2026-11-04');
 assert.equal(it.searchParams.has('Requested Project Completion Date'),false);
});
