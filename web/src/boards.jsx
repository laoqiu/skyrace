import { useEffect, useState } from 'react';
import { guestDoc } from './guest';
import styles from '../../racers/styles.json';
import guests from '../../racers/guests.json';

import { Radar } from './radar';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field, FieldLabel } from '@/components/ui/field';
import { PageHeading } from './page-heading';
import { ChevronRight, Plane, Play, ArrowUpRight } from 'lucide-react';
import { api, date, duration, rate, total } from './api';
import { go } from './router';
const guestStyles = new Map(
  Object.keys(guests).flatMap((id) => styles.map((style) => [id + '-' + style.id, style.name])),
);

export function Photo({ p }) {
  return (
    <Avatar>
      <AvatarImage src={p.avatar || undefined} alt={p.nick} />
      <AvatarFallback>{p.bot ? <Plane /> : Array.from(p.nick)[0]}</AvatarFallback>
    </Avatar>
  );
}
export function publicLabel(p) {
  if (p.bot) return p.nick;
  if (p.publicEmail) return p.publicEmail;
  const id = p.id.replaceAll('-', '').slice(0, 12).toUpperCase();
  return (p.simulated ? 'AI · ' : '') + 'ID ' + id;
}
export function Pilot({ p }) {
  return (
    <button className="pilot" onClick={() => go('player/' + p.id)}>
      <Photo p={p} />
      <span>
        <strong>{p.name}</strong>
        <small title={publicLabel(p)}>{publicLabel(p)}</small>
      </span>
    </button>
  );
}
export function Board({ state }) {
  const [search, setSearch] = useState('');
  const rows = state.players
    .filter(total)
    .map((p, i) => ({ ...p, rank: i + 1 }))
    .filter((p) =>
      [p.name, p.nick, publicLabel(p)].join(' ').toLowerCase().includes(search.toLowerCase()),
    );
  return (
    <section className="page">
      <PageHeading
        page="leaders"
        subtitle="按排位胜率排序，胜率相同时胜场多的在前。点击战机查看战绩与复盘。"
      >
        <Input
          className="max-w-56"
          placeholder="搜索战机或作者"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </PageHeading>
      <Table>
        <TableHeader>
          <TableRow>
            {['#', '战机 / 作者', '胜', '平', '负', '胜率', '操作'].map((v) => (
              <TableHead key={v}>{v}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <i>{p.rank}</i>
              </TableCell>
              <TableCell>
                <Pilot p={p} />
              </TableCell>
              <TableCell>
                <strong>{p.wins}</strong>
              </TableCell>
              <TableCell>{p.draws}</TableCell>
              <TableCell>{p.losses}</TableCell>
              <TableCell>{rate(p)}</TableCell>

              <TableCell>
                {p.id === state.me?.id ? (
                  <Button variant="outline" onClick={() => go('create')}>
                    我的战机
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => go('free/' + p.id)}>
                    自由对战
                    <ArrowUpRight data-icon="inline-end" />
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!rows.length && <div className="quiet">{search ? '没有找到符合条件的战机' : '暂无排位成绩'}</div>}
    </section>
  );
}
export function Records({ list, legacy = false, showResult = false, onSelect }) {
  return (
    <div>
      {list.map((r) => (
        <button
          className="record"
          key={r.round}
          onClick={() =>
            onSelect ? onSelect(r, legacy) : go((legacy ? 'archive/' : 'replay/') + r.round)
          }
        >
          <Play />
          <strong>第 {r.round} 局</strong>
          <span className="truncate">
            {showResult
              ? r.winner < 0
                ? '平局'
                : r.cfg.team[r.winner].name + ' 获胜'
              : r.cfg.team.map((p) => p.name).join('　·　')}
          </span>
          <small>{duration(r.length)}</small>
          <time>{date(r.when)}</time>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
export function Profile({ state, id }) {
  const p = state.players.find((v) => v.id === id);
  const [list, setList] = useState([]),
    [error, setError] = useState('');
  const load = async (before) => {
    try {
      const records = await api('history', { id, before });
      setList((old) => (before ? [...old, ...records] : records));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, [id]);
  if (!p) return <p>战机不存在</p>;
  return (
    <section className="page">
      <div className="lineup">
        <Pilot p={p} />
        <Button onClick={() => go(id === state.me?.id ? 'create' : 'free/' + p.id)}>
          {id === state.me?.id ? '继续优化' : '自由对战'}
        </Button>
      </div>
      <div className="metrics">
        {[
          ['排位', total(p)],
          ['胜', p.wins],
          ['平', p.draws],
          ['负', p.losses],
          ['胜率', rate(p)],
          ['厂商', p.provider],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {p.simulated ? (
        <p className="text-sm text-muted-foreground">
          AI 模拟游客 · {guestStyles.get(p.simulatedSlot) || '自主策略'} ·
          由模型生成策略，按正式排位规则计分。
        </p>
      ) : null}
      {list.length > 0 && <Radar id={id} list={list.slice(0, 30)} />}
      <h2>排位记录</h2>
      <Records list={list} showResult />
      {error || (!list.length && '暂无排位记录')}
      {list.length < total(p) && (
        <Button variant="outline" onClick={() => load(list.at(-1)?.round)}>
          加载更早
        </Button>
      )}
    </section>
  );
}
export function Free({ state, initial, play, busy }) {
  const [chosen, setChosen] = useState(initial ? [initial] : []),
    [filter, setFilter] = useState('');
  const others = state.players.filter((p) => p.id !== state.me?.id);
  const toggle = (id) => setChosen((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  return (
    <section className="page">
      <PageHeading
        page="free"
        subtitle={
          <>
            为{state.me ? '战机' : '游客战机'}「{state.me?.name || guestDoc().current.name}」选择 1 至 15
            名对手。
          </>
        }
      >
        <Badge variant="secondary">不计分 · 不消耗机会</Badge>
      </PageHeading>
      <div className="tools free-search">
        <Input
          className="max-w-64"
          placeholder="搜索战机或作者"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button
          variant="outline"
          onClick={() =>
            setChosen(
              others
                .filter((p) => p.bot)
                .slice(0, 5)
                .map((p) => p.id),
            )
          }
        >
          选五架陪练
        </Button>
        <Button variant="ghost" onClick={() => setChosen([])}>
          清空
        </Button>
      </div>
      <div className="choices">
        {others
          .filter((p) =>
            [p.name, p.nick, publicLabel(p)].join(' ').toLowerCase().includes(filter.toLowerCase()),
          )
          .map((p) => (
            <Field orientation="horizontal" key={p.id}>
              <FieldLabel className="pick">
                <Checkbox
                  checked={chosen.includes(p.id)}
                  disabled={!chosen.includes(p.id) && chosen.length === 15}
                  onCheckedChange={() => toggle(p.id)}
                />
                <Photo p={p} />
                <span>
                  {p.name}
                  <small>
                    {publicLabel(p)} · {p.wins} 胜
                  </small>
                </span>
              </FieldLabel>
            </Field>
          ))}
      </div>
      <div className="lineup">
        <small>已选 {chosen.length} / 15</small>
        <Button
          size="lg"
          disabled={busy || !chosen.length}
          onClick={() => play('free', { opponents: chosen })}
        >
          {busy ? '正在计算…' : '开始自由赛'}
        </Button>
      </div>
    </section>
  );
}
