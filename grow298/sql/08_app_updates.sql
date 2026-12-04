-- Who has updated the CSP app to 1.2.25+ since the release (3 Dec 2026, 18:00 IST). One row per IST day:
-- users (CleverTap profiles) and CSPs seen for the first time on 1.2.25+ that day, split into admins (owner,
-- manager, manager plus) and technicians, plus the active base for context (distinct users / CSPs with any CSP app
-- event in the last 7 days). CT timestamps are IST text.
WITH ev AS (
  SELECT clevertap_id u, TRY_TO_TIMESTAMP(timestamp) ts,
    TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(properties):"CT App Version"::STRING,'.',1))*1000000
    + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(properties):"CT App Version"::STRING,'.',2))*1000
    + TRY_TO_NUMBER(SPLIT_PART(TRY_PARSE_JSON(properties):"CT App Version"::STRING,'.',3)) vn
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= DATEADD(day, -7, CURRENT_DATE())
     OR TRY_TO_TIMESTAMP(timestamp) >= '2026-12-03'),
p AS (SELECT clevertap_id u, ANY_VALUE(NULLIF(TRIM(cspid::STRING),'')) csp_id, ANY_VALUE(UPPER(COALESCE(role,''))) role
      FROM PROD_DB.CLEVERTAP_CSP_API.PROFILE_DATA GROUP BY 1),
f AS (SELECT u, MIN(ts) first_ts FROM ev WHERE vn >= 1002025 AND ts >= '2026-12-03' GROUP BY 1),
fc AS (SELECT p.csp_id, MIN(f.first_ts) first_ts FROM f JOIN p USING (u) WHERE p.csp_id IS NOT NULL GROUP BY 1),
base AS (
  SELECT COUNT(DISTINCT ev.u) active_users_7d, COUNT(DISTINCT p.csp_id) active_csps_7d,
         COUNT(DISTINCT IFF(p.role <> 'TECHNICIAN', ev.u, NULL)) active_admins_7d,
         COUNT(DISTINCT IFF(p.role = 'TECHNICIAN', ev.u, NULL)) active_technicians_7d
  FROM ev LEFT JOIN p USING (u) WHERE ev.ts >= DATEADD(day, -7, CURRENT_DATE())),
days AS (SELECT DATEADD(day, seq4(), '2026-12-03'::DATE) d FROM TABLE(GENERATOR(ROWCOUNT => 120)))
SELECT TO_CHAR(days.d,'YYYY-MM-DD') day,
  (SELECT COUNT(*) FROM f WHERE f.first_ts::DATE = days.d) new_users,
  (SELECT COUNT(*) FROM f JOIN p USING (u) WHERE f.first_ts::DATE = days.d AND p.role <> 'TECHNICIAN') new_admins,
  (SELECT COUNT(*) FROM f JOIN p USING (u) WHERE f.first_ts::DATE = days.d AND p.role = 'TECHNICIAN') new_technicians,
  (SELECT COUNT(*) FROM fc WHERE fc.first_ts::DATE = days.d) new_csps,
  base.active_users_7d, base.active_admins_7d, base.active_technicians_7d, base.active_csps_7d
FROM days CROSS JOIN base WHERE days.d <= CURRENT_DATE() ORDER BY 1
