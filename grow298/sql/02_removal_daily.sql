-- Share of install tasks removed by the system after technician assignment, by IST day the task was created.
-- Same definition as the B2I problem doc: task got a technician; removed = ended CANCELLED_BY_UPSTREAM / CSP_NO_SHOW
-- straight from TECHNICIAN_ASSIGNED with no install. Acquisition spend lost = removed tasks x Rs 1,100.
-- A day is "maturing" for 8 days (slot is usually 0-3 days after creation, then the 3-day grace and sync lag).
WITH tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-08-31'),
s AS (
  SELECT ec,
    MIN(IFF(f IS NULL AND t='ASSIGNED', ts, NULL))::DATE created_day,
    MAX(IFF(t='TECHNICIAN_ASSIGNED',1,0)) got_tech,
    MAX(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'),1,0)) installed,
    MAX(IFF(t='CANCELLED_BY_UPSTREAM' AND rc='CSP_NO_SHOW' AND f='TECHNICIAN_ASSIGNED',1,0)) removed
  FROM tl GROUP BY 1)
SELECT TO_CHAR(created_day,'YYYY-MM-DD') day,
  CASE WHEN created_day >= '2026-12-04' THEN 'after' WHEN created_day = '2026-12-03' THEN 'release_day' ELSE 'before' END period,
  COUNT_IF(got_tech=1) tech_assigned_tasks,
  COUNT_IF(got_tech=1 AND removed=1 AND installed=0) removed_by_system,
  COUNT_IF(got_tech=1 AND removed=1 AND installed=0) * 1100 spend_lost_rs,
  IFF(DATEADD(day,8,created_day) <= CURRENT_DATE(), 'final', 'maturing') status
FROM s WHERE created_day >= '2026-09-01' AND created_day < CURRENT_DATE()
GROUP BY created_day ORDER BY 1
