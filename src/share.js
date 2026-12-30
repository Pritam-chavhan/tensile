// Share a set of strings as a link: geometry is stored relative to the
// screen in the URL hash, so it works on any screen size and needs no server.

const toB64Url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export function encodeShare({ strings, scale, w, h }) {
  const data = { v: 1, sc: scale, s: strings.slice(0, 40).map((x) => x.toJSON(w, h)) };
  return `t=${toB64Url(JSON.stringify(data))}`;
}

export function decodeShare(hash) {
  const m = /[#&]t=([A-Za-z0-9_-]+)/.exec(hash || '');
  if (!m) return null;
  try {
    const data = JSON.parse(fromB64Url(m[1]));
    if (data.v !== 1 || !Array.isArray(data.s)) return null;
    const strings = data.s
      .filter((q) => Array.isArray(q) && q.length === 4 && q.every((n) => typeof n === 'number' && n >= -0.2 && n <= 1.2))
      .slice(0, 40);
    return { scale: typeof data.sc === 'string' ? data.sc : 'hirajoshi', strings };
  } catch {
    return null;
  }
}
