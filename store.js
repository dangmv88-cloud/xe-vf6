/* Lưu dữ liệu trên máy, hàng chờ khi mất mạng và đồng bộ với Google Sheet. */
(function () {
  'use strict';
  const K = 'vf6.';
  const get = (k, d) => { try { const v = localStorage.getItem(K + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { if (v == null) localStorage.removeItem(K + k); else localStorage.setItem(K + k, JSON.stringify(v)); };
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('');
  const KEYS = { trip: ['d', 's', 'e', 'src', 'reg', 'inc', 'tip', 'bonus', 'toll', 'km', 'note'], cost: ['d', 'type', 'amt', 'note'] };
  const LIST = { trip: 'trips', cost: 'costs' };
  const nn = v => (v === undefined || v === '' ? null : v);
  const same = (kind, a, b) => KEYS[kind].every(k => { const x = nn(a[k]), y = nn(b[k]); return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 1e-6 : x === y; });
  const pick = (kind, o) => Object.fromEntries(KEYS[kind].map(k => [k, nn(o[k])]));

  const S = { conn: null, base: null, queue: [], failed: [], view: null, status: 'idle', error: '', last: 0 };
  const subs = [];
  const emit = () => { S.view = S.base ? build(S.base, S.queue) : null; subs.forEach(f => f()); };
  const load = () => { S.conn = get('conn', null); S.base = get('base', null); S.queue = get('queue', []); S.failed = get('failed', []); S.last = get('last', 0); };

  // Dữ liệu hiển thị = dữ liệu đã đồng bộ + các thao tác đang chờ
  function build(base, queue) {
    const v = { trips: base.trips.map(t => ({ ...t, uid: 'r' + t.row })), costs: base.costs.map(t => ({ ...t, uid: 'r' + t.row })), settings: { ...base.settings }, capacity: base.capacity };
    queue.forEach(op => {
      if (op.kind === 'settings') { v.settings = mergeSet(v.settings, op.after); return; }
      const list = v[LIST[op.kind]];
      if (op.act === 'add') { list.push({ ...op.after, row: null, uid: 'o' + op.id, op: op.id }); return; }
      let i = list.findIndex(x => x.uid === op.target && same(op.kind, x, op.before));
      if (i < 0) i = list.findIndex(x => same(op.kind, x, op.before));
      if (i < 0) return;
      if (op.act === 'delete') list.splice(i, 1); else list[i] = { ...list[i], ...op.after, op: op.id };
    });
    return v;
  }
  function mergeSet(st, a) {
    const r = { ...st, ...a };
    r.fixed = a.fixed ? st.fixed.map((f, i) => ({ ...f, year: a.fixed[i] })) : st.fixed;
    return r;
  }

  function commit() {
    if (S.conn && S.conn.demo) { // xem thử: chỉ lưu trên máy này
      const v = build(S.base, S.queue);
      ['trips', 'costs'].forEach(k => { let m = Math.max(1, ...v[k].map(x => x.row || 0)); v[k] = v[k].map(({ uid, op, ...x }) => ({ ...x, row: x.row || ++m })); });
      S.base = v; S.queue = []; put('base', v);
    }
    put('queue', S.queue); emit();
    if (S.conn && !S.conn.demo) sync();
  }
  const fresh = item => item && item.op && S.queue.find(o => o.id === item.op && !o.sent);

  function save(kind, item, values) {
    const after = pick(kind, values);
    if (!item) S.queue.push({ id: uid(), kind, act: 'add', after });
    else {
      if (same(kind, item, after)) return;
      const f = fresh(item);
      if (f) f.after = after;
      else S.queue.push({ id: uid(), kind, act: 'update', target: item.uid, row: item.row, before: pick(kind, item), after });
    }
    commit();
  }
  function remove(kind, item) {
    const f = fresh(item);
    if (f && f.act === 'add') S.queue = S.queue.filter(o => o !== f);
    else if (f) { f.act = 'delete'; delete f.after; }
    else S.queue.push({ id: uid(), kind, act: 'delete', target: item.uid, row: item.row, before: pick(kind, item) });
    commit();
  }
  function saveSettings(a) {
    const f = S.queue.find(o => o.kind === 'settings' && !o.sent);
    if (f) Object.assign(f.after, a); else S.queue.push({ id: uid(), kind: 'settings', after: a });
    commit();
  }

  async function call(conn, ops) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 60000);
    try {
      const r = await fetch(conn.u, { method: 'POST', body: JSON.stringify({ key: conn.k, ops }), signal: ac.signal, credentials: 'omit', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
      const text = await r.text();
      try { return JSON.parse(text); } catch (e) { return { ok: false, error: 'format' }; }
    } finally { clearTimeout(timer); }
  }
  const MSG = {
    auth: 'Mã kết nối không còn đúng. Hãy lấy mã mới trong Google Sheet.',
    format: 'Google Sheet trả về nội dung lạ. Kiểm tra lại bước triển khai: Ai có quyền truy cập phải là "Bất kỳ ai".',
    busy: 'Google Sheet đang bận, app sẽ tự thử lại.',
    server: 'Google Sheet báo lỗi: '
  };

  let running = false, again = false, retry = null;
  async function sync() {
    if (!S.conn || S.conn.demo) return;
    if (running) { again = true; return; }
    if (!navigator.onLine) { S.status = 'offline'; emit(); return; }
    running = true; clearTimeout(retry); S.status = 'syncing'; emit();
    const conn = S.conn, sent = S.queue.slice(0, 50);
    sent.forEach(o => { o.sent = true; }); put('queue', S.queue);
    try {
      const r = await call(conn, sent.map(({ sent: _, target, ...o }) => o));
      if (S.conn !== conn) return;
      if (r.ok) {
        const res = new Map(r.results.map(x => [x.id, x]));
        sent.forEach(o => { const x = res.get(o.id); if (x && !x.ok) S.failed.push({ ...o, error: x.error }); });
        S.queue = S.queue.filter(o => !res.has(o.id));
        S.base = r.data; S.last = Date.now(); S.status = 'idle'; S.error = '';
        put('failed', S.failed); put('base', S.base); put('queue', S.queue); put('last', S.last);
        if (S.queue.length) again = true;
      } else {
        S.status = 'error'; S.error = (MSG[r.error] || 'Có lỗi khi đồng bộ.') + (r.error === 'server' ? r.message : '');
        if (r.error === 'busy') retry = setTimeout(sync, 6000);
      }
    } catch (e) {
      S.status = navigator.onLine ? 'error' : 'offline'; S.error = 'Chưa kết nối được với Google Sheet, app sẽ tự thử lại.';
      retry = setTimeout(sync, 20000);
    } finally {
      running = false; emit();
      if (again) { again = false; sync(); }
    }
  }

  function parseCode(code) {
    const m = /^VF6\.([\w-]+)$/.exec(code.replace(/\s+/g, ''));
    if (!m) return null;
    try {
      const o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
      const u = new URL(o.u);
      const local = ['localhost', '127.0.0.1'].includes(location.hostname) && u.origin === location.origin;
      if (!local && !(u.origin === 'https://script.google.com' && u.pathname.endsWith('/exec'))) return null;
      return typeof o.k === 'string' && o.k ? { u: o.u, k: o.k } : null;
    } catch (e) { return null; }
  }
  const makeCode = () => 'VF6.' + btoa(JSON.stringify({ u: S.conn.u, k: S.conn.k })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function connect(code) {
    const c = parseCode(code);
    if (!c) return 'Mã chưa đúng. Hãy sao chép toàn bộ mã, bắt đầu bằng "VF6."';
    let r;
    try { r = await call(c, []); } catch (e) { return 'Không kết nối được. Kiểm tra mạng rồi thử lại.'; }
    if (!r.ok) return (MSG[r.error] || 'Có lỗi khi kết nối.') + (r.error === 'server' ? r.message : '');
    S.conn = c; S.base = r.data; S.queue = []; S.failed = []; S.last = Date.now(); S.status = 'idle'; S.error = '';
    put('conn', c); put('base', S.base); put('queue', []); put('failed', []); put('last', S.last);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    emit(); return '';
  }
  function demo() { S.conn = { demo: true }; S.base = sampleData(); S.queue = []; S.failed = []; put('conn', S.conn); put('base', S.base); put('queue', []); emit(); }
  function disconnect() { ['conn', 'base', 'queue', 'failed', 'last', 'active', 'drafts', 'pin', 'dismiss'].forEach(k => put(k, null)); load(); S.status = 'idle'; S.error = ''; emit(); }
  function retryFailed(id) {
    const f = S.failed.find(o => o.id === id); if (!f) return;
    const { error, sent, ...op } = f; op.id = uid(); S.queue.push(op); dropFailed(id); commit();
  }
  function dropFailed(id) { S.failed = S.failed.filter(o => o.id !== id); put('failed', S.failed); emit(); }

  load(); S.view = S.base ? build(S.base, S.queue) : null;
  addEventListener('online', sync);
  addEventListener('offline', () => { if (S.conn && !S.conn.demo) { S.status = 'offline'; emit(); } });
  addEventListener('storage', e => { if (e.key && e.key.startsWith(K) && !running) { load(); emit(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 90000);

  window.Store = { S, get, put, on: f => subs.push(f), save, remove, saveSettings, sync, connect, demo, disconnect, makeCode, retryFailed, dropFailed };
})();
