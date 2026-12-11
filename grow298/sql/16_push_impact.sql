-- Impact of the 11 AM reminder push (CleverTap campaign 1796800060; first reached phones on 10 Dec 2026).
-- Late installs (one ticket on one missed day, see 12_pre_post) at CSPs on app 1.2.25 or later, days from 4 Dec, finished
-- days only (the next 9 AM has passed). Only late installs that had NO answer yet at 11:00 that day are counted, because
-- that is the moment the push goes out: n. Then what happened from 11:00 on:
--   opened_after    the CSP opened the late install between 11:00 and midnight (install_candidate_opened / missed_install_opened)
--   answered_after  between 11:00 and 09:00 next morning the CSP said "install today", cancelled the install or started it
--   inst_today      the install was done that same day
-- One row per day x flagged (the 11 AM backend run picked this CSP's owner, TAS outbox EsInstallMissedSlotNudge) x got
-- (a push reached a phone of this CSP that day, pn_delivered) x tapped (pn_clicked / Notification Clicked).
-- Days before 10 Dec have got = false everywhere: they are the "no push" baseline.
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
  SELECT execution_candidate_id ec, csp_id::STRING csp_id, COALESCE(confirmed_slot_date, slot_date)::DATE sd
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES WHERE _FIVETRAN_ACTIVE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC) = 1),
tl AS (
  SELECT execution_candidate_id ec, from_state f, to_state t, actor_type a, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_STATE_TRANSITION_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-11-20'),
x AS (
  SELECT iec.ec, iec.csp_id, iec.sd, v.v_from,
    MIN(IFF(t='TECHNICIAN_ASSIGNED' AND f<>'TECHNICIAN_ASSIGNED', ts, NULL)) t_asg,
    MIN(IFF(t NOT IN ('ASSIGNED','AWAITING_CSP_ACCEPTANCE','AWAITING_TECHNICIAN_ASSIGNMENT','TECHNICIAN_ASSIGNED')
            AND NOT (t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED')), ts, NULL)) t_start,
    MIN(IFF(t IN ('RATING_PENDING','CONNECTION_ACTIVE'), ts, NULL)) t_inst,
    MIN(IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) t_end,
    MAX_BY(a,  IFF(t ILIKE 'CANCELLED%' OR t IN ('DECLINED','INSTALLATION_REPORTED_FAILED'), ts, NULL)) end_actor
  FROM iec JOIN tl ON tl.ec = iec.ec JOIN ver v ON v.csp_id = iec.csp_id
  WHERE iec.sd >= '2026-11-30'
  GROUP BY 1,2,3,4),
days AS (SELECT DATEADD(day, seq4(), '2026-12-04'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 400))),
td AS (
  SELECT days.d, x.*, DATEADD(hour, 11, days.d::TIMESTAMP_NTZ) t11, DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) cutoff
  FROM x JOIN days ON days.d BETWEEN DATEADD(day,1,x.sd) AND DATEADD(day,3,x.sd) CROSS JOIN now_ist
  WHERE x.v_from <= days.d AND DATEADD(hour, 33, days.d::TIMESTAMP_NTZ) <= now_ist.n
    AND x.t_asg IS NOT NULL AND x.t_asg::DATE <= x.sd
    AND COALESCE(x.t_start, '2100-01-01') >= days.d::TIMESTAMP_NTZ
    AND COALESCE(x.t_end,   '2100-01-01') >= days.d::TIMESTAMP_NTZ),
conf AS (
  SELECT execution_candidate_id ec, CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::DATE d, MIN(CONVERT_TIMEZONE('Asia/Kolkata', occurred_at)::TIMESTAMP_NTZ) ts
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
  WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-12-03' AND reason_code = 'INSTALL_TODAY_CONFIRMED' GROUP BY 1,2),
opn AS (
  SELECT TRY_PARSE_JSON(properties):execution_id::STRING ec, TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d,
    MAX(IFF(HOUR(TRY_TO_TIMESTAMP(timestamp)) >= 11, 1, 0)) after11
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-12-04' AND event_name IN ('install_candidate_opened','missed_install_opened') GROUP BY 1,2),
ob AS (
  SELECT TO_DATE(DATEADD(minute,330,created_at::TIMESTAMP_NTZ)) d, TRY_PARSE_JSON(payload):csp_id::STRING csp
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.OUTBOX_RECORD
  WHERE created_at >= '2026-12-03' AND record_type ILIKE '%MissedSlotNudge%' GROUP BY 1,2),
pn AS (
  SELECT TO_DATE(TRY_TO_TIMESTAMP(e.timestamp)) d, pr.cspid::STRING csp,
    MAX(IFF(e.event_name='pn_delivered',1,0)) delivered, MAX(IFF(e.event_name IN ('pn_clicked','Notification Clicked'),1,0)) tapped
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA pr ON pr.clevertap_id = e.clevertap_id
  WHERE e.timestamp >= '2026-12-03' AND e.properties ILIKE '%ES_INSTALL_MISSED_SLOT_NUDGE%'
    AND e.event_name IN ('pn_delivered','pn_clicked','Notification Clicked')
  GROUP BY 1,2),
r AS (
  SELECT td.d, td.csp_id, (ob.csp IS NOT NULL) flagged, COALESCE(pn.delivered,0)=1 got, COALESCE(pn.tapped,0)=1 tapped,
    COALESCE(opn.after11,0)=1 opened_after,
    (COALESCE(cf.ts >= td.t11, FALSE) OR COALESCE(td.t_end >= td.t11 AND td.t_end < td.cutoff AND td.end_actor='CSP', FALSE)
      OR COALESCE(td.t_start >= td.t11 AND td.t_start < td.cutoff, FALSE)) answered_after,
    COALESCE(td.t_inst::DATE = td.d, FALSE) inst_today
  FROM td LEFT JOIN conf cf ON cf.ec = td.ec AND cf.d = td.d LEFT JOIN opn ON opn.ec = td.ec AND opn.d = td.d
    LEFT JOIN ob ON ob.csp = td.csp_id AND ob.d = td.d LEFT JOIN pn ON pn.csp = td.csp_id AND pn.d = td.d
  -- no answer yet at 11:00: not said "install today", not started, not ended before 11:00
  WHERE NOT COALESCE(cf.ts < td.t11, FALSE) AND NOT COALESCE(td.t_start < td.t11, FALSE) AND NOT COALESCE(td.t_end < td.t11, FALSE))
SELECT TO_CHAR(d,'YYYY-MM-DD') day, flagged, got, tapped, COUNT(*) n, COUNT(DISTINCT csp_id) csps,
  COUNT_IF(opened_after) opened_after, COUNT_IF(answered_after) answered_after, COUNT_IF(inst_today) inst_today
FROM r GROUP BY 1,2,3,4 ORDER BY 1,2,3,4
