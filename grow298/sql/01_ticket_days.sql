-- Missed-slot ticket-days (IST). One row per IST day d x days_pending (1..3).
-- Eligible on day d = install task, assigned to a technician on/before its slot day, slot day = d-1..d-3,
-- and at the start of day d still TECHNICIAN_ASSIGNED (not arrived/installing/installed/ended).
-- Answered within a day = by d+1 09:00 IST the CSP confirmed "install today" (attention log), reported a
-- cancel/failure, or started the install (arrived at site or later). Other CSP action = a TECHNICIAN_ASSIGNED
-- self-transition by the CSP (changed technician, customer asked other day, ...) - shown separately.
-- Release: 3 Dec 2026, 18:00 IST. 3 Dec is the release day (period release_day); after = from 4 Dec.
-- Slot day = current confirmed_slot_date (else slot_date); a later reschedule moves the task to its new slot day.
-- Only CSPs whose owner or manager is on app 1.2.25 or later (CleverTap "CT App Version"): from 3 Dec a CSP counts from the
-- day it was first seen on it; the days up to 2 Dec are the same CSPs before they updated. Same rule as 12_pre_post.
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
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES
  WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, actor_type a,
         DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-10-20'),
x AS (
  SELECT iec.ec, iec.sd, v.v_from,
    MIN(IFF(t='TECHNICIAN_ASSIGNED' AND f<>'TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')), ts, NULL)) t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) t_end,
    MAX_BY(rc, IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_rc,
    MAX_BY(a,  IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE iec.sd >= '2026-11-01' AND iec.sd < CURRENT_DATE()
  GROUP BY 1,2,3),
days AS (SELECT DATEADD(day, seq4(), '2026-11-04'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 60))),
td AS (
  SELECT days.d, x.*, DATEDIFF(day, x.sd, days.d) dp,
         DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) cutoff   -- d+1 09:00 IST
  FROM x JOIN days ON days.d BETWEEN DATEADD(day,1,x.sd) AND DATEADD(day,3,x.sd)
  WHERE days.d <= CURRENT_DATE() AND (days.d <= '2026-12-02' OR x.v_from <= days.d)
    AND x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd
    AND COALESCE(x.t_start, '2100-01-01') >= days.d::TIMESTAMP_NTZ
    AND COALESCE(x.t_end,   '2100-01-01') >= days.d::TIMESTAMP_NTZ),
conf AS (
  SELECT execution_candidate_id ec, DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-11-25' AND REASON_CODE = 'INSTALL_TODAY_CONFIRMED'),
oth AS (
  SELECT ec, ts FROM tl WHERE f='TECHNICIAN_ASSIGNED' AND t='TECHNICIAN_ASSIGNED' AND a='CSP'),
r AS (
  SELECT td.d, td.dp, td.ec, td.cutoff, td.t_start, td.t_inst, td.t_end, td.end_rc, td.end_actor,
    (SELECT MIN(c.ts) FROM conf c WHERE c.ec = td.ec AND c.ts::DATE = td.d) t_conf,
    (SELECT MIN(o.ts) FROM oth o WHERE o.ec = td.ec AND o.ts >= td.d::TIMESTAMP_NTZ AND o.ts < td.cutoff) t_oth
  FROM td)
SELECT TO_CHAR(d,'YYYY-MM-DD') day, dp days_pending,
  CASE WHEN d >= '2026-12-04' THEN 'after' WHEN d = '2026-12-03' THEN 'release_day' ELSE 'before' END period,
  COUNT(*) eligible,
  COUNT_IF(a_conf OR a_canc OR a_start) answered,
  COUNT_IF(a_conf) confirmed_today,
  COUNT_IF(NOT a_conf AND a_canc) csp_cancelled,
  COUNT_IF(NOT a_conf AND NOT a_canc AND a_start) install_started,
  COUNT_IF(NOT (a_conf OR a_canc OR a_start) AND t_oth IS NOT NULL) other_csp_action_only,
  COUNT_IF(a_conf AND t_inst::DATE = d) confirmed_and_installed_same_day,
  COUNT_IF(t_inst::DATE = d) installed_same_day,
  COUNT_IF(t_end::DATE <= DATEADD(day,1,d) AND end_rc = 'CSP_NO_SHOW') removed_by_system,
  IFF(CURRENT_TIMESTAMP()::TIMESTAMP_NTZ >= DATEADD(minute,-330,MAX(cutoff)), 'final', 'in progress') status
FROM (SELECT r.*, (t_conf IS NOT NULL) a_conf,
        COALESCE(t_end < cutoff AND end_actor = 'CSP', FALSE) a_canc,
        COALESCE(t_start < cutoff, FALSE) a_start FROM r)
GROUP BY 1,2,3 ORDER BY 1,2
