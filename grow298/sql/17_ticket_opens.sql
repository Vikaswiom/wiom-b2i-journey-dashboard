-- Is visibility the problem? Does the CSP open a missed-slot ticket at all. Here a ticket is counted ONCE (not once per late day).
-- Ticket = install task with a technician assigned on/before its slot day, still not started and not ended when the slot day
-- passed (00:00 IST of slot day + 1), whose three late days are over (slot day + 4, 09:00 IST has passed).
-- CSPs whose owner or manager is on app 1.2.25 or later: after = slot days from 3 Dec, CSP on it by slot day + 1;
-- before = slot days 18 - 29 Nov of the CSPs that updated later (late days 19 Nov - 2 Dec). Same rule as 12_pre_post.
-- Opened = install_candidate_opened / missed_install_opened by the owner or a manager (never a technician) while the ticket
-- was still waiting. open1/2/3 = opened by the end of late day 1/2/3 (running total).
-- acted = by 09:00 after the last late day the CSP said "install today", cancelled / declined / reported failed, or started.
-- Every ticket is in exactly one of acted, opened_no_action, never_opened.
-- block ticket: one row per period x slot day. block csp: one row per period (slot_day NULL); used_app = of the CSPs that
-- opened none, those whose owner or manager used the app (App Launched / home_feed_rendered) while a ticket was waiting.
WITH ver AS (
  SELECT p.cspid::STRING csp_id, MIN(TO_DATE(TRY_TO_TIMESTAMP(e.timestamp))) v_from
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA p ON p.clevertap_id = e.clevertap_id
  WHERE e.timestamp >= '2026-12-03' AND NULLIF(TRIM(p.cspid::STRING),'') IS NOT NULL AND UPPER(COALESCE(p.role,'')) <> 'TECHNICIAN'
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
  SELECT execution_candidate_id ec, from_state f, to_state t, actor_type a, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-10-20'),
x AS (
  SELECT iec.ec, iec.csp_id, iec.sd, IFF(iec.sd >= '2026-12-03', 'after', 'before') period,
    MIN(IFF(t='TECHNICIAN_ASSIGNED' AND f<>'TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    COALESCE(MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')), ts, NULL)), '2100-01-01') t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    COALESCE(MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)), '2100-01-01') t_end,
    MAX_BY(a, IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN ver v ON v.csp_id = iec.csp_id CROSS JOIN now_ist
  WHERE (iec.sd BETWEEN '2026-11-18' AND '2026-11-29' OR (iec.sd >= '2026-12-03' AND v.v_from <= DATEADD(day,1,iec.sd)))
    AND DATEADD(hour, 105, iec.sd::TIMESTAMP_NTZ) <= now_ist.n   -- slot day + 4, 09:00
  GROUP BY 1,2,3,4),
b AS (
  SELECT x.*, LEAST(t_start, t_end) t_move, DATEADD(hour, 105, sd::TIMESTAMP_NTZ) cutoff FROM x
  WHERE t_asg IS NOT NULL AND t_asg::DATE <= sd AND LEAST(t_start, t_end) >= DATEADD(day,1,sd)::TIMESTAMP_NTZ),
conf AS (
  SELECT execution_candidate_id ec, MIN(CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1),
ev AS (
  SELECT e.event_name en, TRY_PARSE_JSON(e.properties):execution_id::STRING ec, pr.cspid::STRING csp, TRY_TO_TIMESTAMP(e.timestamp)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA pr ON pr.clevertap_id = e.clevertap_id
  WHERE e.timestamp >= '2026-11-19' AND UPPER(COALESCE(pr.role,'')) <> 'TECHNICIAN'
    AND e.event_name IN ('install_candidate_opened','missed_install_opened','App Launched','home_feed_rendered')),
op AS (
  SELECT b.ec, MIN(DATEDIFF(day, b.sd, ev.ts)) first_day
  FROM b JOIN ev ON ev.ec = b.ec
  WHERE ev.en IN ('install_candidate_opened','missed_install_opened')
    AND ev.ts >= DATEADD(day,1,b.sd)::TIMESTAMP_NTZ AND ev.ts < DATEADD(day,4,b.sd)::TIMESTAMP_NTZ
    AND ev.ts <= DATEADD(minute,2,b.t_move)   -- 2 minutes for the delay between the app event and the backend
  GROUP BY 1),
app AS (SELECT csp, ts::DATE d FROM ev WHERE en IN ('App Launched','home_feed_rendered') GROUP BY 1,2),
used AS (
  SELECT DISTINCT b.ec FROM b JOIN app ON app.csp = b.csp_id AND app.d BETWEEN DATEADD(day,1,b.sd) AND DATEADD(day,3,b.sd) AND app.d <= b.t_move::DATE),
r AS (
  SELECT b.ec, b.csp_id, b.period, b.sd, op.first_day, (op.ec IS NOT NULL) opened, (used.ec IS NOT NULL) used_app,
    (COALESCE(conf.ts < b.cutoff, FALSE) OR b.t_start < b.cutoff OR COALESCE(b.t_end < b.cutoff AND b.end_actor = 'CSP', FALSE)) acted,
    (b.t_inst IS NULL AND b.t_end < '2100-01-01' AND COALESCE(b.end_actor,'') NOT IN ('CSP','CUSTOMER')) removed
  FROM b LEFT JOIN op ON op.ec = b.ec LEFT JOIN conf ON conf.ec = b.ec LEFT JOIN used ON used.ec = b.ec),
c AS (
  SELECT period, csp_id, COUNT(*) n, COUNT_IF(opened) o, MAX(IFF(used_app,1,0)) used FROM r GROUP BY 1,2)
SELECT 'ticket' block, period, TO_CHAR(sd,'YYYY-MM-DD') slot_day, COUNT(*) n, COUNT_IF(first_day <= 1) open1, COUNT_IF(first_day <= 2) open2, COUNT_IF(opened) open3,
  COUNT_IF(acted) acted, COUNT_IF(NOT acted AND opened) opened_no_action, COUNT_IF(NOT acted AND NOT opened) never_opened,
  COUNT_IF(removed) removed, COUNT_IF(removed AND opened) removed_opened,
  NULL::NUMBER opened_all, NULL::NUMBER opened_some, NULL::NUMBER opened_none, NULL::NUMBER none_used_app
FROM r GROUP BY 1,2,3
UNION ALL
SELECT 'csp', period, NULL, COUNT(*), NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  COUNT_IF(o = n), COUNT_IF(o > 0 AND o < n), COUNT_IF(o = 0), COUNT_IF(o = 0 AND used = 1)
FROM c GROUP BY 1,2
ORDER BY 1,2,3
