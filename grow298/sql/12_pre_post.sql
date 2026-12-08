-- Before vs after for CSPs on app 1.2.25 or newer (the CSP's owner or manager seen on 1.2.25+ in CleverTap "CT App Version").
-- Two rows (period = before / after), counted per ticket per missed day, not per CSP:
--   a missed slot day = an install task with a technician assigned on/before its slot day T, still TECHNICIAN_ASSIGNED at the
--   start of IST day d = T+1, T+2 or T+3. A ticket that stays open all three days is counted three times.
--   Answered by next 9 AM = between the start of day d and 09:00 on day d+1 the CSP said "install today", closed the task, or
--   started the install. So for the first missed day (T+1) the cut-off is 09:00 on T+2.
-- Before = d 19 Nov - 2 Dec at CSPs that are on 1.2.25+ today (the same CSPs, before they updated).
-- After = d from 4 Dec at CSPs already on 1.2.25+ that day. Finished days only (the next 9 AM has passed). Times IST.
WITH ver AS (
  SELECT p.cspid::STRING csp_id, MIN(TO_DATE(TRY_TO_TIMESTAMP(e.timestamp))) v_from
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA p ON p.clevertap_id = e.clevertap_id
  WHERE TRY_TO_TIMESTAMP(e.timestamp) >= '2026-12-03' AND NULLIF(TRIM(p.cspid::STRING),'') IS NOT NULL AND UPPER(COALESCE(p.role,'')) <> 'TECHNICIAN'
    AND TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',1))*1000000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',2))*1000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',3)) >= 1002025
  GROUP BY 1),
now_ist AS (SELECT CONVERT_TIMEZONE('Asia/Kolkata', CURRENT_TIMESTAMP())::TIMESTAMP_NTZ n),
iec AS (
  SELECT execution_candidate_id ec, csp_id::STRING csp_id, COALESCE(confirmed_slot_date, slot_date)::DATE sd
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, actor_type a,
         CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-10-20'),
x AS (
  SELECT iec.ec, iec.csp_id, iec.sd, v.v_from,
    MIN(IFF(t='TECHNICIAN_ASSIGNED' AND f<>'TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')), ts, NULL)) t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) t_end,
    MAX_BY(a,  IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE iec.sd >= '2026-11-16'
  GROUP BY 1,2,3,4),
days AS (SELECT DATEADD(day, seq4(), '2026-11-19'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 400))),
td AS (
  SELECT days.d, x.*, IFF(days.d <= '2026-12-02', 'before', 'after') period, DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) cutoff
  FROM x JOIN days ON days.d BETWEEN DATEADD(day,1,x.sd) AND DATEADD(day,3,x.sd) CROSS JOIN now_ist
  WHERE days.d <> '2026-12-03' AND (days.d <= '2026-12-02' OR x.v_from <= days.d)
    AND DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) <= now_ist.n
    AND x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd
    AND COALESCE(x.t_start, '2100-01-01') >= days.d::TIMESTAMP_NTZ
    AND COALESCE(x.t_end,   '2100-01-01') >= days.d::TIMESTAMP_NTZ),
conf AS (
  SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1,2),
ct AS (
  SELECT TRY_PARSE_JSON(properties):execution_id::STRING ec, TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d,
    MAX(IFF(event_name IN ('install_candidate_opened','missed_install_opened'),1,0)) opened,
    MAX(IFF(event_name='sheet_opened' AND TRY_PARSE_JSON(properties):sheet::STRING='missed_slot',1,0)) sheet,
    MAX(IFF(event_name='install_today_confirmed',1,0)) ct_conf,
    MAX(IFF(event_name='call_initiated' AND TRY_PARSE_JSON(properties):target::STRING='customer',1,0)) called
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-11-19'
    AND event_name IN ('install_candidate_opened','missed_install_opened','sheet_opened','install_today_confirmed','call_initiated')
  GROUP BY 1,2),
r AS (
  SELECT td.period, td.d, td.csp_id, COALESCE(ct.opened,0)=1 opened, COALESCE(ct.called,0)=1 called, COALESCE(ct.sheet,0)=1 sheet,
    (cf.ec IS NOT NULL OR COALESCE(ct.ct_conf,0)=1) said_today,
    COALESCE(td.t_end < td.cutoff AND td.end_actor='CSP', FALSE) csp_closed,
    (cf.ec IS NOT NULL OR COALESCE(td.t_end < td.cutoff AND td.end_actor='CSP', FALSE) OR COALESCE(td.t_start < td.cutoff, FALSE)) answered,
    COALESCE(td.t_inst::DATE = td.d, FALSE) inst_today
  FROM td LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d LEFT JOIN ct ON ct.ec = td.ec AND ct.d = td.d)
SELECT 'ticket_days' block, period, COUNT(*) n, COUNT(DISTINCT csp_id) csps, COUNT(DISTINCT d) days,
  TO_CHAR(MIN(d),'YYYY-MM-DD') first_day, TO_CHAR(MAX(d),'YYYY-MM-DD') last_day,
  COUNT_IF(opened) opened, COUNT_IF(called) called, COUNT_IF(sheet) sheet, COUNT_IF(answered) answered, COUNT_IF(said_today) said_today,
  COUNT_IF(said_today AND inst_today) said_today_kept, COUNT_IF(csp_closed) csp_closed, COUNT_IF(inst_today) installed_same_day
FROM r GROUP BY 1,2
ORDER BY 2 DESC
