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
    const W = Math.max(260, el.clientWidth), H = o.height || 230, m = {t: 22, r: 10, b: 26, l: 44};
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
      if (o.top && xs.bandwidth() >= 26) {
        const lbl = o.top(r);
        if (lbl) g.append('text').attr('class', 'g-top').attr('x', xs(r[o.x]) + xs.bandwidth() / 2).attr('y', y(acc) - 4).attr('text-anchor', 'middle').text(lbl);
      }
    }
    const rel = o.rows.find((r) => r[o.x] >= (o.marker || REL));
    if (o.marker !== false && rel) {
      const px = xs(rel[o.x]) - xs.step() * xs.paddingInner() / 2;
      svg.append('line').attr('x1', px).attr('x2', px).attr('y1', 4).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
      const tx = svg.append('text').attr('class', 'g-mark').attr('y', 12).text('1.2.25');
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

dash.draw('removal-chart', (el) => {
  if (G298.notOk(el, 'removal_weekly')) return;
  const c = G298.C();
  const rows = dash.data('removal_weekly').data.filter((r) => r.week >= '2026-09-01').sort((a, b) => a.week.localeCompare(b.week));
  G298.bars(el, {
    rows, x: 'week', aria: 'Weekly share of technician-assigned install tasks removed by the system',
    series: [{key: 'removed_pct', color: c.bad}], yfmt: (d) => d + '%', marker: '2026-11-30',
    xfmt: (d) => G298.dfmt(G298.pd(d)),
    top: (r) => r.removed_pct == null ? '' : (Math.round(r.removed_pct * 10) / 10) + '%',
    muted: (r) => r.status !== 'final',
    tipTitle: (r) => 'Week of ' + G298.dfmt(G298.pd(r.week)),
    tip: (r) => [['Tasks with a technician', G298.fmt(r.tech_assigned_tasks)], ['Removed by system', G298.fmt(r.removed_by_system) + ' (' + G298.fmt(r.removed_pct, 'pct') + ')'],
      ['Spend lost', G298.fmt(r.spend_lost_rs, 'rs')], ['Status', r.status === 'final' ? 'final' : 'still maturing']],
  });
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

dash.draw('version-chart', (el) => {
  if (G298.notOk(el, 'version_daily')) return;
  const c = G298.C();
  const rows = dash.data('version_daily').data.slice().sort((a, b) => a.day.localeCompare(b.day));
  G298.bars(el, {
    rows, x: 'day', height: 180, aria: 'Daily share of active CSP app users on 1.2.25 or later',
    series: [{key: 'share_pct', color: c.a}], yfmt: (d) => d + '%', ymax: Math.max(10, d3.max(rows, (r) => r.share_pct) || 0),
    top: (r) => r.share_pct ? (Math.round(r.share_pct * 10) / 10) + '%' : '',
    tip: (r) => [['Active users', G298.fmt(r.active_users)], ['On 1.2.25+', G298.fmt(r.on_1_2_25) + ' (' + G298.fmt(r.share_pct, 'pct') + ')']],
  });
});

dash.draw('helpline-chart', (el) => {
  if (G298.notOk(el, 'helpline_weekly')) return;
  const c = G298.C();
  const rows = dash.data('helpline_weekly').data.slice().sort((a, b) => a.week.localeCompare(b.week));
  G298.bars(el, {
    rows, x: 'week', marker: '2026-11-30', aria: 'Weekly CSP Helpline tickets about installation and leads',
    series: [{key: 'installation', color: c.a}, {key: 'leads', color: c.c}], yfmt: d3.format('~s'),
    muted: (r) => r.days < 7,
    tipTitle: (r) => 'Week of ' + G298.dfmt(G298.pd(r.week)) + (r.days < 7 ? ' (' + r.days + ' days so far)' : ''),
    tip: (r) => [['Installation', G298.fmt(r.installation)], ['Leads', G298.fmt(r.leads)], ['All CSP tickets', G298.fmt(r.all_csp)]],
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
  {f: 'removed_pct', fmt: 'pct'}, {f: 'spend_per_day_rs', fmt: 'rs'},
], (r) => r.period));

dash.draw('slot-rows', (el) => G298.table(el, 'slot_summary', [
  {label: (r) => r.period === 'before' ? 'Slot days 19 Nov – 1 Dec' : 'Slot days from 3 Dec'}, {f: 'slot_days', fmt: 'int'}, {f: 'missed_slot_tasks', fmt: 'int'},
  {f: 'installed_by_d3_pct', fmt: 'pct'}, {f: 'removed_pct', fmt: 'pct'},
], (r) => r.period));

// Feature funnel: one row per step, bar length relative to step 1
dash.draw('funnel-steps', (el) => {
  if (G298.notOk(el, 'feature_funnel_steps')) return;
  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  const rows = dash.data('feature_funnel_steps').data;
  const top = Math.max(1, ...rows.map((r) => r.count));
  const c = G298.C();
  for (const r of rows) {
    const row = document.createElement('div'); row.className = 'g-fs' + (r.step_no.length > 1 ? ' sub' : '');
    const lab = document.createElement('div'); lab.className = 'g-fs-l'; lab.textContent = r.step;
    const bar = document.createElement('div'); bar.className = 'g-fs-b';
    const fill = document.createElement('i'); fill.style.width = Math.max(r.count ? 0.6 : 0, r.count / top * 100) + '%'; fill.style.background = r.step_no === '1' ? c.muted : c.a;
    bar.appendChild(fill);
    const n = document.createElement('div'); n.className = 'g-fs-n'; n.textContent = G298.fmt(r.count);
    const p = document.createElement('div'); p.className = 'g-fs-p';
    p.textContent = r.step_no === '1' ? '' : r.step_no === '2' ? G298.fmt(r.pct_of_prev, 'pct') + ' of all' : G298.fmt(r.pct_of_updated, 'pct') + ' of updated';
    row.append(lab, bar, n, p); el.appendChild(row);
  }
});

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
  th('Step'); days.forEach((d) => th(G298.fmt(d, 'date') + (d === today ? ' (so far)' : ''), true)); th('Total', true); th('% of delayed', true); th('', false); th('At 1.2.25 CSPs', true);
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
    td(G298.fmt(r.updated), true);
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
    h.textContent = level === 'csp' ? 'CSPs on 1.2.25' : 'Their delayed install tickets (ticket-days)';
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

dash.draw('compare-rows', (el) => G298.table(el, 'feature_compare', [
  {label: (r) => r.label}, {f: 'ticket_days', fmt: 'int'}, {f: 'answered_pct', fmt: 'pct'}, {f: 'installed_same_day_pct', fmt: 'pct'},
], (r) => r.group));

dash.draw('updates-chart', (el) => {
  if (G298.notOk(el, 'updates_daily')) return;
  const c = G298.C();
  const rows = dash.data('updates_daily').data;
  G298.bars(el, {
    rows, x: 'day', height: 180, marker: false, aria: 'Users updated to CSP app 1.2.25 since the release, running total by day',
    series: [{key: 'users_total', color: c.a}], yfmt: d3.format('~s'), ymax: Math.max(5, d3.max(rows, (r) => r.users_total) || 0),
    top: (r) => G298.fmt(r.users_total),
    tip: (r) => [['Updated so far', G298.fmt(r.users_total) + ' users, ' + G298.fmt(r.csps_total) + ' CSPs'], ['New this day', G298.fmt(r.new_users) + ' (' + G298.fmt(r.new_admins) + ' owners/managers, ' + G298.fmt(r.new_technicians) + ' technicians)']],
  });
});

dash.draw('breakdown-rows', (el) => {
  G298.table(el, 'breakdowns', [
    {f: 'event', fmt: 'text', label: (r) => r.event}, {f: 'dim', fmt: 'text', label: (r) => r.dim}, {f: 'value', fmt: 'text', label: (r) => r.value},
    {f: 'events', fmt: 'int'}, {f: 'tasks', fmt: 'int'}, {f: 'share_pct', fmt: 'pct'},
  ], (r) => r.key);
  const d = dash.data('breakdowns');
  if (d.status === 'ok' && !d.data.length) {
    el.replaceChildren();
    const tr = document.createElement('tr'), td = document.createElement('td');
    td.colSpan = 6; td.className = 'g-empty'; td.textContent = 'No missed-slot app events yet.';
    tr.appendChild(td); el.appendChild(tr);
  }
});

dash.draw('helpline-rows', (el) => G298.table(el, 'helpline_summary', [
  {label: (r) => PERIOD[r.period]}, {f: 'days', fmt: 'int'}, {f: 'installation_per_day', fmt: 'dec'}, {f: 'leads_per_day', fmt: 'dec'}, {f: 'all_csp_per_day', fmt: 'dec'},
], (r) => r.period));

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

// Impact so far: a short stakeholder summary, written from the same numbers as the sections below
dash.draw('impact-rows', (el) => {
  for (const id of ['pre_post_rows', 'pre_post', 'golive', 'removal_summary', 'updates_summary']) if (G298.notOk(el, id)) return;
  const rows = dash.data('pre_post_rows').data, raw = dash.data('pre_post').data;
  const row = (k) => rows.find((r) => r.id === 'ticket_days.' + k) || {};
  const after = raw.find((r) => r.period === 'after') || {};
  const go = dash.data('golive').data[0] || {}, upd = dash.data('updates_summary').data[0] || {};
  const rem = (p) => dash.data('removal_summary').data.find((r) => r.period === p) || {};
  const P = (v) => G298.fmt(v, 'pct'), N = (v) => G298.fmt(v);
  const clear = (r) => r.read === 'Clear change';
  const items = [];
  const ans = row('answered'), clo = row('csp_closed'), ins = row('installed_same_day'), n = row('n');
  if (!n.after_count) {
    items.push(['mut', 'Too early', 'No finished day after the release yet', 'The first numbers appear the morning after CSPs on the new app have a late install.']);
  } else {
    const up = clear(ans) && ans.change_pts > 0;
    const twice = ans.before_pct && ans.after_pct / ans.before_pct >= 1.8;
    items.push([up ? 'on' : 'off', up ? 'Working' : 'Not yet',
      up ? (twice ? 'CSPs answer about twice as many late installs' : 'CSPs answer more late installs') : 'No clear change in answers yet',
      `When an install ran late, CSPs on the new app gave an answer by the next morning on ${P(ans.after_pct)} of them, against ${P(ans.before_pct)} before the release. The goal is every one.`]);
    const said = +after.said_today || 0, kept = said ? Math.round((+after.said_today_kept || 0) / said * 100) : null;
    items.push(['off', 'Watch', 'More late installs are dropped by the CSP, and “install today” is often not kept',
      `CSPs dropped ${P(clo.after_pct)} of late installs from the drilldown, against ${P(clo.before_pct)} before.` + (said ? ` They said “install today” ${N(said)} times, and ${kept}% of those were installed that day.` : '')]);
    const iu = clear(ins) && ins.change_pts > 0, idn = clear(ins) && ins.change_pts < 0;
    items.push([iu ? 'on' : 'off', iu ? 'Working' : idn ? 'Watch' : 'Not yet',
      iu ? 'More late installs are finished the same day' : idn ? 'Fewer late installs are finished the same day' : 'Installs have not clearly moved',
      `${P(ins.after_pct)} of late installs were finished that same day, against ${P(ins.before_pct)} before.` + (clear(ins) ? '' : ' The gap is still within chance.')]);
  }
  const ra = rem('after'), rb = rem('before');
  if (ra.days && ra.removed_pct != null) {
    const down = ra.removed_pct < rb.removed_pct;
    items.push([down ? 'on' : 'off', down ? 'Working' : 'Not yet', 'Tasks removed by the system after a technician was assigned',
      `${P(ra.removed_pct)} of tasks created since the release, against ${P(rb.removed_pct)} before. The target is 5%.`]);
  } else {
    items.push(['mut', 'Too early', 'System removals cannot be read yet',
      `A task is removed 3 days after its install day, so this needs tasks that are at least 8 days old. Before the release it was ${P(rb.removed_pct)}; the target is 5%.`]);
  }
  if (!(go.nudge_records > 0)) items.push(['off', 'Not live', 'The 11 AM push has not fired',
    'No missed-slot push has gone out since the release (backend, GROW-296). Everything above comes from the 9 AM line on the ticket and the sheet alone.']);
  else items.push(['on', 'Live', 'The 11 AM push is going out', `${N(go.nudge_records)} push events sent since it went live.`]);

  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  const sub = document.createElement('p'); sub.className = 'g-note';
  sub.textContent = `CSPs on app 1.2.25 or newer (${N(upd.csps)} CSPs have updated)` + (n.after_first ? ` · after = ${G298.fmt(n.after_first, 'date')} to ${G298.fmt(n.after_last, 'date')}, ${N(n.after_count)} late installs` : '') + ' · before = 19 Nov to 2 Dec, the same CSPs';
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
    means: `The sheet is where the CSP answers. ${N(r.not_opened)} were never opened that day, and ${N(r.opened_no_sheet)} were opened without the sheet showing.`,
  } : {h: 'Late installs where the new sheet appeared', big: '—', was: 'No finished day after the release yet', means: 'The sheet is where the CSP answers.'});
  cards.push(r.push_days ? {
    h: '11 AM reminder push', big: N(r.push_latest_n), pill: ['on', 'Live'],
    was: `CSP owners sent it on ${D(r.push_latest_day)} · live since ${D(r.push_first_day)}` + (r.push_days > 1 ? `, ${N(r.push_total)} sent over ${N(r.push_days)} days` : '') + ' · before: no push went out after the install day',
    means: 'It goes to the owner of every CSP with a late install not yet answered. Its effect shows in “gave an answer by the next morning” from the days after it went live.',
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
