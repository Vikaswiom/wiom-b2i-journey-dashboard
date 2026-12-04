-- One row per CSP whose owner/manager is on CSP app 1.2.25+ (first seen on it since 3 Dec 2026; release ~6 PM IST).
-- Everything after the CSP's update: how active it was, its install tasks, its delayed (missed slot) ticket-days
-- and what happened on each: 11 AM nudge, push, ticket opened, call, missed-slot sheet, answer, install.
-- Delayed ticket-day = task with a technician assigned on/before its slot day, still TECHNICIAN_ASSIGNED at the
-- start of IST day d = slot +1..+3, counted only for days on/after the CSP's update day.
WITH vu AS (
  SELECT p.cspid::STRING csp_id, MIN(TRY_TO_TIMESTAMP(e.timestamp)) upd_ts, MAX_BY(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING, TRY_TO_TIMESTAMP(e.timestamp)) app_version,
         MIN_BY(INITCAP(p.role), TRY_TO_TIMESTAMP(e.timestamp)) updated_by, MAX(TRY_TO_TIMESTAMP(e.timestamp)) last_seen, COUNT(DISTINCT TO_DATE(TRY_TO_TIMESTAMP(e.timestamp))) active_days
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA p ON p.clevertap_id = e.clevertap_id
  WHERE TRY_TO_TIMESTAMP(e.timestamp) >= '2026-12-03' AND NULLIF(TRIM(p.cspid::STRING),'') IS NOT NULL AND UPPER(COALESCE(p.role,'')) <> 'TECHNICIAN'
    AND TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',1))*1000000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',2))*1000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',3)) >= 1002025
  GROUP BY 1),
acct AS (SELECT csp_id::STRING csp_id, MAX_BY(name, updated_at) csp_name FROM PROD_DB.CSP_GATEWAY_SERVICE_CSP_GATEWAY_SERVICE.CSP_ACCOUNT WHERE _FIVETRAN_ACTIVE GROUP BY 1),
iec AS (
  SELECT execution_candidate_id ec, csp_id::STRING csp_id, COALESCE(confirmed_slot_date, slot_date) sd
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, actor_type a,
         CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-11-20'),
x AS (
  SELECT iec.ec, iec.csp_id, iec.sd,
    MIN(IFF(t='TECHNICIAN_ASSIGNED' AND f<>'TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')), ts, NULL)) t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) t_end,
    MAX_BY(a, IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor
  FROM iec JOIN tl ON tl.ec = iec.ec
  WHERE iec.sd >= '2026-11-28' AND iec.sd < CURRENT_DATE() AND iec.csp_id IN (SELECT csp_id FROM vu)
  GROUP BY 1,2,3),
tasks AS (  -- install tasks of the CSP with any state change after its update
  SELECT iec.csp_id, COUNT(DISTINCT iec.ec) install_tasks,
    COUNT(DISTINCT IFF(tl.t = 'TECHNICIAN_ASSIGNED', iec.ec, NULL)) tech_assigned_tasks,
    COUNT(DISTINCT IFF(tl.t IN ('RATING_PENDING','CONNECTION_ACTIVE'), iec.ec, NULL)) installed_tasks
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN vu ON vu.csp_id = iec.csp_id
  WHERE tl.ts >= vu.upd_ts GROUP BY 1),
days AS (SELECT DATEADD(day, seq4(), '2026-12-03'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 120))),
td AS (
  SELECT days.d, x.*, DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) cutoff
  FROM x JOIN days ON days.d BETWEEN DATEADD(day,1,x.sd) AND DATEADD(day,3,x.sd)
  JOIN vu ON vu.csp_id = x.csp_id
  WHERE days.d <= CURRENT_DATE() AND days.d >= TO_DATE(vu.upd_ts) AND x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd
    AND COALESCE(x.t_start, '2100-01-01') >= days.d::TIMESTAMP_NTZ
    AND COALESCE(x.t_end,   '2100-01-01') >= days.d::TIMESTAMP_NTZ),
tev AS (SELECT TRY_PARSE_JSON(properties):execution_id::STRING ec, TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d, event_name en, TRY_PARSE_JSON(properties) p
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-12-03' AND TRY_PARSE_JSON(properties):execution_id IS NOT NULL
    AND event_name IN ('missed_slot_nudge','pn_delivered','pn_clicked','install_candidate_opened','call_initiated','missed_install_opened',
                       'sheet_opened','install_today_confirmed','install_declined','sheet_dismissed','booking_action_failed')),
