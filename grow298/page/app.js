// Drawing helpers and drawings. Release marker = 3 Dec 2026.
window.G298 = (() => {
  const REL = '2026-12-03';
  const pd = (s) => new Date(s + 'T00:00:00Z');
  const dfmt = d3.utcFormat('%-d %b');
  const nf = new Intl.NumberFormat('en-IN');
  const fmt = (v, kind) => {
    if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return '—';
    if (kind === 'pct') return (Math.round(v * 10) / 10) + '%';
    if (kind === 'rs') return '₹' + nf.format(Math.round(v));
    if (kind === 'date') return dfmt(pd(v));
    if (kind === 'dec') return String(Math.round(v * 10) / 10);
    return nf.format(v);
  };
  const C = () => ({
    a: dash.colors[0], b: dash.colors[1], c: dash.colors[2], d: dash.colors[3], e: dash.colors[4], f: dash.colors[5],
    muted: 'var(--cds-chart-muted)', bad: 'var(--cds-chart-status-critical)',
  });
  const notOk = (el, id) => {
    const st = dash.data(id).status;
    if (st === 'ok') return false;
    if (st === 'loading') return true;
    el.classList.remove('dash-skeleton');
    el.replaceChildren();
    const p = document.createElement('p');
    p.className = 'g-empty';
    p.textContent = st === 'error' ? 'This part failed to load.' : '—';
    el.appendChild(p);
    return true;
  };

  function bars(el, o) {
    el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (!o.rows.length) {
      const p = document.createElement('p'); p.className = 'g-empty'; p.textContent = o.empty || 'No data yet.'; el.appendChild(p); return;
    }
    const W = Math.max(260, el.clientWidth), H = o.height || 230, m = {t: o.mt || 22, r: 10, b: 26, l: 44};
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
    const xs = d3.scaleBand().domain(o.rows.map((r) => r[o.x])).range([m.l, W - m.r]).paddingInner(0.2).paddingOuter(0.05);
    const tot = (r) => d3.sum(o.series, (s) => +r[s.key] || 0);
    const y = d3.scaleLinear().domain([0, o.share ? 100 : (o.ymax || d3.max(o.rows, tot) || 1)]).nice().range([H - m.b, m.t]);
    const yf = o.share ? ((d) => d + '%') : (o.yfmt || d3.format('~s'));
    const ga = svg.append('g').attr('class', 'g-axis').attr('transform', `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(yf));
    ga.select('.domain').remove();
    ga.selectAll('line').style('stroke', 'var(--cds-chart-grid)');
    const per = Math.max(1, Math.ceil(o.rows.length * 52 / (W - m.l)));
    const gx = svg.append('g').attr('class', 'g-axis').attr('transform', `translate(0,${H - m.b})`)
      .call(d3.axisBottom(xs).tickValues(xs.domain().filter((d, i) => i % per === 0)).tickSize(0).tickPadding(7)
        .tickFormat(o.xfmt || ((d) => dfmt(pd(d)))));
    gx.select('.domain').style('stroke', 'var(--cds-chart-axis)');
    const g = svg.append('g');
    for (const r of o.rows) {
      let acc = 0; const t = tot(r);
      for (const s of o.series) {
        const v = +r[s.key] || 0, val = o.share ? (t ? v / t * 100 : 0) : v;
        g.append('rect').attr('x', xs(r[o.x])).attr('width', xs.bandwidth()).attr('y', y(acc + val))
          .attr('height', Math.max(0, y(acc) - y(acc + val))).style('fill', s.color).style('opacity', o.muted && o.muted(r) ? 0.4 : 1);
        acc += val;
      }
      if (o.top && xs.bandwidth() >= (o.topMin || 26)) {
        const lbl = o.top(r);
        if (lbl) g.append('text').attr('class', 'g-top').attr('x', xs(r[o.x]) + xs.bandwidth() / 2).attr('y', y(acc) - 4).attr('text-anchor', 'middle').text(lbl);
      }
    }
    const rel = o.rows.find((r) => r[o.x] >= (o.marker || REL));
    if (o.marker !== false && rel) {
      const px = xs(rel[o.x]) - xs.step() * xs.paddingInner() / 2;
      svg.append('line').attr('x1', px).attr('x2', px).attr('y1', 4).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
      const tx = svg.append('text').attr('class', 'g-mark').attr('y', 12).text(o.markerLabel || '1.2.25');
      const tw = tx.node().getComputedTextLength ? tx.node().getComputedTextLength() : 30;
      tx.attr('x', px + 4 + tw > W ? px - 4 - tw : px + 4);
    }
    const tip = document.createElement('div'); tip.className = 'g-tip'; tip.hidden = true; el.appendChild(tip);
    svg.append('g').selectAll('rect').data(o.rows).join('rect')
      .attr('x', (r) => xs(r[o.x]) - xs.step() * xs.paddingInner() / 2).attr('width', xs.step())
      .attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, r) => {
        tip.replaceChildren();
        const h = document.createElement('b'); h.textContent = o.tipTitle ? o.tipTitle(r) : dfmt(pd(r[o.x])); tip.appendChild(h);
        for (const [k, v] of o.tip(r)) { const d = document.createElement('div'); d.textContent = k + ': ' + v; tip.appendChild(d); }
        tip.hidden = false;
        const [px] = d3.pointer(ev, el);
        tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, px + 12)) + 'px';
        tip.style.top = m.t + 'px';
      })
      .on('pointerleave', () => { tip.hidden = true; });
  }

  function table(el, id, cols, keyOf) {
    if (notOk(el, id)) return;
    el.replaceChildren();
    for (const r of dash.data(id).data) {
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(keyOf(r));
      for (const c of cols) {
        const td = document.createElement('td');
        td.textContent = c.label ? c.label(r) : fmt(r[c.f], c.fmt);
        if (c.fmt && c.fmt !== 'text') td.className = 'g-num';
        tr.appendChild(td);
      }
      el.appendChild(tr);
    }
  }

  return {REL, pd, dfmt, fmt, C, notOk, bars, table, dp: 'all'};
})();

// Every single number on the page: <span data-draw="num" data-source data-field [data-where] data-fmt>
dash.draw('num', (el) => {
  const id = el.dataset.source, f = el.dataset.field, w = el.dataset.where;
  const d = dash.data(id);
  if (d.status !== 'ok') { if (d.status !== 'loading') { el.classList.remove('dash-skeleton'); el.textContent = '—'; } return; }
  el.classList.remove('dash-skeleton');
  let row = d.data[0];
  if (w) { const i = w.indexOf('='); const k = w.slice(0, i), v = decodeURIComponent(w.slice(i + 1)); row = d.data.find((r) => String(r[k]) === v); }
  el.textContent = G298.fmt(row ? row[f] : null, el.dataset.fmt);
});

// Live / not yet states
dash.onData(() => {
  const g = dash.data('golive');
  const r = g.status === 'ok' && g.data[0];
  const live = !!r && (r.confirm_lines + r.sheet_opens + r.nudge_records + r.missed_opened) > 0;
  document.querySelectorAll('[data-when]').forEach((e) => { e.hidden = (e.dataset.when === 'live') !== live; });
  document.querySelectorAll('[data-on]').forEach((e) => {
    const on = !!r && (r[e.dataset.on] || 0) > 0;
    e.hidden = (e.dataset.state === 'on') !== on;
  });
});

// Legend swatches take the series colours
dash.onData(() => {
  const c = G298.C();
  document.querySelectorAll('[data-swatch]').forEach((s) => { s.style.background = c[s.dataset.swatch]; });
});

// Day-pending picker for the daily answers chart
document.querySelectorAll('.g-dp').forEach((sel) => {
  sel.addEventListener('change', () => { G298.dp = sel.value; dash.draw('answered-chart'); });
});

dash.draw('answered-chart', (el) => {
  if (G298.notOk(el, 'answered_daily')) return;
  const c = G298.C();
  const rows = dash.data('answered_daily').data.filter((r) => r.days_pending === G298.dp).sort((a, b) => a.day.localeCompare(b.day));
  G298.bars(el, {
    rows, x: 'day', aria: 'Daily missed-slot ticket-days by first answer by next 9 AM; answered share printed on each bar',
    series: [{key: 'confirmed', color: c.a}, {key: 'cancelled', color: c.b}, {key: 'started', color: c.c}, {key: 'unanswered', color: c.muted}],
    top: (r) => r.answered_pct == null ? '' : Math.round(r.answered_pct) + '%',
    muted: (r) => r.status !== 'final',
    tip: (r) => [['Eligible ticket-days', G298.fmt(r.eligible)], ['Answered by next 9 AM', G298.fmt(r.answered) + ' (' + G298.fmt(r.answered_pct, 'pct') + ')'],
      ['  "Install today"', G298.fmt(r.confirmed)], ['  Cancelled by CSP', G298.fmt(r.cancelled)], ['  Install started', G298.fmt(r.started)], ['No answer', G298.fmt(r.unanswered)],
      ['Status', r.status === 'final' ? 'final' : 'still counting']],
  });
});

// Removed after technician assigned: by week created, or by day created (from 19 Nov) when the selector says so
G298.rm = 'week';
document.querySelectorAll('.g-rm').forEach((sel) => {
  sel.addEventListener('change', () => {
    G298.rm = sel.value;
    const wrap = document.getElementById('removal-day-wrap'); if (wrap) wrap.hidden = G298.rm !== 'day';   // unhide first: hidden parts are not drawn
    dash.draw('removal-chart'); dash.draw('removal-day-rows');
  });
});
G298.rmDays = () => dash.data('removal_daily').data.filter((r) => r.day >= '2026-11-19').sort((a, b) => a.day.localeCompare(b.day))
  .map((r) => ({...r, removed_pct: r.tech_assigned_tasks ? r.removed_by_system / r.tech_assigned_tasks * 100 : null}));
dash.draw('removal-chart', (el) => {
  const byDay = G298.rm === 'day';
  if (G298.notOk(el, byDay ? 'removal_daily' : 'removal_weekly')) return;
  const c = G298.C();
  const rows = byDay ? G298.rmDays() : dash.data('removal_weekly').data.filter((r) => r.week >= '2026-09-01').sort((a, b) => a.week.localeCompare(b.week));
  const x = byDay ? 'day' : 'week';
  G298.bars(el, {
    rows, x, aria: (byDay ? 'Daily' : 'Weekly') + ' share of technician-assigned install tasks removed by the system',
    series: [{key: 'removed_pct', color: c.bad}], yfmt: (d) => d + '%', marker: byDay ? '2026-12-03' : '2026-11-30',
    xfmt: (d) => G298.dfmt(G298.pd(d)), topMin: byDay ? 30 : 26,
    top: (r) => r.removed_pct == null ? '' : (Math.round(r.removed_pct * 10) / 10) + '%',
    muted: (r) => r.status !== 'final',
    tipTitle: (r) => (byDay ? 'Created ' : 'Week of ') + G298.dfmt(G298.pd(r[x])),
    tip: (r) => [['Tasks with a technician', G298.fmt(r.tech_assigned_tasks)], ['Removed by system', G298.fmt(r.removed_by_system) + ' (' + G298.fmt(r.removed_pct, 'pct') + ')'],
      ['Spend lost', G298.fmt(r.spend_lost_rs, 'rs')], ['Status', r.status === 'final' ? 'final' : 'still maturing']],
  });
});

// The day-wise table, newest day first; shown only in the by-day view
dash.draw('removal-day-rows', (el) => {
  if (G298.rm !== 'day' || G298.notOk(el, 'removal_daily')) return;
  el.replaceChildren();
  for (const r of G298.rmDays().reverse()) {
    const tr = document.createElement('tr'); tr.dataset.key = r.day;
    const td = (t, num) => { const e = document.createElement('td'); e.textContent = t; if (num) e.className = 'g-num'; tr.appendChild(e); };
    td(G298.fmt(r.day, 'date')); td(G298.fmt(r.tech_assigned_tasks), true); td(G298.fmt(r.removed_by_system), true); td(G298.fmt(r.removed_pct, 'pct'), true);
    td(r.status === 'final' ? 'Final' : 'Still counting');
    el.appendChild(tr);
  }
});

dash.draw('cohort-chart', (el) => {
  if (G298.notOk(el, 'slot_cohort')) return;
  const c = G298.C();
  const rows = dash.data('slot_cohort').data.slice().sort((a, b) => a.slot_day.localeCompare(b.slot_day));
  G298.bars(el, {
    rows, x: 'slot_day', share: true, marker: '2026-12-02', aria: 'Missed-slot tasks by slot day: share installed on day +1, +2, +3, removed, other end, still open',
    series: [{key: 'installed_d1', color: c.a}, {key: 'installed_d2', color: c.c}, {key: 'installed_d3', color: c.d}, {key: 'installed_later', color: c.e},
      {key: 'removed_by_system', color: c.bad}, {key: 'other_end', color: c.b}, {key: 'still_open', color: c.muted}],
    muted: (r) => r.status !== 'final',
    tipTitle: (r) => 'Slot day ' + G298.dfmt(G298.pd(r.slot_day)),
    tip: (r) => {
      const p = (k) => G298.fmt(r[k]) + ' (' + G298.fmt(r.missed_slot_tasks ? r[k] / r.missed_slot_tasks * 100 : null, 'pct') + ')';
      return [['Missed-slot tasks', G298.fmt(r.missed_slot_tasks)], ['Installed day +1', p('installed_d1')], ['Installed day +2', p('installed_d2')], ['Installed day +3', p('installed_d3')],
        ['Installed later', p('installed_later')], ['Removed by system', p('removed_by_system')], ['Other end', p('other_end')], ['Still open', p('still_open')]];
    },
  });
});

const PERIOD = {oct: 'October 2026', before: '19 Nov – 2 Dec', after: 'From 4 Dec'};
const DPL = {all: 'All missed days', 1: 'Day +1', 2: 'Day +2', 3: 'Day +3 (last day)'};

dash.draw('dp-rows', (el) => G298.table(el, 'answered_summary', [
  {label: (r) => DPL[r.days_pending]}, {f: 'before_eligible', fmt: 'int'}, {f: 'before_answered_pct', fmt: 'pct'},
  {f: 'after_eligible', fmt: 'int'}, {f: 'after_answered_pct', fmt: 'pct'}, {f: 'after_confirmed', fmt: 'int'}, {f: 'after_kept_pct', fmt: 'pct'},
], (r) => r.days_pending));

dash.draw('removal-rows', (el) => G298.table(el, 'removal_summary', [
  {label: (r) => PERIOD[r.period]}, {f: 'days', fmt: 'int'}, {f: 'tech_assigned_tasks', fmt: 'int'}, {f: 'removed_by_system', fmt: 'int'},
  {f: 'removed_pct', fmt: 'pct'}, {f: 'spend_per_100_rs', fmt: 'rs'},
], (r) => r.period));

dash.draw('slot-rows', (el) => G298.table(el, 'slot_summary', [
  {label: (r) => r.period === 'before' ? 'Slot days 19 Nov – 1 Dec' : 'Slot days from 3 Dec'}, {f: 'slot_days', fmt: 'int'}, {f: 'missed_slot_tasks', fmt: 'int'},
  {f: 'installed_by_d3_pct', fmt: 'pct'}, {f: 'removed_pct', fmt: 'pct'},
], (r) => r.period));

// Step-by-step funnel table, one column per day since release
dash.draw('ticket-funnel', (el) => {
  if (G298.notOk(el, 'ticket_funnel_steps')) return;
  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  const rows = dash.data('ticket_funnel_steps').data;
  if (!rows.length) return;
  const days = Object.keys(rows[0]).filter((k) => k.startsWith('d_')).map((k) => k.slice(2));
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const top = Math.max(1, rows[0].total);
  const c = G298.C();
  const t = document.createElement('table'); t.className = 'g-table g-tf';
  const hr = document.createElement('tr');
  const th = (txt, num) => { const e = document.createElement('th'); e.textContent = txt; if (num) e.className = 'g-num'; hr.appendChild(e); };
  th('Step'); days.forEach((d) => th(G298.fmt(d, 'date') + (d === today ? ' (so far)' : ''), true)); th('Total', true); th('% of delayed', true); th('', false);
  const thead = document.createElement('thead'); thead.appendChild(hr); t.appendChild(thead);
  const tb = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.dataset.key = r.step_no;
    if (r.step.charAt(0) === '…') tr.className = 'sub';
    if (['1', '3', '12', '13'].includes(r.step_no)) tr.classList.add('key');
    const td = (txt, num) => { const e = document.createElement('td'); e.textContent = txt; if (num) e.className = 'g-num'; tr.appendChild(e); return e; };
    td(r.step_no + '. ' + r.step);
    days.forEach((d) => td(G298.fmt(r['d_' + d]), true));
    td(G298.fmt(r.total), true); td(r.pct == null ? '' : G298.fmt(r.pct, 'pct'), true);
    const b = td(''); b.className = 'g-tf-bar';
    const bar = document.createElement('div'); bar.className = 'g-fs-b'; const i = document.createElement('i');
    i.style.width = Math.min(100, Math.max(r.total ? 0.8 : 0, r.total / top * 100)) + '%'; i.style.background = r.step_no === '1' ? c.muted : (r.step_no === '3' && !r.total ? c.bad : c.a);
    bar.appendChild(i); b.appendChild(bar);
    tb.appendChild(tr);
  }
  t.appendChild(tb); el.appendChild(t);
});

dash.draw('upd-funnel', (el) => {
  if (G298.notOk(el, 'updated_funnel')) return;
  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  const c = G298.C();
  const rows = dash.data('updated_funnel').data;
  for (const level of ['csp', 'ticket']) {
    const part = rows.filter((r) => r.level === level);
    const h = document.createElement('div'); h.className = 'g-fs-h';
    h.textContent = level === 'csp' ? 'CSPs on 1.2.25 or later' : 'Their delayed install tickets (ticket-days)';
    el.appendChild(h);
    const top = Math.max(1, part[0].count);
    for (const r of part) {
      const row = document.createElement('div'); row.className = 'g-fs' + (r.step.charAt(0) === '…' ? ' sub' : '');
      const lab = document.createElement('div'); lab.className = 'g-fs-l'; lab.textContent = r.step;
      const bar = document.createElement('div'); bar.className = 'g-fs-b';
      const fill = document.createElement('i'); fill.style.width = Math.min(100, Math.max(r.count ? 0.6 : 0, r.count / top * 100)) + '%';
      fill.style.background = (r.step_no === 'c1' || r.step_no === 't1') ? c.muted : c.a; bar.appendChild(fill);
      const n = document.createElement('div'); n.className = 'g-fs-n'; n.textContent = G298.fmt(r.count);
      const p = document.createElement('div'); p.className = 'g-fs-p';
      p.textContent = r.pct_of_base == null ? '' : G298.fmt(r.pct_of_base, 'pct') + (level === 'csp' ? ' of CSPs' : ' of tickets');
      row.append(lab, bar, n, p); el.appendChild(row);
    }
    if (level === 'ticket' && !part[0].count) {
      const e = document.createElement('p'); e.className = 'g-empty';
      e.textContent = 'No delayed install ticket at these CSPs since they updated, so nothing to show yet.';
      el.appendChild(e);
    }
  }
});

dash.draw('upd-csp-rows', (el) => {
  const dt = (v) => v ? d3.utcFormat('%-d %b, %-I:%M %p')(new Date(v.replace(' ', 'T') + ':00Z')) : '—';
  G298.table(el, 'updated_csps_top', [
    {label: (r) => (r.csp_name || '—').trim() + ' · ' + r.csp_id}, {label: (r) => r.updated_by || '—'}, {label: (r) => dt(r.updated_at)},
    {f: 'install_tasks', fmt: 'int'}, {f: 'tech_assigned_tasks', fmt: 'int'}, {f: 'delayed_ticket_days', fmt: 'int'}, {f: 'nudge', fmt: 'int'},
    {f: 'ticket_opened', fmt: 'int'}, {f: 'sheet_shown', fmt: 'int'}, {f: 'said_today', fmt: 'int'}, {f: 'ms_cancel', fmt: 'int'}, {f: 'answered', fmt: 'int'}, {f: 'installed_same_day', fmt: 'int'},
  ], (r) => r.csp_id);
});

// Before vs after, CSPs on app 1.2.25+: one table in plain words. A "late install" is one ticket on one missed day.
dash.draw('prepost-rows', (el) => {
  if (G298.notOk(el, 'pre_post_rows')) return;
  const rows = dash.data('pre_post_rows').data;
  el.replaceChildren();
  const span = (r, p) => r[p + '_first'] ? G298.fmt(r[p + '_first'], 'date') + (r[p + '_last'] !== r[p + '_first'] ? ' – ' + G298.fmt(r[p + '_last'], 'date') : '') : 'no finished day yet';
  const P1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%');
  const group = (text, r) => {
    const h = document.createElement('tr'); h.className = 'g-pp-h';
    const c = (t, cls) => { const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; h.appendChild(td); };
    c(text); c(r ? span(r, 'before') : '', 'g-num'); c(r ? span(r, 'after') : '', 'g-num'); c(''); c('');
    el.appendChild(h);
  };
  // value on top, "n of N" underneath in small muted text
  const val = (tr, top, under) => {
    const td = document.createElement('td'); td.className = 'g-num';
    const t = document.createElement('div'); t.textContent = top; td.appendChild(t);
    if (under) { const u = document.createElement('div'); u.className = 'g-pp-sub'; u.textContent = under; td.appendChild(u); }
    tr.appendChild(td);
  };
  const READ = (r) => r.read === 'Clear change' ? (r.change_pts > 0 ? 'Clearly higher' : 'Clearly lower')
    : r.read === 'No clear change yet' ? 'Too early to say' : r.read === 'New with the sheet' ? 'New, nothing to compare' : '';
  let counts = false, shares = false;
  for (const r of rows) {
    if (r.key === 'csp_closed') continue;   // not shown in the table (the user removed this row); the calc keeps it for the Impact line
    if (r.kind === 'count' && !counts) { counts = true; group('How many late installs', r); }
    if (r.kind !== 'count' && !shares) { shares = true; group('What happened on them (share of the late installs above)'); }
    const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(r.id);
    if (r.key === 'answered') tr.className = 'key';
    const m = document.createElement('td'); m.className = 'g-pp-m';
    const lab = document.createElement('div'); lab.textContent = r.label; m.appendChild(lab);
    if (r.help) { const h = document.createElement('div'); h.className = 'g-pp-sub'; h.textContent = r.help; m.appendChild(h); }
    tr.appendChild(m);
    const cell = (t, cls) => { const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; tr.appendChild(td); return td; };
    if (r.kind === 'count') { val(tr, G298.fmt(r.before_count)); val(tr, G298.fmt(r.after_count)); cell(''); cell(''); }
    else {
      if (r.kind === 'new') val(tr, '—', 'did not exist'); else val(tr, P1(r.before_pct), G298.fmt(r.before_count) + ' of ' + G298.fmt(r.before_n));
      val(tr, P1(r.after_pct), G298.fmt(r.after_count) + ' of ' + G298.fmt(r.after_n));
      cell(r.change_pts == null ? '' : (r.change_pts > 0 ? '+' : r.change_pts < 0 ? '−' : '') + Math.abs(r.change_pts).toFixed(1) + ' points', 'g-num');
      cell(READ(r), r.read === 'Clear change' ? 'g-pp-clear' : 'g-pp-muted');
    }
    el.appendChild(tr);
  }
});

// Is visibility the problem: does the owner or a manager open a late install, each install counted once
G298.opens = (el) => {
  if (G298.notOk(el, 'ticket_opens_summary')) return null;
  el.classList.remove('dash-skeleton'); el.replaceChildren();
  const rows = dash.data('ticket_opens_summary').data, get = (k) => rows.find((r) => r.key === k);
  if (!get('open3').after_n) { const p = document.createElement(el.tagName === 'TBODY' ? 'tr' : 'span'); p.className = 'g-empty'; p.textContent = 'No late install since the release has finished its 3 late days yet.'; el.appendChild(p); return null; }
  return get;
};
dash.draw('opens-take', (el) => {
  const g = G298.opens(el); if (!g) return;
  const o = g('open3'), idle = g('opened_no_action'), never = g('never_opened'), n = (v) => Math.round(v);
  const verdict = o.after_pct >= 80 && idle.after_count > never.after_count ? 'Visibility is not the main problem.' : never.after_count > idle.after_count ? 'Visibility is the bigger problem.' : 'Visibility is part of the problem.';
  el.textContent = `${verdict} Out of every 100 late installs, ${n(o.after_pct)} are opened by the owner or a manager before the 3 late days are over` + (o.before_n ? `, against ${n(o.before_pct)} before the release` : '') + `. ${n(idle.after_pct)} are opened and still get no action; ${n(never.after_pct)} are never opened and get no action.`;
});
dash.draw('opens-rows', (el) => {
  const g = G298.opens(el); if (!g) return;
  const P1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%');
  for (const k of ['open1', 'open2', 'open3']) {
    const r = g(k), tr = document.createElement('tr'); tr.dataset.key = k; if (k === 'open3') tr.className = 'key';
    const cell = (t, cls, sub) => { const td = document.createElement('td'); if (cls) td.className = cls; const a = document.createElement('div'); a.textContent = t; td.appendChild(a);
      if (sub) { const u = document.createElement('div'); u.className = 'g-pp-sub'; u.textContent = sub; td.appendChild(u); } tr.appendChild(td); };
    cell(r.label, 'g-pp-m');
    for (const p of ['before', 'after']) cell(P1(r[p + '_pct']), 'g-num', G298.fmt(r[p + '_count']) + ' of ' + G298.fmt(r[p + '_n']));
    cell(r.change_pts == null ? '' : (r.change_pts > 0 ? '+' : r.change_pts < 0 ? '−' : '') + Math.abs(r.change_pts).toFixed(1) + ' points', 'g-num');
    cell(r.read === 'Clear change' ? (r.change_pts > 0 ? 'Clearly higher' : 'Clearly lower') : 'Too early to say', r.read === 'Clear change' ? 'g-pp-clear' : 'g-pp-muted');
    el.appendChild(tr);
  }
});
dash.draw('opens-stuck', (el) => {
  const g = G298.opens(el); if (!g) return;
  const c = G298.C(), rm = g('removed'), ro = g('removed_opened');
  const bar = (p, label) => ({label, unit: 'late installs', n: g('acted')[p + '_n'], acted: g('acted')[p + '_count'], idle: g('opened_no_action')[p + '_count'], never: g('never_opened')[p + '_count']});
  G298.split(el, [bar('before', 'Before the release'), bar('after', 'After the release')], [{key: 'acted', label: 'got an action from the CSP', color: c.c}, {key: 'idle', label: 'opened, no action', color: c.b}, {key: 'never', label: 'never opened, no action', color: c.bad}]);
  G298.say(el, 'An action is: the CSP said “install today”, cancelled that customer’s install, or started the install.' + (rm.after_count ? ` Since the release the system cancelled ${G298.fmt(rm.after_count)} of these installs, and ${G298.fmt(ro.after_count)} of them (${G298.P0(ro.after_count / rm.after_count * 100)}) had been opened first.` : ''), 'g-note');
});
dash.draw('opens-csp', (el) => {
  if (!G298.opens(el)) return;
  const c = G298.C(), rows = dash.data('ticket_opens').data.filter((r) => r.block === 'csp'), get = (p) => rows.find((r) => r.period === p) || {};
  const bar = (p, label) => { const r = get(p); return {label, unit: 'CSPs with a late install', n: +r.n || 0, all: r.opened_all, some: r.opened_some, none: r.opened_none}; };
  G298.split(el, [bar('before', 'Before the release'), bar('after', 'After the release')], [{key: 'all', label: 'opened every one', color: c.c}, {key: 'some', label: 'opened some', color: c.d}, {key: 'none', label: 'opened none', color: c.bad}]);
  const a = get('after'), k = +a.opened_none || 0, u = +a.none_used_app || 0;
  if (k) G298.say(el, `Since the release, ${G298.fmt(k)} CSPs opened none of their late installs. ${u === k ? 'All of them' : G298.fmt(u) + ' of them'} still used the app on those days.`, 'g-note');
});
dash.draw('opens-daily', (el) => {
  if (!G298.opens(el)) return;
  const c = G298.C(), P0 = G298.P0;
  const rows = dash.data('ticket_opens').data.filter((r) => r.block === 'ticket').sort((a, b) => a.slot_day.localeCompare(b.slot_day)).map((r) => ({...r, pct: r.n ? r.open3 / r.n * 100 : null}));
  const f = (r, k) => G298.fmt(r[k]) + ' (' + P0(r.n ? r[k] / r.n * 100 : null) + ')';
  G298.bars(el, {
    rows, x: 'slot_day', height: 200, aria: 'Share of late installs opened by the owner or a manager within the 3 late days, by install day',
    series: [{key: 'pct', color: c.a}], yfmt: (d) => d + '%', ymax: 100, marker: '2026-12-03', markerLabel: 'release', muted: (r) => r.period === 'before',
    top: (r) => (r.pct == null ? '' : Math.round(r.pct) + '%'), tipTitle: (r) => 'Install day ' + G298.dfmt(G298.pd(r.slot_day)),
    tip: (r) => [['Late installs', G298.fmt(r.n)], ['Opened by the next day', f(r, 'open1')], ['Opened within 3 days', f(r, 'open3')], ['Got an action', f(r, 'acted')], ['Opened, no action', f(r, 'opened_no_action')], ['Never opened, no action', f(r, 'never_opened')]],
  });
});

// Booking FPN to install done, before vs after: the main tab's eight steps, one row per step with a bar for each period
dash.draw('fpn-funnel', (el) => {
  if (G298.notOk(el, 'fpn_funnel_steps')) return;
  const rows = dash.data('fpn_funnel_steps').data, c = G298.C();
  el.replaceChildren();
  const P1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%');
  const span = (r, p) => (r[p + '_first'] ? G298.fmt(r[p + '_first'], 'date') + (r[p + '_last'] !== r[p + '_first'] ? ' – ' + G298.fmt(r[p + '_last'], 'date') : '') : 'no FPN old enough yet');
  if (!rows.length || !rows[0].after_n) {
    const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.className = 'g-empty';
    td.textContent = 'No Booking FPN sent after the release is 5 days old yet.'; tr.appendChild(td); el.appendChild(tr); return;
  }
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    if (r.key === 'installed' || r.key === 'fpns') tr.className = 'key';
    const m = document.createElement('td'); m.className = 'g-pp-m';
    const lab = document.createElement('div'); lab.textContent = r.step_no + '. ' + r.step; m.appendChild(lab);
    const sub = document.createElement('div'); sub.className = 'g-pp-sub';
    sub.textContent = r.step_no === 1 ? 'Every install task starts here.' : `By: ${r.actor} · of the step before, ${P1(r.before_prev_pct)} got here before and ${P1(r.after_prev_pct)} after`;
    m.appendChild(sub); tr.appendChild(m);
    const val = (p, colour) => {
      const td = document.createElement('td'); td.className = 'g-num g-ff';
      const t = document.createElement('div'); t.textContent = r.step_no === 1 ? G298.fmt(r[p + '_count']) : P1(r[p + '_pct']); td.appendChild(t);
      const u = document.createElement('div'); u.className = 'g-pp-sub';
      u.textContent = r.step_no === 1 ? span(r, p) + ' · ' + G298.fmt(r[p + '_csps']) + ' CSPs' : G298.fmt(r[p + '_count']) + ' of ' + G298.fmt(r[p + '_n']);
      td.appendChild(u);
      const bar = document.createElement('div'); bar.className = 'g-fs-b'; const i = document.createElement('i');
      i.style.width = Math.max(0.6, r[p + '_pct'] || 0) + '%'; i.style.background = colour; bar.appendChild(i); td.appendChild(bar);
      tr.appendChild(td);
    };
    val('before', c.muted); val('after', c.a);
    const cell = (t, cls) => { const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; tr.appendChild(td); };
    cell(r.change_pts == null ? '' : (r.change_pts > 0 ? '+' : r.change_pts < 0 ? '−' : '') + Math.abs(r.change_pts).toFixed(1) + ' points', 'g-num');
    cell(r.read === 'Clear change' ? (r.change_pts > 0 ? 'Clearly higher' : 'Clearly lower') : r.read ? 'Too early to say' : '', r.read === 'Clear change' ? 'g-pp-clear' : 'g-pp-muted');
    el.appendChild(tr);
  }
});

// The one-line reading above the funnel table
dash.draw('fpn-take', (el) => {
  if (G298.notOk(el, 'fpn_funnel_steps')) return;
  const rows = dash.data('fpn_funnel_steps').data, r = rows.find((x) => x.key === 'installed');
  el.classList.remove('dash-skeleton');
  if (!r || !r.after_n) { el.textContent = 'No Booking FPN sent after the release is 5 days old yet, so there is nothing to compare.'; return; }
  const n = (v) => Math.round(v);
  const read = r.read === 'Clear change' ? (r.change_pts > 0 ? 'That is clearly higher.' : 'That is clearly lower.') : 'The gap is small enough to be chance, so it is too early to call it a change.';
  el.textContent = `Out of every 100 Booking FPNs sent to CSPs on the new app, ${n(r.after_pct)} ended in an install within 5 days, against ${n(r.before_pct)} for the same CSPs before the release. ${read}`;
});

// 11 AM reminder push, day by day: CSP owners picked, got the push on a phone, tapped it
dash.draw('push-trend', (el) => {
  if (G298.notOk(el, 'push_daily')) return;
  const rows = dash.data('push_daily').data, c = G298.C(), N = (v) => G298.fmt(v);
  el.classList.remove('dash-skeleton'); el.replaceChildren();
  if (!rows.length) { const p = document.createElement('p'); p.className = 'g-empty'; p.textContent = 'The 11 AM reminder has not run yet.'; el.appendChild(p); return; }
  const series = [
    {key: 'picked', name: 'with a late install', color: c.muted, dash: '4 3'},
    {key: 'got', name: 'got the push', color: c.a},
    {key: 'tapped', name: 'tapped it', color: c.e},
  ];
  const W = Math.max(260, el.clientWidth), H = 230, wide = W >= 520, m = {t: 16, r: wide ? 150 : 34, b: 26, l: 40};
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', '11 AM reminder push by day: CSP owners with a late install, how many got the push on their phone, and how many tapped it');
  const x = d3.scalePoint().domain(rows.map((r) => r.day)).range([m.l + 14, W - m.r - 6]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => Math.max(r.picked, r.got, r.tapped)) || 1]).nice().range([H - m.b, m.t]);
  const ga = svg.append('g').attr('class', 'g-axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(d3.format('d')));
  ga.select('.domain').remove(); ga.selectAll('line').style('stroke', 'var(--cds-chart-grid)');
  const per = Math.max(1, Math.ceil(rows.length * 52 / (W - m.l - m.r)));
  const gx = svg.append('g').attr('class', 'g-axis').attr('transform', `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues(x.domain().filter((d, i) => i % per === 0)).tickSize(0).tickPadding(7).tickFormat((d) => G298.dfmt(G298.pd(d))));
  gx.select('.domain').style('stroke', 'var(--cds-chart-axis)');
  const last = rows[rows.length - 1], done = rows.filter((r) => !r.counting);
  const g = svg.append('g');
  for (const s of series) {
    const line = d3.line().x((r) => x(r.day)).y((r) => y(r[s.key]));
    // the days that are finished as a solid line; the day still counting joins with a faint dashed piece
    if (done.length > 1) g.append('path').attr('d', line(done)).style('fill', 'none').style('stroke', s.color).style('stroke-width', 2).style('stroke-dasharray', s.dash || null);
    if (last.counting && done.length) g.append('path').attr('d', line([done[done.length - 1], last])).style('fill', 'none').style('stroke', s.color).style('stroke-width', 2).style('stroke-dasharray', '2 4').style('opacity', 0.6);
    for (const r of rows) {
      g.append('circle').attr('cx', x(r.day)).attr('cy', y(r[s.key])).attr('r', 4).style('stroke', r.counting ? s.color : 'var(--color-panel)').style('stroke-width', 2)
        .style('fill', r.counting ? 'var(--color-panel)' : s.color);
    }
  }
  // end labels: the latest value of each line, pushed apart when they would overlap
  const ends = series.map((s) => ({s, v: last[s.key], y: y(last[s.key])})).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  for (let i = ends.length - 1; i >= 0; i--) { const cap = H - m.b - 2 - (ends.length - 1 - i) * 14; if (ends[i].y > cap) ends[i].y = cap; }
  for (const e of ends) g.append('text').attr('class', 'g-top').attr('x', x(last.day) + 10).attr('y', e.y + 3.5).text(N(e.v) + (wide ? ' ' + e.s.name + (last.counting && e.s.key !== 'picked' ? ' so far' : '') : ''));
  const tip = document.createElement('div'); tip.className = 'g-tip'; tip.hidden = true; el.appendChild(tip);
  const cross = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3').style('display', 'none');
  const step = rows.length > 1 ? x.step() : W - m.l - m.r;
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.day) - step / 2).attr('width', step).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
    .on('pointerenter pointermove', (ev, r) => {
      cross.attr('x1', x(r.day)).attr('x2', x(r.day)).style('display', null);
      tip.replaceChildren();
      const h = document.createElement('b'); h.textContent = G298.dfmt(G298.pd(r.day)) + (r.counting ? ' (still counting)' : ''); tip.appendChild(h);
      for (const [k, v] of [['CSP owners with a late install', N(r.picked)], ['Got the push on their phone', N(r.got) + (r.got_pct == null ? '' : ' (' + Math.round(r.got_pct) + '%)')],
        ['Tapped it', N(r.tapped) + (r.tapped_pct == null ? '' : ' (' + Math.round(r.tapped_pct) + '% of those who got it)')], ['Logged out of the app', N(r.logged_out)]]) {
        const d = document.createElement('div'); d.textContent = k + ': ' + v; tip.appendChild(d);
      }
      tip.hidden = false;
      const [px] = d3.pointer(ev, el);
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, px + 12)) + 'px'; tip.style.top = m.t + 'px';
    })
    .on('pointerleave', () => { tip.hidden = true; cross.style('display', 'none'); });
});

