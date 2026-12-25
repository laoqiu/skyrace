'use strict';
let ac,
  enabled = false,
  master,
  noise;
function audio() {
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 0.7, ac.sampleRate);
    const v = noise.getChannelData(0);
    for (let j = 0; j < v.length; j++) v[j] = Math.random() * 2 - 1;
  }
  ac.resume();
  enabled = true;
  master.gain.value = 0.44;
}
function sound(type) {
  if (type === 'echo') return;
  if (type === 'spread') type = 'shot';
  if (!enabled) return;
  const tones = {
    shot: [680, 110, 0.084, 0.086],
    ping: [1180, 780, 0.068, 0.055],
    bump: [112, 38, 0.18, 0.22],
    hit: [190, 43, 0.13, 0.22],
    boom: [140, 28, 0.48, 0.34],
    shatter: [266, 58, 0.28, 0.19],
    guard: [780, 190, 0.2, 0.1],
    loot: [680, 1100, 0.16, 0.12],
    shield: [330, 660, 0.23, 0.13],
    boost: [180, 520, 0.24, 0.13],
    laser: [1600, 80, 0.24, 0.15],
    rewind: [1100, 180, 0.4, 0.12],
  };
  const [start, end, len, volume] = tones[type] || tones.hit;
  const now = ac.currentTime,
    env = ac.createGain(),
    osc = ac.createOscillator();
  osc.type = ['shot', 'laser', 'boost'].includes(type) ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(start, now);
  osc.frequency.exponentialRampToValueAtTime(end, now + len);
  env.gain.setValueAtTime(volume, now);
  env.gain.exponentialRampToValueAtTime(0.0001, now + len);
  osc.connect(env).connect(master);
  osc.start(now);
  osc.stop(now + len);
  if (['shot', 'hit', 'bump', 'boom', 'shatter', 'boost'].includes(type)) {
    const src = ac.createBufferSource(),
      filter = ac.createBiquadFilter();
    src.buffer = noise;
    filter.frequency.value = type === 'boom' ? 580 : type === 'shot' ? 2300 : 1450;
    src.connect(filter).connect(env);
    src.start(now);
    src.stop(now + len);
  }
}
if (typeof module !== 'undefined') {
  module.exports = {
    play: sound,
    toggle() {
      if (enabled) {
        enabled = false;
        master.gain.value = 0;
      } else {
        audio();
      }
      return enabled;
    },
    active: () => enabled,
  };
}
