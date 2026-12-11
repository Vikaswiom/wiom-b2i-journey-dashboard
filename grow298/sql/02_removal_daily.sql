-- Share of install tasks removed by the system after technician assignment, by IST day the task was created.
-- Same definition as the B2I problem doc: task got a technician; removed = ended CANCELLED_BY_UPSTREAM / CSP_NO_SHOW
-- straight from TECHNICIAN_ASSIGNED with no install. Acquisition spend lost = removed tasks x Rs 1,100.
-- A day is "maturing" for 8 days (slot is usually 0-3 days after creation, then the 3-day grace and sync lag).
-- Only CSPs whose owner or manager is on app 1.2.25 or later: a task created from 3 Dec counts when its CSP was on the new
-- app by the day after the task's slot day (the first day it can run late; the created day when there is no slot day);
-- tasks created up to 2 Dec are the same CSPs before they updated.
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
  SELECT execution_candidate_id ec, csp_id::STRING csp_id, COALESCE(confirmed_slot_date, slot_date)::DATE sd
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-08-31'),
s AS (
  SELECT ec,
    MIN(IFF(f IS NULL AND t='ASSIGNED', ts, NULL))::DATE created_day,
    MAX(IFF(t='TECHNICIAN_ASSIGNED',1,0)) got_tech,
    MAX(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'),1,0)) installed,
    MAX(IFF(t='CANCELLED_BY_UPSTREAM' AND rc='CSP_NO_SHOW' AND f='TECHNICIAN_ASSIGNED',1,0)) removed
  FROM tl GROUP BY 1),
c AS (
  SELECT s.* FROM s JOIN iec ON iec.ec = s.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE s.created_day <= '2026-12-02' OR v.v_from <= COALESCE(DATEADD(day, 1, iec.sd), s.created_day))
SELECT TO_CHAR(created_day,'YYYY-MM-DD') day,
  CASE WHEN created_day >= '2026-12-04' THEN 'after' WHEN created_day = '2026-12-03' THEN 'release_day' ELSE 'before' END period,
  COUNT_IF(got_tech=1) tech_assigned_tasks,
  COUNT_IF(got_tech=1 AND removed=1 AND installed=0) removed_by_system,
  COUNT_IF(got_tech=1 AND removed=1 AND installed=0) * 1100 spend_lost_rs,
  IFF(DATEADD(day,8,created_day) <= CURRENT_DATE(), 'final', 'maturing') status
FROM c WHERE created_day >= '2026-09-01' AND created_day < CURRENT_DATE()
GROUP BY created_day ORDER BY 1
