-- Booking FPN to install done, before vs after the release, for CSPs on app 1.2.25 or later. Same eight steps as the
-- "Installation full journey" tab (funnel.sql). Two rows (period = before / after), one install task counted once.
--   Who: only CSPs whose owner or manager is on app 1.2.25 or later (CleverTap "CT App Version").
--   Before = Booking FPN sent 19 Nov - 2 Dec at those CSPs (the same CSPs before they updated).
--   After  = Booking FPN sent from 4 Dec to a CSP already on 1.2.25 or later that day. 3 Dec, the release day, is in neither.
--   A step counts when the task reached it within 5 days (120 hours) of the FPN, and only tasks whose FPN is at least
--   5 days old are counted, so both periods get the same time to finish. Times IST.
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
  SELECT execution_candidate_id ec, csp_id::STRING csp_id
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-11-15'),
x AS (
  SELECT ec,
    MIN(IFF(t='ASSIGNED' AND f IS NULL, ts, NULL)) t_fpn,
    MIN(IFF(f='AWAITING_CSP_ACCEPTANCE' AND t IN ('AWAITING_TECHNICIAN_ASSIGNMENT','AWAITING_SLOT_PROPOSAL'), ts, NULL)) t_acc,
    MIN(IFF(t='TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t='ARRIVED_AT_SITE', ts, NULL)) t_arr,
    MIN(IFF(t='FEE_COLLECTION_PENDING', ts, NULL)) t_kyc,
    MIN(IFF(f='FEE_COLLECTION_PENDING' AND t='INSTALLATION_IN_PROGRESS_POST_FEE', ts, NULL)) t_fee,
    MIN(IFF(t='AWAITING_CUSTOMER_OTP', ts, NULL)) t_setup,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst
  FROM tl GROUP BY 1),
c AS (
  SELECT x.*, iec.csp_id, IFF(x.t_fpn::DATE <= '2026-12-02', 'before', 'after') period, DATEADD(hour, 120, x.t_fpn) lim
  FROM x JOIN iec ON iec.ec = x.ec JOIN ver v ON v.csp_id = iec.csp_id CROSS JOIN now_ist
  WHERE x.t_fpn::DATE >= '2026-11-19' AND x.t_fpn::DATE <> '2026-12-03'
    AND (x.t_fpn::DATE <= '2026-12-02' OR v.v_from <= x.t_fpn::DATE)
    AND DATEADD(hour, 120, x.t_fpn) <= now_ist.n)
SELECT period, COUNT(*) fpns, COUNT(DISTINCT csp_id) csps,
  TO_CHAR(MIN(t_fpn::DATE),'YYYY-MM-DD') first_day, TO_CHAR(MAX(t_fpn::DATE),'YYYY-MM-DD') last_day,
  COUNT_IF(t_acc < lim) accepted, COUNT_IF(t_asg < lim) assigned, COUNT_IF(t_arr < lim) arrived, COUNT_IF(t_kyc < lim) kyc,
  COUNT_IF(t_fee < lim) fee, COUNT_IF(t_setup < lim) setup, COUNT_IF(t_inst < lim) installed,
  COUNT_IF(t_inst IS NOT NULL) installed_any_time
FROM c GROUP BY 1 ORDER BY 1 DESC
