import { Activity, Plane, Route } from 'lucide-react';
import React from 'react';

export function ReplayNotice({ message, error, retry }) {
  return (
    <div className="replay-notice" role={error ? 'alert' : 'status'}>
      {!error && <Plane aria-hidden="true" />}
      {error || message}
      {error && (
        <button type="button" className="rounded-md border px-3 py-1 hover:bg-accent" onClick={retry}>
          重试
        </button>
      )}
    </div>
  );
}

function Bars({ count }) {
  return Array.from({ length: count }, (_, i) => <i key={i} aria-hidden="true" />);
}

export function ReplayLoading({ review, lobby, ...notice }) {
  const stage = (
    <section className="stage">
      <div className="screen loading-screen">
        <ReplayNotice {...notice} />
      </div>
      <div className="controls">
        <Bars count={4} />
      </div>
    </section>
  );
  if (review)
    return (
      <div className="page recap placeholders">
        <div className="lineup">
          <h1>对局复盘</h1>
          <i />
        </div>
        <div className="tools">
          <Bars count={3} />
        </div>
        <div className="metrics">
          <Bars count={6} />
        </div>
        <div className="overview">
          <div className="loading-trace" />
          <i />
        </div>
        <div className="analysis">
          <div>
            <h2>关键时刻</h2>
            {stage}
          </div>
          <section className="panel">
            <h2>策略复盘</h2>
            <Bars count={3} />
          </section>
        </div>
      </div>
    );
  return (
    <div className="watch placeholders">
      <div className="mainview">
        <div className="lineup">
          <h2>
            <Activity />
            观赛大厅
          </h2>
          <div className="tools">
            {lobby && (
              <>
                <i className="square" />
                <i className="square" />
              </>
            )}
            <Bars count={2} />
          </div>
        </div>
        {stage}
        <div className="roster">
          <Bars count={6} />
        </div>
      </div>
      <aside className="telemetry">
        <section className="panel feed">
          <div className="lineup">
            <h2>
              <Activity />
              对局动态
            </h2>
          </div>
          <div className="moments">
            <Bars count={7} />
          </div>
        </section>
        <section className="panel flight-data">
          <div className="lineup">
            <h2>
              <Route />
              轨迹与数据
            </h2>
            <i />
          </div>
          <div className="loading-trace" />
          <div className="flight-numbers">
            <Bars count={3} />
          </div>
        </section>
      </aside>
    </div>
  );
}