// Impact of the push: late installs with no answer yet at 11 AM, days without the push against days with it
dash.draw('push-impact-rows', (el) => {
  if (G298.notOk(el, 'push_impact_rows')) return;
  const rows = dash.data('push_impact_rows').data; el.replaceChildren();
  const P1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%');
  const span = (r, p) => (r[p + '_first'] ? G298.fmt(r[p + '_first'], 'date') + (r[p + '_last'] !== r[p + '_first'] ? ' – ' + G298.fmt(r[p + '_last'], 'date') : '') : '—');
  if (!rows.length || !rows[0].after_n) {
    const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.className = 'g-empty';
    td.textContent = 'No finished day with the push yet.'; tr.appendChild(td); el.appendChild(tr); return;
  }
  const head = document.createElement('tr'); head.className = 'g-pp-h';
  for (const [t, cls] of [['Late installs with no answer yet at 11 AM'], [G298.fmt(rows[0].before_n) + ' · ' + span(rows[0], 'before'), 'g-num'], [G298.fmt(rows[0].after_n) + ' · ' + span(rows[0], 'after'), 'g-num'], [''], ['']]) {
    const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; head.appendChild(td);
  }
  el.appendChild(head);
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.dataset.key = r.key; if (r.key === 'answered_after') tr.className = 'key';
    const m = document.createElement('td'); m.className = 'g-pp-m';
    const lab = document.createElement('div'); lab.textContent = r.label; m.appendChild(lab);
    if (r.help) { const h = document.createElement('div'); h.className = 'g-pp-sub'; h.textContent = r.help; m.appendChild(h); }
    tr.appendChild(m);
    for (const p of ['before', 'after']) {
      const td = document.createElement('td'); td.className = 'g-num';
      const t = document.createElement('div'); t.textContent = P1(r[p + '_pct']); td.appendChild(t);
      const u = document.createElement('div'); u.className = 'g-pp-sub'; u.textContent = G298.fmt(r[p + '_count']) + ' of ' + G298.fmt(r[p + '_n']); td.appendChild(u);
      tr.appendChild(td);
    }
    const cell = (t, cls) => { const td = document.createElement('td'); td.textContent = t; if (cls) td.className = cls; tr.appendChild(td); };
    cell(r.change_pts == null ? '' : (r.change_pts > 0 ? '+' : r.change_pts < 0 ? '−' : '') + Math.abs(r.change_pts).toFixed(1) + ' points', 'g-num');
    cell(r.read === 'Clear change' ? (r.change_pts > 0 ? 'Clearly higher' : 'Clearly lower') : 'Too early to say', r.read === 'Clear change' ? 'g-pp-clear' : 'g-pp-muted');
    el.appendChild(tr);
  }
});

