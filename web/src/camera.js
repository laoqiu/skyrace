import Sky from '../../engine.js';
// Camera time is independent of the simulation clock, including while paused.
const wide = { zoom: 1, left: 0, top: 0 };
const duration = 560;
export function flightCamera(reducedMotion = false) {
  let current = wide,
    from = wide,
    start = -Infinity,
    subject = -1;
  const phase = (now) => Math.min(1, Math.max(0, (now - start) / duration));
  function view(now, frame, focus) {
    const pilot = frame.planes[focus];
    const id = pilot?.hp ? focus : -1;
    if (subject !== id) {
      from = current;
      start = reducedMotion ? -Infinity : now;
      subject = id;
    }
    const zoom = 1.65;
    const offset = (x, size) => Math.max(0, Math.min(size - size / zoom, x - size / (2 * zoom)));
    const target = id < 0 ? wide : { zoom, left: offset(pilot.x, Sky.W), top: offset(pilot.y, Sky.H) };
    const t = phase(now),
      mix = t * t * (3 - 2 * t);
    const blend = (k) => from[k] + (target[k] - from[k]) * mix;
    current = t === 1 ? target : { zoom: blend('zoom'), left: blend('left'), top: blend('top') };
    return current;
  }
  return {
    view,
    moving: (now) => phase(now) < 1,
    speed: (now) => 1 - 0.6 * Math.sin(Math.PI * phase(now)) ** 2,
  };
}
