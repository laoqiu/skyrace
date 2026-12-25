"use strict";
function decide(s) {
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const norm = a => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const p = s.me;
const n = s.t + 1;
if (!p || s.enemies.length === 0) return { turn: 0 };
const vBase = (p.buffs && p.buffs.boost > n) ? 168 : 112;
let threatLevel = 0;
let threatDir = p.a;
for (let i = 0; i < s.balls.length; i++) {
const b = s.balls[i];
if (b.owner === p.id) continue;
const rx = b.x - p.x;
const ry = b.y - p.y;
const pvx = Math.cos(p.a) * vBase;
const pvy = Math.sin(p.a) * vBase;
const uvx = b.vx - pvx;
const uvy = b.vy - pvy;
const dot = rx * uvx + ry * uvy;
const uv2 = uvx * uvx + uvy * uvy + 1e-6;
const t = clamp(-dot / uv2, 0, 0.5);
const d = Math.hypot(rx + uvx * t, ry + uvy * t);
if (d < 35) {
threatLevel = Math.max(threatLevel, 40 - d);
threatDir = norm(Math.atan2(ry, rx) + Math.PI);
}
}
let obstacleDir = null;
for (let i = 0; i < s.rocks.length; i++) {
const r = s.rocks[i];
const d = dist(p.x, p.y, r.x, r.y);
if (d < r.r + 60) {
const angleToRock = Math.atan2(r.y - p.y, r.x - p.x);
const relAngle = norm(angleToRock - p.a);
if (Math.abs(relAngle) < 1.0) {
obstacleDir = norm(relAngle > 0 ? p.a - 1.5 : p.a + 1.5);
break;
}
}
}
let dropTarget = null;
if (!p.item || p.item === '') {
let minDropDist = 300;
for (let i = 0; i < s.drops.length; i++) {
const d = s.drops[i];
const distToDrop = dist(p.x, p.y, d.x, d.y);
if (distToDrop < minDropDist) {
minDropDist = distToDrop;
dropTarget = d;
}
}
}
let target = null;
let minDist = Infinity;
for (let i = 0; i < s.enemies.length; i++) {
const e = s.enemies[i];
const d = dist(p.x, p.y, e.x, e.y);
if (d < minDist) {
minDist = d;
target = e;
}
}
let targetAngle = p.a;
let task = "巡航";
if (threatLevel > 20) {
targetAngle = threatDir;
task = "闪避";
} else if (obstacleDir !== null) {
targetAngle = obstacleDir;
task = "避障";
} else if (dropTarget) {
targetAngle = Math.atan2(dropTarget.y - p.y, dropTarget.x - p.x);
task = "抢补给";
} else if (target) {
const tvx = Math.cos(target.a) * 112;
const tvy = Math.sin(target.a) * 112;
const t = minDist / 420;
targetAngle = Math.atan2(target.y + tvy * t - p.y, target.x + tvx * t - p.x);
task = "追击";
}
const diff = norm(targetAngle - p.a);
const turn = clamp(diff * 2.0 - p.omega * 0.15, -1, 1);
let fire = false;
if (target && p.fireWait <= 1 && (p.slots > 0 || p.reload === 1)) {
if (Math.abs(norm(targetAngle - p.a)) < 0.15) fire = true;
}
let use = false;
const noRecall = p.recallAt === 0;
const canUse = p.item && p.item !== '' && (n - p.pickedAt >= 20) && noRecall;
if (canUse) {
if (p.item === 'rewind' && n < 120) {
} else if (p.item === 'shield' && (threatLevel > 10 || (target && minDist < 150))) {
use = true;
} else if (p.item === 'laser' && target && Math.abs(norm(targetAngle - p.a)) < 0.1 && minDist < 800) {
use = true;
} else if (p.item === 'spread' && target && Math.abs(norm(targetAngle - p.a)) < 0.3 && minDist < 400) {
use = true;
} else if (p.item === 'boost' && (minDist > 400 || threatLevel > 15)) {
use = true;
} else if (p.item === 'rewind' && p.hp < 50 && threatLevel > 15) {
use = true;
}
}
let brake = false;
if (threatLevel > 25) brake = true;
return { turn: turn, fire: fire, brake: brake, use: use, task: task };
}
