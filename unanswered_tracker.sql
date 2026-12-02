-- Unanswered-bookings tracker (vikashpd.github.io/unanswered-bookings-tracker): install tasks that reached
-- TECHNICIAN_ASSIGNED, by slot day, from 1 Oct 2026 to yesterday (IST). Run by unanswered_tracker.py.
WITH tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, occurred_at ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-09-15'
),
iec AS (
  SELECT execution_candidate_id ec, slot_date
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES
  WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC)=1
),
st AS (
  SELECT ec,
    MAX(IFF(t='TECHNICIAN_ASSIGNED',1,0)) asg,
    MAX(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'),1,0)) inst,
    MAX(IFF(t IN ('CANCELLED_BY_UPSTREAM','CANCELLED_BY_CUSTOMER','INSTALLATION_REPORTED_FAILED','DECLINED','RATING_PENDING','CONNECTION_ACTIVE'),1,0)) ended,
    MAX_BY(t, ts) cur_state, MAX_BY(f, ts) last_from, MAX_BY(rc, ts) last_rc
  FROM tl GROUP BY 1
)
SELECT TO_CHAR(i.slot_date,'YYYY-MM-DD') d,
  COUNT(*) assigned,
  SUM(s.inst) installed,
  SUM(IFF(s.cur_state='INSTALLATION_REPORTED_FAILED',1,0)) csp_reason,
  SUM(IFF(s.cur_state='CANCELLED_BY_CUSTOMER',1,0)) customer_cancelled,
  SUM(IFF(s.last_rc='CSP_NO_SHOW' AND s.last_from='TECHNICIAN_ASSIGNED',1,0)) no_answer,
  SUM(IFF(s.ended=0,1,0)) open_now
FROM st s JOIN iec i ON i.ec=s.ec
WHERE s.asg=1 AND i.slot_date BETWEEN '2026-10-01' AND DATEADD(day,-1, CONVERT_TIMEZONE('Asia/Kolkata', CURRENT_TIMESTAMP())::DATE)
GROUP BY 1 ORDER BY 1
