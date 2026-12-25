import { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, Plane } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function MatchProgress({ match, dismiss }) {
  const [open, setOpen] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const { mode, phase, seconds, count, error, started } = match;
  const ranked = mode === 'rank';
  const title = ranked ? '排位赛' : '自由赛';
  const step = phase === 'battle' ? 1 : phase === 'replay' ? 2 : 0;
  const labels = [ranked ? '匹配对手' : '准备战机', '策略对战', '载入回放'];
  const headline = [
    phase === 'saving' ? '正在保存战机' : ranked ? '正在匹配对手' : '正在准备战机',
    '战机正在交战',
    '正在载入回放',
  ][step];

  useEffect(() => {
    if (error) return;
    const timer = setInterval(() => setElapsed(Math.floor((performance.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [started, error]);

  if (!open && !error)
    return (
      <Button className="match-mini" onClick={() => setOpen(true)}>
        <Plane />
        {title} · {headline} · {elapsed}s
      </Button>
    );

  return (
    <Dialog open onOpenChange={(value) => (error ? dismiss() : setOpen(value))}>
      <DialogContent className="match-dialog sm:max-w-sm" showCloseButton={false}>
        <div className="lineup">
          <span className="match-label">
            {error ? <AlertCircle /> : <Plane />} {title}
            {count && <small>· {count} 架战机</small>}
          </span>
          {!error && (
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              收起 <ChevronDown />
            </Button>
          )}
        </div>
        <div className="lineup">
          <DialogTitle aria-live="polite">{error ? '比赛请求遇到问题' : headline}</DialogTitle>
          {!error && <small>已等待 {elapsed} 秒</small>}
        </div>
        {!error && (
          <div
            className="match-track"
            role="progressbar"
            aria-label={headline}
            aria-valuetext={labels[step] + '，第 ' + (step + 1) + ' 阶段，共 3 阶段'}
          >
            {labels.map((label, i) => (
              <span key={label} className={i < step ? 'past' : i === step ? 'active' : ''}>
                {label}
              </span>
            ))}
          </div>
        )}
        <DialogDescription>
          {error ||
            (step === 1 && seconds
              ? '对局已进行 ' + seconds + ' 秒，结束后自动播放。'
              : '准备好后将自动播放本场比赛。')}
          {!error && (
            <small>
              {ranked ? '本场计入排位战绩，结算后消耗 1 次机会。' : '本场不计战绩，不消耗排位机会。'}
            </small>
          )}
        </DialogDescription>
        {error && <Button onClick={dismiss}>返回</Button>}
      </DialogContent>
    </Dialog>
  );
}
