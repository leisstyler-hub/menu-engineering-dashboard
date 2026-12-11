import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFlagResponseMailto, validateFlagAuthors} from '../../src/features/ssmt/ssmtFlags.js';
import {validateExperienceChange} from '../../src/features/ssmt/ssmtAudit.js';
const actor={user_id:'exp',display_name:'Experience One',email:'one@example.test'};
const before={menus:[{id:'m',phase:'Experience review',items:[{id:'i',mrn:'0001.10'}],flags:[]}],modifierGroups:[]};
const flag={id:'f',itemId:'i',itemName:'Dish',reason:'Description correction',note:'Fix this',createdAt:'2026-12-11',authorId:'exp',authorName:'Experience One',authorEmail:'one@example.test'};
test('Experience can save attributed flags without broader editing permissions',()=>{
 const after=structuredClone(before);Object.assign(after.menus[0],{flags:[flag],editSignal:true,status:'Edit / resubmission needed'});
 assert.equal(validateExperienceChange(before,after),'');assert.equal(validateFlagAuthors(before,after,actor),'');
 after.menus[0].items[0].mrn='changed';assert.match(validateExperienceChange(before,after),/Experience/);
});
test('new flag authors must match the authenticated member and existing authors cannot change',()=>{
 const after=structuredClone(before);after.menus[0].flags=[{...flag,authorEmail:'someone@example.test'}];
 assert.match(validateFlagAuthors(before,after,actor),/author/i);
 const saved=structuredClone(before);saved.menus[0].flags=[flag];after.menus[0].flags=[{...flag,authorId:'other'}];
 assert.match(validateFlagAuthors(saved,after,actor),/author/i);
 after.menus[0].flags=[{...flag,note:'Edited'}];assert.equal(validateFlagAuthors(saved,after,actor),'');
 assert.match(validateFlagAuthors(saved,after,{...actor,user_id:'different'}),/own flag/);
});
test('response draft addresses all authors once, CCs Tyler, preserves exact MRN and offers one answer per flag',()=>{
 const menu={name:'Menu',items:[{id:'i',mrn:'0001.10'}]};
 const href=buildFlagResponseMailto({menu,flags:[flag,{...flag,id:'f2',authorEmail:'two@example.test'},{...flag,id:'f3'}, {id:'old',itemName:'Legacy',note:'Unknown'}]});
 const url=new URL(href);assert.equal(url.pathname,'one@example.test,two@example.test');assert.equal(url.searchParams.get('cc'),'tyler.leiss@compass-usa.com');
 const body=url.searchParams.get('body');assert.match(body,/0001.10/);assert.match(body,/ANSWER TO FLAG 4/);assert.match(body,/Author unknown/);
});
