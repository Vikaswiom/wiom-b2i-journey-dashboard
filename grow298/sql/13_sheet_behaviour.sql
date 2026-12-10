-- How CSPs behave with the missed-slot sheet (CSPs whose owner or manager is on app 1.2.25+). Long format: one row per
-- block x grp, with the counts that block needs (other columns are NULL). Same base as 12_pre_post.sql: a late install =
-- one ticket on one missed day d (T+1..T+3 after slot day T), finished days only, before = d 19 Nov - 2 Dec, after = d from 4 Dec
-- on days the CSP was already on the new app. Times IST. Aggregates only, no CSP or ticket ids.
--   response      grp sheet_shown / sheet_not_shown / before: first thing the CSP did by 9 AM next day (said "install today" >
--                 dropped the ticket > started the install > no answer). closed_sheet = no answer, but the sheet was closed.
--   response_day  the same, sheet shown only, per day d.
--   nosheet       late installs since the release where the sheet did not show, by the first reason that applies: no owner or
--                 manager opened the late install that day (not_opened; technicians are left out of this page, the sheet is not
--                 for them); the owner or manager who opened it was on an app older than 1.2.25 (old_app); the backend wrote
--                 no missed-slot line that morning (no_line); it was opened on the new app only before that 9 AM line
--                 (before_9am); the install had already started or ended when it was opened (already_moved); none of these
--                 (unexplained). An open = install_candidate_opened or missed_install_opened; role from the CleverTap profile.
--   exposure_csp  CSPs by how many late installs showed them the sheet (grp 1 / 2-3 / 4-6 / 7+); n = CSPs.
--   exposure_ticket  tickets by how many days the sheet showed on them (grp 1 / 2 / 3); n = tickets.
--   practice      CSPs that saw the sheet on 2+ different days: their first sheet day vs their later days.
--   promise       every "install today" answer, by what then happened to the ticket; n = answers.
--   final         late tickets by how they ended. Only tickets that were late on their first late day (T+1) inside the window,
--                 so both groups see all three late days: before = slot day 18 - 29 Nov, after = slot day from 3 Dec whose
--                 removal time (slot day + 4) has passed; split by what the CSP did. (Counting tickets that enter only on
--                 day +2 or +3 would over-count the ones that end removed.)
--   ontime, ontime_day  install tasks with a technician assigned on or before the slot day and still alive that morning:
--                 installed on or before the slot day (on_time), still not started the next morning (late), ended that day
--                 (ended_day), started but not finished (started). before = slot days 19 Nov - 2 Dec, after = from 5 Dec.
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
    SUM(IFF(event_name='sheet_opened' AND TRY_PARSE_JSON(properties):sheet::STRING='missed_slot',1,0)) sheet_n,
    SUM(IFF(event_name='sheet_dismissed' AND TRY_PARSE_JSON(properties):sheet::STRING='missed_slot',1,0)) dismiss_n,
    MAX(IFF(event_name='install_today_confirmed',1,0)) ct_conf
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-12-03'
    AND event_name IN ('sheet_opened','sheet_dismissed','install_today_confirmed')
  GROUP BY 1,2),
line AS (
  SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d, MIN(CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ) line_at
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code ILIKE 'INSTALL_SLOT_MISSED%' GROUP BY 1,2),
opn AS (
  SELECT TRY_PARSE_JSON(e.properties):execution_id::STRING ec, TRY_TO_TIMESTAMP(e.timestamp) ts,
    UPPER(COALESCE(pr.role,'?')) <> 'TECHNICIAN' om,
    COALESCE(TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',1))*1000000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',2))*1000
      + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(e.properties):"CT App Version"::STRING,'.',3)), 0) >= 1002025 newapp
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e LEFT JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA pr ON pr.clevertap_id = e.clevertap_id
  WHERE TRY_TO_TIMESTAMP(e.timestamp) >= '2026-12-03' AND e.event_name IN ('install_candidate_opened','missed_install_opened')
    AND UPPER(COALESCE(pr.role,'?')) <> 'TECHNICIAN'),   -- owner and manager only
op AS (
  SELECT a.ec, a.ts::DATE d, MAX(IFF(a.om,1,0)) om, MAX(IFF(a.om AND a.newapp,1,0)) om_new,
    MIN(IFF(a.om AND a.newapp AND a.ts >= ln.line_at, a.ts, NULL)) first_new_after
  FROM opn a LEFT JOIN line ln ON ln.ec = a.ec AND ln.d = a.ts::DATE GROUP BY 1,2),
