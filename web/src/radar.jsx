import { useMemo } from 'react';
function summarize(id, list) {
  let wins = 0,
    hits = 0,
    shots = 0,
    kills = 0,
    items = 0,
    life = 0,
    length = 0;
  for (const m of list) {
    const index = m.cfg.team.findIndex((p) => p.key === id);
    const p = m.stats[index];
    if (index === m.winner) wins++;
    hits += p.hits;
    shots += p.shots;
    kills += p.kills;
    items += p.items;
    life += p.death || m.length;
    length += m.length;
  }
  const pct = (a, b) => Math.min(100, Math.round((100 * a) / (b || 1)));
  return [
    pct(wins, list.length),
    pct(hits, shots),
    pct(kills, 5 * list.length),
    pct(items, list.length),
    pct(life, length),
  ];
}
export function Radar({ id, list }) {
  const data = useMemo(() => summarize(id, list), [id, list]);
  const point = (i, r) => [
    166 + Math.sin((i * 2 * Math.PI) / 5) * r,
    119 - Math.cos((i * 2 * Math.PI) / 5) * r,
  ];
  const shape = (values) => values.map((v, i) => point(i, v * 0.77).join(',')).join(' ');
  const labels = ['胜率', '命中', '击落', '拾取', '生存'];
  return (
    <section className="panel radar">
      <svg viewBox="0 0 332 230" role="img" aria-label="五维战力图">
        {[25, 50, 75, 100].map((x) => (
          <polygon key={x} fill="none" stroke="#414149" points={shape(labels.map(() => x))} />
        ))}
        {labels.map((k, i) => {
          const [x, y] = point(i, 109);
          return (
            <g key={k}>
              <path stroke="#414149" d={'M166 119L' + point(i, 77).join(' ')} />
              <text x={x} y={y + 5} fill="currentColor" textAnchor="middle" fontSize="12">
                {k} {data[i]}
              </text>
            </g>
          );
        })}
        <polygon
          fill="var(--primary)"
          fillOpacity=".24"
          stroke="var(--primary)"
          strokeWidth="2"
          points={shape(data)}
        />
        {data.map((r, i) => {
          const [cx, cy] = point(i, r * 0.77);
          return <circle key={i} cx={cx} cy={cy} r="3" fill="var(--primary)" />;
        })}
      </svg>
      <div>
        <h2>五维战力图</h2>
        <p>
          取最近 {list.length} 场排位，单轴最高 100 分。胜率含平局，命中率按普通弹计算。击落按场均 5
          架折算，拾取按场均 1 件封顶。生存按总存活时间占总局时的比例计算。
        </p>
      </div>
    </section>
  );
}
