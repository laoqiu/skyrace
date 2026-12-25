'use strict';
const $ = (id) => document.getElementById(id);
const { FPS, limit, skills, clamp, pilots } = Sky;
const shapes = {
  guard: 'M12 2 3 6v6c0 5 6 9 9 10 3-1 9-5 9-10V6ZM8 12l3 3 5-6',
  bank: 'M3 17 11 5l10 12m-7-1 7 1-1-7',
  bankHit: 'M4 13l5 5L20 6',
  plane: 'M12 2 3 21l9-5 9 5Z M12 16V9',
  plus: 'M12 4v16M4 12h16',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  path: 'M8 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 18h9a4 4 0 0 0 0-8h-5a3 3 0 0 1 0-6h4 M17 2l4 2-4 3',
  right: 'm9 5 7 7-7 7',
  expand: 'M14 3h7v7m0-7-7 7M10 21H3v-7m0 7 7-7',
  play: 'M7 4v16l12-8Z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  sound: 'M11 4 6 9H2v6h4l5 5ZM15 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M11 4 6 9H2v6h4l5 5ZM16 9l6 6m0-6-6 6',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  camera: 'M22 12s-4-7-10-7S2 12 2 12s4 7 10 7 10-7 10-7M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  repeat: 'M3 11V5l4 1a8 8 0 1 1-2 11M3 11h6',
  map: 'M12 22S4 13 4 9a8 8 0 1 1 16 0c0 4-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  x: 'M5 5l14 14M5 19 19 5',
  kill: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6',
  loot: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10',
  use: 'M14 2 4 14h7l-1 8 10-12h-7z',
  rock: 'M3 10l4-6 8-2 7 8-4 9-10 2-5-5zM13 3l-3 8 5 2-3 7',
  start: 'M5 22V3h14l-3 5 3 5H5',
  end: 'M7 3h10v6a5 5 0 1 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v6m-4 0h8',
};
function icon(key, size = 18) {
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    (['play', 'pause'].includes(key) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="' +
    (key === 'pause' ? 0 : 1.8) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    shapes[key] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-i]').forEach((el) => (el.innerHTML = icon(el.dataset.i)));
const jetIcon =
  '<svg viewBox="0 0 28 28" fill="currentColor" width="25" height="25"><path d="M14 1 17 7 18 10 26 17 26 20 17 17 16 22 20 25 20 27 14 25 8 27 8 25 12 22 11 17 2 20 2 17 10 10 11 7Z"/><path fill="#18181b" d="m14 7 1.4 5-1.4 5-1.4-5z"/></svg>';
const time = (t) =>
  [Math.floor(t / FPS / 60), Math.floor(t / FPS) % 60].map((v) => String(v).padStart(2, '0')).join(':');
const saved = (name, d) => {
  try {
    return JSON.parse(localStorage.getItem('sky.' + name)) ?? d;
  } catch {
    return d;
  }
};
const save = (name, v) => {
  try {
    localStorage.setItem('sky.' + name, JSON.stringify(v));
  } catch {}
};
const rand = () => Math.floor(1000 + Math.random() * 999000);
let lobbyMode = location.protocol !== 'file:',
  live = false,
  team = saved('team', pilots).map((p, i) => ({
    ...p,
    name: pilots[i].name + '-v1',
    color: pilots[i].color,
  })),
  records = saved('history.v5', []),
  cfg,
  game,
  frames,
  controls,
  tick,
  playing,
  focus,
  follow,
  speed = 1,
  manual,
  archive,
  remembered,
  shake = 0;
const Art = createArt(document.getElementById('air'));
let keys = {},
  last,
  elapsed,
  dirty = true,
  stamp = -1;
const dialog = $('dialog');
function buttonState() {
  $('viewer').classList.toggle('live', live);
  $('liveBar').hidden = !live;
  $('liveKind').textContent = cfg.competition ? '实时对战' : manual ? '手动训练' : '本地训练';
  $('matchDetails').textContent =
    (cfg.round ? '第 ' + cfg.round + ' 局 · ' : '') + cfg.team.length + ' 机混战 · 70 秒上限';
  $('train').hidden = cfg.competition;
  $('play').hidden = live && !manual;
  $('again').hidden = cfg.competition;
  $('again').disabled = false;
  $('again').innerHTML = icon('repeat', 16) + (cfg.competition ? '参赛队列' : '轮换出生点');
  $('play').innerHTML = icon(playing ? 'pause' : frames[tick]?.done ? 'repeat' : 'play', 17);
  $('play').title = playing ? '暂停' : frames[tick]?.done ? '重新播放' : '播放';
  $('play').setAttribute('aria-label', $('play').title);
  $('speed').textContent = speed + '×';
  $('speed').disabled = manual;
  $('sound').innerHTML = icon(enabled ? 'sound' : 'mute', 20);
  $('sound').setAttribute('aria-label', enabled ? '关闭音效' : '开启音效');
  $('camera').innerHTML = icon(follow ? 'kill' : 'camera') + (follow ? '跟拍' : '全景');
  $('timeline').disabled = manual;
  $('manual').hidden = !manual;
  $('moments').hidden = live;
}
function markers() {
  $('timeline').max = live ? limit : frames.length - 1;
  $('markers').innerHTML = game.state.events
    .filter((e) => e.type === 'kill')
    .map((e) => '<b style="left:' + (e.t * 100) / $('timeline').max + '%"></b>')
    .join('');
}
const official = location.protocol !== 'file:';
let pageName = 'home';
function go(page, arg = '') {
  if (!official) {
    show(page);
    return;
  }
  const hash =
    page === 'home' ? '' : '#' + (page === 'league' ? 'hangar' : page) + (arg ? '/' + arg : '');
  if (location.hash !== hash) history.pushState({}, '', location.pathname + hash);
  route();
}
function route() {
  if (!official) return;
  const [name, arg] = location.hash.slice(1).split('/');
  const page =
    name === 'hangar' ? 'league' : ['create', 'history', 'editor'].includes(name) ? name : 'home';
  if (dialog.open) dialog.close();
  if (page !== 'home' || pageName !== 'home') League.leave();
  pageName = page;
  window.scrollTo(0, 0);
  if (page === 'home') {
    if (!live) lobbyMode = true;
    arenaView();
    League.poll();
    return;
  }
  lobbyMode = true;
  live = false;
  playing = false;
  $('garage').hidden = false;
  $('arena').hidden = true;
  $('lobby').hidden = true;
  document
    .querySelectorAll('nav button')
    .forEach((b) =>
      b.classList.toggle('active', b.dataset.open === (page === 'editor' ? 'create' : page)),
    );
  League.show($('garage'), page, arg);
}
window.addEventListener('popstate', route);
function waitRoom() {
  if (pageName !== 'home') return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (dialog.open && ['飞行轨迹与数据', '对局动态'].includes($('title').textContent)) dialog.close();
  lobbyMode = true;
  playing = false;
  live = false;
  arenaView();
}
function arenaView() {
  $('garage').hidden = true;
  $('garage').replaceChildren();
  $('arena').hidden = lobbyMode;
  $('lobby').hidden = !lobbyMode;
  if (location.protocol !== 'file:') {
    const board = $('rankings');
    board.hidden = pageName === 'history';
    $('recordRail').hidden = pageName !== 'history';
    (lobbyMode ? $('lobby') : $('arena')).append(board);
  } else $('arena').classList.add('offline');
  document
    .querySelectorAll('nav button')
    .forEach((b) =>
      b.classList.toggle(
        'active',
        pageName === 'history' ? b.dataset.open === 'history' : b.id === 'home',
      ),
    );
}
function start(opts, record = null) {
  lobbyMode = false;
  arenaView();
  document.querySelector('aside').classList.toggle('many', opts.team.length > 6);
  document.querySelector('aside').classList.toggle('leagueRoster', !!opts.competition);
  live = !record;
  cfg = structuredClone(opts);
  archive = !!record;
  manual = cfg.human && !archive;
  controls = record?.inputs || [];
  cfg.ruleset ??= archive ? 5 : Sky.rules.version;
  remembered = archive;
  game = Sky.create(cfg);
  frames = [game.frame()];
  if (archive) while (!game.state.done) frames.push(game.tick(controls[frames.length - 1]));
  stamp = -1;
  tick = 0;
  playing = true;
  speed = 1;
  follow = false;
  focus = manual ? 0 : -1;
  elapsed = 0;
  last = performance.now();
  keys = {};
  stamp = -1;
  dirty = true;
  $('result').hidden = true;
  $('seed').textContent = '#' + cfg.seed + ' · 第 ' + (cfg.rotation + 1) + ' 起点';
  $('tip').textContent =
    live && !manual
      ? '点击战机跟拍 · 结算后可复盘'
      : cfg.human
        ? 'A / D 转向 · S 减速 · 空格开火 · E 使用道具'
        : '点击战机跟拍 · 空格暂停 · ← → 快进或后退';
  $('pilots').innerHTML = cfg.team
    .map(
      (p, i) =>
        '<button class="row" data-focus="' +
        i +
        '" style="color:' +
        p.color +
        '" title="跟拍 ' +
        p.name +
        '">' +
        jetIcon +
        '<b>' +
        p.name +
        '</b><small></small><div class="hp"><span></span></div><span class="num"></span><span class="stat"><i>' +
        icon('kill', 14) +
        '</i><b></b></span></button>',
    )
    .join('');
  for (const row of $('pilots').children) {
    const b = row.querySelector('b'),
      parts = b.textContent.match(/^(.*)(-v[0-9]+)$/);
    if (parts) {
      const body = document.createElement('span');
      body.textContent = parts[1];
      b.replaceChildren(body, parts[2]);
    }
    if (cfg.competition) {
      const maker = document.createElement('em');
      maker.textContent = cfg.team[+row.dataset.focus].provider;
      row.append(maker);
    }
  }
  markers();
  buttonState();
  render();
}
function remember() {
  if (remembered || cfg.competition) return;
  remembered = true;
  records.unshift({
    cfg,
    inputs: cfg.human ? controls : [],
    winner: game.state.winner,
    length: tick,
    when: new Date().toLocaleString('zh-CN', { hour12: false }),
  });
  records = records.slice(0, 15);
  save('history.v5', records);
}
function msg(e) {
  const who = (i) =>
    i < 0 ? '' : '<b style="color:' + cfg.team[i].color + '">' + cfg.team[i].name + '</b>';
  const a = who(e.who),
    b = who(e.target);
  let text = {
    start: cfg.team.length + ' 架战机进入空域',
    loot: a + (e.previous && e.previous !== e.what ? ' 换成了 ' : ' 拾取了 ') + skills[e.what],
    use: a + ' 使用了 ' + skills[e.what],
    rock: a + (e.what ? ' 击碎陨石 · ' + skills[e.what] : ' 击碎了小陨石'),
    end: e.who < 0 ? '对局结束 · 平局' : a + ' 取得胜利',
  }[e.type];
  if (e.type === 'guard') text = a + ' 用护盾抵消撞机';
  if (e.type === 'fault') text = a + ' 策略异常，判负';
  if (e.type === 'bank') text = a + ' 借石瞄准 ' + b;
  if (e.type === 'bankHit') text = a + ' 反弹命中 ' + b;
  if (e.type === 'kill')
    text =
      e.who === e.target
        ? b + ' 被自己的反弹弹击落'
        : e.who < 0
          ? b + ' 因' + e.what + '出局'
          : a + ' ' + e.what + '击落 ' + b;
  const moment =
    e.type === 'bankHit' ? game.state.events.find((v) => v.type === 'bank' && v.what === e.what).t : e.t;
  return (
    '<button class="line" ' +
    (live ? 'disabled' : 'data-seek="' + moment + '" title="从动作前 1 秒回放"') +
    '><span class="stamp">' +
    time(e.t) +
    '</span><i>' +
    icon(e.type, 15) +
    '</i><span>' +
    text +
    '</span></button>'
  );
}
function render() {
  const f = frames[tick],
    self = f.planes[0],
    n = f.planes.filter((p) => p.hp).length;
  if (follow && !f.planes[focus]?.hp) {
    follow = false;
    focus = -1;
    buttonState();
  }
  Art.draw(frames, tick, cfg.team, focus, follow, shake, undefined, playing ? performance.now() : null);
  shake *= 0.74;
  if (!dirty && tick % 4 && stamp >= 0 && !f.done) return;
  dirty = false;
  Art.trace($('mini'), frames, tick, cfg.team, focus);
  $('alive').textContent = n + ' / ' + cfg.team.length + ' 存活';
  $('mode').textContent = f.done
    ? '已结束'
    : !playing
      ? '已暂停'
      : !live
        ? '对局回放'
        : manual
          ? '亲自驾驶'
          : cfg.competition
            ? '实时对战'
            : '训练实况';
  $('clock').textContent = $('elapsed').textContent = time(tick);
  $('duration').textContent = time(live ? limit : frames.length - 1);
  $('timeline').value = tick;
  $('timeline').style.setProperty('--p', (tick * 100) / $('timeline').max + '%');
  if (manual) {
    const waiting = self.item === 'rewind' && tick < 3 * FPS;
    $('payload').textContent = !self.hp
      ? '已出局 · 观战中'
      : self.recallAt
        ? '正在回溯'
        : self.lock
          ? '失控 ' + (self.lock / FPS).toFixed(2) + 's'
          : waiting
            ? '回溯准备中'
            : self.slots +
              '/' +
              Sky.rules.capacity +
              (self.reload ? ' · 补弹 ' + Sky.reloadLabel(self) : ' · 满仓');
    const action = $('useItem');
    action.disabled = !self.hp || !self.item || !!self.lock || waiting || !playing;
    action.textContent = skills[self.item] || '道具';
    action.style.color = self.item ? cfg.team[self.id].color : '';
    action.title = self.item ? '按 E 使用' + skills[self.item] : '拾取后按 E 使用';
  }
  for (const p of f.planes) {
    const row = $('pilots').children[p.id];
    row.classList.toggle('dead', !p.hp);
    row.style.background = focus === p.id ? '#ffffff0b' : '';
    row.querySelector('small').textContent = p.hp ? (p.recallAt ? '回溯' : p.task) : '—';
    row.querySelector('.hp span').style.width = p.hp + '%';
    row.querySelector('.num').textContent = p.hp ? p.hp : '出局';
    row.querySelector('.stat b').textContent = p.kills;
    row.title =
      cfg.team[p.id].name +
      (cfg.competition ? ' · ' + cfg.team[p.id].provider : '') +
      ' · ' +
      (p.hp ? p.task : '出局') +
      ' · ' +
      (skills[p.item] || '无道具') +
      ' · ' +
      p.slots +
      ' 枚可用' +
      (p.reload ? ' · 补弹 ' + Sky.reloadLabel(p) : '');
  }
  const events = game.state.events.filter((e) => e.t <= tick);
  if (stamp !== events.length) {
    const capacity = Math.max(
      1,
      Math.floor($('events').clientHeight / clamp(innerWidth * 0.021, 27, 36)),
    );
    $('events').innerHTML = events.slice(-capacity).reverse().map(msg).join('');
    stamp = events.length;
  }
  if (f.done && $('result').hidden) {
    $('result').hidden = false;
    $('result').innerHTML =
      '<span>' +
      (f.winner < 0 ? '本局平局' : cfg.team[f.winner].name + ' 获胜') +
      (cfg.competition && f.winner >= 0
        ? '<small class="maker">' + cfg.team[f.winner].provider + '</small>'
        : '') +
      '</span><button data-open="trace">查看数据</button><button class="primary" id="replay">再看一次</button>';
    $('replay').onclick = () => seek(0, true);
  }
  if (!f.done) $('result').hidden = true;
}
window.addEventListener('resize', () => {
  dirty = true;
  stamp = -1;
  if (!lobbyMode) render();
});
function loop(now) {
  const dt = Math.min(130, now - last);
  last = now;
  if (live && cfg.competition) {
    requestAnimationFrame(loop);
    return;
  }
  if (!lobbyMode && !dialog.open && $('garage').hidden && playing && !document.hidden) {
    elapsed += ((dt * FPS) / 1000) * speed;
    let advanced = false;
    while (elapsed >= 1 && playing) {
      elapsed--;
      advanced = true;
      if (manual) {
        const input = {
          turn: Number(!!keys.KeyD) - Number(!!keys.KeyA),
          brake: !!keys.KeyS,
          fire: !!keys.Space,
          use: !!keys.KeyE,
        };
        keys.KeyE = false;
        controls.push(input);
        frames.push(game.tick(input));
      }
      if (live && !manual) frames.push(game.tick());
      const f = frames[++tick];
      for (const e of f.fx || []) {
        sound(e.type);
        if (
          ['boom', 'hit', 'shatter', 'bump'].includes(e.type) &&
          !matchMedia('(prefers-reduced-motion:reduce)').matches
        )
          shake = e.type === 'boom' ? 4 : 1.6;
      }
      if (f.done) {
        finishLive();
      }
    }
    if (advanced) render();
  }
  requestAnimationFrame(loop);
}
function finishLive() {
  if (live) {
    remember();
    live = false;
    manual = false;
    $('tip').textContent = '点击事件复盘 · 空格暂停 · ← → 快进或后退';
  }
  playing = false;
  markers();
  buttonState();
}
function seek(t, play = playing) {
  if (live) return;
  Art.resetLabels();
  tick = clamp(Math.round(t), 0, frames.length - 1);
  playing = play && !frames[tick].done;
  elapsed = 0;
  dirty = true;
  shake = 0;
  buttonState();
  render();
}
function toggle() {
  if (live && !manual) return;
  if (frames[tick].done) return seek(0, true);
  playing = !playing;
  dirty = true;
  buttonState();
  render();
}
function select(i) {
  if (i >= 0 && !frames[tick].planes[i]?.hp) {
    if (!live) seek(frames[tick].planes[i].death - FPS * 2, true);
    else return;
  }
  focus = focus === i && follow ? -1 : i;
  follow = focus >= 0;
  dirty = true;
  buttonState();
  render();
}
$('air').onclick = (e) => {
  const b = $('air').getBoundingClientRect(),
    r = Math.min(b.width / 1200, b.height / 760);
  const f = frames[tick],
    p = f.planes[focus],
    k = follow && p?.hp ? 1.65 : 1;
  const x =
    ((e.clientX - b.left - b.width / 2) / r + 600) / k +
    (k > 1 ? clamp(p.x - 600 / k, 0, 1200 - 1200 / k) : 0);
  const y =
    ((e.clientY - b.top - b.height / 2) / r + 380) / k +
    (k > 1 ? clamp(p.y - 380 / k, 0, 760 - 760 / k) : 0);
  const q = f.planes.find((o) => o.hp && Sky.dist(o, { x, y }) < 38);
  if (q) select(q.id);
  else if (follow) select(-1);
};
$('camera').onclick = () => select(follow ? -1 : (frames[tick].planes.find((p) => p.hp)?.id ?? 0));
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await $('viewer').requestFullscreen();
};
$('play').onclick = toggle;
$('speed').onclick = () => {
  speed = { 1: 1.5, 1.5: 2, 2: 0.5, 0.5: 1 }[speed];
  buttonState();
};
$('timeline').oninput = (e) => seek(+e.target.value);
$('sound').onclick = () => {
  if (enabled) {
    enabled = false;
    master.gain.value = 0;
  } else {
    audio();
    sound('loot');
  }
  buttonState();
};
$('again').onclick = () =>
  cfg.competition ? show('league') : start({ ...cfg, rotation: (cfg.rotation + 1) % cfg.team.length });