// Tracking the push day by day: share of waiting late installs answered after 11 AM, one bar per finished day
dash.draw('push-impact-daily', (el) => {
  if (G298.notOk(el, 'push_impact_daily')) return;
  const rows = dash.data('push_impact_daily').data, c = G298.C(), first = rows.find((r) => r.push);
  G298.bars(el, {
    rows, x: 'day', height: 200, aria: 'Share of late installs still waiting at 11 AM that got an answer afterwards, by day',
    series: [{key: 'answered_pct', color: c.a}], yfmt: (d) => d + '%', ymax: 100,
    marker: first ? first.day : false, markerLabel: 'push starts',
    top: (r) => (r.answered_pct == null ? '' : Math.round(r.answered_pct) + '%'),
    tipTitle: (r) => G298.dfmt(G298.pd(r.day)) + (r.push ? ' · push day' : ' · no push'),
    tip: (r) => [['Late installs waiting at 11 AM', G298.fmt(r.n)], ['Opened after 11 AM', G298.fmt(r.opened_after) + ' (' + Math.round(r.opened_pct) + '%)'],
      ['Answered after 11 AM', G298.fmt(r.answered_after) + ' (' + Math.round(r.answered_pct) + '%)'], ['Installed that day', G298.fmt(r.inst_today)]],
  });
});

