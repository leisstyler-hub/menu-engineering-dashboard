import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compactWpRow} from '../src/features/menu-engineering/wpLibraryProjection.js';
test('compact W&P projection preserves all planning fields and drops raw workbook payload',()=>{
 const row={mrn:'001.20',menu:'AMZ: Pho',portion:'1 cup',portionOz:4,trueCost:0,description:'Food',culinaryProfile:{tact:{}},ingredients:['water'],dietTags:'Vegan',menuWorksRaw:{large:'private raw payload'},nutrition:{calories:5}};
 const p=compactWpRow(row);for(const k of ['mrn','menu','portion','portionOz','trueCost','description','culinaryProfile','ingredients','dietTags'])assert.deepEqual(p[k],row[k]);assert.equal(p.menuWorksRaw,undefined);assert.equal(p.nutrition,undefined);
});
