-- GROW-298 CleverTap events (CSP app), IST day (CT timestamp is IST text). Long format: one row per day x event x
-- breakdown (dim/value). dim 'all' = event total. tasks = distinct execution_id; users = distinct CleverTap profiles.
-- Missed-slot only: sheet_* where sheet = missed_slot, booking_action_failed where action = confirm_install_today,
-- install_declined where capture_point = MISSED_SLOT. missed_slot_nudge = the 11 AM backend event bridged to CT.
WITH e AS (
  SELECT TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d, event_name ev, clevertap_id u, TRY_PARSE_JSON(properties) p
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-11-26'
    AND event_name IN ('missed_install_opened','sheet_opened','sheet_dismissed','install_today_confirmed',
                       'booking_action_failed','install_declined','missed_slot_nudge')),
f AS (
  SELECT * FROM e WHERE
    ev IN ('missed_install_opened','install_today_confirmed','missed_slot_nudge')
    OR (ev IN ('sheet_opened','sheet_dismissed') AND p:sheet::STRING = 'missed_slot')
    OR (ev = 'booking_action_failed' AND p:action::STRING = 'confirm_install_today')
    OR (ev = 'install_declined' AND p:capture_point::STRING = 'MISSED_SLOT')),
l AS (
  SELECT d, ev, 'all' dim, 'all' val, u, p:execution_id::STRING ec FROM f
  UNION ALL SELECT d, ev, 'days_pending', COALESCE(p:days_pending::STRING,'(none)'), u, p:execution_id::STRING FROM f
  UNION ALL SELECT d, ev, 'opened_from', COALESCE(p:opened_from::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev <> 'missed_slot_nudge'
  UNION ALL SELECT d, ev, 'entry_source', COALESCE(p:entry_source::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev IN ('install_today_confirmed','install_declined','booking_action_failed')
  UNION ALL SELECT d, ev, 'dismiss_source', COALESCE(p:dismiss_source::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev = 'sheet_dismissed'
  UNION ALL SELECT d, ev, 'failure_reason', COALESCE(p:failure_reason::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev = 'booking_action_failed'
  UNION ALL SELECT d, ev, 'reason_code', COALESCE(p:reason_code::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev = 'install_declined'
  UNION ALL SELECT d, ev, 'app_version', COALESCE(p:"CT App Version"::STRING,'(none)'), u, p:execution_id::STRING FROM f
  UNION ALL SELECT d, ev, 'push_due', COALESCE(p:push_due::STRING,'(none)'), u, p:execution_id::STRING FROM f WHERE ev = 'missed_slot_nudge')
SELECT TO_CHAR(d,'YYYY-MM-DD') day, ev event, dim, val value, COUNT(*) events, COUNT(DISTINCT ec) tasks, COUNT(DISTINCT u) users
FROM l GROUP BY 1,2,3,4 ORDER BY 1,2,3,4