// The plain reading of the push impact, and the tapped against not-tapped note
dash.draw('push-impact-take', (el) => {
  if (G298.notOk(el, 'push_impact_rows')) return;
  el.classList.remove('dash-skeleton');
  const r = dash.data('push_impact_rows').data.find((x) => x.key === 'answered_after'), P0 = G298.P0;
  if (!r || !r.after_n) { el.textContent = 'The push has not had a finished day yet, so its effect cannot be read.'; return; }
  const days = r.after_days === 1 ? 'one finished day' : r.after_days + ' finished days';
  const verdict = r.read === 'Clear change' ? (r.change_pts > 0 ? 'The push is raising answers.' : 'Answers are lower on push days.') : 'No clear effect on answers yet.';
  el.textContent = `${verdict} On days with the push, ${P0(r.after_pct)} of late installs still waiting at 11 AM got an answer afterwards, against ${P0(r.before_pct)} on days without it. This is ${days} with the push (${G298.fmt(r.after_n)} late installs)` + (r.read === 'Clear change' ? '.' : ', so the gap can still be chance.');
});
dash.draw('push-impact-note', (el) => {
  if (G298.notOk(el, 'push_impact_rows')) return;
  el.classList.remove('dash-skeleton');
  const r = dash.data('push_impact_rows').data.find((x) => x.key === 'answered_after'), P0 = G298.P0;
  if (!r || !r.tapped_n || !r.not_tapped_n) { el.textContent = ''; return; }
  el.textContent = `On push days, CSPs who tapped the push answered ${P0(r.tapped_pct)} of these late installs (${G298.fmt(r.tapped_count)} of ${G298.fmt(r.tapped_n)}); CSPs who got it and did not tap answered ${P0(r.not_tapped_pct)} (${G298.fmt(r.not_tapped_count)} of ${G298.fmt(r.not_tapped_n)}). Do not read that gap as the push’s effect: the CSPs who tap are the more active ones anyway. The fair test is the table above, days with the push against days without it.`;
});

