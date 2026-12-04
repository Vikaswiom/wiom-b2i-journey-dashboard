// Calculations shown on the page. Release day 3 Dec 2026; 'before' window 19 Nov - 2 Dec 2026.

dash.calc('answered_summary', {
  inputs: ['ticket_days'],
  title: 'Missed slot days answered within a day, before vs after',
  description: 'Share of missed-slot ticket-days the CSP answered by 9 AM IST next day. Before = 19 Nov - 2 Dec; after = 3 Dec onwards. Only finished days (past next 9 AM) count.',
  fn: (ticket_days) => {
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
    return ['all', '1', '2', '3'].map((dp) => {
      const pick = (period) => ticket_days.filter((r) => r.day >= '2026-11-19' && r.period === period && r.status === 'final' && (dp === 'all' || String(r.days_pending) === dp));
      const sum = (rows, k) => rows.reduce((a, r) => a + (+r[k] || 0), 0);
      const b = pick('before'), a = pick('after');
      return {
        days_pending: dp,
        before_eligible: sum(b, 'eligible'), before_answered: sum(b, 'answered'), before_answered_pct: pct(sum(b, 'answered'), sum(b, 'eligible')),
        after_days: new Set(a.map((r) => r.day)).size,
        after_eligible: sum(a, 'eligible'), after_answered: sum(a, 'answered'), after_answered_pct: pct(sum(a, 'answered'), sum(a, 'eligible')),
        after_confirmed: sum(a, 'confirmed_today'), after_kept: sum(a, 'confirmed_and_installed_same_day'),
        after_kept_pct: pct(sum(a, 'confirmed_and_installed_same_day'), sum(a, 'confirmed_today')),
      };
    });
  },
});

dash.calc('answered_daily', {
  inputs: ['ticket_days'],
  title: 'Missed slot days answered within a day, by day',
  description: 'Per IST day and day pending (all, 1, 2, 3): eligible ticket-days split by the first answer by next 9 AM.',
  fn: (ticket_days) => {
    const m = new Map();
    for (const r of ticket_days) {
      for (const dp of ['all', String(r.days_pending)]) {
        const key = r.day + '|' + dp;
        const o = m.get(key) || {key, day: r.day, days_pending: dp, status: 'final', eligible: 0, confirmed: 0, cancelled: 0, started: 0, answered: 0, unanswered: 0};
        o.eligible += r.eligible; o.confirmed += r.confirmed_today; o.cancelled += r.csp_cancelled; o.started += r.install_started;
        o.answered += r.answered; o.unanswered += r.eligible - r.answered;
        if (r.status !== 'final') o.status = r.status;
        m.set(key, o);
      }
    }
    return [...m.values()].map((o) => ({...o, answered_pct: o.eligible ? Math.round(o.answered / o.eligible * 1000) / 10 : null}));
  },
});

dash.calc('removal_summary', {
  inputs: ['removal_daily'],
  title: 'Tasks removed after technician assigned, by period',
  description: 'Removed by the system (CSP_NO_SHOW, no install) / tasks that got a technician, by the day the task was created. Only days at least 8 days old count. Spend per day = removed x Rs 1,100 / days.',
  fn: (removal_daily) => {
    const grp = (period, f) => {
      const rows = removal_daily.filter(f);
      const t = rows.reduce((a, r) => a + r.tech_assigned_tasks, 0), rm = rows.reduce((a, r) => a + r.removed_by_system, 0);
      const sp = rows.reduce((a, r) => a + r.spend_lost_rs, 0);
      return {period, days: rows.length, tech_assigned_tasks: t, removed_by_system: rm, removed_pct: t ? Math.round(rm / t * 1000) / 10 : null, spend_lost_rs: sp, spend_per_day_rs: rows.length ? Math.round(sp / rows.length) : null};
    };
    return [
      grp('oct', (r) => r.day >= '2026-10-01' && r.day <= '2026-10-31'),
      grp('before', (r) => r.day >= '2026-11-19' && r.day <= '2026-12-02' && r.status === 'final'),
      grp('after', (r) => r.day >= '2026-12-03' && r.status === 'final'),
    ];
  },
});

