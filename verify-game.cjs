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
window.planck = require('./vendor/planck.min.js');
require('./collision.js');
require('./placement.js');
require('./fit.js');
require('./physics.js');
const { items, levels } = window.ScaleGameData;
const fields = ['id', 'name', 'w', 'h', 'shape', 'artScaleX', 'artScaleY', 'view', 'source'];
const records = Object.values(items).map(item =>
  Object.fromEntries(fields.map(key => [key, item[key]]))
);
assert.equal(records.length, 52);
assert.equal(levels.length, 7);
assert.equal(sha256(JSON.stringify(records)),
  '54e8f989d4e13dc90f377ad3d72478065b0f29100c1c94ce439aa3070beeff69', 'Item data or order changed');
// Verify both the original trays and the only additions allowed for gravity.
const baseLevels = structuredClone(levels);
assert.deepEqual(baseLevels[2].options.splice(1,3), ['a5','a6','can']);
assert.deepEqual(baseLevels[5].options.splice(1,2), ['half','sign']);
assert.equal(sha256(JSON.stringify(baseLevels)),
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
const {BoxFit, GravityBox} = window;
function settle(target, pieces, impact) {
  const sim = GravityBox.create(target, pieces, impact);
  let n=0;
  while (sim.step()) assert(++n<720, target.name + '未停稳');
  for(const p of pieces) {
    assert(BoxFit.valid(target,p,pieces), target.name + '停稳后越界或重叠');
  }
}
function drop(t, fixed, id) {
  const p = {id, uid:fixed.length, angle:0, x:0, y:0};
  const pose = BoxFit.find(t,p,fixed);
  assert(pose, t.name + '应容纳' + items[id].name);
  fixed.push(Object.assign(p,pose));
  settle(t,fixed);
}
const pair = [];
drop(items.a4,pair,'a5');
drop(items.a4,pair,'a5');
assert(Math.abs(pair[1].y - 74 + 148.5 - 1) < 0.01);
pair.shift();
settle(items.a4,pair);
assert(Math.abs(pair[0].y - 74.5)<0.01, '抽走支撑物后应下落 148 mm');
for (const [i,id] of ['a5','a4','a5','half','washer','sign','juterug'].entries()) {
  const {target,required,options}=levels[i], t=items[target], prev=items[required];
  assert(options.includes(id));
  const fixed = !prev ? [] : [{id:required,uid:0,angle:0,
    x: t.shape==='circle'?0:(prev.w-t.w)/2,
    y: t.shape==='circle'?65.7:(t.h-prev.h)/2}];
  drop(t,fixed,id);
  if (target==='a3') {
    assert.equal(evaluate(t,fixed.map(p=>piece(p.id,p.x,p.y,p.angle))).percent,100);
    assert.equal(BoxFit.find(t,{id:'a4'},fixed),null);
  }
}
assert.equal(BoxFit.find(items.a3,{id:'pizza'},[]),null);
assert.equal(BoxFit.find(items.sign,{id:'crate'},[]),null);
assert(!BoxFit.valid(items.sign,{id:'can',x:250,y:250},[]));
const coin={id:'coin',angle:0,x:50,y:-100,vx:410};
let bounced=false, side=false, floor=false, steps=0;
const flight=GravityBox.create(items.a4,[coin],(x,y)=>{
  if(x>104)side=true;
  if(y>148)floor=true;
});
while(flight.step()){
  assert(++steps<720, '硬币未停稳');
  if(floor && coin.vy<0)bounced=true;
}
assert(side && bounced && Math.abs(coin.angle)>1);
assert(BoxFit.valid(items.a4,coin,[]));
const rim=[{id:'a3',uid:0,x:0,y:65.7,angle:0},{id:'can',uid:1,x:180,y:-164,angle:0,vx:520}];
let arcHit=false;
settle(items.sign,rim,(x,y)=>{if(x>235 && y<0)arcHit=true;});
assert(arcHit, '可乐罐应撞上右上方圆弧');
console.log('通过 52 件物件、7 关配置、原版脚本与评分、尺度排布、投放、碰撞、抽底、停稳和满框拒收。');