ns AS (
  SELECT td.csp_id, CASE WHEN op.ec IS NULL THEN 'not_opened' WHEN op.om = 0 THEN 'technician_only' WHEN op.om_new = 0 THEN 'old_app'
      WHEN ln.line_at IS NULL THEN 'no_line' WHEN op.first_new_after IS NULL THEN 'before_9am'
      WHEN LEAST(COALESCE(td.t_start,'2100-01-01'::TIMESTAMP_NTZ), COALESCE(td.t_end,'2100-01-01'::TIMESTAMP_NTZ)) <= op.first_new_after THEN 'already_moved'
      ELSE 'unexplained' END why
  FROM td LEFT JOIN ct ON ct.ec = td.ec AND ct.d = td.d LEFT JOIN line ln ON ln.ec = td.ec AND ln.d = td.d LEFT JOIN op ON op.ec = td.ec AND op.d = td.d
  WHERE td.period = 'after' AND COALESCE(ct.sheet_n,0) = 0),
r AS (
  SELECT td.period, td.d, td.csp_id, td.ec, td.sd, td.t_inst, td.t_end, td.end_actor,
    COALESCE(ct.sheet_n,0) sheet_n, COALESCE(ct.sheet_n,0) > 0 sheet, COALESCE(ct.dismiss_n,0) > 0 dismissed,
    COALESCE(td.t_inst::DATE = td.d, FALSE) inst_today,
    CASE WHEN cf.ec IS NOT NULL OR COALESCE(ct.ct_conf,0)=1 THEN 'said_today'
         WHEN COALESCE(td.t_end < td.cutoff AND td.end_actor='CSP', FALSE) THEN 'dropped'
         WHEN COALESCE(td.t_start < td.cutoff, FALSE) THEN 'started' ELSE 'no_answer' END resp
  FROM td LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d LEFT JOIN ct ON ct.ec = td.ec AND ct.d = td.d),
s0 AS (SELECT r.*, DENSE_RANK() OVER (PARTITION BY csp_id ORDER BY d) nth FROM r WHERE period = 'after' AND sheet),
s AS (SELECT s0.*, MAX(nth) OVER (PARTITION BY csp_id) ndays FROM s0),
tk AS (
  SELECT ec, MAX(IFF(period='after',1,0)) has_after, MAX(IFF(period='after' AND resp='said_today',1,0)) said,
    MAX(IFF(period='after' AND sheet,1,0)) saw, COUNT_IF(period='after' AND sheet) sheet_days, MAX(IFF(d = DATEADD(day,1,sd),1,0)) late_d1,
    ANY_VALUE(sd) sd, ANY_VALUE(t_inst) t_inst, ANY_VALUE(t_end) t_end, ANY_VALUE(end_actor) end_actor
  FROM r GROUP BY 1),
fin AS (
  SELECT CASE WHEN has_after=0 THEN 'before' WHEN said=1 THEN 'said_today' WHEN saw=1 THEN 'saw_sheet' ELSE 'no_sheet' END grp, has_after,
    CASE WHEN t_inst IS NOT NULL THEN 'installed' WHEN t_end IS NULL THEN 'open' WHEN end_actor='CSP' THEN 'dropped'
         WHEN end_actor='CUSTOMER' THEN 'customer' ELSE 'removed' END o
  FROM tk CROSS JOIN now_ist
  WHERE late_d1 = 1 AND ((has_after=0 AND sd BETWEEN '2026-11-18' AND '2026-11-29')
      OR (has_after=1 AND sd >= '2026-12-03' AND DATEADD(day,4,sd) <= now_ist.n::DATE))),
due AS (
  SELECT x.csp_id, x.sd,
    CASE WHEN x.t_inst::DATE <= x.sd THEN 'on_time'
         WHEN COALESCE(x.t_start,'2100-01-01') >= DATEADD(day,1,x.sd) AND COALESCE(x.t_end,'2100-01-01') >= DATEADD(day,1,x.sd) THEN 'late'
         WHEN x.t_end::DATE = x.sd THEN 'ended_day' ELSE 'started' END o
  FROM x CROSS JOIN now_ist
  WHERE x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd AND COALESCE(x.t_end,'2100-01-01') >= x.sd::TIMESTAMP_NTZ
    AND x.sd >= '2026-11-19' AND x.sd < now_ist.n::DATE AND (x.sd <= '2026-12-04' OR x.v_from <= x.sd)),
