import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { ReplayLoading } from './replay-loading';
import { useReplay } from './use-replay';
import { MatchProgress } from './match-progress';
import { RulesDialog } from './rules-dialog';
import { ArrowUpRight, ChevronDown, Zap } from 'lucide-react';
import { api } from './api';
import { currentPage, followLink, go, onNavigation } from './router';
import { Photo, Board, Free, Profile } from './boards';
import { guestDoc, guestName } from './guest';
import './main.css';

import { Navigation } from './navigation';
const loadEditor = () => import('./editor');
const Editor = lazy(loadEditor);
const loadViewer = () => import('./viewer');
const Viewer = lazy(() =>
  loadViewer().catch(() => ({
    default: ({ review, autoplay }) => (
      <ReplayLoading
        lobby={autoplay}
        review={review}
        error="播放组件加载失败，请重新载入页面。"
        retry={() => location.reload()}
      />
    ),
  })),
);
function Tickets({ state }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { left, next, cap } = state.me.quota;
  const seconds = next ? Math.ceil(Math.max(0, next - now - state.offset) / 1000) : 0;
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
  return (
    <div className="quota" title="每 3 小时补 1 次，最多 30 次。被匹配不扣机会。">
      <Zap />
      {left}/{cap}
      <small>{next ? clock : '已满'}</small>
    </div>
  );
}
function App() {
  const [path, setPath] = useState(currentPage);
  const [page, arg] = path.split('/');
  const [state, setState] = useState(),
    [match, setMatch] = useState(null),
    [error, setError] = useState('');
  const [login, setLogin] = useState(false),
    [trial, setTrial] = useState();
  const [round, setRound] = useState(0),
    [cycle, setCycle] = useState(0);
  const busy = !!match && !match.error;
  const submitting = useRef(false);
  const serial = useRef(0);
  const lobby = !page;
  const explicit = ['replay', 'archive', 'review'].includes(page);
  // Load the engine alongside the match request, never on a standings-only visit.
  useEffect(() => {
    if (lobby || explicit) loadViewer().catch(() => {});
    if (page === 'create') loadEditor().catch(() => {});
  }, [lobby, explicit, page]);
  async function refresh() {
    const request = ++serial.current;
    const fresh = await api('state');
    if (serial.current === request) setState({ ...fresh, offset: fresh.now - Date.now() });
    return fresh;
  }
  useEffect(() => {
    const change = () => {
      setPath(currentPage());
      setError('');
      setLogin(false);
      setRound(0);
      window.scrollTo(0, 0);
    };
    const unsubscribe = onNavigation(change);
    const update = () => refresh().catch((e) => setError(e.message));
    update();
    const timer = setInterval(update, 15000);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);
  const newest = state?.recent[0]?.round;
  useEffect(() => {
    if (lobby && !round && newest) setRound(newest);
  }, [lobby, round, newest]);
  const selected = round || newest;
  const key = explicit
    ? (page === 'review' ? 'replay' : page) + '/' + arg
    : lobby && state
      ? selected
        ? 'replay/' + selected
        : 'demo'
      : '';
  const { record, setRecord, preload, failure, retry } = useReplay(key);
  async function play(mode, params, save) {
    if (submitting.current) return;
    submitting.current = true;
    const update = (event) => setMatch((m) => ({ ...m, ...event }));
    setMatch({
      mode,
      count: params.opponents ? params.opponents.length + 1 : null,
      phase: save ? 'saving' : 'prepare',
      started: performance.now(),
    });
    setError('');
    loadViewer().catch(() => {});
    let rankedRound;
    try {
      const nonce =
        crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint8Array(18)), (v) =>
          v.toString(16).padStart(2, '0'),
        ).join('');
      const profile = state.me
        ? { revision: state.me.revision }
        : { draft: guestDoc().current, guestName: guestName() };
      if (save) {
        profile.revision = await save();
        update({ phase: 'prepare' });
      }
      const result = await api(mode, { ...profile, ...params, nonce }, update);
      update({ phase: 'replay' });
      if (mode === 'rank') {
        rankedRound = result.round;
        refresh().catch((e) => setError(e.message));
        const [value] = await Promise.all([api('replay', { round: rankedRound }), loadViewer()]);
        const key = 'replay/' + rankedRound;
        setRecord({ key, value });
        go(key);
      } else {
        await loadViewer();
        setTrial(result);
        go('trial');
      }
      setMatch(null);
    } catch (e) {
      update({
        error: rankedRound ? '第 ' + rankedRound + ' 场已计分，可稍后从最近比赛查看回放。' : e.message,
      });
    } finally {
      submitting.current = false;
    }
  }
  async function sign(method) {
    try {
      await api(method);
      setLogin(false);
      await refresh();
      go(method === 'logout' ? '' : 'create');
    } catch (e) {
      setError(e.message);
    }
  }
  const { me, recent = [] } = state || {};
  function adjacent(step) {
    const index = recent.findIndex((v) => v.round === selected);
    return recent[index < 0 ? 0 : (index + step + recent.length) % recent.length]?.round;
  }
  const move = (step) => {
    const target = adjacent(step);
    if (target === selected) setCycle((i) => i + 1);
    else setRound(target);
  };
  const pending = key && key !== record?.key;
  const notice = {
    message: !state
      ? '连接空域中…'
      : key === 'demo'
        ? '正在准备官方演示赛…'
        : key
          ? '正在载入第 ' + key.split('/')[1] + ' 场…'
          : '正在载入战局…',
    error: !state ? error : failure,
    retry: !state
      ? () => {
          setError('');
          refresh().catch((e) => setError(e.message));
        }
      : retry,
  };
  const loading =
    lobby || explicit || page === 'trial' ? (
      <ReplayLoading lobby={lobby} review={page === 'review'} {...notice} />
    ) : (
      <p role="status">载入中…</p>
    );
  const viewer = () => {
    if (page === 'trial' && !trial) return <Button onClick={() => go('free')}>重新开始自由赛</Button>;
    if (pending && !record?.value) return loading;
    if (key && record?.missing) {
      return (
        <div className="lineup panel">
          <p>这场比赛已不再提供回放。</p>
          <Button
            variant="outline"
            onClick={() => {
              setRound(newest || 0);
              go('');
            }}
          >
            观看最近比赛
          </Button>
        </div>
      );
    }
    const replay = page === 'trial' ? trial : key ? record.value : null;
    return (
      <Viewer
        key={`${record?.key || path}:${cycle}`}
        loading={pending ? notice : null}
        preload={lobby && recent.length > 1 ? () => preload(adjacent(1)) : null}
        state={state}
        record={replay}
        review={page === 'review'}
        autoplay={lobby}
        next={lobby && recent.length ? () => move(1) : null}
        back={lobby && recent.length ? () => move(-1) : null}
      />
    );
  };
  return (
    <>
      <header>
        <div className="shell headerbar">
          <Navigation
            active={explicit ? '' : page}
            onLink={(event) => {
              if (followLink(event) && event.currentTarget.pathname === '/' && lobby) {
                if (selected === newest) setCycle((v) => v + 1);
                setRound(newest || 0);
              }
            }}
          />
          <div className="tools">
            <RulesDialog />
            <Button asChild variant="ghost" size="sm">
              <a
                className="github-link"
                href="https://github.com/laoqiu/skyrace"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub 项目仓库（在新标签页打开）"
              >
                GitHub
                <ArrowUpRight className="hideNarrow" aria-hidden="true" />
              </a>
            </Button>
            {!state ? (
              <span className="account-placeholder" aria-hidden="true" />
            ) : me ? (
              <>
                <Tickets state={state} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost">
                      <Photo p={me} />
                      <span className="hideNarrow max-w-28 truncate">{me.nick}</span>
                      <ChevronDown data-icon="inline-end" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      {me.accountHint && (
                        <DropdownMenuLabel className="max-w-56 truncate">
                          {me.accountHint}
                        </DropdownMenuLabel>
                      )}
                      <DropdownMenuItem onSelect={() => go('create')}>编辑战机</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => go('player/' + me.id)}>
                        我的战绩
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => sign('logout')}>退出登录</DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <Button onClick={() => setLogin(true)}>登录参赛</Button>
            )}
          </div>
        </div>
      </header>
      <main className="shell">
        {error && (state || !(lobby || explicit || page === 'trial')) && (
          <div className="error" role="alert">
            {error}{' '}
            <Button variant="ghost" onClick={() => setError('')}>
              关闭
            </Button>
          </div>
        )}
        <Suspense fallback={loading}>
          {!state ? (
            loading
          ) : page === 'create' ? (
            <Editor
              key={me?.id || 'guest'}
              state={state}
              refresh={refresh}
              busy={busy}
              play={play}
              login={() => setLogin(true)}
            />
          ) : page === 'free' ? (
            <Free key={arg} initial={arg} play={play} state={state} busy={busy} />
          ) : page === 'leaders' ? (
            <Board state={state} />
          ) : page === 'player' ? (
            <Profile key={arg} id={arg} state={state} />
          ) : (
            viewer()
          )}
        </Suspense>
      </main>
      <footer className="shell site-info">
        <span>
          SKYRACE 空域对决 · 用 JavaScript 编写战机策略，在六机排位中对战，回看航迹和关键时刻。
        </span>
        <a href="/privacy.html">隐私说明</a>
      </footer>
      {match && <MatchProgress match={match} dismiss={() => setMatch(null)} />}
      {state && (
        <Dialog open={login} onOpenChange={setLogin}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>登录 SKYRACE</DialogTitle>
              <DialogDescription>
                登录后可认领游客战机、保存策略并参加排位。昵称和头像会公开展示。排行榜显示脱敏邮箱（如
                m***@e***.com），没有邮箱时显示站内 ID。
              </DialogDescription>
            </DialogHeader>
            {['github', 'google']
              .filter((key) => state.providers.includes(key))
              .map((key) => (
                <Button key={key} variant="outline" onClick={() => location.assign('/auth/' + key)}>
                  使用 {key === 'github' ? 'GitHub' : 'Google'} 登录
                </Button>
              ))}
            <a className="privacy-link" href="/privacy.html" target="_blank" rel="noreferrer">
              了解登录信息的使用方式 ↗
            </a>
            {!state.providers.length && !state.local && (
              <p>暂时无法登录，你仍可以使用游客战机参加自由赛。</p>
            )}
            {state.local && <Button onClick={() => sign('local')}>本机体验账号</Button>}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
