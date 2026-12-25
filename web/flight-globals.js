window.Strategy = Strategy;
window.sfx = {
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