// The same numbers as a table, newest day first
dash.draw('push-trend-rows', (el) => {
  if (G298.notOk(el, 'push_daily')) return;
  el.replaceChildren();
  const rows = dash.data('push_daily').data.slice().reverse(), N = (v) => G298.fmt(v), P = (v) => (v == null ? '—' : Math.round(v) + '%');
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.dataset.key = r.day;
    const td = (t, num) => { const e = document.createElement('td'); e.textContent = t; if (num) e.className = 'g-num'; tr.appendChild(e); };
    td(G298.fmt(r.day, 'date') + (r.counting ? ' (still counting)' : '')); td(N(r.picked), true); td(N(r.got), true); td(P(r.got_pct), true); td(N(r.tapped), true); td(r.got ? P(r.tapped_pct) : '—', true); td(N(r.logged_out), true);
    el.appendChild(tr);
  }
});

// Impact so far: a short stakeholder summary, written from the same numbers as the sections below
dash.draw('impact-rows', (el) => {
  for (const id of ['pre_post_rows', 'pre_post', 'golive', 'removal_summary', 'updates_summary', 'rollout']) if (G298.notOk(el, id)) return;
  const rows = dash.data('pre_post_rows').data, raw = dash.data('pre_post').data;
  const row = (k) => rows.find((r) => r.id === 'ticket_days.' + k) || {};
  const after = raw.find((r) => r.period === 'after') || {};
  const go = dash.data('golive').data[0] || {}, upd = dash.data('updates_summary').data[0] || {};
  const rem = (p) => dash.data('removal_summary').data.find((r) => r.period === p) || {};
  const P = (v) => G298.fmt(v, 'pct'), P0 = G298.P0, N = (v) => G298.fmt(v);
  const clear = (r) => r.read === 'Clear change';
  // whole percents straight from the counts, so they are rounded once
  const pa = (r) => (r.after_n ? r.after_count / r.after_n * 100 : null), pb = (r) => (r.before_n ? r.before_count / r.before_n * 100 : null);
  const items = [];
  const ans = row('answered'), clo = row('csp_closed'), ins = row('installed_same_day'), n = row('n');
  if (!n.after_count) {
    items.push(['mut', 'Too early', 'No finished day after the release yet', 'The first numbers appear the morning after a CSP on the new app has a late install.']);
  } else {
    const up = clear(ans) && ans.change_pts > 0;
    const twice = ans.before_pct && ans.after_pct / ans.before_pct >= 1.8;
    items.push([up ? 'on' : 'off', up ? 'Working' : 'Not yet',
      up ? (twice ? 'CSPs now answer about twice as many late installs' : 'CSPs now answer more late installs') : 'CSPs are not answering more late installs yet',
      `${P0(pa(ans))} of late installs get an answer by the next morning, against ${P0(pb(ans))} before the release. The goal is an answer on every one.`]);
    const said = +after.said_today || 0, kept = +after.said_today_kept || 0;
    items.push(['off', 'Watch', 'CSPs cancel more late installs, and many promises are not kept',
      `CSPs now cancel the customer’s install on ${P0(pa(clo))} of late installs, against ${P0(pb(clo))} before.` + (said ? ` They promised “install today” ${N(said)} times and installed ${N(kept)} of those the same day.` : '')]);
    const iu = clear(ins) && ins.change_pts > 0, idn = clear(ins) && ins.change_pts < 0;
    items.push([iu ? 'on' : 'off', iu ? 'Working' : idn ? 'Watch' : 'Not yet',
      iu ? 'More late installs get installed the same day' : idn ? 'Fewer late installs get installed the same day' : 'Late installs are not getting installed more often yet',
      `${P0(pa(ins))} of late installs were installed that same day, against ${P0(pb(ins))} before.` + (clear(ins) ? '' : ' That gap is small enough to be chance.')]);
  }
  const ra = rem('after'), rb = rem('before');
  if (ra.days && ra.removed_pct != null) {
    const down = ra.removed_pct < rb.removed_pct;
    items.push([down ? 'on' : 'off', down ? 'Working' : 'Not yet', down ? 'Fewer installs are cancelled by the system' : 'As many installs are cancelled by the system as before',
      `${P(ra.removed_pct)} of installs that had a technician were cancelled by the system since the release, against ${P(rb.removed_pct)} before. The target is 5%.`]);
  } else {
    items.push(['mut', 'Too early', 'Installs cancelled by the system: too early to count',
      `The system cancels an install on the fourth day after its install day if nobody acts, so the first full count needs installs that are 8 days old. Before the release it was ${P(rb.removed_pct)}; the target is 5%. For an early sign on late installs only, see question 5 in the CSP behaviour part below.`]);
  }
  const ro = (dash.data('rollout').data || [])[0] || {}, D = (v) => (v ? G298.fmt(v, 'date') : '');
  if (ro.push_days) items.push(['on', 'Live', 'The 11 AM reminder push is reaching phones',
    `It started on ${D(ro.push_first_day)}. On ${D(ro.push_latest_day)} it reached ${N(ro.push_latest_n)} of the ${N(ro.push_latest_flagged)} CSP owners with a late install, and ${N(ro.push_latest_tapped)} tapped it.` + (ro.run_first_day && ro.run_first_day < ro.push_first_day ? ` From ${D(ro.run_first_day)} until then the backend picked the CSPs each day, but no push went to a phone.` : '')]);
  else if (ro.run_days) items.push(['off', 'Not on phones', 'The 11 AM reminder is picked by the backend, but no push has reached a phone',
    `Since ${D(ro.run_first_day)} the backend has picked the CSP owners with a late install every day (${N(ro.run_latest_n)} on ${D(ro.run_latest_day)}), but the push itself has not gone out. Everything above comes from the sheet alone.`]);
  else items.push(['off', 'Not live', 'The 11 AM reminder is not going out yet',
    'No reminder has gone out since the release; the backend team has to switch it on (GROW-296). Everything above comes from the sheet alone.']);

  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  const sub = document.createElement('p'); sub.className = 'g-note';
  sub.textContent = `For the ${N(upd.csps)} CSPs on the new app.` + (n.after_first ? ` After = ${G298.fmt(n.after_first, 'date')} to ${G298.fmt(n.after_last, 'date')}, ${N(n.after_count)} late installs.` : '') + ' Before = 19 Nov to 2 Dec, the same CSPs.';
  el.appendChild(sub);
  const ul = document.createElement('div'); ul.className = 'g-imp';
  for (const [cls, tag, head, text] of items) {
    const pill = document.createElement('span'); pill.className = 'g-pill ' + cls; pill.textContent = tag;
    const body = document.createElement('div');
    const b = document.createElement('b'); b.textContent = head + '. ';
    body.append(b, document.createTextNode(text));
    ul.append(pill, body);
  }
  el.appendChild(ul);
});

