-- CSP Helpline contacts (Kapture partner tickets, disposition level 1 = CSP), by IST created day.
-- installation = level 2 INSTALLATION; leads = level 2 LEADS; all_csp = every CSP disposition.
SELECT TO_CHAR(created_dt::DATE,'YYYY-MM-DD') day,
  COUNT(DISTINCT ticket_no) all_csp,
  COUNT(DISTINCT IFF(disposition_folder_level_2='INSTALLATION', ticket_no, NULL)) installation,
  COUNT(DISTINCT IFF(disposition_folder_level_2='LEADS', ticket_no, NULL)) leads
FROM PROD_DB.DBT.STG_CX_KAPTURE_PARTNER_TICKETS_LATEST
WHERE is_latest AND disposition_folder_level_1 = 'CSP' AND created_dt >= '2026-10-01'
GROUP BY 1 ORDER BY 1
