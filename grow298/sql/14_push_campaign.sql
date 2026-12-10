-- The 11 AM missed-slot reminder, backend against phones, per IST day. One row per day the backend ran.
-- Backend: TAS outbox records EsInstallMissedSlotNudge, one per CSP owner per day (csp_id, push_due). push_due = true means
-- the CSP has not opened the late install since its first missed-slot line, so a push is meant to go; false means the card
-- and the update line speak and the push is meant to be withheld.
-- Phones: CleverTap push campaign 1796800060 (first sent 10 Dec 2026, 11:01 IST), found by pn_type = ES_INSTALL_MISSED_SLOT_NUDGE
-- so a recreated campaign with a new id is still counted. pn_delivered = the app received it; pn_clicked / Notification Clicked =
-- tapped; pn_ignored_logged_out = arrived on a logged-out app. Matched to the backend row by CSP and day. Counts CSPs, not devices.
WITH ob AS (
  SELECT TO_DATE(DATEADD(minute,330,created_at::TIMESTAMP_NTZ)) d, TRY_PARSE_JSON(payload) p
  FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.OUTBOX_RECORD
  WHERE created_at >= '2026-12-01' AND record_type ILIKE '%MissedSlotNudge%'),
o AS (SELECT d, p:csp_id::STRING csp, MAX(IFF(p:push_due::BOOLEAN,1,0)) push_due FROM ob GROUP BY 1,2),
pn AS (
  SELECT TO_DATE(TRY_TO_TIMESTAMP(e.timestamp)) d, pr.cspid::STRING csp,
    MAX(IFF(e.event_name='pn_delivered',1,0)) delivered,
    MAX(IFF(e.event_name IN ('pn_clicked','Notification Clicked'),1,0)) tapped,
    MAX(IFF(e.event_name='pn_ignored_logged_out',1,0)) logged_out,
    COUNT(DISTINCT IFF(e.event_name='pn_delivered', e.clevertap_id, NULL)) devices
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA e
  JOIN PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA pr ON pr.clevertap_id = e.clevertap_id
  WHERE e.timestamp >= '2026-12-01' AND e.properties ILIKE '%ES_INSTALL_MISSED_SLOT_NUDGE%'
    AND e.event_name IN ('pn_delivered','pn_clicked','Notification Clicked','pn_ignored_logged_out')
  GROUP BY 1,2),
outside AS (SELECT pn.d, COUNT(*) n FROM pn LEFT JOIN o ON o.d = pn.d AND o.csp = pn.csp WHERE pn.delivered = 1 AND o.csp IS NULL GROUP BY 1)
SELECT TO_CHAR(o.d,'YYYY-MM-DD') day, COUNT(*) backend_csps, SUM(o.push_due) push_due,
  COUNT_IF(pn.delivered=1) delivered, COUNT_IF(pn.tapped=1) tapped,
  COUNT_IF(pn.logged_out=1 AND COALESCE(pn.delivered,0)=0) logged_out_only,
  COUNT_IF(o.push_due=1 AND pn.delivered=1) due_delivered, COUNT_IF(o.push_due=0 AND pn.delivered=1) not_due_delivered,
  COALESCE(SUM(pn.devices),0) devices, COALESCE(MAX(x.n),0) delivered_outside_run
FROM o LEFT JOIN pn ON pn.d = o.d AND pn.csp = o.csp LEFT JOIN outside x ON x.d = o.d
GROUP BY o.d ORDER BY 1
