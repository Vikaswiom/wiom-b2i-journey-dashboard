-- Installs by the month the task was created and the month the install happened (IST).
-- Used for the "installs that happened in the month" line on the October and November tabs.
WITH tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, occurred_at ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG WHERE NOT _FIVETRAN_DELETED
),
x AS (
  SELECT ec,
    TO_DATE(DATEADD(minute,330,MIN(IFF(t='ASSIGNED' AND f IS NULL,ts,NULL))::TIMESTAMP_NTZ)) created_d,
    TO_DATE(DATEADD(minute,330,MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'),ts,NULL))::TIMESTAMP_NTZ)) inst_d
  FROM tl GROUP BY 1
)
SELECT COALESCE(TO_CHAR(created_d,'YYYY-MM'),'unknown') created_month, TO_CHAR(inst_d,'YYYY-MM') install_month, COUNT(*) n
FROM x WHERE inst_d BETWEEN '2026-10-01' AND '2026-11-30'
GROUP BY 1,2 ORDER BY 2,1
