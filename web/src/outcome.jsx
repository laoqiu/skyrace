import { Trophy, Equal, RotateCcw, ChartNoAxesCombined } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { duration } from './api';

export function Outcome({ game, replay, review, auto }) {
  const { winner, cfg, frames, length } = game;
  const pilot = cfg.team[winner];
  const planes = frames.at(-1).planes;
  const alive = planes.filter((p) => p.hp).length;
  const kills = planes[winner]?.kills;
  return (
    <div className="outcome" style={{ '--accent': pilot?.color || '#c7ccd9' }}>
      <div className="result-mark">{pilot ? <Trophy /> : <Equal />}</div>
      <div className="verdict">{pilot ? '本 局 获 胜' : '本 局 平 局'}</div>
      <strong>{pilot ? pilot.name : alive ? '时间耗尽' : '全员出局'}</strong>
      <div className="result-data">
        {duration(length)}　·　{pilot ? '击落 ' + kills + ' 架' : '存活 ' + alive + ' 架'}
      </div>
      <div className="tools">
        <Button variant="secondary" size="sm" onClick={replay}>
          <RotateCcw data-icon="inline-start" />
          重新播放
        </Button>
        {review && (
          <Button size="sm" onClick={review}>
            <ChartNoAxesCombined data-icon="inline-start" />
            对局复盘
          </Button>
        )}
      </div>
      {auto && <div className="next-timer" aria-label="即将自动播放下一场" />}
    </div>
  );
}
