-- Booking-level: what happened to bookings by whether any CSP accepted.
-- A = bookings whose first FPN was 1-25 Nov (matured). B = bookings sent an FPN on 29 Nov (yesterday's funnel), as they stand now.
WITH tl AS (SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, occurred_at::TIMESTAMP_NTZ ts FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-10-25'),
iec AS (SELECT execution_candidate_id ec, connection_id, csp_id FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC)=1),
task AS (
  SELECT tl.ec, MAX(iec.connection_id)::STRING conn, MAX(iec.csp_id) csp,
    MIN(IFF(t='ASSIGNED' AND f IS NULL, ts, NULL)) t_offer,
    MIN(IFF(t='AWAITING_TECHNICIAN_ASSIGNMENT', ts, NULL)) t_acc,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    MAX_BY(t, ts) cur, MAX_BY(rc, ts) cur_rc, MAX_BY(f, ts) cur_from
  FROM tl JOIN iec ON iec.ec=tl.ec GROUP BY 1
),
t2 AS (SELECT *, DATEADD(minute,330,t_offer)::DATE d_offer, DATEADD(minute,330,t_acc)::DATE d_acc,
  CASE WHEN t_acc IS NOT NULL THEN 'accepted'
       WHEN cur='DECLINED' THEN 'declined'
       WHEN cur='CANCELLED_BY_UPSTREAM' AND cur_rc='TIMEOUT_P41' THEN 'no_response'
       WHEN cur='CANCELLED_BY_CUSTOMER' THEN 'customer_cancelled'
       WHEN cur IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE') THEN 'waiting'
       ELSE 'other' END res
  FROM task WHERE t_offer IS NOT NULL AND conn IS NOT NULL),
bk AS (
  SELECT conn, MIN(d_offer) first_d, COUNT(*) n_tasks, COUNT(DISTINCT csp) n_csps,
    COUNT_IF(res='accepted') n_acc, COUNT_IF(res='declined') n_dec, COUNT_IF(res='no_response') n_nr, COUNT_IF(res='customer_cancelled') n_cc, COUNT_IF(res='waiting') n_wait, COUNT_IF(res='other') n_oth,
    MAX(IFF(t_inst IS NOT NULL,1,0)) inst, MAX_BY(res, t_offer) last_res,
    MAX(IFF(d_offer='2026-11-29',1,0)) on29, MAX(IFF(d_offer='2026-11-29' AND d_acc='2026-11-29',1,0)) acc_on29, MAX(IFF(d_offer='2026-11-29' AND t_acc IS NOT NULL,1,0)) acc_of29_any
  FROM t2 GROUP BY 1),
c AS (
  SELECT *, CASE WHEN n_acc>0 THEN '1 Accepted by a CSP'
      WHEN last_res='waiting' THEN '2 Still waiting for a CSP'
      WHEN n_cc>0 AND last_res='customer_cancelled' THEN '3 Customer cancelled before any accept'
      WHEN n_dec=0 THEN '4 Never accepted: every FPN got no response'
      WHEN n_nr=0 THEN '5 Never accepted: every CSP declined'
      ELSE '6 Never accepted: mix of declines and no response' END grp
  FROM bk)
SELECT 'A first FPN 1-25 Nov' sec, grp k, LEAST(n_csps,4)::STRING csps, COUNT(*) bookings, SUM(inst) installed, SUM(n_tasks) fpns FROM c WHERE first_d BETWEEN '2026-11-01' AND '2026-11-25' GROUP BY 1,2,3
UNION ALL SELECT 'B sent an FPN on 29 Nov', IFF(acc_on29=1,'0 Accepted on 29 Nov itself', IFF(acc_of29_any=1 OR n_acc>0,'1 Accepted since / by another FPN', grp)), 'all', COUNT(*), SUM(inst), SUM(n_tasks) FROM c WHERE on29=1 GROUP BY 1,2,3
ORDER BY 1,2,3
