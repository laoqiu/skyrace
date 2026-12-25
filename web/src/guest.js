import Strategy from '../../strategy.js';
// Guest strategies live only in this browser. A trial sends one copy for simulation.
const savedKey = 'sky.guest.saved';
const draftKey = 'sky.editor.guest';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
// Keep one name through page changes, including when storage is unavailable.
const nameKey = 'sky.guest.name';
let temporaryName;
export function guestName() {
  const stored = read(nameKey);
  if (typeof stored === 'string' && /^游客-\d{4}$/.test(stored)) return stored;
  temporaryName ??= '游客-' + (1000 + Math.floor(Math.random() * 9000));
  try {
    localStorage.setItem(nameKey, JSON.stringify(temporaryName));
  } catch {}
  return temporaryName;
}

let transientId;
export function guestId() {
  const key = 'sky.guest.id';
  const saved = read(key);
  if (typeof saved === 'string' && /^[A-F0-9]{12}$/.test(saved)) return saved;
  transientId ??= Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
    b.toString(16).padStart(2, '0'),
  )
    .join('')
    .toUpperCase();
  try {
    localStorage.setItem(key, JSON.stringify(transientId));
  } catch {}
  return transientId;
}

export function guestDoc() {
  const versions = read(savedKey) || [];
  const current = versions[0] || {
    name: guestName(),
    provider: '自研',
    code: Strategy.examples[0].code,
    revision: 0,
  };
  return { current, versions };
}

export function guestDraft() {
  const draft = read(draftKey);
  const { current } = guestDoc();
  return draft?.revision === current.revision ? draft : current.revision ? current : null;
}

export function saveGuest(form) {
  const { current, versions } = guestDoc();
  if (form.revision !== current.revision) throw Error('游客战机已更改，请刷新后重试');
  const next = { ...form, saved: Date.now(), revision: current.revision + 1 };
  localStorage.setItem(savedKey, JSON.stringify([next, ...versions].slice(0, 20)));
  return next.revision;
}

export function clearClaimedGuest(snapshot) {
  if (JSON.stringify(guestDraft()) !== JSON.stringify(snapshot)) return;
  localStorage.removeItem(draftKey);
  localStorage.removeItem(savedKey);
}