// Is it reaching CSPs: three cards, each with the number, what it was before, and what it means
dash.draw('rollout-cards', (el) => {
  if (G298.notOk(el, 'rollout')) return;
  const r = dash.data('rollout').data[0] || {};
  const P = (v) => G298.fmt(v, 'pct'), N = (v) => G298.fmt(v), D = (v) => (v ? G298.fmt(v, 'date') : '');
  const cards = [];
  cards.push({
    h: 'CSPs that have the new app', big: P(r.csps_pct),
    was: `${N(r.csps_updated)} of ${N(r.csps_active)} CSPs active in the last 7 days · before the release: none`,
    means: (r.csps_left ? `${N(r.csps_left)} active CSPs are still on an older app, so their late installs get no sheet.` : 'Every active CSP has it.')
      + (r.cover_pct != null ? ` On ${D(r.cover_day)}, ${P(r.cover_pct)} of late installs were at CSPs on the new app.` : ''),
  });
  cards.push(r.total_n ? {
    h: 'Late installs where the new sheet appeared', big: P(r.sheet_pct),
    was: `${N(r.sheet_n)} of ${N(r.total_n)} late installs, ${D(r.after_first)} to ${D(r.after_last)} · before: there was no sheet`,
    means: 'The sheet is where the CSP’s owner or manager answers. It comes up when one of them opens the late install on the new app.',
  } : {h: 'Late installs where the new sheet appeared', big: '—', was: 'No finished day after the release yet', means: 'The sheet is where the CSP answers.'});
  const share = r.push_latest_flagged ? Math.round(r.push_latest_n / r.push_latest_flagged * 100) : null;
  cards.push(r.push_days ? {
    h: '11 AM reminder push', big: N(r.push_latest_n), pill: ['on', 'Live'],
    was: `CSP owners got it on their phone on ${D(r.push_latest_day)}, of ${N(r.push_latest_flagged)} with a late install (${share}%) · on phones since ${D(r.push_first_day)}` + (r.push_days > 1 ? `, ${N(r.push_total)} in ${N(r.push_days)} days` : '') + ' · before: no push went out after the install day',
    means: `${N(r.push_latest_tapped)} tapped it` + (r.push_latest_logged_out ? ` and ${N(r.push_latest_logged_out)} were logged out of the app` : '') + ' (the latest day keeps counting until the next morning).'
      + (r.run_first_day && r.run_first_day < r.push_first_day ? ` The backend has picked the CSPs every day since ${D(r.run_first_day)}, but the push reached phones only from ${D(r.push_first_day)}.` : '')
      + (r.push_latest_not_due_delivered ? ` The push is meant only for CSPs who have not opened the late install yet (${N(r.push_latest_due)} that day): ${N(r.push_latest_due_delivered)} of them got it, and so did ${N(r.push_latest_not_due_delivered)} who had already opened it.` : ''),
  } : r.run_days ? {
    h: '11 AM reminder push', big: '0', pill: ['off', 'Not on phones yet'],
    was: `The backend picked ${N(r.run_latest_n)} CSP owners on ${D(r.run_latest_day)} · no push has reached a phone · before: no push after the install day either`,
    means: `The backend has picked the CSPs every day since ${D(r.run_first_day)}, but the CleverTap push that carries it to the phone has not gone out.`,
  } : {
    h: '11 AM reminder push', big: '0', pill: ['off', 'Not live yet'],
    was: 'No push has gone out since the release · before: no push after the install day either',
    means: 'Without it, a CSP only sees the ask if they open the app. The backend team has to switch it on (GROW-296).',
  });
  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  for (const c of cards) {
    const card = document.createElement('div'); card.className = 'g-card';
    const h = document.createElement('h3'); h.textContent = c.h;
    const big = document.createElement('div'); big.className = 'g-big'; big.textContent = c.big;
    card.append(h, big);
    if (c.pill) { const p = document.createElement('span'); p.className = 'g-pill ' + c.pill[0]; p.textContent = c.pill[1]; card.appendChild(p); }
    const was = document.createElement('div'); was.className = 'g-note'; was.textContent = c.was;
    const m = document.createElement('div'); m.className = 'g-means'; m.textContent = c.means;
    card.append(was, m);
    el.appendChild(card);
  }
});

// ---------- How CSPs behave with the sheet (written for a reader who does not know our terms) ----------
// z of a two-proportion test (second minus first) and the plain read used across the page
G298.z = (x1, n1, x2, n2) => {
  if (!n1 || !n2) return 0;
  const q = (x1 + x2) / (n1 + n2), se = Math.sqrt(q * (1 - q) * (1 / n1 + 1 / n2));
  return se ? ((x2 / n2) - (x1 / n1)) / se : 0;
};
G298.readOf = (z) => (Math.abs(z) < 1.96 ? 'Too early to say' : z > 0 ? 'Clearly higher' : 'Clearly lower');
G298.beh = (el) => {
  if (G298.notOk(el, 'behaviour')) return null;
  const rows = dash.data('behaviour').data;
  el.classList.remove('dash-skeleton'); el.replaceChildren();
  if (!rows.some((r) => r.id === 'response.sheet_shown' && r.n > 0)) {
    const e = document.createElement('p'); e.className = 'g-empty'; e.textContent = 'No finished day with the sheet yet.'; el.appendChild(e); return null;
  }
  const zero = {n: 0, csps: 0};
  return {rows, get: (id) => rows.find((r) => r.id === id) || zero, of: (block) => rows.filter((r) => r.block === block)};
};
G298.P = (v) => G298.fmt(v, 'pct');
// whole percent for sentences, and the nearest everyday fraction ("about 2 in 3")
G298.P0 = (v) => (v == null ? '—' : v > 0 && v < 1 ? 'under 1%' : Math.round(v) + '%');
G298.inN = (v) => {
  if (v == null) return '—';
  if (v < 3) return 'almost none';
  if (v > 97) return 'almost all';
  const c = [[50, 'half'], [33.3, '1 in 3'], [66.7, '2 in 3'], [25, '1 in 4'], [75, '3 in 4'], [20, '1 in 5'], [10, '1 in 10'], [90, '9 in 10']];
  let best = null; for (const [x, t] of c) if (Math.abs(v - x) <= 3.5 && (!best || Math.abs(v - x) < Math.abs(v - best[0]))) best = [x, t];
  return 'about ' + (best ? best[1] : Math.round(v / 10) + ' in 10');
};
G298.cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
G298.say = (el, text, cls) => { const e = document.createElement('p'); e.className = cls || 'g-beh-take'; e.textContent = text; el.appendChild(e); return e; };
// the one-line answer to the card's question, then the supporting sentence
G298.answer = (el, verdict, text) => { const e = document.createElement('p'); e.className = 'g-beh-take'; const b = document.createElement('b'); b.textContent = verdict + ' '; e.append(b, document.createTextNode(text)); el.appendChild(e); };
// 100% bars lying flat: one per group, each followed by a line that names every part with its share and count
G298.split = (el, bars, parts) => {
  const wrap = document.createElement('div'); wrap.className = 'g-splits';
  for (const b of bars) {
    const tot = b.n || 0; if (!tot) continue;
    const head = document.createElement('div'); head.className = 'g-split-h';
    const hb = document.createElement('b'); hb.textContent = b.label; head.append(hb, document.createTextNode(' · ' + G298.fmt(tot) + ' ' + b.unit));
    const bar = document.createElement('div'); bar.className = 'g-split'; bar.setAttribute('role', 'img');
    const line = document.createElement('div'); line.className = 'g-split-l'; const said = [];
    for (const pt of parts) {
      const v = +b[pt.key] || 0; if (!v) continue;
      const share = G298.P0(v / tot * 100);
      const seg = document.createElement('span'); seg.style.flex = v + ' 0 0'; seg.style.background = pt.color;
      seg.title = pt.label + ': ' + G298.fmt(v) + ' of ' + G298.fmt(tot) + ' (' + share + ')'; bar.appendChild(seg);
      const it = document.createElement('span'); const sw = document.createElement('i'); sw.style.background = pt.color;
      const nb = document.createElement('b'); nb.textContent = share;
      it.append(sw, nb, document.createTextNode(' ' + pt.label + ' (' + G298.fmt(v) + ')')); line.appendChild(it);
      said.push(pt.label + ' ' + share);
    }
    bar.setAttribute('aria-label', b.label + ': ' + said.join(', '));
    wrap.append(head, bar, line);
  }
  el.appendChild(wrap);
};
G298.RESP = (c) => [{key: 'said', label: 'promised “install today”', color: c.a}, {key: 'dropped', label: 'CSP cancelled that customer’s install', color: c.b},
  {key: 'started', label: 'started the install', color: c.c}, {key: 'no_answer', label: 'did nothing', color: c.muted}];