dash.calc('removal_weekly', {
  inputs: ['removal_daily'],
  title: 'Tasks removed after technician assigned, by week',
  description: 'Same as the period view, grouped by the Monday of the week the task was created. A week with any day under 8 days old is still maturing.',
  fn: (removal_daily) => {
    const m = new Map();
    for (const r of removal_daily) {
      const d = new Date(r.day + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
      const week = d.toISOString().slice(0, 10);
      const o = m.get(week) || {week, tech_assigned_tasks: 0, removed_by_system: 0, spend_lost_rs: 0, status: 'final'};
      o.tech_assigned_tasks += r.tech_assigned_tasks; o.removed_by_system += r.removed_by_system; o.spend_lost_rs += r.spend_lost_rs;
      if (r.status !== 'final') o.status = 'maturing';
      m.set(week, o);
    }
    return [...m.values()].map((o) => ({...o, removed_pct: o.tech_assigned_tasks ? Math.round(o.removed_by_system / o.tech_assigned_tasks * 1000) / 10 : null}));
  },
});

dash.calc('slot_summary', {
  inputs: ['slot_cohort'],
  title: 'Missed slots: outcome in the 3-day grace, by period',
  description: 'Tasks that missed their slot day with a technician assigned. Before = slot days 19 Nov - 1 Dec; after = slot days from 2 Dec (their day +1 is release day). Finished slot days only (5+ days old).',
  fn: (slot_cohort) => {
    const grp = (period, f) => {
      const rows = slot_cohort.filter((r) => r.status === 'final' && f(r));
      const s = (k) => rows.reduce((a, r) => a + r[k], 0);
      const n = s('missed_slot_tasks'), inst = s('installed_d1') + s('installed_d2') + s('installed_d3');
      return {period, slot_days: rows.length, missed_slot_tasks: n, installed_by_d3: inst, installed_by_d3_pct: n ? Math.round(inst / n * 1000) / 10 : null, removed_by_system: s('removed_by_system'), removed_pct: n ? Math.round(s('removed_by_system') / n * 1000) / 10 : null};
    };
    return [grp('before', (r) => r.slot_day >= '2026-11-19' && r.slot_day <= '2026-12-01'), grp('after', (r) => r.slot_day >= '2026-12-02')];
  },
});

dash.calc('golive', {
  inputs: ['app_version', 'backend_signals', 'app_events'],
  title: 'Go-live checks',
  description: 'Latest day of app version adoption, and totals so far of backend answers, 11 AM missed-slot records and missed-slot app events.',
  fn: (app_version, backend_signals, app_events) => {
    const last = app_version[app_version.length - 1] || {};
    const sig = (k) => backend_signals.filter((r) => r.signal === k).reduce((a, r) => a + r.n, 0);
    const ev = (e) => app_events.filter((r) => r.event === e && r.dim === 'all').reduce((a, r) => a + r.events, 0);
    return [{
      latest_day: last.day || null, active_users: last.active_users || 0, on_1_2_25: last.on_1_2_25 || 0,
      share_pct: last.active_users ? Math.round(last.on_1_2_25 / last.active_users * 1000) / 10 : null,
      confirm_lines: sig('confirm_lines'), nudge_records: sig('nudge_records'),
      sheet_opens: ev('sheet_opened'), ct_confirmed: ev('install_today_confirmed'), missed_opened: ev('missed_install_opened'),
    }];
  },
});

dash.calc('version_daily', {
  inputs: ['app_version'],
  title: 'Share of active app users on 1.2.25',
  description: 'Per IST day: profiles whose highest version that day is 1.2.25 or later / profiles active that day.',
  fn: (app_version) => app_version.map((r) => ({...r, share_pct: r.active_users ? Math.round(r.on_1_2_25 / r.active_users * 1000) / 10 : null})),
});

dash.calc('funnel', {
  inputs: ['ticket_days', 'app_events'],
  title: 'Answer funnel since release',
  description: 'From 3 Dec: missed-slot ticket-days (TAS), then app events on those tickets. App counts are distinct tasks per day, summed over days (task-days); failures are events.',
  fn: (ticket_days, app_events) => {
    const since = (r) => r.day >= '2026-12-03';
    const eligible = ticket_days.filter(since).reduce((a, r) => a + r.eligible, 0);
    const ev = (e, f) => app_events.filter((r) => since(r) && r.event === e && r.dim === 'all').reduce((a, r) => a + r[f], 0);
    const steps = [
      ['1', 'Missed-slot ticket-days (eligible)', eligible],
      ['2', 'Ticket opened (missed_install_opened)', ev('missed_install_opened', 'tasks')],
      ['3', 'Sheet shown (sheet_opened, missed_slot)', ev('sheet_opened', 'tasks')],
      ['4', 'Answered "install today" (install_today_confirmed)', ev('install_today_confirmed', 'tasks')],
      ['5', 'Cancelled (install_declined, MISSED_SLOT)', ev('install_declined', 'tasks')],
      ['6', 'Closed the sheet, no answer (sheet_dismissed)', ev('sheet_dismissed', 'tasks')],
      ['7', 'Answer failed to send (booking_action_failed)', ev('booking_action_failed', 'events')],
    ];
    return steps.map(([step_no, step, n]) => ({step_no, step, count: n, pct_of_eligible: eligible ? Math.round(n / eligible * 1000) / 10 : null}));
  },
});

dash.calc('breakdowns', {
  inputs: ['app_events'],
  title: 'App event breakdowns since release',
  description: 'From 3 Dec: each missed-slot event split by one property; share = events with that value / all events of that event.',
  fn: (app_events) => {
    const m = new Map(), tot = new Map();
    for (const r of app_events) {
      if (r.day < '2026-12-03' || r.dim === 'all') continue;
      const key = r.event + '|' + r.dim + '|' + r.value;
      const o = m.get(key) || {key, event: r.event, dim: r.dim, value: r.value, events: 0, tasks: 0};
      o.events += r.events; o.tasks += r.tasks; m.set(key, o);
      tot.set(r.event + '|' + r.dim, (tot.get(r.event + '|' + r.dim) || 0) + r.events);
    }
    return [...m.values()].map((o) => ({...o, share_pct: Math.round(o.events / tot.get(o.event + '|' + o.dim) * 1000) / 10}))
      .sort((a, b) => (a.event + a.dim).localeCompare(b.event + b.dim) || b.events - a.events);
  },
});

dash.calc('helpline_summary', {
  inputs: ['helpline'],
  title: 'CSP Helpline tickets per day, by period',
  description: 'Average Kapture CSP tickets per day: October, 19 Nov - 2 Dec, and from 3 Dec (whole days only).',
  fn: (helpline) => {
    const grp = (period, f) => {
      const rows = helpline.filter(f), n = rows.length || 1;
      const avg = (k) => Math.round(rows.reduce((a, r) => a + r[k], 0) / n * 10) / 10;
      return {period, days: rows.length, installation_per_day: avg('installation'), leads_per_day: avg('leads'), all_csp_per_day: avg('all_csp')};
    };
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    return [grp('oct', (r) => r.day >= '2026-10-01' && r.day <= '2026-10-31'), grp('before', (r) => r.day >= '2026-11-19' && r.day <= '2026-12-02'), grp('after', (r) => r.day >= '2026-12-03' && r.day < today)];
  },
});

dash.calc('helpline_weekly', {
  inputs: ['helpline'],
  title: 'CSP Helpline tickets by week',
  description: 'Kapture CSP tickets per week (Monday start): Installation and Leads dispositions.',
  fn: (helpline) => {
    const m = new Map();
    for (const r of helpline) {
      const d = new Date(r.day + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
      const week = d.toISOString().slice(0, 10);
      const o = m.get(week) || {week, installation: 0, leads: 0, all_csp: 0, days: 0};
      o.installation += r.installation; o.leads += r.leads; o.all_csp += r.all_csp; o.days += 1; m.set(week, o);
    }
    return [...m.values()];
  },
});
