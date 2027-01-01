// Gives the game the same live-room calls it has as a Claude artifact, backed by server.js.
{
  const players = new Map(), listeners = [];
  let id = null, key = null, mine = {}, dirty = false, sending = false, frame = 0;
  let name = ''; try { name = localStorage.getItem('bulwark-name') || ''; } catch {}
  const list = () => [...players.values()].map(p => ({ peer: p.id, by: p.id, isMe: p.id === id, sameTab: p.id === id, kind: 'viewer', guest: false, presence: p.presence }));
  const changed = () => { if (!frame) frame = setTimeout(() => { frame = 0; for (const f of listeners) f({ peers: list() }); }, 16); };
  const setMe = () => { if (id) players.set(id, { id, name, presence: mine }); };
  async function send() {
    if (sending || !dirty || !id) return;
    sending = true; dirty = false;
    try { await fetch('/live/state', { method: 'POST', body: JSON.stringify({ id, key, name, presence: mine }) }); } catch { dirty = true; }
    sending = false;
    if (dirty) setTimeout(send, 200);
  }
  const push = () => { dirty = true; setMe(); send(); };
  const live = new EventSource('/live');
  live.addEventListener('hello', e => { // also runs after a dropped connection comes back
    const d = JSON.parse(e.data);
    players.clear(); id = d.id; key = d.key;
    for (const p of d.players) players.set(p.id, p);
    push(); changed();
  });
  live.addEventListener('player', e => { const p = JSON.parse(e.data); players.set(p.id, p); changed(); });
  live.addEventListener('left', e => { players.delete(JSON.parse(e.data).id); changed(); });
  live.onerror = () => { id = null; players.clear(); changed(); };
  setInterval(() => { if (id) push(); }, 20000);

  const room = {
    peers: list,
    onPeers(f) { listeners.push(f); changed(); return () => listeners.splice(listeners.indexOf(f), 1); },
    async presence(patch) {
      mine = { ...mine, ...patch };
      for (const k in mine) if (mine[k] === null) delete mine[k];
      push();
    }
  };
  const user = { profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: players.get(i)?.name || '' }])) };
  window.claude = { use: async n => n === 'room' ? room : n === 'user' ? user : null };

  addEventListener('DOMContentLoaded', () => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.textContent = 'Your name '; label.style.cssText = 'display:block;margin-top:12px;font-weight:700';
    input.value = name; input.maxLength = 24; input.autocomplete = 'off'; input.placeholder = 'Shown to friends';
    input.style.cssText = 'font:inherit;font-weight:500;color:#f8f0da;background:#0d2623;border:2px solid #35655c;border-radius:8px;padding:8px 12px;width:min(220px,100%);margin-left:6px;user-select:text;-webkit-user-select:text';
    input.oninput = () => { name = input.value.trim(); try { localStorage.setItem('bulwark-name', name); } catch {} push(); };
    label.append(input); document.getElementById('here').after(label);
  });
}
