const W = 1200, H = 760, DT = 0.025, BV = 420, STEPS = 12;
const clamp = (v, l, h) => v < l ? l : v > h ? h : v;
const norm = a => Math.atan2(Math.sin(a), Math.cos(a));
const d2 = (x1, y1, x2, y2) => (x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2);
let prevPos = new Map();
const MAX_B = 24;
const bTrajX = new Float64Array(MAX_B * STEPS);
const bTrajY = new Float64Array(MAX_B * STEPS);
const MAX_E = 16;
const eTrajX = new Float64Array(MAX_E * STEPS);
const eTrajY = new Float64Array(MAX_E * STEPS);
const evX = new Float64Array(MAX_E);
const evY = new Float64Array(MAX_E);
function segClear(x1, y1, x2, y2, rocks, pad) {
const dx = x2 - x1, dy = y2 - y1;
const l2 = dx * dx + dy * dy;
if (l2 < 1e-6) return true;
for (let i = 0; i < rocks.length; i++) {
const r = rocks[i];
const t = clamp(((r.x - x1) * dx + (r.y - y1) * dy) / l2, 0, 1);
const px = x1 + t * dx - r.x, py = y1 + t * dy - r.y;
const rr = r.r + pad;
if (px * px + py * py < rr * rr) return false;
}
return true;
}
function leadPoint(sx, sy, tx, ty, tvx, tvy) {
const rx = tx - sx, ry = ty - sy;
const a = tvx * tvx + tvy * tvy - BV * BV;
const b = 2 * (rx * tvx + ry * tvy);
const c = rx * rx + ry * ry;
let t = -1;
if (a > 1e-4 || a < -1e-4) {
const disc = b * b - 4 * a * c;
if (disc >= 0) {
const sd = Math.sqrt(disc);
const t1 = (-b - sd) / (2 * a);
const t2 = (-b + sd) / (2 * a);
if (t1 > 0 && t2 > 0) t = t1 < t2 ? t1 : t2;
else if (t1 > 0) t = t1;
else if (t2 > 0) t = t2;
}
} else if (b > 1e-4 || b < -1e-4) {
t = -c / b;
}
if (t < 0 || t > 1.6) t = clamp(Math.sqrt(c) / BV, 0, 1.2);
return { x: clamp(tx + tvx * t, 24, W - 24), y: clamp(ty + tvy * t, 24, H - 24) };
}
function decide(s) {
const n = s.t + 1;
const p = s.me;
const enemies = s.enemies;
const rocks = s.rocks;
const balls = s.balls;
const drops = s.drops;
const rl = rocks.length;
const el = enemies.length < MAX_E ? enemies.length : MAX_E;
if (s.t === 0) prevPos.clear();
for (let i = 0; i < el; i++) {
const e = enemies[i];
const o = prevPos.get(e.id);
if (o) {
const vx = (e.x - o.x) / DT, vy = (e.y - o.y) / DT;
if (vx * vx + vy * vy <= 57600) {
evX[i] = vx; evY[i] = vy;
} else {
evX[i] = Math.cos(e.a) * 112; evY[i] = Math.sin(e.a) * 112;
}
} else {
evX[i] = Math.cos(e.a) * 112; evY[i] = Math.sin(e.a) * 112;
}
let ex = e.x, ey = e.y;
const dx = evX[i] * DT, dy = evY[i] * DT;
const base = i * STEPS;
for (let k = 0; k < STEPS; k++) {
ex = clamp(ex + dx, 24, W - 24);
ey = clamp(ey + dy, 24, H - 24);
eTrajX[base + k] = ex;
eTrajY[base + k] = ey;
}
}
for (let i = 0; i < s.planes.length; i++) {
const pl = s.planes[i];
prevPos.set(pl.id, { x: pl.x, y: pl.y });
}
const hasShield = Boolean(p.buffs && p.buffs.shield > n);
const hasBoost = Boolean(p.buffs && p.buffs.boost > n);
const canUse = Boolean(p.item) && (n - p.pickedAt >= 20) && p.recallAt === 0 && (p.item !== "rewind" || n >= 120);
const canFire = p.fireWait <= 1 && (p.slots > 0 || p.reload === 1);
let nb = 0;
let minBulletD2 = 1e9;
for (let i = 0; i < balls.length; i++) {
const b = balls[i];
if (b.end <= n) continue;
if (b.owner === p.id && b.bounce === 0) continue;
const rx = b.x - p.x, ry = b.y - p.y;
const dd = rx * rx + ry * ry;
if (dd < 36100 && rx * b.vx + ry * b.vy < 0 && dd < minBulletD2) minBulletD2 = dd;
if (dd < 90000 && nb < MAX_B) {
let bx = b.x, by = b.y, bvx = b.vx, bvy = b.vy;
const base = nb * STEPS;
for (let k = 0; k < STEPS; k++) {
if (b.end <= n + k + 1) {
bTrajX[base + k] = -9999; bTrajY[base + k] = -9999;
continue;
}
bx += bvx * DT; by += bvy * DT;
if (bx < 4) { bx = 4; bvx = -bvx; }
else if (bx > W - 4) { bx = W - 4; bvx = -bvx; }
if (by < 4) { by = 4; bvy = -bvy; }
else if (by > H - 4) { by = H - 4; bvy = -bvy; }
for (let j = 0; j < rl; j++) {
const r = rocks[j];
const dx = bx - r.x, dy = by - r.y;
const rr = r.r + 4;
const distSq = dx * dx + dy * dy;
if (distSq < rr * rr && distSq > 1e-6) {
const d = Math.sqrt(distSq);
const ux = dx / d, uy = dy / d;
const dot = bvx * ux + bvy * uy;
if (dot < 0) {
bvx -= 2 * dot * ux; bvy -= 2 * dot * uy;
bx = r.x + ux * rr; by = r.y + uy * rr;
break;
}
}
}
bTrajX[base + k] = bx;
bTrajY[base + k] = by;
}
nb++;
}
}
let enemyAimDanger = false;
for (let i = 0; i < el; i++) {
const e = enemies[i];
if (e.fireWait <= 2 && (e.slots > 0 || e.reload <= 2)) {
if (d2(p.x, p.y, e.x, e.y) < 67600 && segClear(e.x, e.y, p.x, p.y, rocks, 4)) {
if (Math.abs(norm(Math.atan2(p.y - e.y, p.x - e.x) - e.a)) < 0.22) {
enemyAimDanger = true; break;
}
}
}
}
let use = false;
if (canUse) {
const it = p.item;
if (it === "shield") {
if (!hasShield && (minBulletD2 < 5184 || enemyAimDanger)) use = true;
else if (!hasShield) {
for (let i = 0; i < el; i++) {
if (d2(enemies[i].x, enemies[i].y, p.x, p.y) < 3136) { use = true; break; }
}
}
} else if (it === "boost") {
if (!hasBoost && (minBulletD2 < 11025 || enemyAimDanger || el > 0)) use = true;
} else if (it === "rewind") {
if (p.hp <= 45 && s.back && (minBulletD2 < 9025 || enemyAimDanger)) use = true;
} else if (it === "laser") {
const dx = Math.cos(p.a), dy = Math.sin(p.a);
for (let i = 0; i < el; i++) {
const e = enemies[i];
if (e.buffs && e.buffs.shield > n) continue;
const rx = e.x - p.x, ry = e.y - p.y;
const proj = rx * dx + ry * dy;
if (proj > 20 && proj < 1100 && Math.abs(rx * dy - ry * dx) < 20 && segClear(p.x, p.y, e.x, e.y, rocks, 2)) {
use = true; break;
}
}
} else if (it === "spread") {
for (let i = 0; i < el; i++) {
const e = enemies[i];
if (e.buffs && e.buffs.shield > n) continue;
if (d2(e.x, e.y, p.x, p.y) < 48400 && segClear(p.x, p.y, e.x, e.y, rocks, 4)) {
if (Math.abs(norm(Math.atan2(e.y - p.y, e.x - p.x) - p.a)) < 0.36) { use = true; break; }
}
}
}
}
const effShield = hasShield || (use && p.item === "shield");
const effBoost = use ? (p.item === "boost") : hasBoost;
const baseSpd = effBoost ? 168 : 112;
let targetIdx = -1, bestScore = 1e9;
for (let i = 0; i < el; i++) {
const e = enemies[i];
const d = Math.sqrt(d2(e.x, e.y, p.x, p.y));
const lp = leadPoint(p.x, p.y, e.x, e.y, evX[i], evY[i]);
const err = Math.abs(norm(Math.atan2(lp.y - p.y, lp.x - p.x) - p.a));
const clear = segClear(p.x, p.y, e.x, e.y, rocks, 4);
const sh = (e.buffs && e.buffs.shield > n) ? 280 : 0;
const sc = d + err * 125 + (clear ? 0 : 170) + e.hp * 1.45 + sh;
if (sc < bestScore) { bestScore = sc; targetIdx = i; }
}
let task = "巡航";
let aimX = W * 0.5, aimY = H * 0.5;
let target = targetIdx >= 0 ? enemies[targetIdx] : null;
if (target) {
const lp = leadPoint(p.x, p.y, target.x, target.y, evX[targetIdx], evY[targetIdx]);
const td = Math.sqrt(d2(target.x, target.y, p.x, p.y));
aimX = lp.x; aimY = lp.y;
task = "追击";
if (drops.length > 0 && (!p.item || p.item === "spread") && minBulletD2 > 12100) {
let bd = 290, bdrop = null;
for (let i = 0; i < drops.length; i++) {
const dr = drops[i];
if (dr.end <= n + 20) continue;
const dd = Math.sqrt(d2(dr.x, dr.y, p.x, p.y));
if (dd < bd && dd < td + 80) { bd = dd; bdrop = dr; }
}
if (bdrop) { aimX = bdrop.x; aimY = bdrop.y; task = "抢补给"; }
} else if (td < 135 && !effShield && !(target.buffs && target.buffs.shield > n)) {
const away = Math.atan2(p.y - target.y, p.x - target.x);
aimX = clamp(p.x + Math.cos(away) * 200, 50, W - 50);
aimY = clamp(p.y + Math.sin(away) * 200, 50, H - 50);
task = "拉开";
} else if (!segClear(p.x, p.y, target.x, target.y, rocks, 4)) {
task = "绕飞";
}
}
const turns = [-1, -0.5, 0, 0.5, 1, -1, 1, 0];
const brakes = [false, false, false, false, false, true, true, true];
const desiredAng = Math.atan2(aimY - p.y, aimX - p.x);
let bestTurn = 0, bestBrake = false, bestActScore = -1e9;
let bestFirstX = p.x, bestFirstY = p.y, bestFirstA = p.a;
for (let ai = 0; ai < 8; ai++) {
const tr = turns[ai], br = brakes[ai];
const v = baseSpd * (br ? 0.68 : 1);
let sx = p.x, sy = p.y, sa = p.a, sw = p.omega;
let firstX = sx, firstY = sy, firstA = sa;
let minBallD2 = 1e9, minCrashD2 = 1e9, minWallD = 999;
for (let k = 0; k < STEPS; k++) {
sw += clamp(tr * 5.2 - sw, -1.8, 1.8);
sa += sw * DT;
sx = clamp(sx + (Math.cos(sa) * v + p.kickX) * DT, 24, W - 24);
sy = clamp(sy + (Math.sin(sa) * v + p.kickY) * DT, 24, H - 24);
for (let j = 0; j < rl; j++) {
const r = rocks[j];
const dx = sx - r.x, dy = sy - r.y, m = r.r + 24;
const dd = dx * dx + dy * dy;
if (dd < m * m) {
if (dd > 1e-6) {
const d = Math.sqrt(dd);
sx = r.x + dx / d * m;
sy = r.y + dy / d * m;
} else {
sx = r.x + m;
}
}
}
if (k === 0) { firstX = sx; firstY = sy; firstA = sa; }
const wd = Math.min(sx - 24, W - 24 - sx, sy - 24, H - 24 - sy);
if (wd < minWallD) minWallD = wd;
if (!effShield) {
for (let bi = 0; bi < nb; bi++) {
const idx = bi * STEPS + k;
const bx = bTrajX[idx], by = bTrajY[idx];
if (bx < -1000) continue;
const dx = bx - sx, dy = by - sy;
const dd = dx * dx + dy * dy;
if (dd < minBallD2) minBallD2 = dd;
}
for (let ei = 0; ei < el; ei++) {
const idx = ei * STEPS + k;
const dx = eTrajX[idx] - sx, dy = eTrajY[idx] - sy;
const dd = dx * dx + dy * dy;
if (dd < minCrashD2) minCrashD2 = dd;
}
}
}
let score = 0;
if (minBallD2 < 2116) {
const bd = Math.sqrt(minBallD2);
score -= bd < 25 ? (28 - bd) * 52 : (46 - bd) * 9;
}
if (minCrashD2 < 2916) {
const cd = Math.sqrt(minCrashD2);
score -= cd < 29 ? (32 - cd) * 65 : (54 - cd) * 6;
}
if (minWallD < 20) score -= (20 - minWallD) * 5;
score -= Math.abs(norm(desiredAng - firstA)) * 38;
if (br) score -= 3.5;
if (score > bestActScore) {
bestActScore = score;
bestTurn = tr;
bestBrake = br;
bestFirstX = firstX;
bestFirstY = firstY;
bestFirstA = firstA;
}
}
if ((minBulletD2 < 9025 || enemyAimDanger) && !effShield) task = "闪避";
let fire = false, bank = null;
if (canFire && target && !(target.buffs && target.buffs.shield > n)) {
const mx = bestFirstX + Math.cos(bestFirstA) * 23;
const my = bestFirstY + Math.sin(bestFirstA) * 23;
const lp = leadPoint(mx, my, target.x, target.y, evX[targetIdx], evY[targetIdx]);
const aimErr = Math.abs(norm(Math.atan2(lp.y - my, lp.x - mx) - bestFirstA));
const clear = segClear(mx, my, lp.x, lp.y, rocks, 4);
const td2 = d2(target.x, target.y, mx, my);
if (clear && aimErr < (td2 < 25600 ? 0.14 : 0.085)) {
let selfRisk = false;
for (let i = 0; i < rl; i++) {
const r = rocks[i];
if (d2(r.x, r.y, mx, my) < 5625) {
const ang = shotReflectionAngle(r, { x: mx, y: my }, bestFirstA);
if (ang !== null && Math.abs(norm(ang - (bestFirstA + Math.PI))) < 0.34) {
selfRisk = true; break;
}
}
}
if (!selfRisk) fire = true;
} else if (!clear) {
for (let i = 0; i < rl; i++) {
const r = rocks[i];
if (r.hp !== null && r.hp <= 1) continue;
const ang = shotReflectionAngle(r, { x: mx, y: my }, bestFirstA);
if (ang !== null) {
const dirX = Math.cos(ang), dirY = Math.sin(ang);
const rx = target.x - r.x, ry = target.y - r.y;
const proj = rx * dirX + ry * dirY;
if (proj > 20 && proj < 620 && Math.abs(rx * dirY - ry * dirX) < 22) {
fire = true;
bank = { rock: r.id, target: target.id };
task = "反弹";
break;
}
}
}
}
}
const out = { turn: bestTurn, fire, brake: bestBrake, use, task };
if (bank) out.bank = bank;
return out;
}