conf AS (SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1,2),
r AS (
  SELECT td.csp_id, td.d, td.ec,
    MAX(IFF(t.en = 'missed_slot_nudge', 1, 0)) nudge,
    MAX(IFF(t.en = 'pn_delivered', 1, 0)) pn_delivered,
    MAX(IFF(t.en = 'pn_clicked', 1, 0)) pn_clicked,
    MAX(IFF(t.en IN ('install_candidate_opened','missed_install_opened'), 1, 0)) ticket_opened,
    MAX(IFF(t.en = 'call_initiated', 1, 0)) called,
    MAX(IFF(t.en = 'sheet_opened' AND t.p:sheet::STRING = 'missed_slot', 1, 0)) sheet_shown,
    MAX(IFF(t.en = 'install_today_confirmed' OR cf.ec IS NOT NULL, 1, 0)) said_today,
    MAX(IFF(t.en = 'install_declined' AND t.p:capture_point::STRING = 'MISSED_SLOT', 1, 0)) ms_cancel,
    MAX(IFF(t.en = 'sheet_dismissed' AND t.p:sheet::STRING = 'missed_slot', 1, 0)) dismissed,
    MAX(IFF(t.en = 'booking_action_failed' AND t.p:action::STRING = 'confirm_install_today', 1, 0)) send_failed,
    MAX(IFF(cf.ec IS NOT NULL OR COALESCE(td.t_end < td.cutoff AND td.end_actor = 'CSP', FALSE) OR COALESCE(td.t_start < td.cutoff, FALSE), 1, 0)) answered,
    MAX(IFF(COALESCE(td.t_inst::DATE = td.d, FALSE), 1, 0)) installed_same_day
  FROM td LEFT JOIN tev t ON t.ec = td.ec AND t.d = td.d LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d
  GROUP BY 1,2,3),
agg AS (SELECT csp_id, COUNT(*) delayed_ticket_days, COUNT(DISTINCT ec) delayed_tasks, SUM(nudge) nudge, SUM(pn_delivered) pn_delivered,
  SUM(pn_clicked) pn_clicked, SUM(ticket_opened) ticket_opened, SUM(called) called, SUM(sheet_shown) sheet_shown, SUM(said_today) said_today,
  SUM(ms_cancel) ms_cancel, SUM(dismissed) dismissed, SUM(send_failed) send_failed, SUM(answered) answered, SUM(installed_same_day) installed_same_day
  FROM r GROUP BY 1)
SELECT vu.csp_id, acct.csp_name, vu.updated_by, TO_CHAR(vu.upd_ts,'YYYY-MM-DD HH24:MI') updated_at, vu.app_version,
  TO_CHAR(vu.last_seen,'YYYY-MM-DD HH24:MI') last_seen, vu.active_days,
  COALESCE(tasks.install_tasks,0) install_tasks, COALESCE(tasks.tech_assigned_tasks,0) tech_assigned_tasks, COALESCE(tasks.installed_tasks,0) installed_tasks,
  COALESCE(agg.delayed_ticket_days,0) delayed_ticket_days, COALESCE(agg.delayed_tasks,0) delayed_tasks,
  COALESCE(agg.nudge,0) nudge, COALESCE(agg.pn_delivered,0) pn_delivered, COALESCE(agg.pn_clicked,0) pn_clicked,
  COALESCE(agg.ticket_opened,0) ticket_opened, COALESCE(agg.called,0) called, COALESCE(agg.sheet_shown,0) sheet_shown,
  COALESCE(agg.said_today,0) said_today, COALESCE(agg.ms_cancel,0) ms_cancel, COALESCE(agg.dismissed,0) dismissed,
  COALESCE(agg.send_failed,0) send_failed, COALESCE(agg.answered,0) answered, COALESCE(agg.installed_same_day,0) installed_same_day
FROM vu LEFT JOIN acct ON acct.csp_id = vu.csp_id
LEFT JOIN tasks ON tasks.csp_id = vu.csp_id LEFT JOIN agg ON agg.csp_id = vu.csp_id
ORDER BY vu.upd_ts
