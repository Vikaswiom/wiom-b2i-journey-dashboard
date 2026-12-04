-- Step-by-step funnel of delayed install tickets, all CSPs, since the release (3 Dec 2026, ~6 PM IST). One row per IST
-- day x upd (CSP's owner/manager on 1.2.25+ on or before that day). Ticket-day = task with technician assigned on/before
-- its slot day, still TECHNICIAN_ASSIGNED at the start of day d = slot +1..+3. Steps: CSP owner/manager used the app
-- that day, 11 AM missed-slot nudge (CT missed_slot_nudge), push delivered / tapped, ticket opened
-- (install_candidate_opened), called customer, missed-slot events, answered by 9 AM next day, installed same day.
WITH ver AS (
  SELECT p.cspid::STRING csp_id, MIN(TO_DATE(TRY_TO_TIMESTAMP(e.timestamp))) v_from
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA p ON p.clevertap_id = e.clevertap_id
  WHERE TRY_TO_TIMESTAMP(e.timestamp) >= '2026-12-03' AND NULLIF(TRIM(p.cspid::STRING),'') IS NOT NULL AND UPPER(COALESCE(p.role,'')) <> 'TECHNICIAN'
    AND TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',1))*1000000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',2))*1000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',3)) >= 1002025
  GROUP BY 1),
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
  WHERE iec.sd >= '2026-11-28' AND iec.sd < CURRENT_DATE()
  GROUP BY 1,2,3),
days AS (SELECT DATEADD(day, seq4(), '2026-12-03'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 120))),
td AS (
  SELECT days.d, x.*, (v.v_from IS NOT NULL AND v.v_from <= days.d) upd, DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) cutoff
  FROM x JOIN days ON days.d BETWEEN DATEADD(day,1,x.sd) AND DATEADD(day,3,x.sd)
  LEFT JOIN ver v ON v.csp_id = x.csp_id
  WHERE days.d <= CURRENT_DATE() AND x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd
    AND COALESCE(x.t_start, '2100-01-01') >= days.d::TIMESTAMP_NTZ
    AND COALESCE(x.t_end,   '2100-01-01') >= days.d::TIMESTAMP_NTZ),
prof AS (SELECT clevertap_id u, ANY_VALUE(NULLIF(TRIM(cspid::STRING),'')) csp_id, ANY_VALUE(UPPER(COALESCE(role,''))) role FROM PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA GROUP BY 1),
ev AS (SELECT e.clevertap_id u, TO_DATE(TRY_TO_TIMESTAMP(e.timestamp)) d, e.event_name en, TRY_PARSE_JSON(e.properties) p
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e WHERE TRY_TO_TIMESTAMP(e.timestamp) >= '2026-12-03'),
act AS (SELECT prof.csp_id, ev.d FROM ev JOIN prof USING (u) WHERE prof.role <> 'TECHNICIAN' GROUP BY 1,2),
tev AS (SELECT p:execution_id::STRING ec, d, en, p FROM ev WHERE p:execution_id IS NOT NULL),
ob AS (SELECT TO_DATE(CONVERT_TIMEZONE('Asia/Kolkata', created_at)) d, COUNT(*) n FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.OUTBOX_RECORD
  WHERE created_at >= '2026-12-03' AND record_type ILIKE '%MissedSlot%' GROUP BY 1),
conf AS (SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1,2),
r AS (
  SELECT td.d, td.ec, td.upd,
    EXISTS (SELECT 1 FROM act WHERE act.csp_id = td.csp_id AND act.d = td.d) app_open,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d) any_ticket_ev,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'missed_slot_nudge') nudge,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'missed_install_opened') opened,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'pn_delivered') pn_deliv,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'pn_clicked') pn_click,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'install_candidate_opened') cand_open,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'call_initiated') called,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'sheet_opened' AND tev.p:sheet::STRING='missed_slot') sheet,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'install_today_confirmed') said_today,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'install_declined' AND tev.p:capture_point::STRING='MISSED_SLOT') ms_cancel,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'sheet_dismissed' AND tev.p:sheet::STRING='missed_slot') dismissed,
    EXISTS (SELECT 1 FROM tev WHERE tev.ec = td.ec AND tev.d = td.d AND tev.en = 'booking_action_failed' AND tev.p:action::STRING='confirm_install_today') failed,
    EXISTS (SELECT 1 FROM conf WHERE conf.ec = td.ec AND conf.d = td.d) tas_conf,
    COALESCE(td.t_end < td.cutoff AND td.end_actor='CSP', FALSE) csp_cancel,
    COALESCE(td.t_start < td.cutoff, FALSE) started,
    COALESCE(td.t_inst::DATE = td.d, FALSE) inst_today
  FROM td)
SELECT TO_CHAR(r.d,'YYYY-MM-DD') day, r.upd,
  COUNT(*) ticket_days, COUNT_IF(app_open) app_open, COUNT_IF(any_ticket_ev) any_ticket_event, COUNT_IF(nudge) nudge, COUNT_IF(pn_deliv) pn_delivered, COUNT_IF(pn_click) pn_clicked, COUNT_IF(cand_open) ticket_opened_any, COUNT_IF(called) called_customer,
  COUNT_IF(opened) opened, COUNT_IF(sheet) sheet, COUNT_IF(said_today) said_today, COUNT_IF(ms_cancel) ms_cancel, COUNT_IF(dismissed) dismissed,
  COUNT_IF(failed) failed, COUNT_IF(tas_conf) tas_conf, COUNT_IF(csp_cancel) csp_cancel, COUNT_IF(started) started,
  COUNT_IF(tas_conf OR csp_cancel OR started) answered, COUNT_IF(inst_today) inst_today,
  MAX(COALESCE(ob.n,0)) outbox_missed_slot_records
FROM r LEFT JOIN ob ON ob.d = r.d GROUP BY 1,2 ORDER BY 1,2
