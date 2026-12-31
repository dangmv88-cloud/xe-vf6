/* Biểu đồ SVG tự vẽ, chạm hoặc rê chuột để xem số. */
(function () {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }), nf1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
  const money = v => (v == null ? '–' : nf.format(Math.round(v)) + ' đ');
  const short = v => { const a = Math.abs(v); return a >= 1e9 ? nf1.format(v / 1e9) + ' tỷ' : a >= 1e6 ? nf1.format(v / 1e6) + ' tr' : a >= 1e3 ? nf.format(v / 1e3) + 'k' : nf.format(v); };
  const percent = v => (v == null ? '–' : nf1.format(v * 100) + '%');

  function ticks(min, max) {
    if (max === min) max = min + 1;
    const raw = (max - min) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const lo = Math.floor(min / step + 1e-9) * step, out = [];
    for (let v = lo; v < max + step - 1e-9 * step; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
    return out;
  }

  function xy(o, W, H) {
    const vals = [];
    o.labels.forEach((_, i) => { if (o.stacked) vals.push(o.series.reduce((a, s) => a + (s.values[i] || 0), 0)); else o.series.forEach(s => vals.push(s.values[i] || 0)); });
    const tk = o.percent ? [0, .25, .5, .75, 1] : ticks(Math.min(0, ...vals), Math.max(0, ...vals));
    const lo = tk[0], hi = tk[tk.length - 1], L = 46, R = 8, T = 10, B = 24;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B), bw = (W - L - R) / o.labels.length, cx = i => L + bw * (i + .5);
    let g = '';
    tk.forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'axis' : 'grid'}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${o.percent ? percent(v) : short(v)}</text>`; });
    const every = Math.ceil(30 / bw);
    o.labels.forEach((l, i) => { if (i % every === 0) g += `<text x="${cx(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; });
    if (o.type === 'line') {
      o.series.forEach(s => {
        let d = '', pen = false, last = -1;
        s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; last = i; });
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ' stroke-dasharray="5 5"' : ''}/>`;
        if (last >= 0 && !s.dash) g += `<circle cx="${cx(last)}" cy="${y(s.values[last])}" r="4" fill="${s.color}" class="dot"/>`;
      });
    } else {
      const ns = o.stacked ? 1 : o.series.length, w = Math.max(2, Math.min(22, (bw * .72 - 2 * (ns - 1)) / ns));
      const bar = (x, a, b, c, round) => {
        const h = Math.abs(a - b); if (h < .5) return '';
        const r = round ? Math.min(4, w / 2, h) : 0, up = b < a;
        const d = up ? `M${x} ${a}V${b + r}Q${x} ${b} ${x + r} ${b}H${x + w - r}Q${x + w} ${b} ${x + w} ${b + r}V${a}Z` : `M${x} ${a}V${b - r}Q${x} ${b} ${x + r} ${b}H${x + w - r}Q${x + w} ${b} ${x + w} ${b - r}V${a}Z`;
        return `<path d="${d}" fill="${c}"/>`;
      };
      o.labels.forEach((_, i) => {
        if (o.stacked) {
          let acc = 0; const top = o.series.map(s => s.values[i] || 0).reduce((t, v, k) => (v > 0 ? k : t), 0);
          o.series.forEach((s, k) => { const v = s.values[i] || 0; if (!v) return; const a = y(acc) - (acc ? 2 : 0); acc += v; g += bar(cx(i) - w / 2, a, Math.min(a, y(acc)), s.color, k === top); });
        } else o.series.forEach((s, k) => { const v = s.values[i]; if (v) g += bar(cx(i) - (w * ns + 2 * (ns - 1)) / 2 + k * (w + 2), y(0), y(v), s.color, true); });
      });
    }
    return { svg: g, L, bw, T, B };
  }

  const legend = s => (s.length < 2 ? '' : `<div class="legend">${s.map(x => `<span><i style="background:${x.dash ? 'none' : x.color};${x.dash ? 'border-top:2px dashed ' + x.color + ';height:0' : ''}"></i>${esc(x.name)}</span>`).join('')}</div>`);
  const table = o => { const f = o.percent ? percent : money; return `<details class="data"><summary>Xem bảng số</summary><div class="scroll"><table><thead><tr><th></th>${o.series.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${o.labels.map((l, i) => `<tr><th>${esc(l)}</th>${o.series.map(s => `<td>${f(s.values[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`; };

  function draw(el, o, fixed) {
    const W = fixed || el.clientWidth, H = o.height || 220;
    if (!W) return;
    const r = xy(o, W, H);
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)}"><rect class="hover" y="${r.T}" height="${H - r.T - r.B}" width="${r.bw}" x="0" visibility="hidden"/>${r.svg}</svg><div class="tip" hidden></div>`;
    if (fixed) return;
    const tip = el.querySelector('.tip'), hov = el.querySelector('.hover'), f = o.percent ? percent : money;
    const show = e => {
      const x = e.clientX - el.getBoundingClientRect().left, i = Math.floor((x - r.L) / r.bw);
      if (i < 0 || i >= o.labels.length) return hide();
      hov.setAttribute('x', r.L + i * r.bw); hov.setAttribute('visibility', 'visible');
      tip.innerHTML = `<b>${esc((o.tipLabel || (l => l))(o.labels[i]))}</b>${o.series.map(s => `<div><i style="background:${s.color}"></i>${esc(s.name)}<span>${f(s.values[i])}</span></div>`).join('')}`;
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, r.L + (i + .5) * r.bw - tip.offsetWidth / 2)) + 'px';
    };
    const hide = () => { tip.hidden = true; hov.setAttribute('visibility', 'hidden'); };
    el.onpointermove = show; el.onpointerdown = show; el.onpointerleave = hide;
  }

  const hbars = o => { const max = Math.max(1, ...o.series.flatMap(s => s.values.map(v => Math.abs(v || 0)))); return `<div class="hbars">${o.labels.map((l, i) => `<div class="hb"><span class="hl">${esc(l)}</span><div class="ht">${o.series.map(s => `<div class="hr" title="${esc(s.name)}: ${money(s.values[i])}"><i style="width:${Math.max(0, s.values[i]) / max * 68}%;background:${s.color}"></i><span>${s.values[i] ? short(s.values[i]) : '–'}</span></div>`).join('')}</div></div>`).join('')}</div>`; };

  function donut(items) {
    const tot = items.reduce((a, x) => a + x.value, 0), R = 62, C = 2 * Math.PI * R; let off = 0;
    const seg = tot ? items.filter(x => x.value > 0).map(x => { const len = x.value / tot * C, gap = len < C ? 2 : 0, s = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="${x.color}" stroke-width="22" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${esc(x.name)}: ${money(x.value)}</title></circle>`; off += len; return s; }).join('') : `<circle cx="80" cy="80" r="${R}" fill="none" class="empty" stroke-width="22"/>`;
    return `<div class="donut"><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Tỷ trọng doanh thu theo nguồn khách">${seg}<text x="80" y="85" text-anchor="middle" class="mid">${short(tot)}</text></svg><ul>${items.map(x => `<li><i style="background:${x.color}"></i>${esc(x.name)}<b>${tot ? percent(x.value / tot) : '–'}</b></li>`).join('')}</ul></div>`;
  }
  window.Charts = { esc, money, short, percent, draw, legend, table, hbars, donut, nf, nf1 };
})();
