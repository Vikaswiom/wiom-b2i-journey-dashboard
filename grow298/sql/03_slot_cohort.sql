-- Missed-slot tasks by slot day (IST): technician assigned on/before the slot day and nothing started or ended by the
-- end of the slot day. What happened in the 3-day grace: installed on day +1/+2/+3, removed by system (CSP_NO_SHOW),
-- other end (CSP cancel/failure, customer cancel), still open. A slot day is "maturing" until 5 days have passed.
-- Only CSPs whose owner or manager is on app 1.2.25 or later: slot days from 3 Dec count when the CSP was on the new app by
-- the first missed day (slot day + 1); slot days up to 2 Dec are the same CSPs before they updated.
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
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC)=1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, reason_code rc, DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-09-25'),
x AS (
  SELECT iec.ec, iec.sd,
    MIN(IFF(t='TECHNICIAN_ASSIGNED',ts,NULL)) t_asg,
    MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')),ts,NULL)) t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'),ts,NULL)) t_inst,
    MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'),ts,NULL)) t_end,
    MAX_BY(rc, IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'),ts,NULL)) end_rc
  FROM iec JOIN tl ON tl.ec=iec.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE iec.sd >= '2026-10-27' AND iec.sd < CURRENT_DATE() AND (iec.sd <= '2026-12-02' OR v.v_from <= DATEADD(day, 1, iec.sd)) GROUP BY 1,2),
m AS (SELECT * FROM x WHERE t_asg IS NOT NULL AND t_asg::DATE <= sd
        AND COALESCE(t_start,'2100-01-01')::DATE > sd AND COALESCE(t_end,'2100-01-01')::DATE > sd)
SELECT TO_CHAR(sd,'YYYY-MM-DD') slot_day,
  IFF(sd >= '2026-12-03','after','before') period,
  COUNT(*) missed_slot_tasks,
  COUNT_IF(t_inst::DATE = DATEADD(day,1,sd)) installed_d1,
  COUNT_IF(t_inst::DATE = DATEADD(day,2,sd)) installed_d2,
  COUNT_IF(t_inst::DATE = DATEADD(day,3,sd)) installed_d3,
  COUNT_IF(t_inst::DATE > DATEADD(day,3,sd)) installed_later,
  COUNT_IF(t_inst IS NULL AND end_rc='CSP_NO_SHOW') removed_by_system,
  COUNT_IF(t_inst IS NULL AND t_end IS NOT NULL AND COALESCE(end_rc,'')<>'CSP_NO_SHOW') other_end,
  COUNT_IF(t_inst IS NULL AND t_end IS NULL) still_open,
  IFF(DATEADD(day,5,sd) <= CURRENT_DATE(),'final','maturing') status
FROM m GROUP BY sd ORDER BY 1