G298.ENDS = (c) => [{key: 'installed', label: 'installed', color: c.c}, {key: 'dropped', label: 'CSP cancelled that customer’s install', color: c.b},
  {key: 'removed', label: 'left untouched, cancelled by the system', color: c.bad}, {key: 'customer', label: 'cancelled by the customer', color: c.e}, {key: 'still_open', label: 'still open', color: c.muted}];

// In short: one plain line per finding, with a status tag
dash.draw('beh-summary', (el) => {
  const B = G298.beh(el); if (!B) return;
  const P0 = G298.P0, inN = G298.inN, cap = G298.cap;
  const sh = B.get('response.sheet_shown');
  const pr = B.of('promise'), prN = d3.sum(pr, (r) => r.n), prG = (g) => (B.get('promise.' + g).n || 0);
  const prInst = prG('installed_that_day') + prG('installed_next_day') + prG('installed_later');
  const fb = B.get('final.before'), fa = B.get('final.after_all');
  const p1 = B.get('practice.first_day'), p2 = B.get('practice.later_days');
  const items = [];
  items.push(['on', 'Working', `When the sheet pops up, ${inN(sh.answered_pct)} late installs get an answer`, `${P0(sh.answered_pct)} get an answer by the next morning. Before the release, when there was no sheet, it was ${P0(B.get('response.before').answered_pct)}.`]);
  items.push(['mut', 'How', 'They either promise to install today or cancel that customer’s install', `${P0(sh.said_pct)} promise “install today”, ${P0(sh.dropped_pct)} cancel that customer’s install, and ${P0(sh.no_answer_pct)} close the sheet without choosing.`]);
  if (prN) { const k = prInst / prN * 100; items.push([k >= 60 ? 'on' : 'off', k >= 60 ? 'Working' : 'Watch', `${cap(inN(k))} of the promises end in an install`, `Of ${G298.fmt(prN)} promises, ${G298.fmt(prInst)} were installed (${G298.fmt(prG('installed_that_day'))} of them that same day).`]); }
  if (fa.n && fb.n) {
    const zr = G298.z(fb.removed, fb.n, fa.removed, fa.n), good = Math.abs(zr) >= 1.96 && zr < 0;
    items.push([good ? 'on' : 'off', good ? 'Working' : 'Not yet', good ? 'Fewer late installs are left untouched' : 'As many late installs are left untouched as before',
      `Before, ${P0(fb.removed_pct)} of late installs sat with no action until the system cancelled them. Now it is ${P0(fa.removed_pct)}.`]);
  }
  if (p1.n && p2.n) {
    const za = G298.z(p1.answered, p1.n, p2.answered, p2.n), sure = Math.abs(za) >= 1.96;
    items.push([sure ? (za > 0 ? 'on' : 'off') : 'mut', sure ? (za > 0 ? 'Working' : 'Watch') : 'Too early', sure ? (za > 0 ? 'CSPs answer more once they have seen the sheet before' : 'CSPs answer less once they have seen the sheet before') : 'Are CSPs learning? Too early to say',
      `CSPs who saw the sheet again answered ${P0(p1.answered_pct)} the first time and ${P0(p2.answered_pct)} later` + (sure ? '.' : ', but that is only ' + G298.fmt(p1.csps) + ' CSPs so far.')]);
  }
  const ul = document.createElement('div'); ul.className = 'g-imp';
  for (const [cls, tag, head, text] of items) {
    const pill = document.createElement('span'); pill.className = 'g-pill ' + cls; pill.textContent = tag;
    const body = document.createElement('div'); const b = document.createElement('b'); b.textContent = head + '. ';
    body.append(b, document.createTextNode(text)); ul.append(pill, body);
  }
  el.appendChild(ul);
});

// 1. What a CSP does when the sheet pops up
dash.draw('beh-response', (el) => {
  const B = G298.beh(el); if (!B) return;
  const c = G298.C(), P0 = G298.P0, inN = G298.inN;
  const sh = B.get('response.sheet_shown'), bf = B.get('response.before');
  const ppa = dash.data('pre_post_rows'), allA = ppa.status === 'ok' ? (ppa.data.find((r) => r.id === 'ticket_days.answered') || {}) : {};
  const allPct = allA.after_n ? allA.after_count / allA.after_n * 100 : null;
  G298.answer(el, `When the sheet pops up, ${inN(sh.answered_pct)} late installs get an answer (${P0(sh.answered_pct)}).`,
    `Before the release, when there was no sheet, it was ${inN(bf.answered_pct)} (${P0(bf.answered_pct)}).`);
  G298.split(el, [
    Object.assign({label: 'The sheet popped up', unit: 'late installs'}, sh),
    Object.assign({label: 'Before the release, when there was no sheet', unit: 'late installs'}, bf),
  ], G298.RESP(c));
  G298.say(el, 'Answer = by the next morning the CSP promised “install today”, cancelled that customer’s install, or started it. With the sheet, “did nothing” means the CSP closed it without choosing. Each late install is counted once, under the first of these.'
    + (allPct == null ? '' : ` Counting every late install since the release, whether or not the sheet came up, ${P0(allPct)} get an answer, against ${P0(bf.answered_pct)} before.`), 'g-note');
});

// 2. Day by day, when the sheet popped up
dash.draw('beh-daily', (el) => {
  const B = G298.beh(el); if (!B) return;
  const c = G298.C(), P0 = G298.P0;
  const rows = B.of('response_day').slice().sort((a, b) => a.grp.localeCompare(b.grp));
  const big = rows.filter((r) => r.n >= 30), first = big[0], last = big[big.length - 1];
  if (big.length >= 2) {
    const d = last.answered_pct - first.answered_pct;
    G298.answer(el, d >= 5 ? 'It is rising so far.' : d <= -5 ? 'It is falling so far.' : 'It is steady so far.',
      `${P0(first.answered_pct)} answered on ${G298.fmt(first.grp, 'date')} and ${P0(last.answered_pct)} on ${G298.fmt(last.grp, 'date')}. This is only ${rows.length} days, so it needs another week to be sure.`);
  } else G298.say(el, 'Not enough days yet to see a direction.');
  const lg = document.createElement('div'); lg.className = 'g-legend';
  for (const [k, t] of [['a', 'Promised “install today”'], ['b', 'CSP cancelled that customer’s install'], ['c', 'Started the install'], ['muted', 'Did nothing']]) {
    const sp = document.createElement('span'); const i = document.createElement('i'); i.style.background = c[k]; sp.append(i, document.createTextNode(t)); lg.appendChild(sp);
  }
  el.appendChild(lg);
  const box = document.createElement('div'); box.className = 'g-chart short'; el.appendChild(box);
  G298.bars(box, {
    rows, x: 'grp', share: true, marker: false, height: 200, aria: 'Per day: what CSPs did on late installs where the sheet popped up, as shares; the share that answered is printed on each bar',
    series: [{key: 'said', color: c.a}, {key: 'dropped', color: c.b}, {key: 'started', color: c.c}, {key: 'no_answer', color: c.muted}],
    top: (r) => Math.round(r.answered_pct) + '%',
    tip: (r) => [['Late installs with the sheet', G298.fmt(r.n)], ['Answered', G298.fmt(r.answered) + ' (' + P0(r.answered_pct) + ')'], ['  Promised “install today”', G298.fmt(r.said) + ' (' + P0(r.said_pct) + ')'],
      ['  CSP cancelled that customer’s install', G298.fmt(r.dropped) + ' (' + P0(r.dropped_pct) + ')'], ['  Started the install', G298.fmt(r.started)], ['Did nothing', G298.fmt(r.no_answer) + ' (' + P0(r.no_answer_pct) + ')'],
      ['Promises kept that day', G298.fmt(r.kept) + ' of ' + G298.fmt(r.said)]],
  });
  G298.say(el, 'The number on top of each bar is the share that answered that day.', 'g-note');
});

