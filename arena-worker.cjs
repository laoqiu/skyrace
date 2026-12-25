'use strict';
const { parentPort: port, workerData: job } = require('node:worker_threads');
const { getQuickJS } = require('quickjs-emscripten');
const Sky = require('./engine.js');
const labels = new Set([
  '追击',
  '闪避',
  '绕飞',
  '拉开',
  '抢补给',
  '碎石',
  '破墙',
  '悬停',
  '避障',
  '反弹',
  '巡航',
]);
const adapter = `
function __readMove(s,id){
 s.me=s.planes[id];s.enemies=s.planes.filter(p=>p.hp>0&&p.id!==id);s.back=s.back[id];
 let m;
 try{m=decide(s)}catch{return 'runtime'}
 if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.then==='function')return 'return';
 if(Object.keys(m).some(k=>!['turn','move','brake','fire','use','task','bank'].includes(k)))return 'field';
 if(!Number.isFinite(m.turn))return 'turn';
 for(const k of ['brake','fire','use'])if(k in m&&typeof m[k]!=='boolean')return k;
 if('task' in m&&!['追击','闪避','绕飞','拉开','抢补给','碎石','破墙','悬停','避障','反弹','巡航'].includes(m.task))return 'task';
 if('move' in m&&(!m.move||!Number.isFinite(m.move.x)||!Number.isFinite(m.move.y)))return 'move';
 if(m.bank!=null&&(!Number.isInteger(m.bank.wall??m.bank.rock)||!Number.isInteger(m.bank.target)))return 'bank';
 return JSON.stringify({turn:m.turn,brake:m.brake,fire:m.fire,use:m.use,task:m.task,
  move:m.move?{x:m.move.x,y:m.move.y}:undefined,
  bank:m.bank==null?null:{wall:m.bank.wall,rock:m.bank.rock,target:m.bank.target}});
}
`;
const problems = {
  entry: '缺少同步入口 function decide(s)，请只声明一个必填参数',
  runtime: 'decide(s) 内发生异常，请检查空目标、数组和变量',
  return: 'decide(s) 必须同步返回操作对象',
  turn: 'turn 必须是有限数字',
  field: '返回了未知字段，只允许 turn、move、fire、brake、use、task、bank',
  task: 'task 必须是规则中列出的战术名称',
  move: 'move 应包含有限数字 x 和 y',
  bank: 'bank 应包含整数 wall 与 target',
};
for (const k of ['fire', 'brake', 'use']) problems[k] = k + ' 必须是布尔值 true 或 false';
// Exclude time when the OS suspends this worker. Keep the instruction and match-wide limits.
function cpuMs() {
  // Windows accounts CPU time in ~15 ms ticks, too coarse for a 10 ms slice.
  if (process.platform === 'win32' || !process.threadCpuUsage) return performance.now();
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1000;
}
function pilot(Q, source) {
  const c = Q.newContext(),
    rt = c.runtime;
  rt.setMemoryLimit(8 * 1024 * 1024);
  rt.setMaxStackSize(256 * 1024);
  let deadline = 0,
    budget = 0;
  rt.setInterruptHandler(() => --budget <= 0 || cpuMs() > deadline);
  function evaluate(code, first = false) {
    deadline = cpuMs() + (first ? 60 : 10);
    budget = first ? 400 : 80;
    const res = c.evalCode(code, 'pilot.js', { type: 'global', strict: true });
    if (res.error) {
      res.error.dispose();
      throw Error(first ? '策略编译或初始化失败' : '策略异常或超时');
    }
    try {
      if (c.typeof(res.value) !== 'string') throw Error('输出格式错误');
      const value = c.getString(res.value);
      if (value.length > 512) throw Error('输出过长');
      if (Object.hasOwn(problems, value)) throw Error(problems[value]);
      return value;
    } finally {
      res.value.dispose();
    }
  }
  try {
    evaluate(
      'globalThis.Date=undefined;Math.random=undefined;\nconst shotReflectionAngle=(()=>{' +
        Sky.reflectionSource +
        '\nreturn shotReflectionAngle})();\n' +
        source +
        '\n' +
        adapter +
        '\n;typeof decide==="function"&&decide.length===1&&Object.prototype.toString.call(decide)==="[object Function]"?"ok":"entry";',
      true,
    );
  } catch (e) {
    c.dispose();
    throw e;
  }
  return {
    close: () => c.dispose(),
    move: (snapshot, id) => {
      const m = JSON.parse(evaluate('__readMove(' + snapshot + ',' + id + ')'));
      if (
        !Number.isFinite(m.turn) ||
        ['brake', 'fire', 'use'].some((k) => k in m && typeof m[k] !== 'boolean')
      )
        throw Error('操作格式错误');
      const cmd = {
        turn: Sky.clamp(m.turn, -1, 1),
        brake: !!m.brake,
        fire: !!m.fire,
        use: !!m.use,
        task: labels.has(m.task) ? m.task : '巡航',
      };
      if (m.move) {
        if (!Number.isFinite(m.move.x) || !Number.isFinite(m.move.y)) throw Error(problems.move);
        const scale = Math.max(1, Math.abs(m.move.x), Math.abs(m.move.y));
        cmd.move = { x: m.move.x / scale, y: m.move.y / scale };
      }
      if (m.bank && Number.isInteger(m.bank.wall) && Number.isInteger(m.bank.target))
        cmd.bank = { wall: m.bank.wall, target: m.bank.target };
      else if (m.bank && Number.isInteger(m.bank.rock) && Number.isInteger(m.bank.target))
        cmd.bank = { rock: m.bank.rock, target: m.bank.target };
      return cmd;
    },
  };
}
function observation(g, past) {
  const { t, planes, balls, rocks, drops } = g.state;
  const old = past[t + 1 + Sky.rules.rewindDelay - 3 * Sky.FPS];
  return JSON.stringify({
    t,
    zone: g.state.zone && Sky.zoneAt(t + 1),
    planes,
    balls,
    walls: g.state.walls?.map(({ id, x, y, width, height, type, hp }) => ({
      id,
      x,
      y,
      width,
      height,
      type,
      hp,
    })),
    rocks: rocks.map(({ id, x, y, r, hp, big, phase, travel }) => ({
      id,
      x,
      y,
      r,
      hp,
      big,
      vx: Math.cos(phase + t * 0.009) * travel * 0.36,
      vy: -Math.sin(phase + t * 0.009) * travel * 0.36 * 0.82,
    })),
    drops,
    back: planes.map((p, i) => {
      if (t + 1 < 120 || !old) return null;
      const { x, y, a, omega } = old[i];
      return { x, y, a, omega };
    }),
  });
}
async function run() {
  const Q = await getQuickJS(),
    agents = [];
  try {
    for (const code of job.sources) agents.push(pilot(Q, code));
    const test = job.type === 'test';
    const cfg = test
      ? {
          seed: 39,
          team: Sky.pilots.slice(0, 3),
          loot: true,
          map: 'station',
          rotation: 0,
          competition: true,
        }
      : job.cfg;
    const g = Sky.create(cfg),
      past = [g.frame().planes],
      inputs = [];
    if (!test && !job.fast) port.postMessage({ init: true, frame: g.frame(), events: g.state.events });
    let count = g.state.events.length;
    const begin = performance.now();
    let lastProgress = begin;
    while (!g.state.done) {
      const snapshot = observation(g, past);
      const commands = g.state.planes.map((p, i) => {
        if (!p.hp || p.lock) return null;
        if (test && i) return { turn: 0, task: '巡航' };
        try {
          return agents[i].move(snapshot, i);
        } catch (e) {
          if (test) throw e;
          return { fault: '策略异常或超时' };
        }
      });
      const frame = g.tick({ commands });
      past.push(frame.planes);
      if (test) {
        if (frame.t >= 48) break;
        // Cover evasive branches too. A silent opponent left these entirely untested.
        if (frame.t === 10) {
          const p = g.state.planes[0];
          g.state.balls.push({
            x: p.x + 130,
            y: p.y + 20,
            vx: -420,
            vy: 0,
            owner: 1,
            id: ++g.state.uid,
            bounce: 0,
            end: frame.t + 32,
            damage: 16,
          });
        }
        if (frame.t % 8 === 0) g.state.planes[0].item = Object.keys(Sky.skills)[frame.t / 8 - 1] || '';
        continue;
      }
      inputs.push({ commands });
      if (job.fast) {
        if (job.progress && frame.t % Sky.FPS === 0 && performance.now() - lastProgress >= 300) {
          lastProgress = performance.now();
          port.postMessage({ seconds: frame.t / Sky.FPS });
        }
        continue;
      }
      const wait = begin + frame.t * 25 - performance.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      port.postMessage({ frame, events: g.state.events.slice(count) });
      count = g.state.events.length;
    }
    port.postMessage(
      test
        ? { ok: true }
        : {
            end: true,
            inputs,
            winner: g.state.winner,
            length: g.state.t,
            stats: g.state.planes.map(({ id, kills, shots, hits, items, hp, death }) => ({
              id,
              kills,
              shots,
              hits,
              items,
              hp,
              death,
              cause: g.state.events.find((e) => e.type === 'kill' && e.target === id)?.what || '',
              uses: g.state.events.filter((e) => e.type === 'use' && e.who === id).length,
            })),
          },
    );
  } finally {
    for (const a of agents) a.close();
  }
}
run().catch((e) =>
  port.postMessage({
    error: [
      ...Object.values(problems),
      '策略编译或初始化失败',
      '策略异常或超时',
      '操作格式错误',
    ].includes(e.message)
      ? e.message
      : '策略执行失败，请检查 decide(s) 的实现',
  }),
);