$('home').onclick = () => {
  if (dialog.open) dialog.close();
  if (follow && !lobbyMode) select(-1);
  if (official) go('home');
  else arenaView();
};
function queueItem() {
  const p = frames[tick].planes[0];
  if (manual && playing && p.hp && p.item && !p.lock && !dialog.open) keys.KeyE = true;
}
function eventKey(e) {
  return (
    e.code || (e.key === ' ' ? 'Space' : /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key)
  );
}
window.addEventListener('keydown', (e) => {
  if (lobbyMode || dialog.open || !$('garage').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = eventKey(e);
  if (['KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'ArrowLeft', 'ArrowRight', 'KeyP'].includes(key)) {
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'KeyP' || (!manual && key === 'Space')) toggle();
    else if (manual && key === 'KeyE') queueItem();
    else if (manual) keys[key === 'ArrowLeft' ? 'KeyA' : key === 'ArrowRight' ? 'KeyD' : key] = true;
    else if (key.startsWith('Arrow')) seek(tick + (key === 'ArrowLeft' ? -2 : 2) * FPS);
  }
});
window.addEventListener('keyup', (e) => {
  const k = eventKey(e);
  if (k === 'KeyE') return;
  keys[k === 'ArrowLeft' ? 'KeyA' : k === 'ArrowRight' ? 'KeyD' : k] = false;
});
window.addEventListener('blur', () => (keys = {}));
document.querySelectorAll('[data-key]').forEach((el) => {
  if (el.id === 'useItem') {
    el.onclick = queueItem;
    return;
  }
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    keys[el.dataset.key] = true;
  };
  el.onlostpointercapture = () => (keys[el.dataset.key] = false);
});
function show(page) {
  keys = {};
  if (official && ['history', 'create', 'league', 'editor'].includes(page)) {
    go(page);
    return;
  }
  if (page === 'league' || page === 'create' || page === 'editor') {
    if (dialog.open) dialog.close();
    if (location.protocol !== 'file:')
      history.replaceState({}, '', page === 'league' ? '#hangar' : '#create');
    $('garage').hidden = false;
    $('arena').hidden = true;
    $('lobby').hidden = true;
    document
      .querySelectorAll('nav button')
      .forEach((b) => b.classList.toggle('active', b.dataset.open === page));
    window.scrollTo(0, 0);
    League.show($('garage'), page === 'create');
    return;
  }
  const content = $('content');
  $('title').textContent = {
    league: '战机机库',
    create: '创建战机',
    new: '新建训练局',
    help: '飞行手册',
    moments: '道具回看',
    trace: '飞行轨迹与数据',
    events: '对局动态',
    history: '对局记录',
    hangar: '训练策略',
  }[page];
  dialog.classList.toggle('wide', ['trace', 'create', 'league', 'history'].includes(page));
  if (!dialog.open) dialog.showModal();
  const f = frames?.[tick];

  if (page === 'new' && location.protocol !== 'file:') {
    content.textContent = '正式赛由系统自动安排。';
    return;
  }
  if (page === 'new') {
    if (live && cfg.competition) {
      content.textContent = '当前战机比赛结束后可另开训练局。';
      return;
    }
    let human = false;
    content.innerHTML =
      '<form id="settings"><div class="tabs"><button type="button" class="on">AI 混战</button><button type="button">亲自驾驶</button></div>' +
      '<p id="desc">调用训练策略中的本地策略，全程自动驾驶。</p>' +
      '<label>参战数量<select id="count">' +
      [2, 3, 4, 5, 6, 7, 8]
        .map(
          (i) =>
            '<option value="' +
            i +
            '" ' +
            (i === cfg.team.length ? 'selected' : '') +
            '>' +
            i +
            ' 架</option>',
        )
        .join('') +
      '</select></label>' +
      '<label>陨石总数上限<select id="rocks">' +
      [0, 4, 6, 8, 10]
        .map((i) => '<option ' + (i === cfg.obstacles ? 'selected' : '') + '>' + i + '</option>')
        .join('') +
      '</select></label>' +
      '<label>地图种子<input type="number" id="mapSeed" min="0" max="2147483647" placeholder="随机生成"></label>' +
      '<p id="layout"></p>' +
      '<label>小陨石掉落道具<input type="checkbox" id="items" ' +
      (cfg.loot ? 'checked' : '') +
      '></label>' +
      '<label>AI 主动反弹射击<input type="checkbox" id="bank" ' +
      (cfg.bank !== false ? 'checked' : '') +
      '></label>' +
      '<label>战斗音效<input type="checkbox" id="sfx" checked></label>' +
      '<div class="actions"><button type="button" data-open="hangar" class="secondary">训练策略</button><button class="primary">开始对局</button></div></form>';
    function layout() {
      const n = +$('rocks').value,
        big = Math.floor(n / 3);
      $('layout').textContent = n
        ? '大陨石 ' + big + ' 颗，小陨石 ' + (n - big) + ' 颗。每 4 秒检查一次，有空位时补充一颗小陨石。'
        : '空旷地图，没有陨石和道具。';
      $('items').disabled = !n;
    }
    $('rocks').onchange = layout;
    layout();
    const tabs = content.querySelectorAll('.tabs button');
    tabs.forEach(
      (btn, i) =>
        (btn.onclick = () => {
          human = !!i;
          tabs.forEach((b) => b.classList.toggle('on', b === btn));
          $('desc').textContent = human
            ? '驾驶红色赤隼。A / D 转向，S 减速，空格开火，E 使用道具，P 暂停。'
            : '调用训练策略中的本地策略，全程自动驾驶。';
        }),
    );
    $('settings').onsubmit = (e) => {
      e.preventDefault();
      if ($('sfx').checked) audio();
      else if (enabled) {
        enabled = false;
        master.gain.value = 0;
      }
      dialog.close();
      start({
        human,
        bank: $('bank').checked,
        obstacles: +$('rocks').value,
        loot: $('items').checked,
        seed: $('mapSeed').value === '' ? rand() : +$('mapSeed').value,
        rotation: 0,
        team: team.slice(0, +$('count').value),
      });
    };
  }
  if (page === 'trace') {
    content.innerHTML =
      '<canvas id="chart" width="1100" height="540"></canvas><p>' +
      time(tick) +
      ' · 圆点代表存活战机，叉号标记出局位置。点击战机名查看单条轨迹。命中与开火只统计普通弹。主动反弹仅统计发射前已选定陨石和目标的尝试，分子为一次反弹命中原目标的次数。</p>' +
      '<table><thead><tr><th>战机</th><th>航程</th><th>主动反弹</th><th>击落</th><th>命中 / 开火</th><th>碎石</th><th>拾取</th><th>存活</th></tr></thead><tbody>' +
      f.planes
        .map(
          (p) =>
            '<tr><td><button data-id="' +
            p.id +
            '" style="color:' +
            cfg.team[p.id].color +
            '">' +
            cfg.team[p.id].name +
            '</button>' +
            (cfg.competition ? '<small class="maker">' + cfg.team[p.id].provider + '</small>' : '') +
            '</td><td>' +
            Math.round(p.path) +
            '</td><td>' +
            p.bankHits +
            ' / ' +
            p.bankShots +
            '</td><td>' +
            p.kills +
            '</td><td>' +
            p.hits +
            ' / ' +
            p.shots +
            '</td><td>' +
            p.rocks +
            '</td><td>' +
            p.items +
            '</td><td>' +
            ((p.death || tick) / FPS).toFixed(1) +
            's</td></tr>',
        )
        .join('') +
      '</tbody></table>';
    let id = -1;
    Art.trace($('chart'), frames, tick, cfg.team);
    content.querySelectorAll('[data-id]').forEach(
      (btn) =>
        (btn.onclick = () => {
          id = +btn.dataset.id === id ? -1 : +btn.dataset.id;
          Art.trace($('chart'), frames, tick, cfg.team, id);
        }),
    );
  }
  if (page === 'moments') {
    const actions = game.state.events.filter((e) => e.type === 'use');
    content.innerHTML =
      '<p>' +
      (actions.length ? '点击道具，从使用前 1 秒开始半速回看。' : '本局没有使用道具。') +
      '</p>' +
      actions
        .map(
          (e) =>
            '<button class="entry" data-moment="' +
            e.t +
            '"><span class="stamp">' +
            (e.t / FPS).toFixed(2) +
            ' s</span><b style="color:' +
            cfg.team[e.who].color +
            '">' +
            cfg.team[e.who].name +
            '</b><span style="color:' +
            cfg.team[e.who].color +
            '">' +
            skills[e.what] +
            '</span>' +
            icon('play', 14) +
            '</button>',
        )
        .join('');
  }
  if (page === 'events')
    content.innerHTML =
      '<p>' +
      (live ? '实时比赛中，完赛后可跳转。' : '点击事件回看。反弹命中从对应出手前 1 秒开始播放。') +
      '</p>' +
      game.state.events
        .filter((e) => e.t <= tick)
        .reverse()
        .map(msg)
        .join('');
  if (page === 'history') {
    content.innerHTML =
      '<p>本机保留当前规则下最近 15 场完赛记录。旧规则的存档单独保留。</p>' +
      records
        .map(
          (r, i) =>
            '<button class="entry" data-record="' +
            i +
            '"><span>#' +
            r.cfg.seed +
            ' · ' +
            (r.cfg.human ? '手动驾驶' : 'AI 混战') +
            ' · ' +
            r.cfg.team.length +
            ' 架<br><small>' +
            r.when +
            '</small></span><span>' +
            (r.winner < 0 ? '平局' : r.cfg.team[r.winner].name + ' 获胜') +
            ' · ' +
            time(r.length) +
            '</span></button>',
        )
        .join('');
    content.querySelectorAll('[data-record]').forEach(
      (btn) =>
        (btn.onclick = () => {
          const r = records[btn.dataset.record];
          dialog.close();
          start(r.cfg, r);
        }),
    );
  }
  if (page === 'hangar') {
    const copy = structuredClone(team);
    content.innerHTML =
      '<p>新对局按下列顺序选取战机。AI 会提前收舵、避让，必要时拉开距离重新进攻。道具偏好也影响主动击碎小陨石的意愿。</p><label>战机<select id="slot">' +
      copy.map((p, i) => '<option value="' + i + '">' + p.name + '</option>').join('') +
      '</select></label><div id="tactics"></div><details><summary>导入 / 复制策略 JSON</summary><textarea id="json"></textarea><button type="button" id="import">应用 JSON</button><span id="error"></span></details><div class="actions"><button class="secondary" id="reset">恢复默认</button><button class="primary" id="save">保存战术</button></div>';
    const fields = { attack: '进攻倾向', evade: '闪避倾向', loot: '道具偏好' };
    const attrs = Object.keys(fields);
    function edit() {
      const plan = copy[+$('slot').value];
      const sync = () => {
        $('json').value = JSON.stringify(Object.fromEntries(attrs.map((k) => [k, plan[k]])), null, 2);
        $('error').textContent = '';
      };
      $('tactics').innerHTML = attrs
        .map(
          (k) =>
            '<label>' +
            fields[k] +
            '<input type="range" min="0" max="100" id="' +
            k +
            '" value="' +
            plan[k] +
            '"><output>' +
            plan[k] +
            '</output></label>',
        )
        .join('');
      for (const k of attrs)
        $(k).oninput = (e) => {
          plan[k] = +e.target.value;
          e.target.nextElementSibling.value = plan[k];
          sync();
        };
      sync();
    }
    $('slot').onchange = edit;
    edit();
    $('import').onclick = () => {
      try {
        const parsed = JSON.parse($('json').value);
        if (!attrs.every((k) => Number.isInteger(parsed[k]) && parsed[k] >= 0 && parsed[k] <= 100))
          throw Error();
        for (const k of attrs) copy[+$('slot').value][k] = parsed[k];
        edit();
        $('error').textContent = ' 已应用，保存战术后生效';
      } catch {
        $('error').textContent = ' 三项参数均需为 0 到 100 的整数';
      }
    };
    $('reset').onclick = () => {
      const i = +$('slot').value;
      copy[i] = { ...pilots[i], name: team[i].name };
      edit();
    };
    $('save').onclick = () => {
      team = copy;
      save('team', team);
      dialog.close();
    };
  }
  if (page === 'help')
    content.innerHTML =
      (location.protocol === 'file:'
        ? ''
        : '<p><a href="/RULES.md" target="_blank" rel="noopener">查看竞赛规则与编程接口 ↗</a></p><b>官方排位</b><p>提交后按入队顺序等待，每 3 分钟检查一次。满 6 架开赛，未满顺延。平局不计负，累计 3 负淘汰，重新参赛需提交新策略。</p><p>各版本独立参赛，按胜场数排名，同胜场并列，淘汰后保留成绩。</p>') +
      '<b>最后存活的一架获胜</b><p>全场自由飞行。每架战机耐久 100，两机中心距离小于 24 时，无盾者炸机，开盾者存活。双盾可交错通过。撞机不计击落，撞陨石损失 8 点。70 秒仍有多架存活，或全部出局则平局。</p>' +
      '<b>转向惯性与失控</b><p>机头决定飞行和射击方向。每秒 40 步，最大角速度 5.2 弧度/秒，每步最多改变 1.8 弧度/秒。从直飞到满舵需要 0.075 秒，从满左舵到满右舵需要 0.15 秒。满舵时松开还会转约 7.16°，瞄准时要提前收舵。</p>' +
      '<p>边界和陨石会挡住战机，可沿表面飞行，不反弹、不扣血、不失控。弹丸仍会反射。</p>' +
      '<b>弹仓与反弹</b><p>开局满仓 3 发，按住开火可连射，最小间隔 0.15 秒。缺弹时每 1 秒补 1 发，期间射击不重置计时。彩色点表示余弹，数字为下一发补充倒计时，满仓显示横线。普通弹伤害 16，最多飞行 4 秒，可在边界和陨石上反复弹射，也可能击中自己。子弹消失不返还弹药。</p>' +
      '<p>大陨石不可摧毁。小陨石耐久 3 格，普通弹扣 1 格，激光扣 2 格。弹丸按圆形表面的切线反射，击碎小陨石的最后一发会消失。两类陨石都缓慢平移。贴图有细小起伏，实际碰撞轮廓是圆。</p>' +
      '<b>主动反弹</b><p>策略可用 bank 标记计划借用的陨石和目标，命中后记录在战报中。战报中点击“反弹命中”可从对应出手前 1 秒回看。战机自行决定瞄准和射击，未标记的子弹也会反弹。</p>' +
      '<p>每 4 秒有空位时补一颗小陨石。开启掉落时，每颗小陨石击碎后在原地掉落一件随机道具，保留 16 秒。</p><b>道具 · 携带一件，主动使用</b>' +
      '<p>地面道具按种类着色，拾取后图标和特效跟随战机颜色。新拾取的道具直接替换旧库存，只能按 E 或点击道具名使用最后一件。已启动的护盾或加速在到期或使用下一件道具时结束。道具与普通射击独立，可同时使用，不消耗普通弹药，不影响补弹。AI 至少持有 0.5 秒，再按战况选择时机。</p>' +
      [
        '激光瞬发，总射程 1680，伤害 35。可经边界和陨石反射，击碎小陨石或命中战机时停止。',
        '持续 1 秒，免疫武器和陨石伤害，也能抵消撞机。碰撞不消耗剩余时长。',
        '先显示落点虚影，0.15 秒后回到切换时刻的 3 秒前。原地虚影和真实航迹逐渐消失。生命和弹药不回退，虚影不受伤。',
        '移速提高 50%，持续 3 秒。',
        '一次发射 5 枚散弹，覆盖 45°，每枚伤害 10，最多飞行 1.4 秒。可以反弹和自伤。',
      ]
        .map(
          (s, i) =>
            '<p><b style="color:' +
            Object.values(Art.hues)[i] +
            '">' +
            Object.values(skills)[i] +
            '</b>　' +
            s +
            '</p>',
        )
        .join('') +
      (location.protocol !== 'file:'
        ? '<b>观赛与复盘</b><p>点击战机跟拍，比赛结束后自动返回等待区。在「对局记录」中可跳转到关键事件或慢速回看。正式赛由系统统一安排。</p>'
        : '<b>飞行控制</b><p>A / D 或左右方向键转向，S 减速，空格开火，E 使用道具，P 暂停。手机使用屏幕按钮。点击右侧战机跟拍，再点一次恢复全景。点击声音按钮开启音效。</p>');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.open) show(b.dataset.open);
  if (b.dataset.moment && !live) {
    dialog.close();
    focus = -1;
    follow = false;
    speed = 0.5;
    seek(+b.dataset.moment - FPS, true);
  }
  if (b.dataset.focus) select(+b.dataset.focus);
  if (b.dataset.seek && !live) {
    if (dialog.open) dialog.close();
    arenaView();
    seek(+b.dataset.seek - FPS, true);
  }
});
$('close').onclick = () => dialog.close();
dialog.onclick = (e) => {
  const b = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
  )
    dialog.close();
};
function receiveMatch(message) {
  if (message.init) {
    dialog.close();
    start(message.cfg);
    game = { state: { events: [], winner: -1 } };
    frames = [];
    stamp = -1;
  }
  const f = message.frame;
  frames.push(f);
  tick = f.t;
  game.state.events.push(...message.events);
  if (!document.hidden)
    for (const e of f.fx || []) {
      sound(e.type);
      if (
        ['boom', 'hit', 'shatter', 'bump'].includes(e.type) &&
        !matchMedia('(prefers-reduced-motion:reduce)').matches
      )
        shake = e.type === 'boom' ? 4 : 1.6;
    }
  if (f.done) {
    $('lastRound').textContent =
      '第 ' + cfg.round + ' 局结束　' + (f.winner < 0 ? '平局' : cfg.team[f.winner].name + ' 获胜');
    waitRoom();
    return;
  }
  render();
}
if (lobbyMode) arenaView();
else
  start({
    team: team.slice(0, 6),
    seed: 22,
    bank: true,
    human: false,
    rotation: 0,
    loot: true,
    obstacles: 8,
  });
requestAnimationFrame(loop);
League.connect();
if (official) route();