out AS (
  SELECT 'response' block, CASE WHEN period='before' THEN 'before' WHEN sheet THEN 'sheet_shown' ELSE 'sheet_not_shown' END grp,
    COUNT(*) n, COUNT(DISTINCT csp_id) csps, COUNT_IF(resp='said_today') said, COUNT_IF(resp='dropped') dropped, COUNT_IF(resp='started') started,
    COUNT_IF(resp='no_answer') no_answer, COUNT_IF(resp='no_answer' AND dismissed) closed_sheet, COUNT_IF(inst_today) inst_today,
    COUNT_IF(resp='said_today' AND inst_today) kept, SUM(sheet_n) views,
    NULL::NUMBER installed, NULL::NUMBER removed, NULL::NUMBER customer, NULL::NUMBER still_open, NULL::NUMBER on_time, NULL::NUMBER late, NULL::NUMBER ended_day
  FROM r GROUP BY 1,2
  UNION ALL
  SELECT 'response_day', TO_CHAR(d,'YYYY-MM-DD'), COUNT(*), COUNT(DISTINCT csp_id), COUNT_IF(resp='said_today'), COUNT_IF(resp='dropped'), COUNT_IF(resp='started'),
    COUNT_IF(resp='no_answer'), COUNT_IF(resp='no_answer' AND dismissed), COUNT_IF(inst_today), COUNT_IF(resp='said_today' AND inst_today), SUM(sheet_n),
    NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM s GROUP BY 1,2
  UNION ALL
  SELECT 'nosheet', why, COUNT(*), COUNT(DISTINCT csp_id), NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM ns GROUP BY 1,2
  UNION ALL
  SELECT 'exposure_csp', CASE WHEN k=1 THEN '1' WHEN k<=3 THEN '2-3' WHEN k<=6 THEN '4-6' ELSE '7+' END, COUNT(*), COUNT(*), NULL, NULL, NULL, NULL, NULL, NULL, NULL, SUM(k),
    NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM (SELECT csp_id, COUNT(*) k FROM s GROUP BY 1) GROUP BY 1,2
  UNION ALL
  SELECT 'exposure_ticket', sheet_days::STRING, COUNT(*), NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM tk WHERE sheet_days > 0 GROUP BY 1,2
  UNION ALL
  SELECT 'practice', IFF(nth=1,'first_day','later_days'), COUNT(*), COUNT(DISTINCT csp_id), COUNT_IF(resp='said_today'), COUNT_IF(resp='dropped'), COUNT_IF(resp='started'),
    COUNT_IF(resp='no_answer'), COUNT_IF(resp='no_answer' AND dismissed), COUNT_IF(inst_today), COUNT_IF(resp='said_today' AND inst_today), SUM(sheet_n),
    NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM s WHERE ndays >= 2 GROUP BY 1,2
  UNION ALL
  SELECT 'promise', CASE WHEN t_inst::DATE = d THEN 'installed_that_day' WHEN t_inst::DATE = DATEADD(day,1,d) THEN 'installed_next_day'
      WHEN t_inst IS NOT NULL THEN 'installed_later' WHEN t_end IS NULL THEN 'open' WHEN end_actor='CSP' THEN 'dropped' ELSE 'removed' END,
    COUNT(*), COUNT(DISTINCT csp_id), NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
  FROM r WHERE period='after' AND resp='said_today' GROUP BY 1,2
  UNION ALL
  SELECT 'final', grp, COUNT(*), NULL, NULL, COUNT_IF(o='dropped'), NULL, NULL, NULL, NULL, NULL, NULL,
    COUNT_IF(o='installed'), COUNT_IF(o='removed'), COUNT_IF(o='customer'), COUNT_IF(o='open'), NULL, NULL, NULL
  FROM fin GROUP BY 1,2
  UNION ALL
  SELECT 'final', 'after_all', COUNT(*), NULL, NULL, COUNT_IF(o='dropped'), NULL, NULL, NULL, NULL, NULL, NULL,
    COUNT_IF(o='installed'), COUNT_IF(o='removed'), COUNT_IF(o='customer'), COUNT_IF(o='open'), NULL, NULL, NULL
  FROM fin WHERE has_after=1 GROUP BY 1,2
  UNION ALL
  SELECT 'ontime', IFF(sd <= '2026-12-02','before','after'), COUNT(*), COUNT(DISTINCT csp_id), NULL, NULL, COUNT_IF(o='started'), NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, COUNT_IF(o='on_time'), COUNT_IF(o='late'), COUNT_IF(o='ended_day')
  FROM due WHERE sd NOT IN ('2026-12-03','2026-12-04') GROUP BY 1,2
  UNION ALL
  SELECT 'ontime_day', TO_CHAR(sd,'YYYY-MM-DD'), COUNT(*), COUNT(DISTINCT csp_id), NULL, NULL, COUNT_IF(o='started'), NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, NULL, NULL, COUNT_IF(o='on_time'), COUNT_IF(o='late'), COUNT_IF(o='ended_day')
  FROM due GROUP BY 1,2)
SELECT * FROM out ORDER BY 1,2
