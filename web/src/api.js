export async function api(route, data = {}) {
  const r = await fetch('/api/' + route, {
    method: 'POST',
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json' },
  });
  const json = await r.json();
  if (!r.ok) throw Error(json.error || '无法访问比赛服务');
  return json;
}
export const duration = (t) => (t / 40).toFixed(2) + 's';
export const total = (p) => p.wins + p.draws + p.losses;
export const rate = (p) => (total(p) ? ((100 * p.wins) / total(p)).toFixed(1) + '%' : '—');
export const date = (t) =>
  typeof t === 'string' ? t : new Date(t).toLocaleString('zh-CN', { hour12: false });
export function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function copy(text) {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Some browsers only allow copying the current selection.
    }
  }
  const previous = document.activeElement;
  const input = document.createElement('textarea');
  input.readOnly = true;
  input.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  (previous?.closest('[role="dialog"]') || document.body).append(input);
  try {
    input.value = text;
    input.select();
    if (!document.execCommand('copy')) throw Error('复制失败，请手动复制。');
  } finally {
    input.remove();
    previous?.focus({ preventScroll: true });
  }
}