// 3. How often a CSP gets the sheet
dash.draw('beh-exposure', (el) => {
  const B = G298.beh(el); if (!B) return;
  const N = (v) => G298.fmt(v), c = G298.C();
  const sh = B.get('response.sheet_shown');
  const ec = ['1', '2-3', '4-6', '7+'].map((g) => B.get('exposure_csp.' + g)), csps = d3.sum(ec, (r) => r.n);
  const et = ['1', '2', '3'].map((g) => B.get('exposure_ticket.' + g)), tix = d3.sum(et, (r) => r.n);
  const more = csps - ec[0].n, times = Math.round(sh.views / sh.n);
  G298.answer(el, `${N(csps)} CSPs have seen it so far, and ${G298.inN(more / csps * 100)} of them more than once.`, `${N(ec[0].n)} CSPs saw it for one late install and ${N(more)} for two or more. On a late install it pops up about ${times === 2 ? 'twice' : times + ' times'} in the day.`);
  const two = document.createElement('div'); two.className = 'g-two';
  const list = (title, rows, total, unit) => {
    const box = document.createElement('div'); const h = document.createElement('div'); h.className = 'g-split-h'; const b = document.createElement('b'); b.textContent = title; h.appendChild(b); box.appendChild(h);
    const f = document.createElement('div'); f.className = 'g-funnel';
    for (const [lab, v] of rows) {
      const r = document.createElement('div'); r.className = 'g-fs';
      const l = document.createElement('div'); l.className = 'g-fs-l'; l.textContent = lab;
      const bw = document.createElement('div'); bw.className = 'g-fs-b'; const i = document.createElement('i'); i.style.width = (total ? v / total * 100 : 0) + '%'; i.style.background = c.a; bw.appendChild(i);
      const n = document.createElement('div'); n.className = 'g-fs-n'; n.textContent = N(v);
      const pp = document.createElement('div'); pp.className = 'g-fs-p'; pp.textContent = (total ? Math.round(v / total * 100) : 0) + '% of ' + unit;
      r.append(l, bw, n, pp); f.appendChild(r);
    }
    box.appendChild(f); two.appendChild(box);
  };
  list('How many late installs showed a CSP the sheet', [['1 late install', ec[0].n], ['2 to 3', ec[1].n], ['4 to 6', ec[2].n], ['7 or more', ec[3].n]], csps, 'CSPs');
  list('How many days one install kept showing the sheet', [['1 day', et[0].n], ['2 days', et[1].n], ['All 3 days', et[2].n]], tix, 'installs');
  el.appendChild(two);
  G298.say(el, `An install shows the sheet again the next day only if it is still late: ${N(et[1].n + et[2].n)} of ${N(tix)} did.`, 'g-note');
});

// 4. Does a promise become an install?
dash.draw('beh-promise', (el) => {
  const B = G298.beh(el); if (!B) return;
  const c = G298.C(), N = (v) => G298.fmt(v), g = (k) => B.get('promise.' + k).n || 0;
  const row = {label: 'Every “install today” promise', unit: 'promises', that: g('installed_that_day'), next: g('installed_next_day') + g('installed_later'), dropped: g('dropped'), removed: g('removed'), open: g('open')};
  row.n = row.that + row.next + row.dropped + row.removed + row.open;
  if (!row.n) { G298.say(el, 'No “install today” promise yet.', 'g-empty'); return; }
  const k = (row.that + row.next) / row.n * 100;
  G298.answer(el, `${G298.cap(G298.inN(k))} of them (${G298.P0(k)}).`, `Of ${N(row.n)} promises, ${N(row.that)} were installed that same day and ${N(row.next)} on a later day. ${N(row.dropped)} were cancelled by the CSP afterwards, and ${N(row.removed)} were left untouched until the system cancelled them.` + (row.open ? ` ${N(row.open)} are still open.` : ''));
  G298.split(el, [row], [{key: 'that', label: 'installed that same day', color: c.c}, {key: 'next', label: 'installed on a later day', color: c.d},
    {key: 'dropped', label: 'cancelled by the CSP afterwards', color: c.b}, {key: 'removed', label: 'left untouched, cancelled by the system', color: c.bad}, {key: 'open', label: 'still open', color: c.muted}]);
});

// 5. How a late install ends, before vs after
dash.draw('beh-final', (el) => {
  const B = G298.beh(el); if (!B) return;
  const c = G298.C(), P0 = G298.P0;
  const fb = B.get('final.before'), fa = B.get('final.after_all');
  if (!fa.n) { G298.say(el, 'No late install since the release has reached its end yet (the fourth day after the install day).', 'g-empty'); return; }
  const zr = G298.z(fb.removed, fb.n, fa.removed, fa.n), zi = G298.z(fb.installed, fb.n, fa.installed, fa.n), good = Math.abs(zr) >= 1.96 && zr < 0;
  G298.answer(el, good ? 'More end by the CSP’s own decision, fewer are left untouched.' : 'They end much as they did before.',
    `Before, ${P0(fb.removed_pct)} of late installs sat with no action until the system cancelled them; now ${P0(fa.removed_pct)} do. CSPs cancel more of them themselves (${P0(fb.dropped_pct)} before, ${P0(fa.dropped_pct)} now). The share that gets installed is ${Math.abs(zi) >= 1.96 ? (zi > 0 ? 'higher' : 'lower') : 'about the same'}: ${P0(fa.installed_pct)} now, ${P0(fb.installed_pct)} before.`);
  const bar = (id, label) => Object.assign({label, unit: 'late installs'}, B.get('final.' + id));
  G298.split(el, [bar('before', 'Before the release'), bar('after_all', 'After the release')], G298.ENDS(c));
  G298.say(el, 'Counted once per install that was still late the morning after its install day, after it has ended or its 3 late days are over. The system cancels a late install on the 4th day if nobody has acted. Before = install days 18 – 29 Nov; after = install days from 3 Dec.', 'g-note');
});

// 6. Does the CSP's response change how it ends?
dash.draw('beh-matter', (el) => {
  const B = G298.beh(el); if (!B) return;
  const c = G298.C(), P0 = G298.P0, st = B.get('final.said_today'), sw = B.get('final.saw_sheet');
  if (!st.n && !sw.n) { G298.say(el, 'No late install since the release has reached its end yet.', 'g-empty'); return; }
  G298.answer(el, st.installed_pct >= sw.installed_pct + 15 ? 'Yes. A late install mostly gets installed when the CSP promises.' : 'Not clearly yet.',
    `When the CSP promised “install today”, ${G298.inN(st.installed_pct)} were installed (${P0(st.installed_pct)}). When the CSP saw the sheet and did not promise, ${G298.inN(sw.installed_pct)} were (${P0(sw.installed_pct)}); most of those were cancelled by the CSP.`);
  const bar = (r, label) => Object.assign({label, unit: 'late installs'}, r);
  G298.split(el, [bar(st, 'The CSP promised “install today”'), bar(sw, 'The CSP saw the sheet but did not promise')], G298.ENDS(c));
});

// 7. Practice: the same CSPs, first day with the sheet vs later days
dash.draw('beh-practice', (el) => {
  const B = G298.beh(el); if (!B) return;
  const P0 = G298.P0, a = B.get('practice.first_day'), b = B.get('practice.later_days');
  if (!a.n || !b.n) { G298.say(el, 'No CSP has seen the sheet on two different days yet.', 'g-empty'); return; }
  const za = G298.z(a.answered, a.n, b.answered, b.n), sure = Math.abs(za) >= 1.96;
  G298.answer(el, sure ? (za > 0 ? 'Yes.' : 'No, they answer less.') : (b.answered_pct > a.answered_pct ? 'A little, but too early to be sure.' : 'Not so far.'),
    `${G298.fmt(a.csps)} CSPs have seen the sheet on two or more days. They answered ${P0(a.answered_pct)} of the time on their first day and ${P0(b.answered_pct)} on later days.`);
  const tw = document.createElement('div'); tw.className = 'g-tw'; const t = document.createElement('table'); t.className = 'g-table g-pp';
  const th = document.createElement('thead'); const hr = document.createElement('tr');
  for (const [x, cls] of [['The same ' + G298.fmt(a.csps) + ' CSPs', ''], ['First day they saw the sheet', 'g-num'], ['Later days', 'g-num'], ['Change', 'g-num'], ['Is the change real?', '']]) { const h = document.createElement('th'); h.textContent = x; if (cls) h.className = cls; hr.appendChild(h); }
  th.appendChild(hr); t.appendChild(th); const tb = document.createElement('tbody');
  const line = (label, help, x1, n1, x2, n2) => {
    const tr = document.createElement('tr'); const m = document.createElement('td'); m.className = 'g-pp-m';
    const l = document.createElement('div'); l.textContent = label; const h = document.createElement('div'); h.className = 'g-pp-sub'; h.textContent = help; m.append(l, h); tr.appendChild(m);
    const p1 = n1 ? x1 / n1 * 100 : null, p2 = n2 ? x2 / n2 * 100 : null;
    for (const [p, x, n] of [[p1, x1, n1], [p2, x2, n2]]) {
      const td = document.createElement('td'); td.className = 'g-num'; const top = document.createElement('div'); top.textContent = p == null ? '—' : Math.round(p) + '%';
      const u = document.createElement('div'); u.className = 'g-pp-sub'; u.textContent = G298.fmt(x) + ' of ' + G298.fmt(n); td.append(top, u); tr.appendChild(td);
    }
    const d = p1 == null || p2 == null ? null : Math.round(p2) - Math.round(p1), z = G298.z(x1, n1, x2, n2);
    const ch = document.createElement('td'); ch.className = 'g-num'; ch.textContent = d == null ? '' : (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + ' points'; tr.appendChild(ch);
    const rd = document.createElement('td'); rd.className = Math.abs(z) >= 1.96 ? 'g-pp-clear' : 'g-pp-muted'; rd.textContent = d == null ? '' : G298.readOf(z); tr.appendChild(rd);
    tb.appendChild(tr);
  };
  line('Answered by the next morning', 'Promised “install today”, cancelled that customer’s install or started it.', a.answered, a.n, b.answered, b.n);
  line('Promised “install today”', 'Out of the late installs where the sheet popped up.', a.said, a.n, b.said, b.n);
  line('Kept the promise that same day', 'Out of the promises made.', a.kept, a.said, b.kept, b.said);
  line('Installed that same day', 'Out of the late installs where the sheet popped up.', a.inst_today, a.n, b.inst_today, b.n);
  t.appendChild(tb); tw.appendChild(t); el.appendChild(tw);
  G298.say(el, '“Too early to say” means the gap could still be chance, because the numbers are small.', 'g-note');
});
