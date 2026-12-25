const League = (() => {
  const online = location.protocol !== 'file:';
  const get = (id) => document.getElementById(id);
  let data,
    streaming = false,
    drafts = new Map();
  async function post(route, body = {}, stream = false, signal) {
    const reply = await fetch('/api/' + route, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (stream && reply.ok) return reply;
    const response = await reply.json();
    if (!reply.ok) throw Error(response.error || '服务不可用');
    return response;
  }
  const errorText = (e) => (e instanceof TypeError ? '本机服务连接中断，请检查启动窗口。' : e.message);
  const inView = () => get('leaguePanel') && !get('garage').hidden;
  function say(text, bad = false) {
    const el = get('formNotice') || get('leagueNotice');
    if (el) {
      el.textContent = text;
      el.classList.toggle('bad', bad);
    }
  }
  function panel(content, page, row, source) {
    content.innerHTML =
      '<div id="leaguePanel"><div class="garageTop"><div><h1 id="garageTitle">我的战机</h1><p id="garageDesc"></p></div><div class="garageLinks"><button id="createPilot">← 我的战机</button><a href="/RULES.md" target="_blank" rel="noopener">竞赛规则 ↗</a></div></div><div id="ruleAction"><button id="copyRules">复制完整规则给 AI</button><small id="copyStatus" role="status"></small></div><div id="rosterBody"></div><p id="leagueNotice" role="status"></p></div>';
    get('createPilot').onclick = () => go('create');
    get('createPilot').hidden = page !== 'editor';
    const copy = get('copyRules'),
      status = get('copyStatus');
    copy.onclick = async () => {
      try {
        const r = await fetch('/RULES.md');
        if (!r.ok) throw Error();
        const text = await r.text();
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const input = document.createElement('textarea');
          input.value = text;
          get('ruleAction').append(input);
          input.select();
          if (!document.execCommand('copy')) {
            status.textContent = '文字已选中，按 Ctrl+C 复制';
            return;
          }
          input.remove();
        }
        status.textContent = '已复制规则、函数约定与示例';
        say(status.textContent);
      } catch {
        status.textContent = '复制失败，请打开竞赛规则手动复制';
      }
    };
    if (page === 'editor') edit(row, source);
    else if (page === 'create') library();
    else roster();
  }
  function tab(editing) {
    get('garageTitle').textContent = editing ? '我的战机' : '参赛队列';
    get('garageDesc').textContent = editing
      ? '点击战机查看战绩、策略和逐局复盘。'
      : '按入队顺序排赛，累计三负后可提交新策略。';
    get('ruleAction').hidden = editing;
    say('');
    return get('rosterBody');
  }
  function cards(box, selected) {
    const list = data.fighters.slice().reverse();
    box.replaceChildren();
    if (!list.length) {
      box.innerHTML =
        '<div class="emptyQ">还没有战机' +
        (selected
          ? ''
          : '<p>创建第一架战机，从默认策略开始。</p><button class="primary" data-open="editor">＋ 新建战机</button>') +
        '</div>';
      return;
    }
    for (const f of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = selected ? 'preset' : 'airCard';
      const c = pilots[data.fighters.indexOf(f) % pilots.length].color;
      const q = data.schedule.queue.find((r) => r.key === f.key);
      const status = f.losses >= 3 ? '已淘汰' : q ? '预计第 ' + q.round + ' 局' : '比赛中';
      btn.classList.toggle('picked', selected === f.key);
      btn.style.setProperty('--tint', c);
      btn.innerHTML =
        '<i style="color:' +
        c +
        '">' +
        jetIcon +
        '</i><b>' +
        f.name +
        '-v' +
        f.v +
        '</b><span>' +
        f.provider +
        ' · ' +
        status +
        '</span>' +
        (selected
          ? ''
          : '<div class="cardStats"><span><strong>' +
            f.wins +
            '</strong>胜</span><span><strong>' +
            f.losses +
            '</strong>负</span><span><strong>' +
            f.games +
            '</strong>场</span><em>详情与编辑 ↗</em></div>');
      btn.onclick = () => detail(f, c);
      box.append(btn);
    }
  }
  function library() {
    const box = tab(true);
    box.innerHTML =
      '<div class="fleetBar"><b>机库 · ' +
      data.fighters.length +
      ' 个版本</b><button data-open="editor" class="primary">＋ 新建战机</button></div><div id="fleet"></div>';
    cards(get('fleet'));
  }
  function radar(values, c) {
    const point = (i, r) => [
      155 + Math.sin(i * Math.PI * 0.4) * r,
      118 - Math.cos(i * Math.PI * 0.4) * r,
    ];
    const shape = (levels) => levels.map((v, i) => point(i, v * 0.79).join(',')).join(' ');
    const axes = ['胜率', '命中', '击落', '拾取', '生存'];
    return (
      '<svg class="radar" viewBox="0 0 310 236" role="img" aria-label="五维战力图">' +
      [25, 50, 75, 100]
        .map((r) => '<polygon points="' + shape(axes.map(() => r)) + '" fill="none" stroke="#46464e"/>')
        .join('') +
      axes
        .map((a, i) => {
          const [x, y] = point(i, 106);
          return (
            '<path d="M155 118L' +
            point(i, 79).join(' ') +
            '" stroke="#414148"/><text x="' +
            x +
            '" y="' +
            (y + 4) +
            '" text-anchor="middle" fill="#dadade" font-size="12">' +
            a +
            ' ' +
            Math.round(values[i]) +
            '</text>'
          );
        })
        .join('') +
      '<polygon points="' +
      shape(values) +
      '" stroke="' +
      c +
      '" fill="' +
      c +
      '" fill-opacity=".26" stroke-width="2"/>' +
      values
        .map((v, i) => {
          const [x, y] = point(i, v * 0.79);
          return '<circle r="3" cx="' + x + '" cy="' + y + '" fill="' + c + '"/>';
        })
        .join('') +
      '</svg>'
    );
  }
  async function detail(row, c) {
    const uid = row.key;
    const box = get('content');
    get('title').textContent = row.name + '-v' + row.v + '  ·  ' + row.provider;
    dialog.classList.add('wide');
    const results = data.matches.flatMap((r) => {
      const index = r.cfg.team.findIndex((p) => p.key === uid);
      if (index < 0) return [];
      const v = r.stats.find((s) => s.id === index);
      return [
        {
          ...v,
          round: r.round,
          length: r.length,
          life: v.death || r.length,
          result: r.winner === index ? '胜' : r.winner < 0 ? '平' : '负',
        },
      ];
    });
    const total = (k) => results.reduce((a, b) => a + b[k], 0),
      n = results.length;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const accuracy = pct(total('hits'), total('shots')),
      life = pct(total('life'), total('length'));
    const values = [
      pct(row.wins, n),
      accuracy,
      pct(total('kills'), n * 5),
      Math.min(100, pct(total('items'), n)),
      life,
    ];
    const crashes = results.filter((r) => r.cause === '撞机').length;
    const feedback = [
      crashes
        ? crashes + ' 场因撞机出局。按相对速度预判交会，提前转向并保持脱离航向。'
        : life < 60
          ? '存活时间占对局时长的 ' + life + '%。优先检查首次交火前能否拉开距离。'
          : '平均每局存活 ' +
            (total('life') / n / FPS || 0).toFixed(1) +
            ' 秒，可回看交会前一秒的走位。',
      '普通弹 ' +
        total('hits') +
        ' / ' +
        total('shots') +
        ' 命中。' +
        (accuracy < 35
          ? '尝试根据目标速度预瞄，留一发封住转向出口。'
          : '可尝试错开三发的时间，覆盖对手的闪避路径。'),
      total('items')
        ? '拾取 ' + total('items') + ' 件道具，注意新拾取会覆盖原库存。'
        : '尚未拾取道具。脱离交战时可优先击碎附近的小陨石。',
    ];
    box.innerHTML =
      '<div class="profile"><div class="statline">' +
      [n + ' 场', row.wins + ' 胜', row.losses + ' 负', total('kills') + ' 击落']
        .map((s) => '<b>' + s + '</b>')
        .join('') +
      '</div>' +
      (n
        ? '<div class="analysisGrid">' +
          radar(values, c) +
          '<div><h3>策略复盘</h3>' +
          feedback.map((s) => '<p>' + s + '</p>').join('') +
          '</div></div><details><summary>五维战力图怎么算</summary><p>各轴 0–100。胜率含平局，命中看普通弹，击落按每局最多 5 架折算，拾取按场均 1 件封顶，生存按总存活时间占总局时计算。</p></details>'
        : '<p>尚未完赛，首局结束后生成五维战力图和策略复盘。</p>') +
      '<details><summary>查看本版策略代码</summary><pre id="sourcePreview">读取中…</pre></details>' +
      '<div class="matchRows">' +
      results
        .map(
          (r) =>
            '<button class="entry" data-match="' +
            r.round +
            '"><b>第 ' +
            r.round +
            ' 局 · ' +
            r.result +
            '</b><span>' +
            (r.life / FPS).toFixed(1) +
            's · ' +
            r.kills +
            ' 击落 ' +
            (r.cause || '') +
            '</span><span>回放 ▷</span></button>',
        )
        .join('') +
      '</div>' +
      '<div class="actions"><small>编辑将生成 v' +
      (row.latest + 1) +
      '，独立参赛</small><button class="primary" id="optimize">继续优化 →</button></div></div>';
    get('optimize').onclick = () => go('editor', uid);
    box
      .querySelectorAll('[data-match]')
      .forEach((b) => (b.onclick = () => go('history', b.dataset.match)));
    const target = get('sourcePreview');
    dialog.showModal();
    dialog.scrollTop = 0;
    try {
      target.textContent = (await post('code', { key: uid, v: row.v })).code;
    } catch (e) {
      target.textContent = errorText(e);
    }
  }
  function providerMenu(input) {
    const menu = get('brandMenu'),
      button = get('brandArrow');
    const choices = [
      ...new Set([
        '自研',
        'OpenAI',
        '火山引擎',
        'DeepSeek',
        'Anthropic',
        'Google',
        ...data.fighters.map((f) => f.provider),
      ]),
    ];
    let active = -1;
    function hide() {
      menu.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    function choose(label) {
      input.value = label;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      hide();
    }
    function activate(i) {
      active = i;
      [...menu.children].forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
      input.setAttribute('aria-activedescendant', 'brand' + i);
      menu.children[i]?.scrollIntoView({ block: 'nearest' });
    }
    function open(filter = '') {
      menu.replaceChildren();
      active = -1;
      const list = choices.filter((b) => b.toLowerCase().includes(filter.toLowerCase()));
      if (filter && !list.includes(filter)) list.unshift(filter);
      list.forEach((b, i) => {
        const el = document.createElement('div');
        el.setAttribute('role', 'option');
        el.id = 'brand' + i;
        el.textContent = choices.includes(b) ? b : '使用「' + b + '」';
        el.onmousedown = (e) => e.preventDefault();
        el.onclick = () => choose(b);
        menu.append(el);
      });
      menu.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    input.onfocus = () => open();
    input.onclick = () => open();
    input.oninput = () => open(input.value.trim());
    input.onblur = hide;
    button.onmousedown = (e) => e.preventDefault();
    button.onclick = () => {
      if (!menu.hidden) hide();
      else {
        input.focus();
        open();
      }
    };
    input.onkeydown = (e) => {
      if (e.key === 'Escape') hide();
      if (e.key === 'Enter' && !menu.hidden && !e.isComposing) {
        e.preventDefault();
        if (active >= 0) menu.children[active].click();
        else hide();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (menu.hidden) open();
        const n = menu.children.length;
        activate(
          active < 0
            ? e.key === 'ArrowUp'
              ? n - 1
              : 0
            : (active + n + (e.key === 'ArrowDown' ? 1 : -1)) % n,
        );
      }
    };
  }
  function roster() {
    if (!inView()) return;
    const body = tab(false);
    body.innerHTML =
      '<section id="queuePanel"><div class="queueHeading"><div><h2 id="nextTitle"></h2><small id="shortage"></small></div><strong id="tickDown"></strong></div><div id="entries"></div></section><p class="queueText">每 3 分钟检查一次。按入队顺序取前 6 架，未满员顺延。赛后有资格的战机回到队尾。累计 3 负淘汰，平局不计负。各版本独立参赛，三负淘汰后须提交新版。各版本按胜场排名，同胜场并列，淘汰后历史胜场仍有效。</p>';
    display(data.schedule);
    const q = data.schedule.queue.find((f) => f.key === location.hash.split('/')[1]);
    if (q) say(q.name + ' 已入队 · 第 ' + q.position + ' 位 · 预计第 ' + q.round + ' 局');
  }
  let latest = null,
    deadline = 0,
    watching = 0;
  function drawRanks(s) {
    const rows = s.top;
    const list = get('rankingList');
    const signature = JSON.stringify([
      rows.map((f) => [f.key, f.name, f.wins, f.losses, f.rank, f.ended]),
    ]);
    if (list.dataset.state !== signature) {
      list.dataset.state = signature;
      get('rankingHeader').innerHTML = '<span>#</span><span>战机 / 厂商</span><span>胜场</span>';
      list.replaceChildren();
      for (let i = 0; i < 10; i++) {
        const f = rows[i],
          row = document.createElement('div');
        row.className = 'rankRow' + (f ? '' : ' empty');
        row.innerHTML = '<i>' + (f ? f.rank : i + 1) + '</i><span></span><b></b>';
        const name = row.querySelector('span');
        name.textContent = f ? f.name : '虚位以待';
        if (f) {
          const small = document.createElement('small');
          small.textContent = f.provider + (f.ended ? ' · 已淘汰' : '');
          name.append(small);
        }
        row.querySelector('b').textContent = f ? f.wins : '—';
        list.append(row);
      }
      get('rankingNote').textContent = '各版本独立计算胜场，同胜并列。淘汰后保留成绩。';
    }
  }
  function countdown() {
    if (!deadline) return;
    const remain = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    for (const node of document.querySelectorAll('#queueClock b,#tickDown,#lobbyClock'))
      node.textContent = time(remain * FPS);
  }
  function display(s) {
    if (!s) return;
    deadline = Date.now() + s.nextAt - s.time;
    countdown();
    const q = s.queue,
      need = Math.max(0, s.capacity - q.length);
    const state = need ? '还差 ' + need + ' 架，人数不足则顺延' : '已满员，到点自动开赛';
    const same =
      latest &&
      latest.next === s.next &&
      latest.current?.round === s.current?.round &&
      JSON.stringify([q, s.out].map((list) => list.map((f) => [f.key, f.games]))) ===
        JSON.stringify([latest.queue, latest.out].map((list) => list.map((f) => [f.key, f.games])));
    s.receivedAt = performance.now();
    latest = s;
    drawRanks(s);
    if (!same && data) {
      if (get('fleet')) show(get('garage'), 'create');
      else if (get('myList')) {
        const token = revision;
        post('state')
          .then((fresh) => {
            if (token !== revision || !get('myList')) return;
            data = fresh;
            cards(get('myList'), location.hash.split('/')[1] || 'new');
          })
          .catch(() => {});
      } else if (get('garage').querySelector('.archiveList')) show(get('garage'), 'history');
    }
    const status = get('queueClock');
    status.querySelector('span').textContent = s.current
      ? '第 ' + s.current.round + ' 局进行中'
      : need
        ? '下轮检查'
        : '距开赛';
    if (get('lobby')) {
      get('lobbyRound').textContent = '第 ' + s.next + ' 局';
      get('lobbyStatus').textContent = state;
      get('lobbyCount').textContent = Math.min(6, q.length) + ' / 6';
      get('lobbyTime').textContent = need ? '下轮检查' : '距离开赛';
      if (!same || !get('seats').children.length) {
        get('seats').innerHTML = Array.from({ length: 6 }, (_, i) => {
          const f = q[i];
          return (
            '<div class="seat ' +
            (f ? 'ready' : '') +
            '" style="--tint:' +
            pilots[i].color +
            '"><small>0' +
            (i + 1) +
            '</small>' +
            jetIcon +
            '<b>' +
            (f ? f.name : '等待入队') +
            '</b><span>' +
            (f ? f.provider : '空席') +
            '</span></div>'
          );
        }).join('');
      }
    }
    if (!get('entries') || (same && get('entries').children.length)) return;
    get('nextTitle').textContent = '第 ' + s.next + ' 局 · ' + Math.min(q.length, 6) + ' / 6 架';
    get('shortage').textContent = state;
    countdown();
    const box = get('entries');
    box.replaceChildren();
    const list = [...(s.current?.team || []).map((m) => ({ ...m, active: true })), ...q, ...s.out];
    if (!list.length)
      box.innerHTML =
        '<div class="emptyQ"><p>还没有战机入队</p><button class="primary" data-open="create">创建第一架战机</button></div>';
    for (const f of list) {
      const row = document.createElement('div');
      row.className = 'queueRow';
      const out = f.losses >= 3;
      row.innerHTML =
        '<span class="position"></span><div><b></b><small></small></div><strong></strong><span class="record"></span><button></button>';
      row.querySelector('.position').textContent = f.active ? '▶' : out ? '—' : '#' + f.position;
      row.querySelector('b').textContent = f.name;
      row.querySelector('small').textContent = f.provider;
      const state = row.querySelector('strong');
      state.className = out ? 'bad' : '';
      state.textContent = f.active
        ? '第 ' + s.current.round + ' 局 · 比赛中'
        : out
          ? '已淘汰'
          : '预计第 ' + f.round + ' 局';
      row.querySelector('.record').textContent = f.active ? '' : f.wins + ' 胜 · ' + f.losses + ' 负';
      const btn = row.querySelector('button');
      btn.textContent = f.active ? '观战' : out ? '新版参赛' : '提交新版';
      btn.onclick = () => (f.active ? go('home') : go('editor', f.key));
      box.append(row);
    }
  }
  let polling = false;
  async function poll() {
    if (polling || !online) return;
    polling = true;
    try {
      const s = await post('schedule');
      display(s);
      if (
        pageName === 'home' &&
        s.current &&
        !streaming &&
        watching !== s.current.round &&
        get('garage').hidden &&
        !dialog.open
      )
        watch(s.current.round);
    } catch {
      get('queueClock').querySelector('span').textContent = '重连中';
    } finally {
      polling = false;
    }
  }
  function connect() {
    if (!online) {
      get('queueClock').hidden = true;
      return;
    }
    poll();
    setInterval(poll, 1500);
    setInterval(countdown, 250);
  }
  const blank =
    'function decide(s) {\n  const p = s.me, q = s.enemies[0];\n  if (!q) return { turn: 0 };\n  const d = Math.atan2(q.y - p.y, q.x - p.x) - p.a;\n  const err = Math.atan2(Math.sin(d), Math.cos(d));\n  return { turn: err * 2, fire: Math.abs(err) < 0.15 };\n}';
  function edit(row = null, source = null) {
    const body = tab(true),
      updating = row && !row.sample;
    const base = updating ? row.latest : 0;
    get('garageTitle').textContent = updating ? '优化战机 · v' + (base + 1) : '新建战机';
    get('garageDesc').textContent = '草稿自动保存在此浏览器。检查通过后可提交参赛。';
    body.innerHTML =
      '<form id="pilotForm"><section class="draftBox"><div class="draftHead">' +
      '<div class="draftBrand"><div id="draftPlane">' +
      jetIcon +
      '</div><div><small>当前草稿</small><strong id="draftName"></strong></div></div>' +
      '<label>战机名<input id="fighterName" required placeholder="提交时填写" autocomplete="off"></label>' +
      '<div class="makerField"><label for="provider">厂商</label><div><input id="provider" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="brandMenu" required placeholder="选择或输入厂商" autocomplete="off"><button id="brandArrow" type="button" aria-label="展开厂商">' +
      icon('right', 16) +
      '</button><div hidden id="brandMenu" role="listbox"></div></div></div>' +
      '</div>' +
      '<div class="launchRow"><button type="button" class="secondary" id="testPilot">检查策略</button><button type="button" id="briefAI" class="secondary">复制规则给 AI</button><button id="submitPilot" class="primary">提交参赛</button></div>' +
      '<div class="draftHint"><span>提交后自动入队 · 6 机同场 · 累计三负淘汰</span><button type="button" data-open="league">查看排位 →</button></div></section>' +
      '<p id="formNotice" role="status"></p><div class="workgrid"><section class="library"><h2>我的战机 <small>点击查看详情</small></h2><div id="myList"></div><details><summary>载入示例策略</summary><div id="presets"></div></details></section>' +
      '<section class="scriptBox"><div class="sourceBar"><b id="editorLabel">策略代码</b><span>JavaScript</span><button type="button" id="importFile">导入 .js</button><button type="button" id="exportFile">导出</button><input type="file" accept=".js,.txt" hidden id="sourceFile"></div>' +
      '<textarea id="pilotCode" spellcheck="false" autocapitalize="off" wrap="off" aria-label="策略代码"></textarea>' +
      '<div class="codeInfo"><span>含空格、换行与注释</span><strong id="counter"></strong></div>' +
      '<details><summary>函数约定与战场数据</summary><p>入口 function decide(s) 每秒调用 40 次。s.me 是自己，s.enemies 是存活对手，s.balls 是弹丸，s.rocks 是陨石，s.drops 是掉落。每次必须返回含有限数字 turn 的对象，fire、brake、use 必须是布尔值。<a href="/RULES.md" target="_blank" rel="noopener">查看完整规则 ↗</a></p></details></section></div></form>';
    let pending = false;
    const form = get('pilotForm'),
      name = get('fighterName'),
      provider = get('provider'),
      code = get('pilotCode'),
      counter = get('counter'),
      test = get('testPilot'),
      submit = get('submitPilot');
    const key = updating ? row.key : 'new',
      draft = drafts.get(key) || saved('draft.' + key, null);
    name.value = updating ? row.name : draft?.name || '';
    provider.value = updating ? row.provider : draft?.provider || '';
    name.disabled = provider.disabled = !!updating;
    code.value = (draft?.base === base ? draft.code : null) ?? source?.code ?? Strategy.examples[0].code;
    if (source)
      get('editorLabel').textContent =
        row.name + '-v' + source.v + (row.sample ? ' · 另存为新战机' : ' · 编辑');
    if (updating) {
      submit.textContent = '独立参赛 · v' + (base + 1);
      get('editorLabel').textContent = row.name + '-v' + source.v + ' · 基于此版修改';
      body.querySelector('.draftHint span').textContent = '新版本从队尾开始，旧版成绩与资格保持不变。';
    }
    cards(get('myList'), key);
    if (updating) get('brandArrow').hidden = true;
    else providerMenu(provider);
    const tray = get('presets');
    function keep() {
      const entry = { name: name.value, provider: provider.value, code: code.value, base };
      drafts.set(key, entry);
      save('draft.' + key, entry);
    }
    get('briefAI').onclick = () => get('copyRules').click();
    get('exportFile').onclick = () => {
      const a = document.createElement('a'),
        url = URL.createObjectURL(new Blob([code.value], { type: 'text/javascript' }));
      a.href = url;
      a.download = (name.value.trim() || 'sky-pilot') + '.js';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 200);
    };
    Strategy.examples.forEach((s, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'preset';
      card.innerHTML =
        '<i style="color:' +
        pilots[i].color +
        '">' +
        jetIcon +
        '</i><b>' +
        s.name +
        '</b><span>' +
        s.desc +
        '</span>';
      card.onclick = () => {
        if (
          code.value !== blank &&
          code.value.trim() &&
          !Strategy.examples.some((e) => e.code === code.value) &&
          !confirm('用「' + s.name + '」替换当前草稿代码？')
        )
          return;
        code.value = s.code;
        keep();
        update();
      };
      tray.append(card);
    });
    function update() {
      const count = Strategy.size(code.value),
        over = count > Strategy.max;
      counter.textContent = count.toLocaleString('en-US') + ' / 12,000';
      counter.classList.toggle('bad', over);
      test.disabled = pending || over || !code.value.trim();
      submit.disabled = test.disabled || !name.value.trim() || !provider.value.trim();
      const idx = Strategy.examples.findIndex((s) => s.code === code.value);
      for (const [i, c] of [...tray.children].entries()) c.classList.toggle('picked', idx === i);
      get('draftName').textContent = idx >= 0 ? Strategy.examples[idx].name : name.value || '自定义策略';
      get('draftPlane').style.color = pilots[idx >= 0 ? idx : 0].color;
      say(over ? '已超出 ' + (count - Strategy.max) + ' 个字符。' : '', over);
    }
    update();
    form.oninput = () => {
      keep();
      update();
    };
    code.onkeydown = (e) => {
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        code.setRangeText('  ', code.selectionStart, code.selectionEnd, 'end');
        form.oninput();
      }
    };
    function replace(text) {
      if (
        code.value !== blank &&
        code.value.trim() &&
        code.value !== text &&
        !confirm('用新内容替换编辑区当前代码？')
      )
        return;
      code.value = text;
      form.oninput();
    }

    get('importFile').onclick = () => get('sourceFile').click();
    get('sourceFile').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > Strategy.max * 4 + 3) return say('文件超过 12,000 字符可占用的最大容量。', true);
      replace(await file.text());
      e.target.value = '';
    };
    async function send(publish) {
      if (pending) return;
      pending = true;
      const payload = {
        code: code.value,
        name: name.value,
        provider: provider.value,
        base,
        key: updating ? row.key : undefined,
      };
      test.disabled = submit.disabled = true;
      code.readOnly = true;
      say('正在试跑策略…');
      try {
        const result = await post(publish ? 'submit' : 'test', payload);
        if (publish) {
          drafts.delete(key);
          save('draft.' + key, null);
        }
        if (!form.isConnected) return;
        if (!publish && payload.code !== code.value) {
          update();
          return;
        }
        if (publish) {
          go('league', result.key);
        } else say('试跑通过 · ' + result.size + ' 字符。正式比赛中仍会逐步检查操作。');
      } catch (e) {
        if (form.isConnected) say(errorText(e), true);
      } finally {
        pending = false;
        code.readOnly = false;
        if (form.isConnected) {
          const msg = get('formNotice').textContent,
            err = get('formNotice').classList.contains('bad');
          update();
          say(msg, err);
        }
      }
    }
    test.onclick = () => send(false);
    form.onsubmit = (e) => {
      e.preventDefault();
      send(true);
    };
  }
  let revision = 0,
    controller;
  function leave() {
    revision++;
    controller?.abort();
    controller = null;
    streaming = false;
    watching = 0;
  }
  async function watch(round) {
    if (streaming) return;
    const stream = (controller = new AbortController());
    streaming = true;
    watching = round;
    try {
      const res = await post('watch', { round }, true, stream.signal);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '',
        saved = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (stream.signal.aborted) return;
        buf += value;
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line) continue;
          const m = JSON.parse(line);
          if (m.error) throw Error(m.error);
          if (m.saved) {
            saved = true;
            continue;
          }
          receiveMatch(m);
        }
      }
      if (!saved) throw Error('比赛连接已断开，正在重新连接…');
    } catch (e) {
      if (stream.signal.aborted) return;
      watching = 0;
      waitRoom();
      get('lastRound').textContent = errorText(e);
    } finally {
      if (stream === controller) {
        streaming = false;
        controller = null;
        poll();
      }
    }
  }
  function logList(compact = false) {
    return data.matches
      .map(
        (r) =>
          '<button class="matchCard" data-round="' +
          r.round +
          '"><strong>第 ' +
          r.round +
          ' 局</strong><small>' +
          r.when +
          '</small><b>' +
          (r.winner < 0 ? '平局' : r.cfg.team[r.winner].name + ' 获胜') +
          '</b><span>' +
          (r.length / FPS).toFixed(2) +
          ' s</span>' +
          (compact ? '' : '<em>查看回放 ▷</em>') +
          '</button>',
      )
      .join('');
  }
  async function records(content, arg, token) {
    if (!arg) {
      content.innerHTML =
        '<div class="garageTop"><div><h1>对局记录</h1><p>共 ' +
        data.matches.length +
        ' 场正式比赛 · 选择对局回看关键事件和飞行轨迹</p></div></div><div class="archiveList">' +
        (logList() || '<p>首场正式比赛结束后，回放会保存在这里。</p>') +
        '</div>';
    } else {
      const r = data.matches.find((x) => String(x.round) === arg);
      if (!r) return go('history');
      const replay = await post('replay', { id: r.id });
      if (token !== revision) return;
      start(replay.cfg, replay);
      content = get('recordRail');
      content.innerHTML =
        '<button class="back" data-open="history">← 全部对局记录</button><h2>第 ' +
        r.round +
        ' 局 · 回放</h2><p>规则 v' +
        replay.cfg.ruleset +
        '　/　' +
        (r.length / FPS).toFixed(2) +
        ' 秒</p><div>' +
        logList(true) +
        '</div>';
      content.querySelector('[data-round="' + r.round + '"]').classList.add('chosen');
    }
    content
      .querySelectorAll('[data-round]')
      .forEach((el) => (el.onclick = () => go('history', el.dataset.round)));
  }
  async function show(content, page, arg) {
    if (!online) {
      content.innerHTML =
        '<p>创建战机和实时比赛需要后端。请双击「启动比赛.cmd」，在浏览器中打开机库。</p><a href="http://127.0.0.1:8787/">打开本机比赛网页 ↗</a><div class="actions"><button class="secondary" data-open="new">本地训练</button></div>';
      return;
    }
    const token = ++revision;
    content.innerHTML = '<p>读取中…</p>';
    try {
      const fresh = await post('state');
      if (token !== revision) return;
      data = fresh;
      if (page === 'history') return await records(content, arg, token);
      const row = page === 'editor' && arg ? data.fighters.find((f) => f.key === arg) : null;
      const source = row ? await post('code', { key: row.key, v: row.v }) : null;
      if (token !== revision) return;
      panel(content, page, row, source);
    } catch (e) {
      if (token === revision) content.textContent = errorText(e);
    }
  }
  return { show, connect, leave, poll };
})();
