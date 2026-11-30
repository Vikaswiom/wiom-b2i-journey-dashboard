-- Day's activity funnel, counted per BOOKING (connection): bookings with a task reaching each step for the first time
-- in the period. A booking sent to several CSPs has several tasks; it counts once per step per period.
-- One row per period for three grains (day, week starting Monday, month), since 1 Aug 2026.
-- The *_tasks columns keep the per-task counts (offered_tasks = Booking FPNs sent to CSPs).
-- offered_new = bookings whose very first FPN falls in the period.
WITH tl AS (SELECT execution_candidate_id ec, from_state f, to_state t, occurred_at::TIMESTAMP_NTZ ts FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-07-25'),
iec AS (SELECT execution_candidate_id ec, connection_id FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC)=1),
firsts AS (
  SELECT tl.ec, COALESCE(MAX(iec.connection_id)::STRING, tl.ec::STRING) conn,
    MIN(IFF(t='ASSIGNED' AND f IS NULL, ts, NULL)) t_offer,
    MIN(IFF(t='AWAITING_TECHNICIAN_ASSIGNMENT', ts, NULL)) t_ready,
    MIN(IFF(t='TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t='ARRIVED_AT_SITE', ts, NULL)) t_arr,
    MIN(IFF(t='RATING_PENDING', ts, NULL)) t_otp,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_act
  FROM tl LEFT JOIN iec ON iec.ec=tl.ec GROUP BY 1
),
born AS (SELECT conn, DATEADD(minute,330,MIN(t_offer))::DATE first_d FROM firsts GROUP BY 1),
ev AS (
  SELECT 'offered' step, DATEADD(minute,330,t_offer)::DATE d, conn FROM firsts WHERE t_offer IS NOT NULL UNION ALL
  SELECT 'accepted', DATEADD(minute,330,t_ready)::DATE, conn FROM firsts WHERE t_ready IS NOT NULL UNION ALL
  SELECT 'assigned', DATEADD(minute,330,t_asg)::DATE, conn FROM firsts WHERE t_asg IS NOT NULL UNION ALL
  SELECT 'arrived', DATEADD(minute,330,t_arr)::DATE, conn FROM firsts WHERE t_arr IS NOT NULL UNION ALL
  SELECT 'happy_code', DATEADD(minute,330,t_otp)::DATE, conn FROM firsts WHERE t_otp IS NOT NULL UNION ALL
  SELECT 'installed', DATEADD(minute,330,t_act)::DATE, conn FROM firsts WHERE t_act IS NOT NULL
),
e AS (
  SELECT ev.step, ev.d, ev.conn, IFF(ev.step='offered' AND ev.d = born.first_d, 1, 0) is_new
  FROM ev LEFT JOIN born ON born.conn=ev.conn
  WHERE ev.d BETWEEN '2026-08-01' AND DATEADD(day,-1, CONVERT_TIMEZONE('Asia/Kolkata', CURRENT_TIMESTAMP())::DATE)
),
g AS (
  SELECT 'day' grain, TO_CHAR(d,'YYYY-MM-DD') period, step, conn, is_new FROM e UNION ALL
  SELECT 'week', TO_CHAR(DATEADD(day, 1-DAYOFWEEKISO(d), d),'YYYY-MM-DD'), step, conn, is_new FROM e UNION ALL
  SELECT 'month', TO_CHAR(d,'YYYY-MM'), step, conn, is_new FROM e
)
SELECT grain, period,
  COUNT(DISTINCT IFF(step='offered', conn, NULL)) offered, COUNT(DISTINCT IFF(step='accepted', conn, NULL)) accepted,
  COUNT(DISTINCT IFF(step='assigned', conn, NULL)) assigned, COUNT(DISTINCT IFF(step='arrived', conn, NULL)) arrived,
  COUNT(DISTINCT IFF(step='happy_code', conn, NULL)) happy_code, COUNT(DISTINCT IFF(step='installed', conn, NULL)) installed,
  COUNT_IF(step='offered') offered_tasks, COUNT_IF(step='accepted') accepted_tasks, COUNT_IF(step='assigned') assigned_tasks,
  COUNT_IF(step='arrived') arrived_tasks, COUNT_IF(step='installed') installed_tasks,
  COUNT(DISTINCT IFF(is_new=1, conn, NULL)) offered_new
FROM g GROUP BY 1,2 ORDER BY 1,2
