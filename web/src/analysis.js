import Sky from '../../engine.js';
import { duration } from './api';
const { FPS, skills } = Sky;
export function reconstruct(record) {
  const { cfg, inputs, positions: corrections } = record;
  const g = Sky.create(cfg),
    frames = [g.frame()];
  while (!g.state.done) {
    const frame = g.tick(inputs[g.state.t]);
    const positions = corrections?.[frame.t];
    if (positions) {
      positions.forEach(([x, y], i) => {
        g.state.planes[i].x = frame.planes[i].x = x;
        g.state.planes[i].y = frame.planes[i].y = y;
      });
    }
    frames.push(frame);
  }
  if (g.state.t !== record.length || record.winner !== g.state.winner)
    throw Error('记录与当前规则不匹配');
  const { events, winner, t } = g.state;
  const name = (i) => cfg.team[i]?.name;
  const actions = events.map((e) => {
    const a = name(e.who),
      b = name(e.target);
    const text = {
      start: g.state.level
        ? '进入空间站 · ' + { open: '疏朗', balanced: '均衡', dense: '复杂' }[g.state.level]
        : '进入空域',
      shrink: '第 ' + e.what + ' 次缩圈，圈外减速 50%，每秒损失 2 点耐久',
      closed: '安全区已完全闭合，全场持续减速并扣血',
      loot: a + ' 拾取' + skills[e.what],
      panel: a + ' 击破舱壁',
      rock: a + ' 击碎小陨石',
      use: a + ' 使用' + skills[e.what],
      guard: a + ' 护盾抵消撞机',
      bank: a + ' 尝试反弹射击',
      laserBank: a + ' 激光反射 ' + e.what + ' 次，命中 ' + b,
      bankHit: a + ' 反弹命中 ' + b,
      kill:
        e.who < 0
          ? b + ' 因' + e.what + '出局'
          : e.who === e.target
            ? b + ' 反弹自伤出局'
            : a + ' ' + e.what + '击落 ' + b,
      fault: a + ' 策略异常出局',
      end:
        winner < 0
          ? frames.at(-1).planes.some((p) => p.hp)
            ? '时间耗尽，平局'
            : '全员出局，平局'
          : name(winner) + ' 获胜',
    }[e.type];
    return { ...e, text };
  });
  // Historical matches can contain a 0.4s stun. Attribute it to the actual contact.
  if (cfg.ruleset < 8) {
    for (const frame of frames) {
      for (const fx of frame.fx || []) {
        if (fx.type !== 'bump') continue;
        actions.push({
          t: frame.t,
          type: 'impact',
          who: fx.owner,
          text: name(fx.owner) + ' 撞到' + fx.cause + '，失控 0.4 秒',
        });
      }
    }
    actions.sort((a, b) => a.t - b.t);
  }
  return { cfg, frames, events: actions, winner, length: t };
}
export function report(game, i) {
  const { frames, cfg, winner, length, events } = game,
    p = frames.at(-1).planes[i];
  let exposed = 0,
    wall = 0,
    longestWall = 0,
    wallEnd = 0;
  let full = 0,
    empty = 0,
    lock = 0,
    initial = 0,
    closest = Infinity,
    closeTick = 0,
    nearName = '',
    first = 0,
    finalTwo = 0;
  const life = p.death || length;
  for (let step = 1; step <= life; step++) {
    const frame = frames[step],
      q = frame.planes[i];
    if (Sky.outside(q, frame.zone)) exposed++;
    const onEdge = q.x === 24 || q.x === Sky.W - 24 || q.y === 24 || q.y === Sky.H - 24;
    wall =
      (cfg.ruleset >= 11 ? q.blocked : cfg.ruleset >= 9 && onEdge) &&
      Sky.dist(q, frames[step - 1].planes[i]) < 0.01
        ? wall + 1
        : 0;
    if (wall > longestWall) {
      longestWall = wall;
      wallEnd = step;
    }
    if (!first && q.shots > 0) first = step;
    if (q.lock) lock++;
    if (q.slots === 3) full++;
    if (!q.slots) empty++;
    const rivals = frame.planes.filter((v) => v.hp && v.id !== i);
    if (q.hp && rivals.length === 1 && !finalTwo) finalTwo = step;
    for (const r of rivals) {
      const gap = Sky.dist(q, r);
      if (gap < closest) {
        closest = gap;
        closeTick = step;
        nearName = cfg.team[r.id].name;
      }
    }
    if (q.flash && !initial) initial = step;
  }
  const moments = events.filter(
    (e) => e.who === i || e.target === i || ['end', 'shrink', 'closed'].includes(e.type),
  );
  const add = (t, text) => {
    if (t) moments.push({ t, text });
  };
  if (longestWall >= 2 * FPS) add(wallEnd - longestWall + 1, '持续顶墙 ' + duration(longestWall));
  add(first, '首次开火');
  add(initial, '首次受伤');
  add(finalTwo, '进入最后两强');
  add(closeTick, '与 ' + nearName + ' 最近相距 ' + Math.round(closest));
  moments.sort((a, b) => a.t - b.t);
  const metrics = [
    ['本局结果', winner < 0 ? '平局' : winner === i ? '获胜' : '失利'],
    ['存活时间', duration(life)],
    ['普通弹', p.hits + ' / ' + p.shots],
    ['击落', p.kills],
    ['满仓时间', duration(full)],
    ['本局时长', duration(length)],
  ];
  const overview =
    cfg.team[i].name +
    ' 飞行 ' +
    Math.round(p.path) +
    ' 单位，拾取 ' +
    p.items +
    ' 件道具，空仓 ' +
    duration(empty) +
    (cfg.ruleset >= 10 ? '，圈外停留 ' + duration(exposed) : '') +
    (longestWall >= 2 * FPS ? '，最长连续顶墙 ' + duration(longestWall) : '') +
    (cfg.ruleset < 8 ? '，失控 ' + duration(lock) : '') +
    '。标记反弹 ' +
    p.bankShots +
    ' 次，命中 ' +
    p.bankHits +
    ' 次。';
  const reason = events.find((e) => e.target === i && e.type === 'kill')?.what;
  const tip =
    longestWall >= 2 * FPS
      ? cfg.ruleset >= 11
        ? '连续顶墙时尝试沿墙移动，先找到通行缺口再向目标推进。'
        : '连续顶墙时仍在向外推进。预测位置要按机身边界裁剪，并让脱困转向优先于追击。'
      : reason === '圈外损伤'
        ? '按圈外半速估算回撤时间，在下一次缩圈前预留转向和避障距离。'
        : reason === '撞机'
          ? '检查交会前 0.5 秒的相对航向，提前向侧后方脱离，并在接触前使用护盾。'
          : lock > life * 0.1
            ? cfg.ruleset >= 11
              ? '检查受阻方向，提前横移绕过舱壁或击破薄弱段。'
              : '对比边界和陨石附近的航向，尝试提早一个转弯半径避让。'
            : p.shots && p.hits / p.shots < 0.3
              ? '普通弹命中率低于 30%。用目标速度预瞄，分散三发子弹的射击时间。'
              : full > life * 0.5
                ? '超过一半时间弹仓满载。试着扩大有效射击距离，观察是否提高有效命中次数。'
                : '对比最近交会前后的转向和剩余弹药，验证保留最后一发能否改善近距离交火。';
  const text = [
    'SKYRACE · ' + (cfg.round ? '第 ' + cfg.round + ' 局' : '策略试赛'),
    ...metrics.map(([k, v]) => k + ' ' + v),
    overview,
    tip,
    ...moments.map((m) => duration(m.t) + ' ' + m.text),
  ].join('\n');
  return { metrics, overview, tip, moments, text };
}
