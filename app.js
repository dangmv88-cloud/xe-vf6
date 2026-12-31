(function () {
  'use strict';
  const { S, get, put } = Store, { esc, money, short, percent, nf, nf1 } = Charts;
  const $ = (q, r) => (r || document).querySelector(q), $$ = (q, r) => [...(r || document).querySelectorAll(q)];
  const app = $('#app'), sheet = $('#sheet');
  const p2 = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return Calc.ser(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const hm = m => (m == null ? '' : p2(Math.floor(m / 60)) + ':' + p2(m % 60));
  const unhm = s => (/^\d\d:\d\d/.test(s) ? +s.slice(0, 2) * 60 + +s.slice(3, 5) : null);
  const iso = s => { if (s == null) return ''; const p = Calc.parts(s); return p.y + '-' + p2(p.m) + '-' + p2(p.d); };
  const unIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? Calc.ser(+m[1], +m[2], +m[3]) : null; };
  const dmy = s => { const p = Calc.parts(s); return p2(p.d) + '/' + p2(p.m) + '/' + p.y; };
  const digits = s => { const x = String(s).replace(/\D/g, ''); return x ? Math.min(+x, 1e11) : null; };
  const dec = s => { const x = String(s).trim().replace(/\s/g, '').replace(',', '.'); return x === '' ? null : /^\d*\.?\d*$/.test(x) && x !== '.' ? +x : NaN; };

  const I = {
    home: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/>', car: '<path d="M5 16V11l2-5h10l2 5v5M3 16h18v2H3zM7 18v2M17 18v2M5 11h14M8 14h.01M16 14h.01"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>', cost: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', plus: '<path d="M12 5v14M5 12h14"/>', play: '<path d="M8 5l11 7-11 7z"/>', stop: '<path d="M7 7h10v10H7z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', pdf: '<path d="M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>', lock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/>', user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20c0-4 3-6 7-6s7 2 7 6"/>', bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1 1H5zM10 21h4"/>', back: '<path d="M20 6H9l-6 6 6 6h11zM12 10l4 4M16 10l-4 4"/>'
  };
  const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

  /* ---------- Trạng thái màn hình ---------- */
  const t0 = Calc.parts(today());
  const ui = { page: 'home', y: t0.y, m: t0.m, src: Calc.ALL, span: 'm', q: '', all: false, tab: 'cmp' };
  let locked = !!get('pin', null), charts = [], lastR = null;
  const PAGES = [['home', 'Tổng quan', 'home'], ['trips', 'Chuyến xe', 'car'], ['stats', 'Phân tích', 'chart'], ['costs', 'Chi phí', 'cost'], ['set', 'Thiết lập', 'gear']];
  const report = () => Calc.report(S.view, { y: ui.y, m: ui.m, src: ui.src, today: today() });

  const applyTheme = () => {
    const t = get('theme', 'auto'), dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name=theme-color]').content = dark ? '#0a0e13' : '#f3f5f7';
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); render(); });
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const C = () => ({ c1: css('--c1'), c2: css('--c2'), c3: css('--c3'), c4: css('--c4'), goal: css('--ink2') });

  let toastT;
  const toast = m => { const el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); };

  /* ---------- Mảnh ghép ---------- */
  function delta(v, label, inv, pts) {
    if (v == null) return `<span class="delta">${label} –</span>`;
    const up = v > 0, zero = Math.abs(v) < 5e-5, good = zero ? '' : up !== !!inv ? 'up' : 'down';
    return `<span class="delta ${good}">${label} ${zero ? '' : up ? '▲ ' : '▼ '}${nf1.format(Math.abs(v) * 100)}${pts ? ' điểm' : '%'}</span>`;
  }
  const deltas = (r, k, inv, pts) => {
    const f = pts ? ((a, b) => (r.now.trips && b.trips ? a[k] - b[k] : null)) : ((a, b) => Calc.pct(a[k], b[k]));
    return ui.span === 'y' ? `<div class="deltas">${pts ? delta(r.ytdPrev.trips ? r.ytd[k] - r.ytdPrev[k] : null, 'Cùng kỳ', inv, 1) : delta(Calc.pct(r.ytd[k], r.ytdPrev[k]), 'Cùng kỳ', inv)}</div>`
      : `<div class="deltas">${delta(f(r.now, r.prev), 'T.trước', inv, pts)}${delta(f(r.now, r.same), 'Cùng kỳ', inv, pts)}</div>`;
  };
  const LEVEL = { good: ['Dự kiến đạt', 'good'], near: ['Gần đạt', 'warn'], bad: ['Chưa đạt', 'crit'], none: ['Chưa có mục tiêu', ''] };
  const badge = (t, c) => `<span class="badge ${c}">${t}</span>`;
  const chartCard = (id, title, o, cls) => { o.title = title; charts.push([id, o]); return `<section class="card ${cls || ''}"><h3>${title}</h3>${Charts.legend(o.series)}<div class="chart" id="${id}" style="height:${o.height || 220}px"></div>${Charts.table(o)}</section>`; };

  function filterBar(noSrc) {
    const src = noSrc ? '' : `<div class="chips" role="group" aria-label="Nguồn khách">${[Calc.ALL, ...S.view.settings.sources].map(s => `<button class="chip ${ui.src === s ? 'on' : ''}" data-act="src" data-v="${esc(s)}" aria-pressed="${ui.src === s}">${esc(s)}</button>`).join('')}</div>`;
    return `<div class="filters"><div class="month"><button data-act="month" data-v="-1" aria-label="Tháng trước">${ic('left')}</button><button class="cur" data-act="months" data-v="${ui.y}" aria-label="Chọn tháng, đang xem tháng ${ui.m}/${ui.y}">Tháng ${ui.m}/${ui.y}</button><button data-act="month" data-v="1" aria-label="Tháng sau">${ic('right')}</button></div>${src}</div>`;
  }

  /* ---------- Nhắc nhập liệu ---------- */
  function notices() {
    const v = S.view, st = v.settings, t = today(), out = [], dis = get('dismiss', {});
    S.failed.forEach(f => out.push({ id: 'f' + f.id, crit: 1, text: `Chưa ghi được ${f.kind === 'settings' ? 'thiết lập' : f.kind === 'trip' ? 'chuyến' : 'chi phí'}${f.after && f.after.d ? ' ngày ' + dmy(f.after.d) : ''}: ${f.error}.`, btn: [['Thử lại', 'retry', f.id], ['Bỏ', 'drop', f.id]] }));
    if (S.status === 'error') out.push({ id: 'err', crit: 1, text: S.error, btn: [['Thử lại', 'sync', '']] });
    const a = get('active', null);
    if (a && (t - a.d) * 1440 + nowMin() - a.s > 480) out.push({ id: 'act', text: `Chuyến ${a.src} bắt đầu lúc ${hm(a.s)} ngày ${dmy(a.d)} vẫn đang chạy. Bạn quên bấm Kết thúc?`, btn: [['Kết thúc', 'finish', '']] });
    // Tiền sạc: nhắc từ 2 ngày cuối tháng, cho mọi tháng có chuyến trong 3 tháng gần nhất
    for (let k = 0; k < 3; k++) {
      const m = Calc.addMonths(Calc.monthStart(t), -k), e = Calc.monthEnd(m);
      if (m < (st.startMonth || 0) || t < e - 1) continue;
      if (v.trips.some(x => x.d >= m && x.d <= e) && !v.costs.some(c => c.type === st.costTypes[0] && c.d >= m && c.d <= e && c.amt > 0)) { const p = Calc.parts(m); out.push({ id: 'ch' + m, text: `Chưa ghi tiền sạc tháng ${p.m}/${p.y} nên lãi đang cao hơn thực tế.`, btn: [['Ghi tiền sạc', 'charge', e]] }); }
    }
    const miss = v.trips.filter(x => x.d == null || !x.src || !(x.km > 0) || !(Calc.hours(x) > 0) || !(x.inc > 0));
    if (miss.length) out.push({ id: 'miss' + miss.length, text: `${miss.length} chuyến còn thiếu ngày, nguồn khách, thu nhập, số km hoặc giờ.`, btn: [['Xem', 'missing', '']] });
    if (!st.fixed.some(f => f.year > 0)) out.push({ id: 'fix', text: 'Chưa điền chi phí cố định, nên lãi ròng đang bằng lãi vận hành.', btn: [['Điền', 'go', 'set']] });
    if (v.trips.length > v.capacity.trips - 200) out.push({ id: 'cap', text: `Sheet Chuyến xe đã dùng ${nf.format(v.trips.length)}/${nf.format(v.capacity.trips)} dòng, sắp đầy.`, btn: [] });
    return out.filter(n => n.crit || dis[n.id] !== t);
  }
  const noticeHtml = () => { const l = notices(); return l.length ? `<section class="notices" aria-label="Nhắc việc">${l.map(n => `<div class="notice ${n.crit ? 'crit' : ''}">${ic('bell')}<p>${esc(n.text)}</p>${n.btn.map(b => `<button class="link" data-act="${b[1]}" data-v="${esc(b[2])}">${b[0]}</button>`).join('')}${n.crit ? '' : `<button class="icon" data-act="dismiss" data-v="${esc(n.id)}" aria-label="Ẩn đến mai">${ic('x')}</button>`}</div>`).join('')}</section>` : ''; };

  /* ---------- Tổng quan ---------- */
  function alerts(r) {
    const st = S.view.settings, lv = l => LEVEL[l], g = r.goal, q = r.check, d1 = Calc.pct(r.now.perKm, r.prev.perKm), d2 = Calc.pct(r.now.costKm, r.prev.costKm);
    const goalTxt = (now, fc, t) => (t ? `Đã đạt ${percent(now / t)}, theo tốc độ hiện tại dự kiến đạt ${percent(fc / t)}.` : 'Chưa có mục tiêu cho kỳ này.');
    const cmp = v => (v < 0 ? 'Giảm ' : 'Tăng ') + percent(Math.abs(v)) + ' so với tháng trước; ngưỡng là ';
    const miss = q.noDate + q.noSrc + q.noKm + q.noTime + q.badCost;
    return [
      ['Mục tiêu tháng', ...lv(g.monthLevel), goalTxt(r.now.rev, g.monthFc, g.month)],
      ['Mục tiêu năm', ...lv(g.yearLevel), goalTxt(r.ytd.rev, g.yearFc, g.year)],
      ['Lãi ròng', ...(r.now.net > 0 ? ['Có lãi', 'good'] : ['Chưa có lãi', 'crit']), `Tháng này ${money(r.now.net)}, lũy kế năm ${money(r.ytd.net)}.`],
      ['Doanh thu/km', ...(d1 == null ? ['Chưa có số liệu', ''] : d1 < -st.warnRev ? ['Cần chú ý', 'warn'] : ['Bình thường', 'good']), d1 == null ? 'Tháng trước chưa có số liệu để so sánh.' : cmp(d1) + 'giảm ' + percent(st.warnRev) + '.'],
      ['Chi phí chạy xe/km', ...(d2 == null ? ['Chưa có số liệu', ''] : d2 > st.warnCost ? ['Cần chú ý', 'warn'] : ['Bình thường', 'good']), d2 == null ? 'Tháng trước chưa có số liệu để so sánh.' : cmp(d2) + 'tăng ' + percent(st.warnCost) + '.'],
      ['Tiền sạc', ...(q.charge > 0 ? ['Đã ghi', 'good'] : ['Cần chú ý', 'warn']), q.charge > 0 ? `Đã ghi ${money(q.charge)} trong kỳ.` : 'Chưa ghi tiền sạc của kỳ này nên lãi đang cao hơn thực tế.'],
      ['Dữ liệu nhập', ...(miss ? ['Cần chú ý', 'warn'] : ['Đủ', 'good']), miss ? `Chuyến thiếu ngày: ${q.noDate}, nguồn khách: ${q.noSrc}, km: ${q.noKm}, giờ: ${q.noTime}. Chi phí thiếu ngày hoặc loại: ${q.badCost}.` : 'Các chuyến và chi phí trong kỳ đã đủ thông tin.']
    ];
  }
  function home() {
    const r = lastR = report(), y = ui.span === 'y', p = y ? r.ytd : r.now, g = r.goal, goal = y ? g.year : g.month, fc = y ? g.yearFc : g.monthFc, lv = LEVEL[y ? g.yearLevel : g.monthLevel], c = C();
    const share = v => (p.rev ? percent(v / p.rev) + ' doanh thu' : '');
    const card = (t, v, sub, k, inv, ico) => `<section class="card kpi"><h3>${ic(ico)}${t}</h3><strong>${v}</strong><small>${sub}</small>${deltas(r, k, inv)}</section>`;
    const mini = (t, v, sub, k, inv, pts) => `<div class="mini"><h4>${t}</h4><strong>${v}</strong><small>${sub}</small>${deltas(r, k, inv, pts)}</div>`;
    const lab = r.daily.filter(d => d.exists), n = lab.length;
    return `${head('Tổng quan', `<div class="seg" role="group" aria-label="Kỳ xem"><button data-act="span" data-v="m" class="${y ? '' : 'on'}">Tháng</button><button data-act="span" data-v="y" class="${y ? 'on' : ''}">Lũy kế năm</button></div>`)}
    ${filterBar()}${noticeHtml()}
    <div class="bento">
      <section class="card hero"><h3>Doanh thu ${y ? 'năm ' + ui.y : 'tháng ' + ui.m + '/' + ui.y}</h3><strong>${money(p.rev)}</strong>
        <div class="bar ${lv[1]}" role="img" aria-label="Đã đạt ${percent(goal ? p.rev / goal : 0)} mục tiêu"><i style="width:${goal ? Math.min(100, p.rev / goal * 100) : 0}%"></i></div>
        <div class="row"><span>Đã đạt <b>${goal ? percent(p.rev / goal) : '–'}</b></span><span>Mục tiêu <b>${goal ? money(goal) : '–'}</b></span></div>
        <div class="row"><span>Dự kiến <b>${money(fc)}</b></span>${badge(lv[0], lv[1])}</div>${deltas(r, 'rev')}</section>
      ${card('Tổng chi phí', money(p.cost), `Cố định ${money(p.fixed)}`, 'cost', true, 'cost')}
      ${card('Lãi vận hành', money(p.op), share(p.op) || 'Chưa trừ chi phí cố định', 'op', false, 'chart')}
      ${card('Lãi ròng', money(p.net), share(p.net) || 'Đã trừ chi phí cố định', 'net', false, 'chart')}
      ${card('Số chuyến', nf.format(p.trips), `${p.days} ngày chạy`, 'trips', false, 'car')}
      ${chartCard('ch-day', 'Doanh thu từng ngày trong tháng', { type: 'bar', labels: lab.map(d => String(d.day)), tipLabel: l => 'Ngày ' + l + '/' + ui.m, series: [{ name: 'Doanh thu', color: c.c1, values: lab.map(d => d.rev) }] }, 'w6')}
      ${chartCard('ch-cum', 'Cộng dồn trong tháng so với mục tiêu', { type: 'line', labels: lab.map(d => String(d.day)), tipLabel: l => 'Đến ngày ' + l, series: [{ name: 'Tháng này', color: c.c1, values: lab.map(d => d.cum) }, { name: 'Tháng trước', color: c.c2, values: r.daily.slice(0, n).map(d => d.cumPrev) }, { name: 'Mục tiêu', color: c.goal, dash: 1, values: lab.map(d => d.goal) }] }, 'w6')}
      <section class="card w12"><h3>Hiệu quả chạy xe</h3><div class="minis">
        ${mini('Doanh thu/chuyến', money(p.perTrip), `${nf1.format(p.trips ? p.km / p.trips : 0)} km/chuyến`, 'perTrip')}
        ${mini('Doanh thu/km', money(p.perKm), `${nf1.format(p.km)} km có khách`, 'perKm')}
        ${mini('Lãi vận hành/km', money(p.opKm), `Chi phí ${money(p.costKm)}/km`, 'opKm')}
        ${mini('Doanh thu/giờ', money(p.perHour), `${nf1.format(p.hours)} giờ chạy`, 'perHour')}
        ${mini('Doanh thu/ngày chạy', money(p.perDay), `${p.days} ngày chạy`, 'perDay')}</div></section>
      <section class="card w6"><h3>Khách quen</h3><div class="minis two">
        ${mini('Chuyến khách quen', nf.format(p.regTrips), `Khách mới: ${p.newTrips} chuyến`, 'regTrips')}
        ${mini('Tỷ lệ chuyến', percent(p.regRate), `Trên ${p.trips} chuyến`, 'regRate', false, 1)}
        ${mini('Doanh thu khách quen', money(p.regRev), `${percent(p.regShare)} tổng doanh thu`, 'regRev')}
        ${mini('Doanh thu/chuyến', money(p.regPer), `Khách mới: ${money(p.newPer)}`, 'regPer')}</div></section>
      <section class="card w6"><h3>Cảnh báo tháng ${ui.m}/${ui.y}</h3><ul class="alerts">${alerts(r).map(a => `<li><div><b>${a[0]}</b>${badge(a[1], a[2])}</div><p>${esc(a[3])}</p></li>`).join('')}</ul></section>
    </div>`;
  }

  /* ---------- Phân tích ---------- */
  const VS = r => [['now', 'Tháng này'], ['prev', 'Tháng trước'], ['same', 'Cùng kỳ'], ['ytd', 'Lũy kế năm'], ['ytdPrev', 'LK cùng kỳ']];
  function cmpTable(r, rows) {
    const d = (a, b, x) => { if (x.pts) return b.trips && a.trips ? delta(x.f(a) - x.f(b), '', x.inv, 1) : '–'; const v = Calc.pct(x.f(a), x.f(b)); return v == null ? '–' : delta(v, '', x.inv); };
    return `<div class="scroll"><table class="cmp"><thead><tr><th>Chỉ số</th><th>Tháng này</th><th>Tháng trước</th><th>So T.trước</th><th>Cùng kỳ</th><th>So cùng kỳ</th><th>Lũy kế năm</th><th>LK cùng kỳ</th><th>So LK</th></tr></thead><tbody>${rows.map(x => `<tr class="${x.total ? 'total' : ''}"><th>${esc(x.name)}</th><td>${x.fmt(x.f(r.now))}</td><td>${x.fmt(x.f(r.prev))}</td><td>${d(r.now, r.prev, x)}</td><td>${x.fmt(x.f(r.same))}</td><td>${d(r.now, r.same, x)}</td><td>${x.fmt(x.f(r.ytd))}</td><td>${x.fmt(x.f(r.ytdPrev))}</td><td>${d(r.ytd, r.ytdPrev, x)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const M = (name, k, fmt, o) => ({ name, f: p => p[k], fmt: fmt || money, ...o });
  const int = v => nf.format(v), one = v => nf1.format(v);
  const tables = r => ({
    cmp: ['Chỉ số', cmpTable(r, [M('Doanh thu', 'rev'), M('Tổng chi phí', 'cost', money, { inv: 1 }), M('Lãi vận hành', 'op'), M('Lãi ròng', 'net'), M('Số chuyến', 'trips', int), M('Số ngày chạy', 'days', int), M('Số km có khách', 'km', one), M('Số giờ chạy', 'hours', one), M('Doanh thu/chuyến', 'perTrip'), M('Doanh thu/km', 'perKm'), M('Lãi vận hành/km', 'opKm'), M('Doanh thu/giờ', 'perHour'), M('Chi phí chạy xe/km', 'costKm', money, { inv: 1 })]), 'Tháng đang chạy được so đến đúng ngày tương ứng của tháng trước và cùng kỳ.'],
    src: ['Nguồn khách', cmpTable(r, [...r.sources.map((s, i) => ({ name: s, f: p => p.sources[i], fmt: money })), { name: 'Tổng', f: p => p.sources.reduce((a, b) => a + b, 0), fmt: money, total: 1 }]), 'Bảng này luôn hiện đủ các nguồn, không theo bộ lọc nguồn khách.'],
    cost: ['Chi phí', cmpTable(r, [...r.costTypes.map((s, i) => ({ name: s, f: p => p.types[i], fmt: money, inv: 1 })), M('Cầu đường, gửi xe', 'toll', money, { inv: 1 }), M('Chi phí cố định', 'fixed', money, { inv: 1 }), M('Tổng', 'cost', money, { inv: 1, total: 1 })]), 'Khi lọc một nguồn khách, chi phí chung và chi phí cố định chia theo tỷ lệ km từng tháng của nguồn đó.'],
    reg: ['Khách quen', cmpTable(r, [M('Doanh thu khách quen', 'regRev'), M('Doanh thu khách mới', 'newRev'), M('Tỷ trọng doanh thu khách quen', 'regShare', percent, { pts: 1 }), M('Số chuyến khách quen', 'regTrips', int), M('Số chuyến khách mới', 'newTrips', int), M('Tỷ lệ chuyến khách quen', 'regRate', percent, { pts: 1 }), M('Doanh thu/chuyến khách quen', 'regPer'), M('Doanh thu/chuyến khách mới', 'newPer')]), 'Khách quen là chuyến được bật "Khách quen" khi nhập (khách đi từ lần thứ 2).']
  });
  function stats() {
    const r = lastR = report(), c = C(), ml = r.months.map(x => x.label), y = ui.y, two = (a, b) => [{ name: 'Năm ' + y, color: c.c1, values: a }, { name: 'Năm ' + (y - 1), color: c.c2, values: b }];
    const three = f => [{ name: 'Tháng này', color: c.c1, values: f(r.now) }, { name: 'Tháng trước', color: c.c2, values: f(r.prev) }, { name: 'Cùng kỳ', color: c.c3, values: f(r.same) }];
    const mt = l => 'Tháng ' + l.slice(1), T = tables(r), cur = T[ui.tab], cs = [c.c1, c.c2, c.c3, c.c4], ct = [...r.costTypes, 'Cầu đường, gửi xe', 'Chi phí cố định'];
    return `${head('Phân tích', `<button class="btn" data-act="pdf">${ic('pdf')}<span>Báo cáo PDF</span></button>`)}${filterBar()}
    <div class="bento">
      ${chartCard('s1', 'Doanh thu theo tháng', { type: 'bar', labels: ml, tipLabel: mt, series: two(r.months.map(x => x.rev), r.months.map(x => x.prevRev)) }, 'w6')}
      ${chartCard('s2', 'Doanh thu lũy kế năm so với mục tiêu', { type: 'line', labels: ml, tipLabel: mt, series: [...two(r.months.map(x => x.cum), r.months.map(x => x.cumPrev)), { name: 'Mục tiêu', color: c.goal, dash: 1, values: r.months.map(x => x.goal) }] }, 'w6')}
      ${chartCard('s3', 'Lãi ròng theo tháng', { type: 'bar', labels: ml, tipLabel: mt, series: two(r.months.map(x => x.net), r.months.map(x => x.prevNet)) }, 'w6')}
      ${chartCard('s4', 'Doanh thu theo nguồn khách trong tháng', { type: 'bar', labels: r.sources, series: three(p => p.sources) }, 'w6')}
      <section class="card w6"><h3>Tỷ trọng doanh thu năm theo nguồn khách</h3>${Charts.donut(r.sources.map((s, i) => ({ name: s, value: r.ytd.sources[i], color: cs[i] })))}</section>
      <section class="card w6"><h3>Chi phí theo loại trong tháng</h3>${Charts.legend(three(() => []))}${Charts.hbars({ labels: ct, series: three(p => [...p.types, p.toll, p.fixed]) })}</section>
      ${chartCard('s5', 'Doanh thu/giờ theo khung giờ đón, cả năm', { type: 'bar', labels: r.bands.map(x => x.label.replace(/h/g, '')), tipLabel: l => l.replace('-', 'h đến ') + 'h', series: two(r.bands.map(x => x.cur), r.bands.map(x => x.prev)) }, 'w6')}
      ${chartCard('s6', 'Doanh thu/ngày chạy theo thứ, cả năm', { type: 'bar', labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], tipLabel: l => (l === 'CN' ? 'Chủ nhật' : 'Thứ ' + l[1]), series: two(r.weekdays.map(x => x.cur), r.weekdays.map(x => x.prev)) }, 'w6')}
      ${chartCard('s7', 'Doanh thu khách quen và khách mới', { type: 'bar', stacked: 1, labels: ml, tipLabel: mt, series: [{ name: 'Khách quen', color: c.c1, values: r.months.map(x => x.regRev) }, { name: 'Khách mới', color: c.c2, values: r.months.map(x => x.newRev) }] }, 'w6')}
      ${chartCard('s8', 'Tỷ lệ chuyến khách quen', { type: 'bar', percent: 1, labels: ml, tipLabel: mt, series: [{ name: 'Tỷ lệ khách quen', color: c.c1, values: r.months.map(x => x.regRate) }] }, 'w6')}
      <section class="card w12"><div class="seg wrap" role="group" aria-label="Bảng so sánh">${Object.keys(T).map(k => `<button data-act="tab" data-v="${k}" class="${ui.tab === k ? 'on' : ''}">${T[k][0]}</button>`).join('')}</div>${cur[1]}<p class="note">${cur[2]}</p></section>
    </div>`;
  }

  /* ---------- Danh sách chuyến và chi phí ---------- */
  const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const WD = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  function pickRows(list, text) {
    const a = Calc.ser(ui.y, ui.m, 1), b = Calc.monthEnd(a), q = fold(ui.q.trim());
    return list.filter(x => (ui.all || q || x.d == null || (x.d >= a && x.d <= b)) && (!q || fold(text(x)).includes(q))).sort((x, y) => (y.d || 1e9) - (x.d || 1e9) || (y.s || 0) - (x.s || 0));
  }
  function group(rows, val, line) {
    if (!rows.length) return '';
    let out = '', d;
    rows.slice(0, 400).forEach(x => { if (x.d !== d) { if (out) out += '</div></section>'; d = x.d; const day = rows.filter(y => y.d === d); out += `<section class="day"><header><b>${d == null ? 'Thiếu ngày' : WD[Calc.weekday(d) - 1] + ', ' + dmy(d)}</b><span>${money(day.reduce((s, y) => s + val(y), 0))}</span></header><div class="card list">`; } out += line(x); });
    return out + '</div></section>' + (rows.length > 400 ? `<p class="note">Đang hiện 400/${rows.length} dòng mới nhất. Dùng ô tìm để thu hẹp.</p>` : '');
  }
  const listTools = ph => `${filterBar(ui.page === 'costs')}<div class="tools"><input type="search" id="q" placeholder="${ph}" value="${esc(ui.q)}" data-in="q" aria-label="Tìm"><button class="chip ${ui.all ? 'on' : ''}" data-act="all" aria-pressed="${ui.all}">Mọi tháng</button></div>`;
  const pend = x => (x.op ? '<em class="pend">Chờ đồng bộ</em>' : '');
  const isMiss = x => x.d == null || !x.src || !(x.km > 0) || !(Calc.hours(x) > 0) || !(x.inc > 0);
  function tripRows() {
    let rows = pickRows(S.view.trips, x => `${x.src} ${x.note} ${x.d == null ? '' : dmy(x.d)} ${x.reg ? 'khách quen' : 'khách mới'} ${isMiss(x) ? 'thiếu thông tin' : ''}`);
    if (ui.src !== Calc.ALL) rows = rows.filter(x => x.src === ui.src);
    const rev = rows.reduce((s, x) => s + Calc.revenue(x), 0), pr = rows.reduce((s, x) => s + Calc.profit(x), 0), km = rows.reduce((s, x) => s + (x.km || 0), 0);
    return `<div class="sum"><span><b>${rows.length}</b> chuyến</span><span><b>${money(rev)}</b> doanh thu</span><span><b>${money(pr)}</b> lãi chuyến</span><span><b>${nf1.format(km)}</b> km</span></div>` + (group(rows, Calc.revenue, x => {
      const h = Calc.hours(x), i = S.view.settings.sources.indexOf(x.src);
      return `<button class="item" data-act="edit-trip" data-v="${x.uid}"><i class="dot c${i + 1}"></i><span class="main"><b>${esc(x.src || 'Thiếu nguồn khách')}</b><small>${hm(x.s) || '--:--'} – ${hm(x.e) || '--:--'}${h ? ' · ' + nf1.format(h) + ' giờ' : ''} · ${x.km ? nf1.format(x.km) + ' km' : 'thiếu km'}</small>${x.note ? `<small class="nt">${esc(x.note)}</small>` : ''}</span><span class="tags">${x.reg ? badge('Khách quen', 'info') : ''}${isMiss(x) ? badge('Thiếu thông tin', 'warn') : ''}${pend(x)}</span><span class="amt"><b>${money(Calc.revenue(x))}</b><small>lãi ${money(Calc.profit(x))}</small></span></button>`;
    }) || `<div class="empty-box">${ui.q ? 'Không có chuyến nào khớp với từ khóa.' : 'Chưa có chuyến nào trong kỳ này.'}</div>`);
  }
  const trips = () => `${head('Chuyến xe', `<button class="btn" data-act="start">${ic('play')}<span>Bắt đầu chuyến</span></button><button class="btn pri" data-act="new-trip">${ic('plus')}<span>Nhập chuyến</span></button>`)}${listTools('Tìm theo ghi chú, nguồn, ngày')}<div id="rows">${tripRows()}</div>`;
  function costRows() {
    const rows = pickRows(S.view.costs, x => `${x.type} ${x.note} ${x.d == null ? '' : dmy(x.d)}`);
    return `<div class="sum"><span><b>${rows.length}</b> khoản</span><span><b>${money(rows.reduce((s, x) => s + (x.amt || 0), 0))}</b> tổng cộng</span></div>` + (group(rows, x => x.amt || 0, x => `<button class="item" data-act="edit-cost" data-v="${x.uid}"><i class="dot c${S.view.settings.costTypes.indexOf(x.type) + 1}"></i><span class="main"><b>${esc(x.type || 'Thiếu loại chi phí')}</b>${x.note ? `<small class="nt">${esc(x.note)}</small>` : ''}</span><span class="tags">${pend(x)}</span><span class="amt"><b>${money(x.amt)}</b></span></button>`)
      || `<div class="empty-box">${ui.q ? 'Không có khoản nào khớp với từ khóa.' : 'Chưa ghi chi phí nào trong kỳ này.'}</div>`);
  }
  const costs = () => `${head('Chi phí', `<button class="btn pri" data-act="new-cost">${ic('plus')}<span>Ghi chi phí</span></button>`)}${listTools('Tìm theo loại, ghi chú, ngày')}<div id="rows">${costRows()}</div><p class="note">Phí cầu đường, gửi xe ghi ở từng chuyến. Bảo hiểm, đăng kiểm, phí đường bộ, khấu hao điền ở Thiết lập.</p>`;

  /* ---------- Thiết lập ---------- */
  const mInput = (n, l, v, x) => `<label class="f"><span>${l}</span><div class="unit"><input name="${n}" inputmode="numeric" autocomplete="off" data-money value="${v == null ? '' : nf.format(v)}" ${x || ''}><u>đ</u></div></label>`;
  function settings() {
    const st = S.view.settings, th = get('theme', 'auto'), pin = !!get('pin', null), sp = st.startMonth ? Calc.parts(st.startMonth) : null, d = S.conn.demo;
    const pc = (n, l, v) => `<label class="f"><span>${l}</span><div class="unit"><input name="${n}" inputmode="decimal" autocomplete="off" value="${nf1.format((v || 0) * 100)}"><u>%</u></div></label>`;
    return `${head('Thiết lập', '')}<div class="bento">
      <form class="card w6" data-form="goal"><h3>Mục tiêu</h3>${mInput('target', 'Doanh thu mục tiêu mỗi tháng', st.target)}<div class="g2"><label class="f"><span>Tháng bắt đầu chạy xe</span><select name="sm">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${sp && sp.m === i + 1 ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('')}</select></label><label class="f"><span>Năm</span><select name="sy">${Array.from({ length: 16 }, (_, i) => `<option ${(sp ? sp.y : t0.y) === 2021 + i ? 'selected' : ''}>${2021 + i}</option>`).join('')}</select></label></div><p class="note">Chi phí cố định và mục tiêu năm tính từ tháng này.</p><button class="btn pri">Lưu mục tiêu</button></form>
      <form class="card w6" data-form="fixed"><h3>Chi phí cố định mỗi năm</h3>${st.fixed.map((f, i) => mInput('f' + i, esc(f.name), f.year)).join('')}<p class="note">Bằng ${money(st.fixed.reduce((a, f) => a + (f.year || 0), 0) / 12)} mỗi tháng. Đăng kiểm nhiều năm một lần thì chia đều cho mỗi năm.</p><button class="btn pri">Lưu chi phí cố định</button></form>
      <form class="card w6" data-form="warn"><h3>Ngưỡng cảnh báo</h3>${pc('warnRev', 'Doanh thu/km giảm quá', st.warnRev)}${pc('warnCost', 'Chi phí chạy xe/km tăng quá', st.warnCost)}${pc('near', 'Gần đạt mục tiêu từ', st.near)}<button class="btn pri">Lưu ngưỡng</button></form>
      <section class="card w6"><h3>Giao diện và khóa</h3><div class="f"><span>Nền</span><div class="seg" role="group">${[['auto', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']].map(x => `<button data-act="theme" data-v="${x[0]}" class="${th === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div></div>
        <div class="f"><span>Mã PIN</span><div class="btns"><button class="btn" data-act="pin-set">${ic('lock')}${pin ? 'Đổi mã PIN' : 'Đặt mã PIN'}</button>${pin ? '<button class="btn" data-act="pin-off">Tắt</button>' : ''}</div></div><p class="note">App khóa khi mở lại hoặc sau 2 phút không dùng. Mã PIN đặt riêng trên từng thiết bị.</p></section>
      <section class="card w12"><h3>Kết nối Google Sheet</h3>${d ? `<p>Bạn đang xem thử với dữ liệu mẫu. Những gì nhập ở đây chỉ nằm trên máy này và sẽ mất khi kết nối.</p><div class="btns"><button class="btn pri" data-act="out">Kết nối Google Sheet</button></div>` : `<p>${syncText()}</p><div class="btns"><button class="btn" data-act="sync">${ic('sync')}Đồng bộ ngay</button><button class="btn" data-act="code">Thêm thiết bị khác</button><button class="btn danger" data-act="disconnect">Ngắt kết nối máy này</button></div>`}
        <p class="note">Nguồn khách (${st.sources.map(esc).join(', ')}) và loại chi phí (${st.costTypes.map(esc).join(', ')}) đổi tên trong sheet Thiết lập của Google Sheet.</p></section></div>`;
  }
  const syncText = () => { const n = S.queue.length; return S.conn.demo ? 'Xem thử' : S.status === 'syncing' ? 'Đang đồng bộ' : S.status === 'offline' ? `Mất mạng${n ? ', ' + n + ' thay đổi đang chờ' : ''}` : S.status === 'error' ? `Lỗi đồng bộ${n ? ', ' + n + ' thay đổi đang chờ' : ''}` : n ? n + ' thay đổi đang chờ' : S.last ? 'Đã đồng bộ lúc ' + new Date(S.last).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Đã kết nối'; };
  const syncBtn = () => `<button class="sync ${S.conn.demo ? '' : S.status}" data-act="${S.conn.demo ? 'go' : 'sync'}" data-v="set"><i></i><span>${syncText()}</span></button>`;
  const head = (t, right) => `<header class="top"><h1>${t}</h1><div class="btns">${right}</div><button class="icon only-m" data-act="go" data-v="set" aria-label="Thiết lập">${ic('gear')}</button></header>`;

  /* ---------- Khung chính ---------- */
  function activeBar() {
    const a = get('active', null); if (!a) return '';
    return `<div class="active"><i></i><p><b>Đang chạy · ${esc(a.src)}</b><span>Từ ${hm(a.s)} · <span id="clock"></span></span></p><button class="btn pri" data-act="finish">${ic('stop')}Kết thúc</button></div>`;
  }
  // Chuyến đã kết thúc nhưng chưa kịp nhập: chỉ nằm trên máy này, chưa vào Google Sheet
  const drafts = () => get('drafts', []);
  const dropDraft = id => { const l = drafts().filter(x => x.id !== id); put('drafts', l.length ? l : null); };
  const lostTxt = () => (S.queue.length ? ` <b>${S.queue.length} thay đổi chưa đồng bộ sẽ mất.</b>` : '') + (drafts().length ? ` <b>${drafts().length} chuyến nháp chưa nhập xong sẽ mất.</b>` : '');
  function draftBar() {
    const l = drafts(); if (!l.length || !['home', 'trips'].includes(ui.page)) return '';
    return `<section class="card drafts"><h3>Chờ nhập thông tin (${l.length})</h3><p class="note">Chưa ghi vào Google Sheet và chưa tính vào doanh thu.</p>${l.map(x => `<button class="item" data-act="open-draft" data-v="${x.id}"><i class="dot c${S.view.settings.sources.indexOf(x.src) + 1}"></i><span class="main"><b>${esc(x.src || 'Thiếu nguồn khách')}</b><small>${x.d == null ? 'Thiếu ngày' : dmy(x.d)} · ${hm(x.s) || '--:--'} – ${hm(x.e) || '--:--'}</small></span><span class="go">Nhập tiếp</span></button>`).join('')}</section>`;
  }
  function tick() {
    const a = get('active', null), el = $('#clock'); if (!a || !el) return;
    const m = Math.max(0, (today() - a.d) * 1440 + nowMin() - a.s); el.textContent = m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m} phút`;
  }
  function render() {
    if (locked) { app.innerHTML = lockView(); return; }
    if (!S.conn || !S.view) { app.innerHTML = welcome(); return; }
    const y = scrollY, foc = document.activeElement, keep = app.contains(foc) && (foc.closest('form') || foc.id === 'q');
    if (keep && render.page === ui.page && render.soft) { $$('.sync', app).forEach(e => { e.outerHTML = syncBtn(); }); if (foc.id === 'q') $('#rows').innerHTML = ui.page === 'trips' ? tripRows() : costRows(); return; }
    const same = render.page === ui.page, open = $$('details[open]', app).map(d => d.previousElementSibling && d.previousElementSibling.id);
    charts = [];
    const main = { home, trips, stats, costs, set: settings }[ui.page]();
    app.innerHTML = `<div class="shell"><aside class="side"><div class="brand"><img src="icons/icon-192.png" alt="" width="36" height="36"><div><b>XE VF6</b><small>Chạy xe dịch vụ</small></div></div><nav aria-label="Menu chính">${PAGES.map(p => `<button data-act="go" data-v="${p[0]}" class="${ui.page === p[0] ? 'on' : ''}" ${ui.page === p[0] ? 'aria-current="page"' : ''}>${ic(p[2])}${p[1]}</button>`).join('')}</nav>${syncBtn()}</aside>
      <main>${activeBar()}<div class="only-m mbar">${syncBtn()}</div>${draftBar()}${main}</main>
      <nav class="tabs" aria-label="Menu chính">${PAGES.slice(0, 2).map(tabBtn).join('')}<button class="fab" data-act="add" aria-label="Nhập nhanh">${ic('plus')}</button>${PAGES.slice(2, 4).map(tabBtn).join('')}</nav></div>`;
    render.page = ui.page;
    charts.forEach(([id, o]) => Charts.draw($('#' + id), o));
    open.forEach(id => { const e = id && $('#' + id); if (e && e.nextElementSibling) e.nextElementSibling.open = true; });
    scrollTo(0, same ? y : 0); tick();
  }
  const tabBtn = p => `<button data-act="go" data-v="${p[0]}" class="${ui.page === p[0] ? 'on' : ''}" ${ui.page === p[0] ? 'aria-current="page"' : ''}>${ic(p[2])}<span>${p[1]}</span></button>`;

  const welcome = () => `<div class="gate"><form class="card" data-form="connect"><img src="icons/icon-192.png" alt="" width="64" height="64"><h1>XE VF6</h1><p>Dán mã kết nối lấy từ Google Sheet (menu App XE VF6, mục Lấy mã kết nối).</p><label class="f"><span>Mã kết nối</span><textarea name="code" rows="4" required placeholder="VF6...." autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></label><p class="err" role="alert"></p><button class="btn pri">Kết nối</button><button type="button" class="btn" data-act="demo">Xem thử với dữ liệu mẫu</button></form></div>`;

  /* ---------- Mã PIN ---------- */
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
  async function hashPin(pin, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(salt), c => c.charCodeAt(0)), iterations: 200000 }, k, 256));
  }
  let typed = '', pinMsg = '', pinBusy = false;
  const pad = act => `<div class="dots" aria-label="Đã nhập ${typed.length} trên 4 số">${[0, 1, 2, 3].map(i => `<i class="${i < typed.length ? 'on' : ''}"></i>`).join('')}</div><p class="err" role="alert">${pinMsg}</p><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-act="${act}" data-v="${n}">${n}</button>`).join('')}<span></span><button type="button" data-act="${act}" data-v="0">0</button><button type="button" data-act="${act}" data-v="x" aria-label="Xóa">${ic('back')}</button></div>`;
  const lockView = () => `<div class="gate"><div class="card lock"><img src="icons/icon-192.png" alt="" width="56" height="56"><h1>Nhập mã PIN</h1>${pad('pin')}<button class="link" data-act="pin-forgot">Quên mã PIN</button></div></div>`;
  async function pinKey(v) {
    if (pinBusy) return;
    const w = get('pinWait', { n: 0, t: 0 }), left = Math.ceil((w.t - Date.now()) / 1000);
    if (left > 0) { typed = ''; pinMsg = `Sai nhiều lần. Thử lại sau ${left} giây.`; return render(); }
    pinMsg = ''; typed = v === 'x' ? typed.slice(0, -1) : (typed + v).slice(0, 4); render();
    if (typed.length < 4) return;
    pinBusy = true; const p = get('pin', null), ok = p && await hashPin(typed, p.salt) === p.hash; pinBusy = false; typed = '';
    if (ok) { put('pinWait', null); locked = false; render(); reopen(); Store.sync(); route(); return; }
    const n = w.n + 1; put('pinWait', { n, t: n % 5 === 0 ? Date.now() + 30000 * (n / 5) : 0 }); pinMsg = 'Mã PIN chưa đúng.'; render();
  }
  let first = '';
  const pinSheet = () => open_(`<h2>${first ? 'Nhập lại mã PIN' : 'Đặt mã PIN 4 số'}</h2><div class="lock">${pad('pin-new')}</div>`, 'small');
  async function pinNew(v) {
    if (pinBusy) return;
    pinMsg = ''; typed = v === 'x' ? typed.slice(0, -1) : (typed + v).slice(0, 4);
    if (typed.length === 4) {
      if (!first) { first = typed; typed = ''; }
      else if (first !== typed) { first = typed = ''; pinMsg = 'Hai lần nhập không giống nhau. Nhập lại từ đầu.'; }
      else { pinBusy = true; const salt = b64(crypto.getRandomValues(new Uint8Array(16))); put('pin', { salt, hash: await hashPin(typed, salt) }); pinBusy = false; first = typed = ''; sheet.close(); toast('Đã đặt mã PIN'); render(); return; }
    }
    pinSheet();
  }
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (get('pin', null) && !locked && hiddenAt && Date.now() - hiddenAt > 120000) { lockNow(); }
    else if (!document.hidden) tick();
  });
  let draft = null; // form đang nhập dở khi app tự khóa, mở lại sau khi nhập đúng PIN
  function reopen() { if (!draft) return; const d = draft; draft = null; if (d.kind === 'trip') tripForm(d.item, d.v, d.fromActive, d.did); else costForm(d.item, d.v); }
  function lockNow() { locked = true; typed = pinMsg = ''; if (sheet.open) { const f = $('form', sheet); draft = f && editing ? { ...editing, v: f.dataset.form === 'trip' ? readTrip(f) : readCost(f) } : null; sheet.close(); } $('#print').innerHTML = ''; render(); }
  let idle = Date.now(); ['pointerdown', 'keydown'].forEach(e => addEventListener(e, () => { idle = Date.now(); }, { passive: true }));
  setInterval(() => { tick(); if (!locked && get('pin', null) && !document.hidden && Date.now() - idle > 120000 && !sheet.open) lockNow(); }, 15000);

  /* ---------- Hộp nhập liệu ---------- */
  function open_(html, cls) { sheet.className = cls || ''; sheet.innerHTML = `<button class="icon close" data-act="close" aria-label="Đóng">${ic('x')}</button>${html}`; if (!sheet.open) sheet.showModal(); }
  function ask(title, text, yes, fn) { open_(`<h2>${title}</h2><p>${text}</p><div class="btns end"><button class="btn" data-act="close">Hủy</button><button class="btn danger" data-act="yes">${yes}</button></div>`, 'small'); ask.fn = fn; }
  const chips = (name, list, v) => `<div class="pick">${list.map(s => `<label><input type="radio" name="${name}" value="${esc(s)}" ${s === v ? 'checked' : ''} required><span>${esc(s)}</span></label>`).join('')}</div>`;
  let editing = null;
  function tripForm(item, pre, fromActive, did) {
    editing = { kind: 'trip', item, fromActive, did };
    const t = { d: today(), s: null, e: null, src: get('lastSrc', ''), reg: false, ...item, ...pre };
    open_(`<form data-form="trip"><h2>${item ? 'Sửa chuyến' : fromActive ? 'Kết thúc chuyến' : did ? 'Nhập tiếp chuyến nháp' : 'Nhập chuyến'}</h2>
      <div class="f"><span>Nguồn khách</span>${chips('src', S.view.settings.sources, t.src)}</div>
      <div class="g3"><label class="f wide"><span>Ngày</span><input type="date" name="d" value="${iso(t.d)}" min="2020-01-02" required></label><label class="f"><span>Giờ đón</span><input type="time" name="s" value="${hm(t.s)}"></label><label class="f"><span>Giờ trả</span><input type="time" name="e" value="${hm(t.e)}"></label></div>
      ${mInput('inc', 'Thu nhập (sau chiết khấu)', t.inc, 'class="big" required')}
      <div class="g2"><label class="f"><span>Số km</span><div class="unit"><input name="km" inputmode="decimal" autocomplete="off" value="${t.km == null ? '' : String(t.km).replace('.', ',')}"><u>km</u></div></label>${mInput('toll', 'Phí cầu đường, gửi xe', t.toll)}${mInput('tip', 'Tiền tip', t.tip)}${mInput('bonus', 'Thưởng app', t.bonus)}</div>
      <label class="switch"><input type="checkbox" name="reg" ${t.reg ? 'checked' : ''}><i></i><span>Khách quen<small>Khách đi từ lần thứ 2 trở lên</small></span></label>
      <label class="f"><span>Ghi chú</span><input name="note" maxlength="500" autocomplete="off" value="${esc(t.note || '')}"></label>
      <p class="err" role="alert"></p><div class="foot"><div class="live" aria-live="polite"></div><div class="btns">${item ? '<button type="button" class="btn danger" data-act="del">Xóa</button>' : fromActive ? '<button type="button" class="btn danger" data-act="cancel-active">Hủy chuyến</button>' : did ? '<button type="button" class="btn danger" data-act="del-draft">Xóa nháp</button>' : ''}${fromActive || did ? '<button type="button" class="btn" data-act="save-draft">Lưu nháp</button>' : ''}<button class="btn pri">Lưu chuyến</button></div></div></form>`);
    live();
  }
  function readTrip(f) {
    const v = n => f.elements[n].value;
    return { d: unIso(v('d')), s: unhm(v('s')), e: unhm(v('e')), src: v('src'), reg: f.elements.reg.checked, inc: digits(v('inc')), tip: digits(v('tip')), bonus: digits(v('bonus')), toll: digits(v('toll')), km: dec(v('km')), note: v('note').trim() };
  }
  function readCost(f) { const v = n => f.elements[n].value; return { d: unIso(v('d')), type: v('type'), amt: digits(v('amt')), note: v('note').trim() }; }
  function live() {
    const f = $('form[data-form=trip]', sheet); if (!f) return;
    const t = readTrip(f), h = Calc.hours(t), p = Calc.profit(t);
    $('.live', f).innerHTML = `<span>Doanh thu <b>${money(Calc.revenue(t))}</b></span><span>Lãi chuyến <b>${money(p)}</b></span>${t.km > 0 ? `<span>Lãi/km <b>${money(p / t.km)}</b></span>` : ''}${h ? `<span>Thời gian <b>${nf1.format(h)} giờ</b></span>` : ''}`;
  }
  function costForm(item, pre) {
    editing = { kind: 'cost', item };
    const st = S.view.settings, c = { d: today(), type: '', ...item, ...pre };
    open_(`<form data-form="cost"><h2>${item ? 'Sửa chi phí' : 'Ghi chi phí'}</h2><div class="f"><span>Loại chi phí</span>${chips('type', st.costTypes, c.type)}</div>${mInput('amt', 'Số tiền', c.amt, 'class="big" required')}
      <label class="f"><span>Ngày</span><input type="date" name="d" value="${iso(c.d)}" min="2020-01-02" required></label><p class="note" id="hint"></p><label class="f"><span>Ghi chú</span><input name="note" maxlength="500" autocomplete="off" value="${esc(c.note || '')}"></label>
      <p class="err" role="alert"></p><div class="foot"><div></div><div class="btns">${item ? '<button type="button" class="btn danger" data-act="del">Xóa</button>' : ''}<button class="btn pri">Lưu chi phí</button></div></div></form>`);
    hint(false);
  }
  function hint(set) {
    const f = $('form[data-form=cost]', sheet); if (!f) return;
    const charge = f.elements.type.value === S.view.settings.costTypes[0];
    $('#hint').textContent = charge ? 'Tiền sạc: mỗi tháng ghi một dòng tổng, chọn ngày cuối của tháng đó.' : '';
    if (set && charge && editing && !editing.item) { const t = today(), m = Calc.monthStart(t); f.elements.d.value = iso(Calc.parts(t).d <= 20 ? m - 1 : Calc.monthEnd(m)); }
  }
  const startSheet = () => { if (get('active', null)) return finish(); open_(`<h2>Bắt đầu chuyến</h2><p>Chọn nguồn khách, app sẽ ghi giờ đón ngay.</p><div class="bigpick">${S.view.settings.sources.map((s, i) => `<button data-act="begin" data-v="${esc(s)}"><i class="dot c${i + 1}"></i>${esc(s)}</button>`).join('')}</div>`, 'small'); };
  const finish = () => { const a = get('active', null); if (a) tripForm(null, { ...a, e: nowMin() }, true); };
  const quick = () => open_(`<h2>Nhập nhanh</h2><div class="bigpick one">${get('active', null) ? `<button data-act="finish">${ic('stop')}Kết thúc chuyến đang chạy</button>` : `<button data-act="start">${ic('play')}Bắt đầu chuyến</button>`}${drafts().length ? `<button data-act="open-drafts">${ic('bell')}Nhập tiếp chuyến nháp (${drafts().length})</button>` : ''}<button data-act="new-trip">${ic('car')}Nhập chuyến đã chạy</button><button data-act="new-cost">${ic('cost')}Ghi chi phí</button></div>`, 'small');

  /* ---------- Báo cáo PDF ---------- */
  function pdf() {
    const r = report(), T = tables(r), a = Calc.ser(ui.y, ui.m, 1), rows = S.view.trips.filter(t => t.d >= r.now.a && t.d <= r.now.b && (ui.src === Calc.ALL || t.src === ui.src)).sort((x, y) => x.d - y.d || (x.s || 0) - (y.s || 0));
    const lab = r.daily.filter(d => d.exists), box = $('#print'), k = (t, v, s) => `<div><small>${t}</small><b>${v}</b><small>${s}</small></div>`;
    box.innerHTML = `<h1>Báo cáo doanh thu xe dịch vụ VF6</h1><p>Tháng ${ui.m}/${ui.y} · ${dmy(a)} đến ${dmy(r.now.b)} · Nguồn khách: ${esc(ui.src)}</p>
      <div class="pk">${k('Doanh thu', money(r.now.rev), r.goal.month ? percent(r.now.rev / r.goal.month) + ' mục tiêu' : '')}${k('Tổng chi phí', money(r.now.cost), 'Cố định ' + money(r.now.fixed))}${k('Lãi vận hành', money(r.now.op), '')}${k('Lãi ròng', money(r.now.net), '')}${k('Số chuyến', r.now.trips, r.now.days + ' ngày chạy')}</div>
      <h2>Doanh thu từng ngày</h2><div id="pc"></div><h2>So sánh các chỉ số</h2>${T.cmp[1]}<h2>Đánh giá</h2><table class="pa">${alerts(r).map(x => `<tr><th>${x[0]}</th><td>${x[1]}</td><td>${esc(x[3])}</td></tr>`).join('')}</table>
      <h2>Doanh thu theo nguồn khách</h2>${T.src[1]}<h2>Chi phí theo loại</h2>${T.cost[1]}<h2>Khách quen và khách mới</h2>${T.reg[1]}
      <h2>Danh sách chuyến (${rows.length})</h2><table><thead><tr><th>Ngày</th><th>Giờ</th><th>Nguồn</th><th>Loại khách</th><th>Km</th><th>Doanh thu</th><th>Phí</th><th>Lãi chuyến</th></tr></thead><tbody>${rows.map(t => `<tr><td>${dmy(t.d)}</td><td>${hm(t.s)}–${hm(t.e)}</td><td>${esc(t.src)}</td><td>${t.reg ? 'Khách quen' : 'Khách mới'}</td><td>${t.km == null ? '' : nf1.format(t.km)}</td><td>${money(Calc.revenue(t))}</td><td>${money(t.toll || 0)}</td><td>${money(Calc.profit(t))}</td></tr>`).join('')}</tbody></table>`;
    Charts.draw($('#pc'), { title: 'Doanh thu từng ngày', type: 'bar', height: 190, labels: lab.map(d => String(d.day)), series: [{ name: 'Doanh thu', color: '#1487a3', values: lab.map(d => d.rev) }] }, 690);
    const old = document.title; document.title = `Bao-cao-VF6-${ui.y}-${p2(ui.m)}`;
    addEventListener('afterprint', () => { document.title = old; }, { once: true });
    window.print();
  }

  /* ---------- Sự kiện ---------- */
  const find = (kind, id) => S.view[kind].find(x => x.uid === id);
  const ACT = {
    go: v => { ui.page = v; ui.q = ''; ui.all = false; render(); },
    month: v => { const p = Calc.parts(Calc.ser(ui.y, ui.m + +v, 1)); ui.y = p.y; ui.m = p.m; render(); },
    months: v => { const y = +v; open_(`<h2>Chọn tháng</h2><div class="month yr"><button data-act="months" data-v="${y - 1}" aria-label="Năm trước">${ic('left')}</button><b>Năm ${y}</b><button data-act="months" data-v="${y + 1}" aria-label="Năm sau">${ic('right')}</button></div><div class="mgrid">${Array.from({ length: 12 }, (_, i) => `<button data-act="to-month" data-v="${y}-${i + 1}" class="${y === ui.y && i + 1 === ui.m ? 'on' : ''}">Tháng ${i + 1}</button>`).join('')}</div>`, 'small'); },
    'to-month': v => { [ui.y, ui.m] = v.split('-').map(Number); sheet.close(); render(); },
    src: v => { ui.src = v; render(); }, span: v => { ui.span = v; render(); }, tab: v => { ui.tab = v; render(); }, all: () => { ui.all = !ui.all; render(); },
    sync: () => { Store.sync(); if (S.status === 'offline') toast('Đang mất mạng. Dữ liệu đã lưu trên máy.'); },
    retry: v => Store.retryFailed(v), drop: v => Store.dropFailed(v),
    dismiss: v => { const d = get('dismiss', {}), t = today(); Object.keys(d).forEach(k => { if (d[k] !== t) delete d[k]; }); d[v] = t; put('dismiss', d); render(); },
    missing: () => { ui.page = 'trips'; ui.q = 'thiếu thông tin'; render(); }, charge: v => costForm(null, { type: S.view.settings.costTypes[0], d: +v }),
    add: quick, start: startSheet, finish, 'new-trip': () => tripForm(), 'new-cost': () => costForm(),
    begin: v => { put('active', { d: today(), s: nowMin(), src: v }); put('lastSrc', v); sheet.close(); toast('Đã bắt đầu lúc ' + hm(nowMin())); render(); },
    'cancel-active': () => ask('Hủy chuyến đang chạy?', 'Giờ đón đã ghi sẽ bị bỏ, không lưu vào Google Sheet.', 'Hủy chuyến', () => { put('active', null); render(); }),
    'save-draft': () => {
      const f = $('form[data-form=trip]', sheet), t = readTrip(f), { fromActive, did } = editing;
      if (Number.isNaN(t.km)) { $('.err', f).textContent = 'Số km chưa đúng, ví dụ 12,5.'; return; }
      const l = drafts(), i = l.findIndex(x => x.id === did);
      if (i >= 0) l[i] = { ...t, id: did }; else l.push({ ...t, id: 'n' + Date.now().toString(36) });
      put('drafts', l); if (fromActive) put('active', null); sheet.close(); render(); toast('Đã lưu nháp, nhập thông tin sau');
    },
    'open-draft': v => { const x = drafts().find(o => o.id === v); if (x) { const { id, ...t } = x; tripForm(null, t, false, id); } },
    'open-drafts': () => { const l = drafts(); if (l.length === 1) return ACT['open-draft'](l[0].id); sheet.close(); ui.page = 'home'; render(); scrollTo(0, 0); },
    'del-draft': () => { const { did } = editing, x = drafts().find(o => o.id === did); ask('Xóa chuyến nháp này?', `${x && x.d ? dmy(x.d) : ''} · ${esc(x ? x.src : '')} · ${x ? hm(x.s) : ''}. Chuyến này chưa ghi vào Google Sheet nên không khôi phục được.`, 'Xóa nháp', () => { dropDraft(did); render(); toast('Đã xóa nháp'); }); },
    'edit-trip': v => { const x = find('trips', v); if (x) tripForm(x); }, 'edit-cost': v => { const x = find('costs', v); if (x) costForm(x); },
    del: () => { const e = editing; ask(e.kind === 'trip' ? 'Xóa chuyến này?' : 'Xóa khoản chi này?', `${e.item.d ? dmy(e.item.d) : ''} · ${esc(e.item.src || e.item.type || '')} · ${money(e.kind === 'trip' ? Calc.revenue(e.item) : e.item.amt)}. Dòng tương ứng trong Google Sheet cũng bị xóa.`, 'Xóa', () => { Store.remove(e.kind, e.item); toast('Đã xóa'); }); },
    close: () => sheet.close(), yes: () => { const f = ask.fn; sheet.close(); f(); },
    theme: v => { put('theme', v); applyTheme(); render(); }, pdf,
    pin: pinKey, 'pin-new': pinNew, 'pin-set': () => { first = typed = pinMsg = ''; pinSheet(); }, 'pin-off': () => ask('Tắt mã PIN?', 'Ai cầm máy này cũng sẽ mở được app và xem doanh thu.', 'Tắt mã PIN', () => { put('pin', null); render(); }),
    'pin-forgot': () => ask('Quên mã PIN?', `App sẽ ngắt kết nối và xóa dữ liệu trên máy này. Dữ liệu trong Google Sheet vẫn còn, bạn dán lại mã kết nối để dùng tiếp.${lostTxt()}`, 'Xóa và đặt lại', () => { put('pinWait', null); Store.disconnect(); locked = false; render(); }),
    demo: () => { Store.demo(); ui.y = 2027; ui.m = 1; render(); }, out: () => { Store.disconnect(); render(); },
    disconnect: () => ask('Ngắt kết nối máy này?', `Dữ liệu trên máy này sẽ bị xóa, dữ liệu trong Google Sheet vẫn còn.${lostTxt()}`, 'Ngắt kết nối', () => { Store.disconnect(); render(); }),
    code: () => open_(`<h2>Thêm thiết bị khác</h2><p>Mở app trên thiết bị kia rồi dán mã này. Ai có mã đều xem và sửa được dữ liệu, nên chỉ chuyển cho chính bạn.</p><textarea readonly rows="5" id="code">${esc(Store.makeCode())}</textarea><div class="btns end"><button class="btn pri" data-act="copy">Sao chép mã</button></div>`, 'small'),
    copy: async () => { const t = $('#code'); t.select(); try { await navigator.clipboard.writeText(t.value); toast('Đã sao chép'); } catch (e) { toast('Chọn toàn bộ mã rồi sao chép bằng tay'); } }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { ACT[b.dataset.act](b.dataset.v); return; } if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if ((e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) && !$('form', sheet)) sheet.close(); } });
  document.addEventListener('keydown', e => { if (/^[0-9]$|^Backspace$/.test(e.key) && (locked ? !sheet.open : $('.pad', sheet) && sheet.open)) { const v = e.key === 'Backspace' ? 'x' : e.key; e.preventDefault(); locked ? pinKey(v) : pinNew(v); } });
  sheet.addEventListener('close', () => { if (sheet.open) return; sheet.innerHTML = ''; editing = null; if (!locked) typed = first = pinMsg = ''; if (render.dirty) { render.dirty = false; render(); } });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-money]')) { const r = t.value.slice(t.selectionStart).replace(/\D/g, '').length, v = digits(t.value); t.value = v == null ? '' : nf.format(v); let i = t.value.length, k = r; while (k > 0 && i > 0) { i--; if (/\d/.test(t.value[i])) k--; } t.setSelectionRange(i, i); }
    if (t.dataset.in === 'q') { ui.q = t.value; $('#rows').innerHTML = ui.page === 'trips' ? tripRows() : costRows(); }
    if (t.closest('form[data-form=trip]')) live();
  });
  document.addEventListener('change', e => { const t = e.target; if (t.name === 'type') hint(true); });
  document.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, k = f.dataset.form, err = $('.err', f), v = n => f.elements[n].value;
    if (k === 'connect') { const b = $('.pri', f); b.disabled = true; b.textContent = 'Đang kết nối'; const m = await Store.connect(v('code')); if (m) { err.textContent = m; b.disabled = false; b.textContent = 'Kết nối'; return; } ui.page = 'home'; render(); toast('Đã kết nối với Google Sheet'); if (!get('pin', null)) ACT['pin-set'](); return; }
    if (k === 'trip') {
      const t = readTrip(f);
      if (Number.isNaN(t.km)) { err.textContent = 'Số km chưa đúng, ví dụ 12,5.'; return; }
      if (t.d > today() + 1 && !f.dataset.ok) { f.dataset.ok = 1; err.textContent = 'Ngày này ở tương lai. Bấm Lưu chuyến lần nữa nếu đúng.'; return; }
      const { item, fromActive, did } = editing; Store.save('trip', item, t); if (fromActive) put('active', null); if (did) dropDraft(did); put('lastSrc', t.src); sheet.close(); render(); toast('Đã lưu chuyến ' + money(Calc.revenue(t)));
    } else if (k === 'cost') {
      const c = readCost(f); if (!c.amt) { err.textContent = 'Nhập số tiền lớn hơn 0.'; return; }
      const { item } = editing; Store.save('cost', item, c); sheet.close(); render(); toast('Đã lưu chi phí ' + money(c.amt));
    } else {
      let a;
      if (k === 'goal') a = { target: digits(v('target')) || 0, startMonth: Calc.ser(+v('sy'), +v('sm'), 1) };
      if (k === 'fixed') a = { fixed: S.view.settings.fixed.map((_, i) => digits(v('f' + i))) };
      if (k === 'warn') { a = {}; for (const n of ['warnRev', 'warnCost', 'near']) { const x = dec(v(n)); if (x == null || Number.isNaN(x)) { toast('Phần trăm chưa đúng, ví dụ 10.'); return; } a[n] = x / 100; } }
      document.activeElement.blur(); Store.saveSettings(a); render(); toast('Đã lưu thiết lập');
    }
  });

  let rw = innerWidth, rt; addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rt); rt = setTimeout(() => charts.forEach(([id, o]) => { const e = $('#' + id); if (e) Charts.draw(e, o); }), 120); });
  // Khi đang mở hộp nhập liệu thì chỉ vẽ lại sau khi đóng, để không làm gián đoạn
  Store.on(() => { if (locked) return; if (sheet.open) { render.dirty = true; return; } render.soft = true; render(); render.soft = false; });
  function route() { if (!S.view || locked) return; if (location.hash === '#nhap-chuyen') tripForm(); if (location.hash === '#ghi-chi-phi') costForm(); if (location.hash) history.replaceState(null, '', location.pathname); }

  applyTheme(); render(); route(); if (!locked) Store.sync();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
