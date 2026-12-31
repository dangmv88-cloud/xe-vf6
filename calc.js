/* Phần tính toán: làm lại đúng các công thức của sheet "Tính toán".
   Ngày dùng số sê-ri của Google Sheets (01/01/2027 = 46388), giờ dùng phút trong ngày. */
(function (g) {
  'use strict';
  const EPOCH = 25569;
  const ser = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5) + EPOCH;
  const parts = s => { const d = new Date((s - EPOCH) * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const addMonths = (first, n) => { const p = parts(first); return ser(p.y, p.m + n, 1); };
  const monthStart = s => { const p = parts(s); return ser(p.y, p.m, 1); };
  const monthEnd = s => { const p = parts(s); return ser(p.y, p.m + 1, 0); };
  const daysIn = first => monthEnd(first) - first + 1;
  const weekday = s => ((s - 2) % 7 + 7) % 7 + 1; // 1 = thứ 2 ... 7 = chủ nhật
  const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const div = (a, b) => (b === 0 ? 0 : a / b);
  const pct = (a, b) => (b === 0 ? null : (a - b) / Math.abs(b));

  const revenue = t => n(t.inc) + n(t.tip) + n(t.bonus);
  const profit = t => revenue(t) - n(t.toll);
  const hours = t => (t.s == null || t.e == null ? null : ((t.e - t.s) % 1440 + 1440) % 1440 / 60);

  const ALL = 'Tất cả';
  const BANDS = [['0h-5h', 0, 5], ['5h-8h', 5, 8], ['8h-11h', 8, 11], ['11h-14h', 11, 14], ['14h-17h', 14, 17], ['17h-20h', 17, 20], ['20h-24h', 20, 24]];
  const DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

  function report(data, opt) {
    const st = data.settings, today = opt.today, src = opt.src || ALL, all = src === ALL;
    const trips = data.trips.filter(t => t.d != null).map(t => ({ t, d: t.d, src: t.src || '', rev: revenue(t), toll: n(t.toll), km: n(t.km), h: n(hours(t)), reg: !!t.reg, s: t.s }));
    const costs = data.costs.filter(c => c.d != null);
    const mine = all ? trips : trips.filter(t => t.src === src);
    const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
    const inR = (list, a, b) => list.filter(x => x.d >= a && x.d <= b);

    const target = n(st.target), startM = st.startMonth || 0;
    const fixedM = sum(st.fixed, f => n(f.year)) / 12;
    const first = ser(opt.y, opt.m, 1), thisM = monthStart(today);
    const span = first === thisM ? parts(today).d : 31;
    const lastData = monthStart(Math.max(today, ...trips.map(t => t.d), ...costs.map(c => c.d)));

    const factor = (a, b) => { if (all) return 1; const k = sum(inR(trips, a, b), x => x.km); return div(sum(inR(mine, a, b), x => x.km), k); };
    const costIn = (a, b, type) => sum(inR(costs, a, b).filter(c => type == null || c.type === type), c => n(c.amt));

    // Số liệu theo tháng của một năm
    const yearRows = y => Array.from({ length: 12 }, (_, i) => {
      const a = ser(y, i + 1, 1), b = monthEnd(a), k = factor(a, b);
      const ts = inR(mine, a, b), blank = i > 0 && a > lastData;
      const fix = a >= startM && a <= lastData ? fixedM * (a === thisM ? parts(today).d / daysIn(a) : 1) * k : 0;
      const rev = sum(ts, x => x.rev), toll = sum(ts, x => x.toll), shared = costIn(a, b);
      const regT = ts.filter(x => x.reg);
      return {
        label: 'T' + (i + 1), a, b, k, rev: blank ? null : rev, toll, shared, fix,
        net: blank ? null : rev - toll - shared * k - fix,
        types: st.costTypes.map(t => costIn(a, b, t) * k),
        regRev: blank ? null : sum(regT, x => x.rev), newRev: blank ? null : sum(ts.filter(x => !x.reg), x => x.rev),
        regRate: blank ? null : div(regT.length, ts.length)
      };
    });
    const cur12 = yearRows(opt.y), prev12 = yearRows(opt.y - 1);

    const period = (a, b, rows, start) => {
      // rows != null: lũy kế từ đầu năm, chi phí chung cộng theo từng tháng trước đó
      const ts = inR(mine, start, b), k = factor(a, b);
      const r = { a: start, b, rev: sum(ts, x => x.rev), toll: sum(ts, x => x.toll), trips: ts.length, km: sum(ts, x => x.km), hours: sum(ts, x => x.h), revH: sum(ts.filter(x => x.h > 0), x => x.rev) };
      const before = rows ? rows.filter(x => x.a < a) : [];
      r.k = k;
      r.shared = costIn(a, b) * k + sum(before, x => x.shared * x.k);
      r.fixed = (a >= startM && a <= lastData ? fixedM * (b - a + 1) / daysIn(a) : 0) * k + sum(before, x => x.fix);
      r.types = st.costTypes.map((t, i) => costIn(a, b, t) * k + sum(before, x => x.types[i]));
      r.cost = r.toll + r.shared + r.fixed;
      r.op = r.rev - r.toll - r.shared;
      r.net = r.op - r.fixed;
      r.days = new Set(ts.map(x => x.d)).size;
      r.perTrip = div(r.rev, r.trips); r.perKm = div(r.rev, r.km); r.opKm = div(r.op, r.km);
      r.perHour = div(r.revH, r.hours); r.costKm = div(r.toll + r.shared, r.km); r.perDay = div(r.rev, r.days);
      const reg = ts.filter(x => x.reg), nw = ts.filter(x => !x.reg);
      r.regRev = sum(reg, x => x.rev); r.newRev = sum(nw, x => x.rev); r.regTrips = reg.length; r.newTrips = nw.length;
      r.regShare = div(r.regRev, r.rev); r.regRate = div(reg.length, ts.length);
      r.regPer = div(r.regRev, reg.length); r.newPer = div(r.newRev, nw.length);
      r.sources = st.sources.map(s => sum(inR(trips, start, b).filter(x => x.src === s), x => x.rev));
      return r;
    };
    const span2 = a => Math.min(a + span - 1, monthEnd(a));
    const pm = addMonths(first, -1), py = addMonths(first, -12);
    const now = period(first, span2(first), null, first), prev = period(pm, span2(pm), null, pm), same = period(py, span2(py), null, py);
    const ytd = period(first, now.b, cur12, ser(opt.y, 1, 1)), ytdPrev = period(py, same.b, prev12, ser(opt.y - 1, 1, 1));

    // Mục tiêu và dự kiến
    const sp = parts(startM || first);
    const tMonths = Math.max(0, Math.min(12, (opt.y - sp.y) * 12 + 13 - sp.m));
    const yStart = Math.max(ytd.a, startM);
    const gone = Math.max(1, ytd.b - yStart + 1), total = Math.max(1, ser(opt.y, 12, 31) - yStart + 1);
    const ye = parts(ytd.b), ys = parts(yStart);
    const goal = {
      month: target, monthFc: now.rev / (now.b - now.a + 1) * daysIn(first),
      year: target * tMonths, yearFc: ytd.rev / gone * total,
      monthsGone: Math.max(1, (ye.y - ys.y) * 12 + ye.m - ys.m + 1)
    };
    const near = n(st.near);
    const level = (fc, t) => (t === 0 ? 'none' : fc >= t ? 'good' : fc >= t * near ? 'near' : 'bad');
    goal.monthLevel = level(goal.monthFc, goal.month); goal.yearLevel = level(goal.yearFc, goal.year);

    // Theo ngày trong tháng
    const dim = daysIn(first), daySum = (a, i) => (i >= daysIn(a) ? 0 : sum(mine.filter(x => x.d === a + i), x => x.rev));
    let c1 = 0, c2 = 0;
    const daily = Array.from({ length: 31 }, (_, i) => {
      const rev = daySum(first, i), p = daySum(pm, i); c1 += rev; c2 += p;
      return { day: i + 1, exists: i < dim, rev, prev: p, same: daySum(py, i), cum: first + i > now.b ? null : c1, cumPrev: c2, goal: Math.min(1, (i + 1) / dim) * target };
    });

    let y1 = 0, y2 = 0;
    const months = cur12.map((r, i) => {
      const p = prev12[i]; y1 += n(r.rev); y2 += n(p.rev);
      return { label: r.label, rev: r.rev, prevRev: p.rev, net: r.net, prevNet: p.net, cum: r.a > first || r.rev == null ? null : y1, cumPrev: y2, goal: target * Math.max(0, Math.min(i + 1, (opt.y - sp.y) * 12 + i + 2 - sp.m)), regRev: r.regRev, newRev: r.newRev, regRate: r.regRate };
    });

    const yr = y => [ser(y, 1, 1), ser(y, 12, 31)];
    const bands = BANDS.map(([label, f, t]) => {
      const calc = y => { const l = inR(mine, ...yr(y)).filter(x => x.s != null && x.s >= f * 60 && x.s < t * 60 && x.h > 0); return div(sum(l, x => x.rev), sum(l, x => x.h)); };
      return { label, cur: calc(opt.y), prev: calc(opt.y - 1) };
    });
    // Bảng theo thứ trong file luôn tính mọi nguồn khách
    const weekdays = DAYS.map((label, i) => {
      const calc = y => { const l = inR(trips, ...yr(y)).filter(x => weekday(x.d) === i + 1); return div(sum(l, x => x.rev), new Set(l.map(x => x.d)).size); };
      return { label, cur: calc(opt.y), prev: calc(opt.y - 1) };
    });

    const inNow = data.trips.filter(t => t.d != null && t.d >= now.a && t.d <= now.b);
    const check = {
      noDate: data.trips.filter(t => t.d == null && n(t.inc) > 0).length,
      noSrc: inNow.filter(t => !t.src).length, noKm: inNow.filter(t => !(n(t.km) > 0)).length,
      noTime: inNow.filter(t => !(n(hours(t)) > 0)).length,
      charge: costIn(now.a, now.b, st.costTypes[0]),
      badCost: data.costs.filter(c => n(c.amt) > 0 && (c.d == null || !c.type)).length
    };
    return { now, prev, same, ytd, ytdPrev, goal, daily, months, bands, weekdays, check, fixedM, first, sources: st.sources, costTypes: st.costTypes };
  }

  g.Calc = { ser, parts, addMonths, monthStart, monthEnd, daysIn, weekday, revenue, profit, hours, pct, report, ALL, DAYS };
})(typeof window !== 'undefined' ? window : globalThis);
