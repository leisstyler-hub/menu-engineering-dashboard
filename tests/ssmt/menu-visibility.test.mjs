import test from 'node:test';
import assert from 'node:assert/strict';
import { modifierSourceMenus } from '../../src/features/ssmt/ssmtMenuVisibility.js';

test('modifier sources omit manual and expired hibernation, retain explicitly restored promotions', () => {
  const menus = [
    {id:'active',type:'Core'},
    {id:'hidden',type:'Core',hidden:true},
    {id:'phase-hidden',type:'Core',phase:'Hibernated'},
    {id:'expired',type:'Promotion',activeEnd:'2026-01-01'},
    {id:'restored',type:'Promotion',activeEnd:'2026-01-01',restoredActiveEnd:'2026-01-01'},
    {id:'upcoming',type:'Promotion',activeEnd:'2027-01-01'},
  ];
  const before = structuredClone(menus);
  assert.deepEqual(modifierSourceMenus(menus,new Date('2026-12-10T12:00:00')).map(m=>m.id),['active','restored','upcoming']);
  assert.deepEqual(menus,before);
});
