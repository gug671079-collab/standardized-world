// Run with node verify-game.cjs. Baselines come from 尺寸拼搭.html in outputs.zip.
'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

const originalScripts = {
  'scoring.js':   'c9f76433c7000b20254c37fdfe813c1a75c9a64ed3bd00365b6a4e06f9d7cbaf',
  'collision.js': '45002e572ecfacf38a11c0e1b44a99522e4393887f8073de42a49ad67ff16712',
  'placement.js': '6d946ac3dfbc06a538ef0f5c7c2e165bc27f96f8cb4e652b50f975e045cbdb33',
};
for (const [file, digest] of Object.entries(originalScripts)) {
  const source = readFileSync(join(__dirname, file), 'utf8').replace(/\r\n?/g, '\n').trim();
  assert.equal(sha256(source), digest, file + ' differs from the original game');
}

globalThis.window = {};
require('./data.js');
require('./scoring.js');
require('./packing.js');
const { items, levels } = window.ScaleGameData;
const fields = ['id', 'name', 'w', 'h', 'shape', 'artScaleX', 'artScaleY', 'view', 'source'];
const records = Object.values(items).map(item =>
  Object.fromEntries(fields.map(key => [key, item[key]]))
);
assert.equal(records.length, 52);
assert.equal(levels.length, 7);
assert.equal(sha256(JSON.stringify(records)),
  '54e8f989d4e13dc90f377ad3d72478065b0f29100c1c94ce439aa3070beeff69', 'Item data or order changed');
assert.equal(sha256(JSON.stringify(levels)),
  '3a5b384727b5641a957a10073699be3ef8422b164d6d37800937c269c970fdd2', 'Level definitions or order changed');

function piece(id, x = 0, y = 0, angle = 0) {
  return { ...items[id], x, y, angle };
}
const { evaluate } = window.PuzzleScoring;
assert.equal(evaluate(items.a4, [piece('a5'), piece('a5', 0, 148)]).percent, 99.7);
assert.equal(evaluate(items.a3, [piece('a4', -105), piece('a4', 105)]).percent, 100);
const diagonal = 105 / Math.sqrt(2);
assert.equal(evaluate(items.a3, [
  piece('a4', -diagonal, -diagonal, 45), piece('a4', diagonal, diagonal, 45)
]).percent, 64.8);
assert.equal(evaluate(items.sign, [
  piece('a3', -90, -151.5), piece('a3', 90, 151.5)
]).percent, 92.3);
assert.equal(evaluate(items.a4, []).percent, 0);

const { grid } = window.ExhibitPacking;
const paper = { shape: 'rectangle', w: 297, h: 210 };
// Width and length of the example 40 ft container floor, in mm.
assert.equal(grid(paper, 2352, 12032).count, 399);
assert.equal(grid(paper, 2352, 12032, true).count, 440);
assert.equal(grid(paper, 0, 12032).count, 0);
assert.equal(grid(paper, 2352, 0).count, 0);
assert.equal(grid(paper, 296, 210).count, 0);
assert.equal(grid({ ...paper, w: 0 }, 2352, 12032).count, 0);
assert.equal(grid({ ...paper, h: 0 }, 2352, 12032, true).count, 0);
console.log('通过：52 件物件、7 关配置、3 份原版脚本、评分样例及 A4 排布。');
