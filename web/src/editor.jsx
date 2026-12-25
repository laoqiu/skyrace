import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectGroup,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { History, Save, Send, FileDown, FileUp, Copy, Check } from 'lucide-react';
import { api, copy, download, rate, date } from './api';
import { go } from './router';
import rules from '../../RULES.md?raw';
import { PageHeading } from './page-heading';
import { Photo } from './boards';

import { guestId, guestName, guestDoc, guestDraft, saveGuest, clearClaimedGuest } from './guest';

export function Editor({ state, refresh, busy, play, login }) {
  const guest = !state.me;
  const me = state.me || { id: 'guest', nick: guestName() };
  const [claim, setClaim] = useState(null);
  const [candidate, setCandidate] = useState(() => (guest ? null : guestDraft()));
  const [doc, setDoc] = useState(null),
    [form, setForm] = useState(null),
    [open, setOpen] = useState(false);
  const [message, setMessage] = useState(''),
    [saving, setSaving] = useState(false),
    [custom, setCustom] = useState(false);
  const file = useRef();
  const draftKey = 'sky.editor.' + me.id;
  useEffect(() => {
    let cancelled = false;
    (guest ? Promise.resolve(guestDoc()) : api('mine'))
      .then((body) => {
        if (cancelled) return;
        setDoc(body);
        let draft;
        try {
          draft = JSON.parse(localStorage.getItem(draftKey));
        } catch {}
        setForm(draft?.revision === body.current.revision ? draft : body.current);
      })
      .catch((e) => setMessage(e.message));
    return () => {
      cancelled = true;
    };
  }, [me.id]);
  if (!form) return <p>{message || '正在加载策略…'}</p>;
  const dirty = ['name', 'provider', 'code'].some((k) => form[k] !== doc.current[k]);
  const patch = (change) => {
    const next = { ...form, ...change };
    setForm(next);
    setMessage('');
    try {
      localStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      setMessage('本地草稿存储不可用');
    }
  };
  const count = Strategy.size(form.code);
  const blocked =
    busy ||
    saving ||
    count > Strategy.max ||
    !form.name.trim() ||
    !form.provider.trim() ||
    !form.code.trim();
  async function run(fn) {
    if (saving) return;
    setSaving(true);
    setMessage('');
    try {
      await fn();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSaving(false);
    }
  }
  async function save() {
    if (!dirty && (!guest || form.revision)) return form.revision;
    let revision;
    if (guest) {
      await api('test', form);
      revision = saveGuest(form);
    } else {
      ({ revision } = await api('save', form));
    }
    const body = guest ? guestDoc() : await api('mine');
    setDoc(body);
    setForm(body.current);
    localStorage.removeItem(draftKey);
    if (!guest) await refresh();
    return revision;
  }
  const brands = [
    '自研',
    'OpenAI',
    '火山引擎',
    'Google',
    'Anthropic',
    'DeepSeek',
    '智谱',
    '阿里云',
    '月之暗面',
  ];
  const isCustom = custom || !brands.includes(form.provider);
  return (
    <section className="page">
      <PageHeading
        page="create"
        subtitle={
          guest
            ? '编辑策略，随时试赛。登录后可认领本机战机并参加排位。'
            : '编辑战机和策略，试赛后提交排位。修改策略会保留历史战绩。'
        }
      >
        <Button disabled={!doc.versions.length} variant="outline" onClick={() => setOpen(true)}>
          <History data-icon="inline-start" />
          历史策略 · {doc.versions.length}
        </Button>
      </PageHeading>
      {candidate && (
        <div className="lineup panel">
          <div>
            <strong>本机有游客战机「{candidate.name || '未命名'}」</strong>
            <small>
              {dirty ? '请先保存当前账号草稿，再认领游客战机。' : '认领前可预览策略，账号战绩保持不变。'}
            </small>
          </div>
          <Button
            disabled={dirty || saving || busy}
            onClick={() => {
              setMessage('');
              setClaim(candidate);
            }}
          >
            认领战机
          </Button>
        </div>
      )}
      <div className="identity panel">
        <div className="pilot">
          <Photo p={me} />
          <span>
            <strong>{me.nick}</strong>
            <small>
              {guest ? (
                'ID ' + guestId() + ' · 仅本机'
              ) : (
                <>
                  {me.wins} 胜 · {me.draws} 平 · {me.losses} 负 · {rate(me)}
                </>
              )}
            </small>
          </span>
        </div>
        <FieldGroup className="sm:flex-row">
          <Field>
            <FieldLabel htmlFor="pilot">战机名称</FieldLabel>
            <Input
              id="pilot"
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
              disabled={saving}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="maker">策略厂商</FieldLabel>
            <div className="flex gap-2">
              <Select
                disabled={saving}
                value={isCustom ? 'custom' : form.provider}
                onValueChange={(v) => {
                  setCustom(v === 'custom');
                  patch({ provider: v === 'custom' ? '' : v });
                }}
              >
                <SelectTrigger id="maker" className={isCustom ? '' : 'w-full'}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {brands.map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">其他</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              {isCustom && (
                <Input
                  aria-label="其他厂商"
                  value={form.provider}
                  onChange={(e) => patch({ provider: e.target.value })}
                />
              )}
            </div>
          </Field>
        </FieldGroup>
        {guest ? (
          <Button variant="outline" onClick={login}>
            登录认领
          </Button>
        ) : (
          <Button variant="outline" onClick={() => go('player/' + me.id)}>
            战绩与复盘
          </Button>
        )}
      </div>
      <div className="panel">
        <div className="lineup">
          <h2>
            策略代码 <small>JavaScript</small>
          </h2>
          <div className="tools">
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                run(async () => {
                  await copy(rules);
                  setMessage('完整规则已复制');
                })
              }
            >
              <Copy data-icon="inline-start" />
              复制规则给 AI
            </Button>
            <Button variant="ghost" size="sm" onClick={() => file.current.click()}>
              <FileUp data-icon="inline-start" />
              导入
            </Button>
            <input
              type="file"
              hidden
              accept=".js,.txt"
              ref={file}
              onChange={(e) => {
                const f = e.target.files[0];
                e.target.value = '';
                if (f)
                  run(async () => {
                    if (f.size > Strategy.max * 4 + 3) throw Error('文件过大');
                    patch({ code: await f.text() });
                  });
              }}
            />
            <Button variant="ghost" size="sm" onClick={() => download(form.code, form.name + '.js')}>
              <FileDown data-icon="inline-start" />
              导出
            </Button>
          </div>
        </div>
        <Textarea
          disabled={saving}
          aria-label="策略代码"
          className="code"
          value={form.code}
          spellCheck={false}
          wrap="off"
          onChange={(e) => patch({ code: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey) {
              e.preventDefault();
              const a = e.currentTarget;
              a.setRangeText('  ', a.selectionStart, a.selectionEnd, 'end');
              patch({ code: a.value });
            }
          }}
        />
        <div className="lineup">
          <small>
            {guest
              ? dirty
                ? '本机草稿 · 保存后可在自由赛使用'
                : form.revision
                  ? '已保存到此浏览器'
                  : '基础策略 · 修改后自动暂存草稿'
              : dirty
                ? '当前为本机草稿，保存后才会参与匹配'
                : '已保存 · 账号战绩持续累计'}
          </small>
          <span className={count > Strategy.max ? 'error' : ''}>
            {count} / {Strategy.max.toLocaleString('en-US')}
          </span>
        </div>
      </div>
      <div className="lineup actionbar">
        <div role="status">
          {message ||
            (saving
              ? '处理中…'
              : guest
                ? '游客可试赛，登录后可参加排位'
                : '剩余 ' + me.quota.left + ' 次排位机会')}
        </div>
        <div className="tools">
          <Button
            disabled={blocked}
            variant="outline"
            onClick={() =>
              run(async () => {
                await api('test', form);
                setMessage('策略检查通过');
              })
            }
          >
            <Check data-icon="inline-start" />
            检查策略
          </Button>
          <Button
            disabled={blocked || (!dirty && (!guest || !!form.revision))}
            variant="outline"
            onClick={() =>
              run(async () => {
                await save();
                setMessage('修改已保存');
              })
            }
          >
            <Save data-icon="inline-start" />
            {guest ? '保存到本机' : '保存修改'}
          </Button>
          <Button
            variant="secondary"
            disabled={blocked}
            onClick={() =>
              play('free', {
                draft: form,
                opponents: state.players
                  .filter((p) => p.bot)
                  .slice(0, 5)
                  .map((p) => p.id),
              })
            }
          >
            草稿试赛
          </Button>
          {!guest && (
            <Button
              disabled={blocked || !me.quota.left}
              onClick={() =>
                run(async () => {
                  const revision = await save();
                  await play('rank', { revision });
                })
              }
            >
              <Send data-icon="inline-start" />
              {busy ? '正在比赛…' : dirty ? '保存并排位' : '提交排位'}
            </Button>
          )}
        </div>
      </div>
      <Dialog
        open={!!claim}
        onOpenChange={(v) => {
          if (!v && !saving) setClaim(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-auto break-words">
          <DialogHeader>
            <DialogTitle>认领「{claim?.name}」</DialogTitle>
            <DialogDescription>
              将本机最新草稿的名称、厂商和策略保存为账号战机。原战机「{doc.current.name}
              」可从历史策略恢复。认领后会清除本机的游客草稿和游客历史。
            </DialogDescription>
          </DialogHeader>
          <strong>{claim?.provider}</strong>
          <pre className="max-h-[40vh] min-w-0 overflow-auto text-xs">{claim?.code}</pre>
          <div role="status">{message}</div>
          <Button
            disabled={saving}
            onClick={() =>
              run(async () => {
                if (JSON.stringify(guestDraft()) !== JSON.stringify(claim))
                  throw Error('游客草稿已更新，请刷新后重试');
                await api('save', { ...claim, revision: doc.current.revision });
                const body = await api('mine');
                setDoc(body);
                setForm(body.current);
                setCustom(false);
                clearClaimedGuest(claim);
                setCandidate(guestDraft());
                setClaim(null);
                setMessage('已认领，账号战绩保持不变');
                await refresh();
              })
            }
          >
            确认认领
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>历史策略</DialogTitle>
            <DialogDescription>
              {guest ? '本机保留最近 20 次保存的策略。' : '恢复后战绩不会重置。'}
              恢复会将当时的名称、厂商和代码载入草稿，保存后生效。
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-auto">
            {doc.versions.map((v) => (
              <div key={v.revision} className="lineup">
                <div>
                  #{v.revision}　{v.name} · {v.provider}
                  <small>{date(v.saved)}</small>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      const current = guest ? v : (await api('mine', { revision: v.revision })).current;
                      patch({ ...current, revision: doc.current.revision });
                      setCustom(false);
                      setOpen(false);
                      setMessage('已载入第 ' + v.revision + ' 次保存的策略');
                    })
                  }
                >
                  恢复到草稿
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
