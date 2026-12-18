// Calculations shown on the page. Release 3 Dec 2026, 6 PM IST. Before = 19 Nov - 2 Dec; after = from 4 Dec (3 Dec, the release day, is in neither).

dash.calc('answered_summary', {
  inputs: ['ticket_days'],
  title: 'Missed slot days answered within a day, before vs after',
  description: 'CSPs whose owner or manager is on app 1.2.25 or later (after: from the day the CSP updated; before: the same CSPs). Share of missed-slot ticket-days the CSP answered by 9 AM IST next day. Before = 19 Nov - 2 Dec; after = from 4 Dec (release 3 Dec, 6 PM IST). Only finished days (past next 9 AM) count.',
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
  description: 'CSPs whose owner or manager is on app 1.2.25 or later (tasks created from 3 Dec: CSP on it by the day after the slot day; earlier tasks: the same CSPs). Removed by the system (CSP_NO_SHOW, no install) / tasks that got a technician, by the day the task was created. Only days at least 8 days old count. Spend per 100 tasks = removed x Rs 1,100 / tasks with a technician x 100, so periods with a different number of CSPs compare fairly.',
  fn: (removal_daily) => {
    const grp = (period, f) => {
      const rows = removal_daily.filter(f);
      const t = rows.reduce((a, r) => a + r.tech_assigned_tasks, 0), rm = rows.reduce((a, r) => a + r.removed_by_system, 0);
      const sp = rows.reduce((a, r) => a + r.spend_lost_rs, 0);
      return {period, days: rows.length, tech_assigned_tasks: t, removed_by_system: rm, removed_pct: t ? Math.round(rm / t * 1000) / 10 : null, spend_lost_rs: sp, spend_per_100_rs: t ? Math.round(sp / t * 100) : null};
    };
    return [
      grp('oct', (r) => r.day >= '2026-10-01' && r.day <= '2026-10-31'),
      grp('before', (r) => r.day >= '2026-11-19' && r.day <= '2026-12-02' && r.status === 'final'),
      grp('after', (r) => r.day >= '2026-12-04' && r.status === 'final'),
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
  description: 'CSPs whose owner or manager is on app 1.2.25 or later (slot days from 3 Dec: CSP on it by the first missed day; earlier slot days: the same CSPs). Tasks that missed their slot day with a technician assigned. Before = slot days 19 Nov - 1 Dec; after = slot days from 3 Dec (their day +1 is the first full day after the 6 PM release). Finished slot days only (5+ days old).',
  fn: (slot_cohort) => {
    const grp = (period, f) => {
      const rows = slot_cohort.filter((r) => r.status === 'final' && f(r));
      const s = (k) => rows.reduce((a, r) => a + r[k], 0);
      const n = s('missed_slot_tasks'), inst = s('installed_d1') + s('installed_d2') + s('installed_d3');
      return {period, slot_days: rows.length, missed_slot_tasks: n, installed_by_d3: inst, installed_by_d3_pct: n ? Math.round(inst / n * 1000) / 10 : null, removed_by_system: s('removed_by_system'), removed_pct: n ? Math.round(s('removed_by_system') / n * 1000) / 10 : null};
    };
    return [grp('before', (r) => r.slot_day >= '2026-11-19' && r.slot_day <= '2026-12-01'), grp('after', (r) => r.slot_day >= '2026-12-03')];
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

dash.calc('updates_summary', {
  inputs: ['app_updates'],
  title: 'Updated to 1.2.25 since the release',
  description: 'Users and CSPs seen on CSP app 1.2.25+ for the first time since 3 Dec 2026, 6 PM IST, added up to the latest day; share of users and CSPs active in the last 7 days.',
  fn: (app_updates) => {
    const s = (k) => app_updates.reduce((a, r) => a + (+r[k] || 0), 0);
    const last = app_updates[app_updates.length - 1] || {};
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
    return [{
      latest_day: last.day || null, users: s('new_users'), admins: s('new_admins'), technicians: s('new_technicians'), csps: s('new_csps'),
      active_users_7d: last.active_users_7d || 0, active_admins_7d: last.active_admins_7d || 0, active_csps_7d: last.active_csps_7d || 0,
      users_pct: pct(s('new_users'), last.active_users_7d), admins_pct: pct(s('new_admins'), last.active_admins_7d), csps_pct: pct(s('new_csps'), last.active_csps_7d),
    }];
  },
});

dash.calc('updated_funnel', {
  inputs: ['updated_csps'],
  title: 'Funnel for CSPs on app 1.2.25 or later',
  description: 'CSPs whose owner or manager is on CSP app 1.2.25+, counted from the moment each updated. CSP steps count CSPs; ticket steps count delayed ticket-days (task with technician assigned, slot passed, no work started) on or after the update day. Answered = install today, cancel or install started by 9 AM next day.',
  fn: (updated_csps) => {
    const n = (f) => updated_csps.filter(f).length;
    const s = (k) => updated_csps.reduce((a, r) => a + (+r[k] || 0), 0);
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
    const csps = updated_csps.length, td = s('delayed_ticket_days');
    const rows = [
      ['c1', 'csp', 'CSPs with an owner or manager on 1.2.25 or later', csps, csps],
      ['c2', 'csp', 'Used the app after updating', n((r) => r.active_days > 0), csps],
      ['c3', 'csp', 'Had install tasks moving after updating', n((r) => r.install_tasks > 0), csps],
      ['c4', 'csp', 'Had a task with a technician assigned', n((r) => r.tech_assigned_tasks > 0), csps],
      ['c5', 'csp', 'Had a delayed install ticket', n((r) => r.delayed_ticket_days > 0), csps],
      ['t1', 'ticket', 'Delayed ticket-days', td, td],
      ['t2', 'ticket', '11 AM missed-slot nudge sent', s('nudge'), td],
      ['t3', 'ticket', 'Push delivered', s('pn_delivered'), td],
      ['t4', 'ticket', 'Push tapped', s('pn_clicked'), td],
      ['t5', 'ticket', 'Ticket opened', s('ticket_opened'), td],
      ['t6', 'ticket', 'Called the customer', s('called'), td],
      ['t7', 'ticket', 'Missed-slot sheet shown', s('sheet_shown'), td],
      ['t8', 'ticket', '… said “install today” (app or TAS)', s('said_today'), td],
      ['t9', 'ticket', '… cancelled (“connection not possible”)', s('ms_cancel'), td],
      ['t10', 'ticket', '… closed the sheet, no answer', s('dismissed'), td],
      ['t11', 'ticket', '… answer failed to send', s('send_failed'), td],
      ['t12', 'ticket', 'Answered by 9 AM next day (any way)', s('answered'), td],
      ['t13', 'ticket', 'Installed the same day', s('installed_same_day'), td],
    ];
    return rows.map(([step_no, level, step, count, base]) => ({step_no, level, step, count, pct_of_base: (step_no === 'c1' || step_no === 't1') ? null : pct(count, base)}));
  },
});

dash.calc('ticket_funnel_steps', {
  inputs: ['ticket_funnel'],
  title: 'Delayed install tickets: step-by-step funnel, CSPs on app 1.2.25 or later',
  description: 'Ticket-days since the release (3 Dec 2026, ~6 PM IST), per IST day and in total, only at CSPs whose owner or manager was on app 1.2.25 or later on or before that day. Answered = install today, CSP cancel or install started by 9 AM next day; the latest day is still counting.',
  fn: (all_rows) => {
    const ticket_funnel = all_rows.filter((r) => String(r.upd) === 'true');
    const steps = [
      ['1', 'Delayed tickets (technician assigned, slot passed, no work started)', 'ticket_days'],
      ['2', 'CSP owner or manager used the app that day', 'app_open'],
      ['3', '11 AM missed-slot nudge sent', 'nudge'],
      ['4', 'Push about this ticket delivered', 'pn_delivered'],
      ['5', '… push tapped', 'pn_clicked'],
      ['6', 'Ticket opened in the app', 'ticket_opened_any'],
      ['7', 'Called the customer from the ticket', 'called_customer'],
      ['8', 'Missed-slot ticket view', 'opened'],
      ['9', 'Missed-slot sheet shown', 'sheet'],
      ['10', '… tapped “install today”', 'said_today'],
      ['11', '… cancelled from the missed-slot flow', 'ms_cancel'],
      ['12', 'Answered by 9 AM next day (any way)', 'answered'],
      ['12a', '… cancelled by the CSP', 'csp_cancel'],
      ['12b', '… install started', 'started'],
      ['12c', '… “install today” recorded in TAS', 'tas_conf'],
      ['13', 'Installed the same day', 'inst_today'],
    ];
    const days = [...new Set(ticket_funnel.map((r) => r.day))].sort();
    const out = [];
    const tot = ticket_funnel.reduce((a, r) => a + (+r.ticket_days || 0), 0);
    for (const [step_no, step, k] of steps) {
      const row = {step_no, step};
      for (const d of days) row['d_' + d] = ticket_funnel.filter((r) => r.day === d).reduce((a, r) => a + (+r[k] || 0), 0);
      row.total = ticket_funnel.reduce((a, r) => a + (+r[k] || 0), 0);
      row.pct = step_no === '1' ? null : (tot ? Math.round(row.total / tot * 1000) / 10 : null);
      out.push(row);
    }
    return out;
  },
});

dash.calc('updated_csps_top', {
  inputs: ['updated_csps'],
  title: 'Updated CSPs with the most delayed tickets',
  description: 'CSPs on 1.2.25 that had at least one delayed install ticket since updating, most delayed ticket-days first; top 25.',
  fn: (updated_csps) => updated_csps.filter((r) => r.delayed_ticket_days > 0)
    .sort((a, b) => b.delayed_ticket_days - a.delayed_ticket_days || b.sheet_shown - a.sheet_shown || a.csp_id.localeCompare(b.csp_id)).slice(0, 25),
});

dash.calc('pre_post_rows', {
  inputs: ['pre_post'],
  title: 'Before vs after, CSPs on app 1.2.25 or newer',
  description: 'Only CSPs whose owner or manager is on CSP app 1.2.25+. A late install = one ticket on one missed day. Counted per ticket per missed day (day +1, +2, +3 after the slot day), not per CSP. Before = 19 Nov - 2 Dec at the same CSPs, after = from 4 Dec at CSPs already updated that day, finished days only. Answered by next 9 AM = by 09:00 on the day after the missed day. Read = two-proportion test at 95%.',
  fn: (pre_post) => {
    const get = (block, period) => pre_post.find((r) => r.block === block && r.period === period) || {};
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
    const defs = [
      ['ticket_days', 'n', 'Late installs the CSP had to answer', 'count', 'An install is late when its day has passed, a technician is assigned and the work has not started. Each one is counted once for every day it stays late, up to 3 days.'],
      ['ticket_days', 'csps', 'CSPs who had these late installs', 'csps', ''],
      ['ticket_days', 'opened', 'CSP opened the ticket that day', null, 'Someone at the CSP looked at the late install in the app.'],
      ['ticket_days', 'called', 'CSP called the customer from the app', null, 'After the install became late: someone at the CSP called this customer through the app on that late day. Calls made on or before the install day are not counted.'],
      ['ticket_days', 'sheet', 'The new sheet appeared on the ticket', 'new', 'The sheet asks the CSP to say “install today” or cancel that customer’s install. Only the new app has it.'],
      ['ticket_days', 'answered', 'CSP gave an answer by 9 AM the next morning', null, 'Said “install today”, cancelled that customer’s install, or started the install. This is the number the release is meant to raise.'],
      ['ticket_days', 'said_today', 'CSP said “install today”', 'new', 'Tapped “install today” on the new sheet.'],
      ['ticket_days', 'csp_closed', 'CSP cancelled that customer’s install', null, 'From the ticket’s drilldown, the CSP cancelled it or reported that the install failed, instead of leaving it open.'],
      ['ticket_days', 'installed_same_day', 'Install done that same day', null, 'The late install was completed on the day it was counted.'],
    ];
    return defs.map(([block, key, label, kind, help]) => {
      const b = get(block, 'before'), a = get(block, 'after');
      const row = {id: block + '.' + key, block, key, label, help: help || '', kind: kind || 'pct',
        before_n: +b.n || 0, after_n: +a.n || 0, before_days: +b.days || 0, after_days: +a.days || 0,
        before_first: b.first_day || null, before_last: b.last_day || null, after_first: a.first_day || null, after_last: a.last_day || null,
        before_csps: +b.csps || 0, after_csps: +a.csps || 0};
      if (kind === 'count') return Object.assign(row, {before_count: row.before_n, after_count: row.after_n});
      if (kind === 'csps') return Object.assign(row, {kind: 'count', before_count: row.before_csps, after_count: row.after_csps});
      const bx = +b[key] || 0, ax = +a[key] || 0;
      row.before_count = bx; row.after_count = ax;
      row.before_pct = kind === 'new' ? null : pct(bx, row.before_n);
      row.after_pct = pct(ax, row.after_n);
      if (kind !== 'new' && row.before_pct != null && row.after_pct != null) {
        row.change_pts = Math.round((row.after_pct - row.before_pct) * 10) / 10;
        const n1 = row.before_n, n2 = row.after_n, p = (bx + ax) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
        row.z = se ? Math.round(((ax / n2) - (bx / n1)) / se * 100) / 100 : 0;
        row.read = Math.abs(row.z) >= 1.96 ? 'Clear change' : 'No clear change yet';
      } else if (kind === 'new') row.read = 'New with the sheet';
      return row;
    });
  },
});

dash.calc('fpn_funnel_steps', {
  inputs: ['fpn_funnel'],
  title: 'Booking FPN to install done, before vs after',
  description: 'CSPs whose owner or manager is on app 1.2.25 or later. Install tasks by the day their Booking FPN was sent: before = 19 Nov - 2 Dec at these CSPs, after = from 4 Dec at CSPs already on the new app that day (3 Dec in neither). A step counts when reached within 5 days (120 hours) of the FPN; only FPNs at least 5 days old are counted. Share = tasks at the step / FPNs sent. Read = two-proportion z-test, |z| >= 1.96.',
  fn: (fpn_funnel) => {
    const get = (p) => fpn_funnel.find((r) => r.period === p) || {};
    const b = get('before'), a = get('after'), nb = +b.fpns || 0, na = +a.fpns || 0;
    const defs = [
      ['fpns', 'Booking FPN sent to CSP', 'System'], ['accepted', 'CSP accepts', 'CSP'], ['assigned', 'Technician assigned', 'CSP'],
      ['arrived', 'Technician reached customer home', 'Technician'], ['kyc', 'Selfie + Aadhaar done', 'Technician'], ['fee', 'Security fee collected', 'Customer'],
      ['setup', 'Device set up + speed test', 'Technician'], ['installed', 'Install done', 'Technician'],
    ];
    const pct = (x, n) => (n ? x / n * 100 : null);
    let pb = null, pa = null;
    return defs.map(([key, step, actor], i) => {
      const xb = +b[key] || 0, xa = +a[key] || 0;
      const row = {step_no: i + 1, key, step, actor, before_count: xb, after_count: xa, before_n: nb, after_n: na,
        before_pct: pct(xb, nb), after_pct: pct(xa, na), before_prev_pct: pb == null ? null : pct(xb, pb), after_prev_pct: pa == null ? null : pct(xa, pa),
        before_first: b.first_day || null, before_last: b.last_day || null, after_first: a.first_day || null, after_last: a.last_day || null,
        before_csps: +b.csps || 0, after_csps: +a.csps || 0};
      if (i > 0 && nb && na) {
        row.change_pts = Math.round((row.after_pct - row.before_pct) * 10) / 10;
        const p = (xb + xa) / (nb + na), se = Math.sqrt(p * (1 - p) * (1 / nb + 1 / na));
        row.z = se ? Math.round((xa / na - xb / nb) / se * 100) / 100 : 0;
        row.read = Math.abs(row.z) >= 1.96 ? 'Clear change' : 'No clear change yet';
      }
      pb = xb; pa = xa;
      return row;
    });
  },
});

dash.calc('ticket_opens_summary', {
  inputs: ['ticket_opens'],
  title: 'Late installs opened by the CSP, before vs after',
  description: 'Each late install counted once, after its 3 late days are over; CSPs whose owner or manager is on app 1.2.25 or later. Before = install days 18 - 29 Nov at the same CSPs, after = from 3 Dec. Opened = by the owner or a manager while still waiting, running total by late day 1, 2, 3. acted + opened_no_action + never_opened = all. Read = two-proportion z-test, |z| >= 1.96.',
  fn: (ticket_opens) => {
    const tot = (p, k) => ticket_opens.filter((r) => r.block === 'ticket' && r.period === p).reduce((a, r) => a + (+r[k] || 0), 0);
    const pct = (a, b) => (b ? a / b * 100 : null);
    const nb = tot('before', 'n'), na = tot('after', 'n');
    return [['open1', 'The day after the install day'], ['open2', 'The 2nd late day'], ['open3', 'The 3rd late day (the last one)'],
      ['acted', 'Got an action from the CSP'], ['opened_no_action', 'Opened, no action'], ['never_opened', 'Never opened, no action'], ['removed', 'Cancelled by the system'], ['removed_opened', 'Cancelled by the system after being opened']].map(([key, label]) => {
      const xb = tot('before', key), xa = tot('after', key);
      const row = {key, label, before_count: xb, before_n: nb, before_pct: pct(xb, nb), after_count: xa, after_n: na, after_pct: pct(xa, na), change_pts: null, z: null, read: null};
      if (nb && na) {
        row.change_pts = Math.round((row.after_pct - row.before_pct) * 10) / 10;
        const p = (xb + xa) / (nb + na), se = Math.sqrt(p * (1 - p) * (1 / nb + 1 / na));
        row.z = se ? Math.round((xa / na - xb / nb) / se * 100) / 100 : 0;
        row.read = Math.abs(row.z) >= 1.96 ? 'Clear change' : 'No clear change yet';
      }
      return row;
    });
  },
});

dash.calc('push_daily', {
  inputs: ['push_campaign'],
  title: '11 AM reminder push, by day',
  description: 'Per IST day the 11 AM run picked CSP owners with a late install (TAS outbox): how many it picked, how many got the push on a phone and how many tapped it (CleverTap campaign 1796800060, pn_delivered / pn_clicked, counted per CSP), and how many were logged out of the app. The latest day keeps counting until the next morning.',
  fn: (push_campaign) => {
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    return push_campaign.filter((r) => +r.backend_csps > 0).sort((a, b) => (a.day < b.day ? -1 : 1)).map((r) => {
      const picked = +r.backend_csps || 0, got = +r.delivered || 0, tapped = +r.tapped || 0;
      return {day: r.day, picked, got, tapped, logged_out: +r.logged_out_only || 0,
        got_pct: picked ? got / picked * 100 : null, tapped_pct: got ? tapped / got * 100 : null, counting: r.day >= today};
    });
  },
});

dash.calc('push_impact_rows', {
  inputs: ['push_impact'],
  title: 'Impact of the 11 AM reminder push',
  description: 'CSPs on app 1.2.25 or later, finished days from 4 Dec. Late installs that had no answer yet at 11:00, and what happened from 11:00 on: opened that day, answered by 9 AM next morning, installed that day. Days without the push (no push reached any phone) against days with the push (all late installs that day, whether or not that CSP got it). Read = two-proportion z-test, |z| >= 1.96. Rows tapped / not_tapped: push days only, CSPs who tapped the push against CSPs who got it and did not tap.',
  fn: (push_impact) => {
    const T = (v) => String(v) === 'true';
    const pushDays = new Set(push_impact.filter((r) => T(r.got)).map((r) => r.day));
    const sum = (rows, k) => rows.reduce((a, r) => a + (+r[k] || 0), 0);
    const grp = (f) => { const rows = push_impact.filter(f); const days = [...new Set(rows.map((r) => r.day))].sort();
      return {n: sum(rows, 'n'), opened_after: sum(rows, 'opened_after'), answered_after: sum(rows, 'answered_after'), inst_today: sum(rows, 'inst_today'), days: days.length, first: days[0] || null, last: days[days.length - 1] || null}; };
    const b = grp((r) => !pushDays.has(r.day)), a = grp((r) => pushDays.has(r.day));
    const tp = grp((r) => pushDays.has(r.day) && T(r.tapped)), nt = grp((r) => pushDays.has(r.day) && T(r.got) && !T(r.tapped));
    const defs = [['opened_after', 'CSP opened the late install after 11 AM', 'Looked at it in the app between 11 AM and midnight.'],
      ['answered_after', 'CSP gave an answer after 11 AM', 'Between 11 AM and 9 AM the next morning: said “install today”, cancelled that customer’s install, or started the install.'],
      ['inst_today', 'Install done that same day', '']];
    return defs.map(([key, label, help]) => {
      const row = {key, label, help, before_n: b.n, after_n: a.n, before_count: b[key], after_count: a[key], before_days: b.days, after_days: a.days,
        before_first: b.first, before_last: b.last, after_first: a.first, after_last: a.last,
        before_pct: b.n ? b[key] / b.n * 100 : null, after_pct: a.n ? a[key] / a.n * 100 : null,
        tapped_n: tp.n, tapped_count: tp[key], tapped_pct: tp.n ? tp[key] / tp.n * 100 : null,
        not_tapped_n: nt.n, not_tapped_count: nt[key], not_tapped_pct: nt.n ? nt[key] / nt.n * 100 : null};
      if (b.n && a.n) {
        row.change_pts = Math.round((row.after_pct - row.before_pct) * 10) / 10;
        const p = (b[key] + a[key]) / (b.n + a.n), se = Math.sqrt(p * (1 - p) * (1 / b.n + 1 / a.n));
        row.z = se ? Math.round((a[key] / a.n - b[key] / b.n) / se * 100) / 100 : 0;
        row.read = Math.abs(row.z) >= 1.96 ? 'Clear change' : 'No clear change yet';
      }
      return row;
    });
  },
});

dash.calc('push_impact_daily', {
  inputs: ['push_impact'],
  title: 'Impact of the 11 AM reminder push, by day',
  description: 'Per finished day from 4 Dec, CSPs on app 1.2.25 or later: late installs with no answer yet at 11:00, and the share of them opened after 11 AM that day and answered between 11 AM and 9 AM next morning. push = a push reached at least one phone that day.',
  fn: (push_impact) => {
    const m = new Map();
    for (const r of push_impact) {
      const o = m.get(r.day) || {day: r.day, n: 0, opened_after: 0, answered_after: 0, inst_today: 0, got_n: 0, push: false};
      o.n += +r.n || 0; o.opened_after += +r.opened_after || 0; o.answered_after += +r.answered_after || 0; o.inst_today += +r.inst_today || 0;
      if (String(r.got) === 'true') { o.push = true; o.got_n += +r.n || 0; }
      m.set(r.day, o);
    }
    return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((o) => ({...o,
      answered_pct: o.n ? o.answered_after / o.n * 100 : null, opened_pct: o.n ? o.opened_after / o.n * 100 : null, not_answered_pct: o.n ? 100 - o.answered_after / o.n * 100 : null}));
  },
});

dash.calc('rollout', {
  inputs: ['updates_summary', 'pre_post_rows', 'push_campaign', 'feature_funnel'],
  title: 'Is it reaching CSPs: new app, sheet shown, 11 AM push',
  description: 'One row. CSPs on app 1.2.25+ against CSPs active in the last 7 days; share of missed install days (latest finished day) that sit at CSPs on the new app; share of ticket x missed days at updated CSPs where the missed-slot sheet was shown, and why not for the rest; the 11 AM missed-slot reminder: days the backend flagged CSP owners (TAS outbox) and days the push reached phones (CleverTap campaign 1796800060, pn_delivered / pn_clicked), per CSP.',
  fn: (updates_summary, pre_post_rows, push_campaign, feature_funnel) => {
    const u = updates_summary[0] || {};
    const row = (k) => pre_post_rows.find((r) => r.id === 'ticket_days.' + k) || {};
    const n = row('n'), op = row('opened'), sh = row('sheet');
    const fin = feature_funnel.filter((r) => r.status === 'final' && +r.eligible > 0);
    const cov = fin[fin.length - 1] || {};
    // backend = days the 11 AM run flagged CSP owners; phone = days the push (CleverTap campaign 1796800060) reached a phone
    const runs = push_campaign.filter((r) => +r.backend_csps > 0).sort((a, b) => (a.day < b.day ? -1 : 1));
    const onPhone = runs.filter((r) => +r.delivered > 0), lastPush = onPhone[onPhone.length - 1] || {}, lastRun = runs[runs.length - 1] || {};
    const tot = (k) => onPhone.reduce((a, r) => a + (+r[k] || 0), 0);
    return [{
      csps_updated: u.csps || 0, csps_active: u.active_csps_7d || 0, csps_pct: u.csps_pct,
      csps_left: Math.max(0, (u.active_csps_7d || 0) - (u.csps || 0)),
      cover_day: cov.day || null, cover_pct: cov.eligible ? Math.round(cov.upd_eligible / cov.eligible * 1000) / 10 : null,
      total_n: n.after_count || 0, after_first: n.after_first || null, after_last: n.after_last || null,
      sheet_n: sh.after_count || 0, sheet_pct: sh.after_pct == null ? null : sh.after_pct,
      not_opened: Math.max(0, (n.after_count || 0) - (op.after_count || 0)),
      opened_no_sheet: Math.max(0, (op.after_count || 0) - (sh.after_count || 0)),
      run_days: runs.length, run_first_day: runs.length ? runs[0].day : null, run_latest_day: lastRun.day || null, run_latest_n: +lastRun.backend_csps || 0,
      push_days: onPhone.length, push_first_day: onPhone.length ? onPhone[0].day : null, push_latest_day: lastPush.day || null,
      push_latest_n: +lastPush.delivered || 0, push_latest_flagged: +lastPush.backend_csps || 0, push_latest_due: +lastPush.push_due || 0,
      push_latest_due_delivered: +lastPush.due_delivered || 0, push_latest_not_due_delivered: +lastPush.not_due_delivered || 0,
      push_latest_tapped: +lastPush.tapped || 0, push_latest_logged_out: +lastPush.logged_out_only || 0,
      push_total: tot('delivered'), push_total_tapped: tot('tapped'),
    }];
  },
});

dash.calc('behaviour', {
  inputs: ['sheet_behaviour'],
  title: 'How CSPs behave with the missed-slot sheet',
  description: 'CSPs on app 1.2.25+. One row per block and group, with counts and shares of n. response / response_day / practice: first thing the CSP did on a late install by 9 AM next day (said "install today", cancelled that customer\'s install, started the install, no answer); answered = the first three. exposure_csp: CSPs by number of late installs that showed them the sheet. exposure_ticket: tickets by number of days the sheet showed. promise: every "install today" answer by what then happened. final: late tickets by how they ended, only tickets late on the morning after their install day (before = install day 18 - 29 Nov; after = install day from 3 Dec, removal time passed). ontime / ontime_day: installs due on a slot day with a technician assigned, by whether they were finished that day.',
  fn: (rows) => rows.map((r) => {
    const n = +r.n || 0, pct = (a) => (n ? (+a || 0) / n * 100 : null);   // not rounded here, so a whole-percent label never rounds twice
    const o = {id: r.block + '.' + r.grp, block: r.block, grp: String(r.grp), n, csps: r.csps == null ? null : +r.csps};
    for (const k of ['said', 'dropped', 'started', 'no_answer', 'closed_sheet', 'inst_today', 'installed', 'removed', 'customer', 'still_open', 'on_time', 'late', 'ended_day']) {
      if (r[k] == null) continue;
      o[k] = +r[k]; o[k + '_pct'] = pct(r[k]);
    }
    if (r.kept != null) { o.kept = +r.kept; o.kept_pct = o.said ? o.kept / o.said * 100 : null; }
    if (r.views != null) o.views = +r.views;
    if (o.said != null && o.started != null && o.dropped != null) { o.answered = o.said + o.dropped + o.started; o.answered_pct = pct(o.answered); }
    return o;
  }),
});
