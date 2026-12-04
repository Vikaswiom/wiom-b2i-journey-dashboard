-- GROW-296 backend signals, IST day. confirm_lines = INSTALL_TODAY_CONFIRMED lines in TAS INSTALL_ATTENTION_EVENT_LOG
-- (one per answer; the candidate column keeps only the latest). nudge_records = TAS outbox records for the 11 AM
-- missed-slot event (ES_INSTALL_MISSED_SLOT_NUDGE). 409s and the 9 AM run counts are in service logs, not Snowflake.
SELECT TO_CHAR(TO_DATE(DATEADD(minute,330,occurred_at::TIMESTAMP_NTZ)),'YYYY-MM-DD') day, 'confirm_lines' signal,
       COUNT(*) n, COUNT(DISTINCT execution_candidate_id) tasks
FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_ATTENTION_EVENT_LOG
WHERE NOT _FIVETRAN_DELETED AND occurred_at >= '2026-11-25' AND reason_code = 'INSTALL_TODAY_CONFIRMED'
GROUP BY 1,2
UNION ALL
SELECT TO_CHAR(TO_DATE(DATEADD(minute,330,created_at::TIMESTAMP_NTZ)),'YYYY-MM-DD'), 'nudge_records', COUNT(*), NULL
FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.OUTBOX_RECORD
WHERE created_at >= '2026-11-25' AND (record_type ILIKE '%MissedSlot%' OR record_type ILIKE '%MISSED_SLOT%')
GROUP BY 1,2
UNION ALL
SELECT TO_CHAR(TO_DATE(DATEADD(minute,330,install_today_confirmed_at::TIMESTAMP_NTZ)),'YYYY-MM-DD'), 'confirmed_by_'||COALESCE(r.role,'unknown'), COUNT(*), COUNT(*)
FROM (SELECT execution_candidate_id, install_today_confirmed_at, install_today_confirmed_by
      FROM PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE.INSTALL_EXECUTION_CANDIDATES
      WHERE _FIVETRAN_ACTIVE AND install_today_confirmed_at IS NOT NULL
      QUALIFY ROW_NUMBER() OVER (PARTITION BY execution_candidate_id ORDER BY _fivetran_synced DESC)=1) c
LEFT JOIN (SELECT identity::STRING id, ANY_VALUE(UPPER(role)) role FROM PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA GROUP BY 1) r
  ON r.id = c.install_today_confirmed_by::STRING
GROUP BY 1,2
ORDER BY 1,2
