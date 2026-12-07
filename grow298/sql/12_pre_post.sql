-- Before vs after for CSPs on app 1.2.25 or newer (the CSP's owner or manager seen on 1.2.25+ in CleverTap "CT App Version").
-- Two blocks, two rows each (period = before / after):
--  block 'ticket_days' = missed slot days (task with a technician assigned on/before its slot day, still TECHNICIAN_ASSIGNED
--    at the start of IST day d = slot day +1..+3). Before = d 19 Nov - 2 Dec at CSPs that are on 1.2.25+ today (the same CSPs,
--    before they updated). After = d from 4 Dec at CSPs already on 1.2.25+ that day. Finished days only (next 9 AM passed).
--  block 'tasks' = every task that got a technician, by its slot day. Before = slot days 19 Nov - 1 Dec at CSPs on 1.2.25+ today.
--    After = slot days from 3 Dec at CSPs on 1.2.25+ by slot day +3. Only slot days that are final: the system removes a task
--    at the end of slot day +3, so a slot day is final from 6 AM on slot day +4.
-- Times IST. Slot day = current confirmed_slot_date (else slot_date).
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
    MAX_BY(a,  IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor,
    MAX_BY(rc, IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_rc
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE iec.sd >= '2026-11-16'
  GROUP BY 1,2,3,4),
-- block 1: missed slot days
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
  FROM td LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d LEFT JOIN ct ON ct.ec = td.ec AND ct.d = td.d),
-- block 2: tasks with a technician, by slot day
tk AS (
  SELECT x.*, IFF(x.sd <= '2026-12-01', 'before', 'after') period,
    CASE WHEN t_inst IS NOT NULL THEN 'installed' WHEN end_rc='CSP_NO_SHOW' THEN 'removed' WHEN end_actor='CSP' THEN 'csp'
         WHEN t_end IS NOT NULL THEN 'customer_or_ops' ELSE 'open' END fin
  FROM x CROSS JOIN now_ist
  WHERE x.t_asg IS NOT NULL AND x.sd >= '2026-11-19' AND x.sd <> '2026-12-02'
    AND (x.sd <= '2026-12-01' OR x.v_from <= DATEADD(day,3,x.sd))
    AND DATEADD(hour, 6, DATEADD(day,4,x.sd)::TIMESTAMP_NTZ) <= now_ist.n)
SELECT 'ticket_days' block, period, COUNT(*) n, COUNT(DISTINCT csp_id) csps, COUNT(DISTINCT d) days,
  TO_CHAR(MIN(d),'YYYY-MM-DD') first_day, TO_CHAR(MAX(d),'YYYY-MM-DD') last_day,
  COUNT_IF(opened) opened, COUNT_IF(called) called, COUNT_IF(sheet) sheet, COUNT_IF(answered) answered, COUNT_IF(said_today) said_today,
  COUNT_IF(said_today AND inst_today) said_today_kept, COUNT_IF(csp_closed) csp_closed, COUNT_IF(inst_today) installed_same_day,
  NULL installed, NULL cust_ops, NULL removed, NULL still_open
FROM r GROUP BY 1,2
UNION ALL
SELECT 'tasks', period, COUNT(*), COUNT(DISTINCT csp_id), COUNT(DISTINCT sd), TO_CHAR(MIN(sd),'YYYY-MM-DD'), TO_CHAR(MAX(sd),'YYYY-MM-DD'),
  NULL, NULL, NULL, NULL, NULL, NULL, COUNT_IF(fin='csp'), NULL,
  COUNT_IF(fin='installed'), COUNT_IF(fin='customer_or_ops'), COUNT_IF(fin='removed'), COUNT_IF(fin='open')
FROM tk GROUP BY 1,2
ORDER BY 1,2 DESC
