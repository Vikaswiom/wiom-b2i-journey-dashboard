-- CSP app version adoption: distinct CleverTap profiles active per IST day, by the highest app version they used
-- that day. on_1_2_25 = version 1.2.25 or later (version code 154+). role from the event's Role property where present.
WITH e AS (
  SELECT TO_DATE(TRY_TO_TIMESTAMP(timestamp)) d, clevertap_id u,
         TRY_PARSE_JSON(properties):"CT App Version"::STRING v
  FROM PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA
  WHERE TRY_TO_TIMESTAMP(timestamp) >= '2026-11-19'),
pu AS (
  SELECT d, u, MAX(IFF(v IS NULL, NULL,
           TRY_TO_NUMBER(SPLIT_PART(v,'.',1))*1000000 + TRY_TO_NUMBER(SPLIT_PART(v,'.',2))*1000 + TRY_TO_NUMBER(SPLIT_PART(v,'.',3)))) vn
  FROM e GROUP BY 1,2)
SELECT TO_CHAR(d,'YYYY-MM-DD') day,
  COUNT_IF(vn IS NOT NULL) active_users,
  COUNT_IF(vn >= 1002025) on_1_2_25,
  COUNT_IF(vn < 1002025) on_older
FROM pu GROUP BY 1 ORDER BY 1
