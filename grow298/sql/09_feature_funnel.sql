-- Feature funnel since the release (3 Dec 2026, 18:00 IST), one row per IST day, at ticket-day grain.
-- A missed slot day = install task with a technician assigned on/before its slot day, still TECHNICIAN_ASSIGNED at
-- the start of IST day d = slot day +1..+3. Updated = the task's CSP had an owner/manager on app 1.2.25+ on or before
-- day d (CleverTap "CT App Version", PROFILE_DATA.cspid). On updated ticket-days: ticket opened (missed_install_opened),
-- sheet shown (sheet_opened, sheet = missed_slot), "install today" (TAS INSTALL_TODAY_CONFIRMED line or CT
-- install_today_confirmed), cancelled from the missed-slot flow (CT install_declined, capture_point = MISSED_SLOT),
-- answered by 9 AM next day (install today, CSP cancel/failure, or install started), installed the same day.
-- The same answer and install numbers are given for ticket-days of CSPs not updated yet, as a comparison.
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
conf AS (
  SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1,2),
ct AS (
  SELECT TRY_PARSE_JSON(properties):execution_id::STRING ec, TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d,
    MAX(IFF(event_name='missed_install_opened',1,0)) opened,
    MAX(IFF(event_name='sheet_opened' AND TRY_PARSE_JSON(properties):sheet::STRING='missed_slot',1,0)) sheet,
    MAX(IFF(event_name='install_today_confirmed',1,0)) ct_conf,
    MAX(IFF(event_name='install_declined' AND TRY_PARSE_JSON(properties):capture_point::STRING='MISSED_SLOT',1,0)) ms_cancel
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-12-03'
    AND event_name IN ('missed_install_opened','sheet_opened','install_today_confirmed','install_declined')
  GROUP BY 1,2),
r AS (
  SELECT td.d, td.upd, COALESCE(ct.opened,0)=1 opened, COALESCE(ct.sheet,0)=1 sheet,
    (cf.ec IS NOT NULL OR COALESCE(ct.ct_conf,0)=1) said_today, COALESCE(ct.ms_cancel,0)=1 ms_cancel,
    (cf.ec IS NOT NULL OR COALESCE(td.t_end < td.cutoff AND td.end_actor='CSP', FALSE) OR COALESCE(td.t_start < td.cutoff, FALSE)) answered,
    COALESCE(td.t_inst::DATE = td.d, FALSE) inst_today,
    (CURRENT_TIMESTAMP()::TIMESTAMP_NTZ >= DATEADD(minute,-330,td.cutoff)) done
  FROM td LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d LEFT JOIN ct ON ct.ec = td.ec AND ct.d = td.d)
SELECT TO_CHAR(d,'YYYY-MM-DD') day,
  COUNT(*) eligible,
  COUNT_IF(upd) upd_eligible,
  COUNT_IF(upd AND opened) upd_opened,
  COUNT_IF(upd AND sheet) upd_sheet,
  COUNT_IF(upd AND said_today) upd_said_today,
  COUNT_IF(upd AND ms_cancel) upd_cancelled,
  COUNT_IF(upd AND answered) upd_answered,
  COUNT_IF(upd AND inst_today) upd_installed_same_day,
  COUNT_IF(NOT upd) old_eligible,
  COUNT_IF(NOT upd AND answered) old_answered,
  COUNT_IF(NOT upd AND inst_today) old_installed_same_day,
  IFF(BOOLAND_AGG(done), 'final', 'in progress') status
FROM r GROUP BY d ORDER BY 1
