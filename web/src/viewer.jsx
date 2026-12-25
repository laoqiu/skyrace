import Sky from '../../engine.js';
import createArt from '../../draw.js';
import sfx from '../../audio.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Expand,
  SkipForward,
  SkipBack,
  Crosshair,
  Download,
  Activity,
  Route,
  History,
  ChevronRight,
} from 'lucide-react';
import { flightCamera } from './camera';
import { reconstruct, report } from './analysis';
import { duration, copy, download } from './api';
import { go } from './router';
import { ReplayNotice } from './replay-loading';
import { Recent } from './recent';
import { Outcome } from './outcome';

function Menu({ label, value, options, onChange }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map(([k, v]) => (
            <SelectItem key={k} value={String(k)}>
              {v}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
function Events({ events, jump }) {
  return (
    <div className="moments">
      {events.map((e, i) => (
        <button key={i} onClick={() => jump(e.t)}>
          <time>{duration(e.t)}</time>
          <span>{e.text}</span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
function ZoneStatus({ zone, tick }) {
  if (!zone) return null;
  const seconds = Math.ceil((zone.nextAt - tick) / Sky.FPS);
  const text = zone.closed ? '全域危险' : zone.moving ? '安全区收缩中' : seconds + 's 后缩圈';
  return (
    <span className="zone-status" title="圈外推进速度减半，每秒损失 2 点耐久">
      {text}
    </span>
  );
}
function Track({ game, tick, focus }) {
  const ref = useRef();
  const art = useMemo(() => createArt(document.createElement('canvas'), Sky), []);
  useEffect(() => {
    art.trace(ref.current, game.frames, tick, game.cfg.team, focus);
  }, [game, tick, focus]);
  return <canvas ref={ref} width="600" height="380" aria-label="轨迹与数据" />;
}
export default function Viewer({
  record,
  state,
  autoplay,
  next,
  back,
  review = false,
  loading,
  preload,
}) {
  const game = useMemo(() => reconstruct(record), [record]);
  const {
    length,
    frames,
    cfg: { team },
    winner,
  } = game;
  const [tick, setTick] = useState(0),
    [playing, setPlaying] = useState(!review),
    [speed, setSpeed] = useState(1);
  const [focus, setFocus] = useState(-1),
    [sound, setSound] = useState(sfx.active()),
    [active, setActive] = useState(() =>
      Math.max(
        0,
        team.findIndex((p) => p.key && p.key === state.me?.id),
      ),
    ),
    [msg, setMsg] = useState('');
  const [localReview, setLocalReview] = useState(false);
  const ranked = Boolean(record?.round && !record.legacy);
  const recap = ranked ? review : localReview;
  const [recentOpen, setRecentOpen] = useState(false);
  const waiting = !!loading;
  const advance = useRef(next);
  advance.current = next;
  const stage = useRef(),
    canvas = useRef(),
    art = useRef(),
    time = useRef(0);
  const camera = useMemo(
    () => flightCamera(matchMedia('(prefers-reduced-motion: reduce)').matches),
    [game, recap],
  );
  const data = useMemo(() => report(game, active), [game, active]);
  const frame = frames[tick],
    ended = tick === length;
  const pilot = frame.planes[active];
  const seek = (t, resume) => {
    art.current?.resetLabels();
    time.current = Math.max(0, Math.min(length, t));
    setTick(time.current);
    setPlaying(!!resume);
  };
  const jump = (t) => {
    seek(t - 40, true);
    stage.current.scrollIntoView({ block: 'center' });
  };
  const toggle = () => (ended ? seek(0, true) : setPlaying((v) => !v));
  function changeRecap() {
    if (document.fullscreenElement) document.exitFullscreen();
    if (ranked) go((recap ? 'replay/' : 'review/') + record.round);
    else setLocalReview(!recap);
    setPlaying(false);
    setFocus(-1);
    setMsg('');
    window.scrollTo(0, 0);
  }
  useLayoutEffect(() => {
    if (recap) setPlaying(false);
    art.current = createArt(canvas.current, Sky);
  }, [game, recap]);
  useLayoutEffect(() => {
    let request;
    const render = (now) => {
      const shake = frame.fx?.some((e) => e.type === 'boom') ? 3 : 0;
      const view = camera.view(now, frame, focus);
      const fading = art.current.draw(frames, tick, team, focus, focus >= 0, shake, view, now);
      if (fading || camera.moving(now)) request = requestAnimationFrame(render);
    };
    render(performance.now());
    return () => cancelAnimationFrame(request);
  }, [camera, tick, focus]);
  useEffect(() => {
    if (!playing || recentOpen || waiting) return;
    let start = performance.now(),
      request,
      remaining = 0;
    function step(now) {
      remaining += document.hidden ? 0 : (Math.min(120, now - start) * speed * camera.speed(now)) / 25;
      start = now;
      while (remaining >= 1 && time.current < length) {
        remaining--;
        time.current++;
        if (sound) for (const e of frames[time.current].fx || []) sfx.play(e.type);
      }
      setTick(time.current);
      if (time.current >= length) setPlaying(false);
      else request = requestAnimationFrame(step);
    }
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [playing, speed, game, sound, recentOpen, camera, waiting]);
  useEffect(() => {
    if (ended && !waiting && !recap) preload?.();
  }, [ended, waiting, recap, preload]);
  useEffect(() => {
    if (!ended || !autoplay || recap || recentOpen || waiting) return;
    const timer = setTimeout(() => {
      if (advance.current) advance.current();
      else seek(0, true);
    }, 6000);
    return () => clearTimeout(timer);
  }, [ended, autoplay, recap, recentOpen, waiting]);
  useEffect(() => {
    const key = (e) => {
      if (waiting || recentOpen || e.target.closest('button,input,textarea,[role=dialog],[role=option]'))
        return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(time.current + (e.key === 'ArrowRight' ? 80 : -80), playing);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  function follow(id) {
    if (id >= 0 && !frame.planes[id].hp) jump(frame.planes[id].death);
    if (id >= 0) setActive(id);
    setFocus(id === focus ? -1 : id);
  }
  const title = record?.friendly
    ? '自由试赛'
    : record && !record.demo
      ? (record.legacy ? '历史比赛' : '排位赛') + ' #' + record.round
      : '官方演示赛';
  const player = (
    <section className="stage" ref={stage}>
      <div className="screen">
        <canvas
          ref={canvas}
          width="1200"
          height="760"
          aria-label="战斗回放"
          onClick={(e) => {
            const rect = e.target.getBoundingClientRect();
            if (focus >= 0) {
              follow(-1);
              return;
            }
            const x = ((e.clientX - rect.left) * 1200) / rect.width,
              y = ((e.clientY - rect.top) * 760) / rect.height;
            const p = frame.planes.find((p) => p.hp && Sky.dist(p, { x, y }) < 32);
            if (p) follow(p.id);
          }}
        />
        {!waiting && (
          <div className="status">
            <i />
            {ended ? '已结束' : playing ? '回放中' : '已暂停'}　{frame.planes.filter((p) => p.hp).length}{' '}
            / {team.length}
            {!ended && <ZoneStatus zone={frame.zone} tick={tick} />}
          </div>
        )}
        {loading && <ReplayNotice {...loading} />}
        {ended && (
          <Outcome
            game={game}
            replay={() => seek(0, true)}
            review={recap ? null : changeRecap}
            auto={autoplay && !recap && !recentOpen && !waiting}
          />
        )}
      </div>
      <div className="controls" inert={waiting}>
        <Button size="icon-sm" aria-label={playing ? '暂停' : '播放'} onClick={toggle}>
          {playing ? <Pause /> : <Play />}
        </Button>
        <time>{duration(tick)}</time>
        <input
          type="range"
          aria-label="播放位置"
          min="0"
          max={length}
          value={tick}
          onChange={(e) => seek(+e.target.value, playing)}
        />
        <time>{duration(length)}</time>
        <Button
          variant="ghost"
          size="icon-sm"
          title="音效"
          aria-label="音效"
          onClick={() => setSound(sfx.toggle())}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          title="播放速度"
          onClick={() => setSpeed({ 1: 1.5, 1.5: 2, 2: 0.5, 0.5: 1 }[speed])}
        >
          {speed}×
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="跟拍或全景"
          aria-label="跟拍或全景"
          onClick={() => follow(focus < 0 ? (frame.planes.find((p) => p.hp)?.id ?? 0) : -1)}
        >
          <Crosshair />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="全屏"
          onClick={() =>
            document.fullscreenElement ? document.exitFullscreen() : stage.current.requestFullscreen()
          }
        >
          <Expand />
        </Button>
      </div>
    </section>
  );
  const trace = <Track game={game} tick={recap ? length : tick} focus={active} />;
  if (recap)
    return (
      <div className="page recap">
        <div className="lineup">
          <h1>对局复盘</h1>
          <Button onClick={changeRecap} variant="outline">
            返回回放 ↗
          </Button>
        </div>
        <div className="tools">
          {record?.round && !record.legacy && state.recent.some((r) => r.round === record.round) ? (
            <Menu
              label="选择排位场次"
              value={record.round}
              options={state.recent.map((r) => [r.round, '排位赛 #' + r.round])}
              onChange={(v) => go('review/' + v)}
            />
          ) : (
            <Badge variant="outline">{title}</Badge>
          )}
          <Menu
            label="复盘战机"
            value={active}
            options={team.map((p, i) => [i, p.name])}
            onChange={(i) => {
              setActive(i);
              setFocus(-1);
              setMsg('');
            }}
          />
          <Button
            variant="ghost"
            onClick={() => download(data.text, title + '-' + team[active].name + '.txt')}
          >
            <Download data-icon="inline-start" />
            保存战报
          </Button>
        </div>
        <div className="metrics">
          {data.metrics.map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <div className="overview">
          {trace}
          <div>
            <h2 style={{ color: team[active].color }}>{team[active].name}</h2>
            <p>{data.overview}</p>
          </div>
        </div>
        <div className="analysis">
          <div>
            <h2>关键时刻</h2>
            {player}
            <Events events={data.moments} jump={jump} />
          </div>
          <section className="panel">
            <h2>策略复盘</h2>
            <p>{data.tip}</p>
            <Button
              className="w-full"
              onClick={async () => {
                try {
                  await copy(data.text);
                  setMsg('已复制战报');
                } catch (e) {
                  setMsg(e.message);
                }
              }}
            >
              复制复盘数据给 AI
            </Button>
            <p>{msg || '建议由本局数据生成。复制内容不包含策略源码。'}</p>
            {state.me?.id === team[active].key && (
              <Button onClick={() => go('create')} variant="outline">
                继续优化
              </Button>
            )}
          </section>
        </div>
      </div>
    );
  return (
    <>
      <div className="watch">
        <div className="mainview">
          <div className="lineup">
            <h2>
              <Activity />
              {title}
            </h2>
            <div className="tools">
              {autoplay && record && !record.demo && <small>最近 {state.recent.length} 场循环</small>}
              {back && (
                <Button size="icon-sm" variant="outline" aria-label="上一场" onClick={back}>
                  <SkipBack />
                </Button>
              )}
              {next && (
                <Button size="icon-sm" variant="outline" aria-label="下一场" onClick={next}>
                  <SkipForward />
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setRecentOpen(true)}>
                <History data-icon="inline-start" />
                最近比赛
              </Button>
              <Button size="sm" variant="outline" disabled={waiting} onClick={changeRecap}>
                对局复盘 ↗
              </Button>
            </div>
          </div>
          {player}
          <div className="roster" inert={waiting}>
            {team.map((p, i) => (
              <button
                key={i}
                onClick={() => follow(i)}
                style={{ color: p.color, opacity: frame.planes[i].hp ? 1 : 0.52 }}
              >
                <span className="truncate">{p.name}</span>
                <b>
                  {!!frame.planes[i].hp && Sky.outside(frame.planes[i], frame.zone) && (
                    <span className="zone-warning" title="速度减半，持续损失耐久">
                      圈外{' '}
                    </span>
                  )}
                  {frame.planes[i].hp || '出局'}
                </b>
                <div>
                  <i style={{ width: frame.planes[i].hp + '%' }} />
                </div>
              </button>
            ))}
          </div>
        </div>
        <aside className="telemetry" inert={waiting}>
          <section className="panel feed">
            <div className="lineup">
              <h2>
                <Activity />
                对局动态
              </h2>
              <small>场上剩余 {frame.planes.filter((p) => p.hp).length} 架</small>
            </div>
            <Events events={game.events.filter((e) => e.t <= tick).reverse()} jump={jump} />
          </section>
          <section className="panel flight-data">
            <div className="lineup">
              <h2>
                <Route />
                轨迹与数据
              </h2>
              <Menu
                label="查看战机数据"
                value={active}
                options={team.map((p, i) => [i, p.name])}
                onChange={(i) => {
                  setActive(i);
                  if (focus >= 0) setFocus(-1);
                }}
              />
            </div>
            {trace}
            <div className="flight-numbers" style={{ color: team[active].color }}>
              <div>
                <small>飞行距离</small>
                {Math.round(pilot.path)}
              </div>
              <div>
                <small>命中 / 发射</small>
                {pilot.hits} / {pilot.shots}
              </div>
              <div>
                <small>击落</small>
                {pilot.kills}
              </div>
              <div>
                <small>拾取</small>
                {pilot.items}
              </div>
            </div>
          </section>
        </aside>
      </div>
      {recentOpen && (
        <Recent
          archive={state.archive}
          close={() => setRecentOpen(false)}
          select={(r, legacy) => {
            setRecentOpen(false);
            const route = (legacy ? 'archive/' : 'replay/') + r.round;
            if (location.pathname === '/' + route) seek(0, true);
            else go(route);
          }}
        />
      )}
    </>
  );
}
