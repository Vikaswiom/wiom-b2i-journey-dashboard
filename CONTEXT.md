# CSP Booking-to-Install Journey: full context

The full background for this dashboard: what it shows, how the data is defined, how it refreshes, and what the one-off analyses found. `README.md` covers the refresh steps only. Last updated 11 Dec 2026 (sections 2, 4, 5, 6 and the new section 7; the change log at the end is always the newest record).

> This repo is **public**. Never commit keys, customer details or personal data. The Metabase key lives only in the macOS Keychain (`wiom-metabase-api-key`) and the GitHub secret `METABASE_API_KEY`.

## 1. Where it lives

| | |
|---|---|
| Live page (GitHub Pages, refreshed every 3 hours) | https://vikaswiom.github.io/wiom-b2i-journey-dashboard/ |
| claude.ai copy (Data artifact) | https://claude.ai/artifact/WUWh5LShPxE5zb36fcvZmW |
| Source page | `index.html` (one file for both copies) |
| Data | Snowflake through Metabase (`https://metabase.wiom.in/api/dataset`, database 113) |

## 2. Tabs

Five main tabs. The first two each hold several pages, picked from a row of buttons under the tabs. Every page keeps its own anchor, so old links still open the right page; opening a main tab shows the page last open in it (its first page the first time).

| Main tab | Pages inside (anchor) |
|---|---|
| Installation full journey | Overview: install back to FPN (`#overview`), Daily tracker (`#daily-tracker`), November (`#november`), October (`#october`) |
| Technician assigned deep dive | After technician assigned (`#after-assign`), CSP reschedule behaviour (`#csp-reschedule`), Problem statements picked (`#problems`) |
| Findings | `#findings` |
| Shipped features | `#shipped` |
| Definitions | `#definitions` (the one place for definitions, for the whole dashboard) |

**Understanding issues is hidden since 11 Dec 2026** (the user asked to remove it "for now"). Its tab button and its `#issues` page are wrapped in HTML comments in `index.html`; remove the two comments to bring it back. Its three pages are still built and published at their own addresses (`issues/`, `issues/tree/`, `issues/calls/`).

Each page:

| Page | Anchor | What it shows | Window |
|---|---|---|---|
| Overview | `#overview` | Funnel traced back from install to the Booking FPN, with clickable drop-off reasons, reassignment, CSP groups, hour of day and FPN reach | Tasks created from the 1st of the month to 5 days ago |
| November | `#november` | The same view for 1–30 Nov 2026 (fixed snapshot, `n_` datasets) | 1–30 Nov |
| October | `#october` | The same view for 1–31 Oct 2026 (fixed snapshot, `o_` datasets) | 1–31 Oct |
| Deep dive | `#after-assign` | After the technician is assigned: early, on-time or late against the slot day, how late, where non-installs stopped and for how long, open tasks now | Same cohort as Overview |
| Daily tracker | `#daily-tracker` | Yesterday's installs split 4 ways, flags against the last 28 days, the day's activity funnel, "supposed to be installed yesterday", day, week and month trends | Yesterday; trends since 1 Aug 2026 |
| CSP reschedule behaviour | `#csp-reschedule` | CSPs that install late without ever rescheduling, which suggests they don't know about the feature | Installs in the last 30 days |
| Definitions | `#definitions` | Every term, with its backend and app event | |
| Findings | `#findings` (its own main tab) | Dated answers to specific questions, newest first, with fixed numbers that do not refresh. One `<section class="bj-sec">` per finding in `index.html`. Newest: 30 Nov 2026, why bookings are not accepted by a CSP (per booking; query `analyses/acceptance/bookings_not_accepted.sql`). Before it: 26 Nov 2026, removed tasks by who was assigned (CSP itself or another technician) and by CSP reschedules; query `analyses/timeout_signals/self_vs_other_reschedule.sql` | As dated |
| Understanding issues (hidden since 11 Dec 2026) | `#issues` | Three framed pages from the CSP Issue Lens project (`~/Projects/csp-issue-lens`). First **Calls to tickets** (`issues/calls/` → `docs/issues/calls/`): Ameyo partner-support call issues against the 287 tickets, per bucket; the public copy masks long numbers, UPI ids and emails and drops the internal portal and Slack links. Then the **Understanding tree** (`issues/tree.html` → `docs/issues/tree/`): all tickets → how filed → root cause → area of CSP work, click a box for its tickets. Then the **CSP Issue Lens** (`issues/index.html` + `issues/tickets.json` → `docs/issues/`): subtypes, themes, feature asks, ticket explorer. `issues/make_public_data.py` copies both from the project folder and masks 8+ digit numbers and UPI ids. It also applies this dashboard's names (26 Nov): the lens "Experience gap" is shown as **Action gap**, and the two summary groups as **Experience issue** and **Bug**; the tree's branches are Experience issue (Communication gap + Action gap), Bug and Feature request. Static: changes only when the copy is re-run and committed | 7 Sep – 15 Nov 2026 |
| Problem statements picked | `#problems` | Problems found here that the team has picked up, one dated section each (newest first); each card opens its problem statement doc in a new browser tab (claude.ai docs can't be embedded) | |
| Shipped features | `#shipped` | The missed-slot sheet release tracker (GROW-298 app + GROW-296 backend, CSP app 1.2.25, released 3 Dec 2026 about 6 PM IST). Its own page, built from `grow298/` and published at `/grow298/`, shown in a frame that loads when the tab is first opened and grows to fit its content. See section 7 | Before = 19 Nov – 2 Dec, after = from 4 Dec, 3 Dec in neither; only CSPs on app 1.2.25 or later |

### UI rules agreed with the user
- **Wording:**
  - Say **"FPN"**, never "offer".
  - Say **"Technician reached customer home"**, never "Reached home".
  - No x/y/z placeholder labels anywhere in the UI.
- **Funnel direction:** each funnel has a switch placed directly above it ("Install → back to FPN" / "FPN → forward to install"). The choice is saved per viewer.
- **Definitions:** they live only on the Definitions tab. No repeated Definitions buttons in the other tabs.
- **Daily tracker checks:** shows only the **top 5** (`YC_TOP`, in this order):
  1. Bookings due that day installed on time
  2. Installs done
  3. Technician assigned → installed on the day
  4. All late installs
  5. Due → accepted by CSP

  The other checks sit in a collapsed list.
- **Yesterday's installs:** split 4 ways, and the parts sum to the total:
  - On time, never rescheduled
  - Rescheduled, installed early or on time
  - Rescheduled, installed late
  - Late, never rescheduled
- **Percentages** are shown everywhere.
- **Status line:** the page shows "Data updated", the date of yesterday, and "Refreshes every 3 hours".

## 3. Data model

**Backend (TAS):** `PROD_DB.CSP_TAS_SERVICE_CSP_TAS_SERVICE`
- `INSTALL_STATE_TRANSITION_LOG` holds EXECUTION_CANDIDATE_ID, FROM_STATE, TO_STATE, REASON_CODE, ACTOR_TYPE and OCCURRED_AT. **OCCURRED_AT is stored in UTC**, so add 330 minutes for IST. A task is created by the transition `NULL → ASSIGNED`.
- `INSTALL_EXECUTION_CANDIDATES` is Fivetran history. Filter on `_FIVETRAN_ACTIVE` and take the latest `_fivetran_synced`. It holds CONNECTION_ID, CSP_ID, SLOT_DATE, CURRENT_STATE, P41_DEADLINE_AT and FAILURE_DETAIL. FAILURE_DETAIL is the CSP's free text, filled for OTHER failures and for declines.
- `OUTBOX_RECORD` events:
  - `ES_INSTALL_SLOT_AUTO_REDATED`: original_slot_date, new_slot_date, and source `CSP_RESCHEDULE` or `CREATION_INHERITANCE`. **CSP_RESCHEDULE exists only from 18 Sep 2026.**
  - `TAS_INSTALL_TERMINAL`: slot_day, on_time, terminal_outcome.

**Flows:**
- **New flow (every task from 3 Nov 2026; mixed with the old flow from about 23 Oct):**
  - ASSIGNED → AWAITING_CSP_ACCEPTANCE.
  - From there the CSP accepts (→ AWAITING_TECHNICIAN_ASSIGNMENT), declines (→ DECLINED), or doesn't respond (→ CANCELLED_BY_UPSTREAM with `TIMEOUT_P41`, median about 16 h).
  - After acceptance: TECHNICIAN_ASSIGNED → ARRIVED_AT_SITE → INSTALLATION_IN_PROGRESS_PRE_FEE (selfie and Aadhaar) → FEE_COLLECTION_PENDING → POST_FEE (device setup) → AWAITING_CUSTOMER_OTP → **RATING_PENDING (happy code)** → CONNECTION_ACTIVE (rating).
- **Old flow (most of October; part of 1–2 Nov):**
  - ASSIGNED → AWAITING_CUSTOMER_SCHEDULE → SLOT_CONFIRMED_BY_CUSTOMER → AWAITING_TECHNICIAN_ASSIGNMENT.
  - The CSP decides by assigning a technician, declining, or letting `TIMEOUT_P41` fire.
  - **How the queries handle both flows:** they detect old-flow tasks by the presence of `AWAITING_CUSTOMER_SCHEDULE`. Step 2 is then labelled **"CSP took the task"**: accepted the FPN (new flow) or assigned a technician (old flow).
- **No-show timeout:** after a technician is assigned, `CSP_NO_SHOW` is the system timeout. It fires at **00:00 exactly 4 days after the slot day**.

**Definitions:**
- **Installed = happy code submitted.** That is the first `→ RATING_PENDING`, falling back to `CONNECTION_ACTIVE`. This is the user's decision and applies across the whole dashboard. The rating can come days later, so it is not counted.
- **Slot day:** a whole day, 00:00–23:59 IST (`SLOT_DATE`). Early, on time or late compares the IST install date with it. The backend's own `on_time` flag counts early installs as on time.
- **Due yesterday:** the slot day as it stood at 00:00 IST, rebuilt from the redate events.
- **Task vs booking:** a task is one booking sent to one CSP. A booking is the `CONNECTION_ID` and can have several tasks.

**App events (CleverTap):** `PROD_DB.CLEVERTAP_CSP_API.EVENTS_DATA`, joined on `PARSE_JSON(properties):execution_id`. Events used:
- `install_task_created`: the push was sent.
- `fpn_delivered`: the pop-up was drawn.
- `fpn_action_taken`: `action` is `primary_cta` or `dismiss`.
- `install_candidate_opened`, `install_accepted`.
- `pn_delivered` / `pn_clicked`, by `pn_type`.
- `install_not_started_nudge_3PM`, `install_day_reminder`.

**Connection and allocation:**
- `CSP_CONNECTION_LIFECYCLE_SERVICE…CONNECTIONS` holds the booking's CURRENT_STATE.
- `CSP_DEMAND_ALLOCATION_SERVICE…ALLOCATION_AUDIT_LOG` holds every routing attempt: `log_type` is ROUTING_DECISION or ROUTING_FAILURE, with `failure_flag` and `details.stages."3b_eligibility".excluded[]`, which gives the reason each CSP was excluded.

**Free-text notes:** `notes.py` groups CSP notes into themes. Notes appear on the public page only if seen 2+ times, or 6 words or fewer with no digits. Anything with 5+ digits or "@" is never shown.

## 4. Pipeline

`refresh_all.py` runs the stages below in order.

| Stage | Queries | Script | Output |
|---|---|---|---|
| Overview | funnel, exits, fpn, daily, conn, cspband, hour `.sql` | `build.py` → `shape.py` | `b2i_snapshot.json` |
| Deep dive | `deep_base`, `d_funnel`, `d_timing`, `d_notinst`, `d_live` | `deep.py` | `b2i_deep_snapshot.json` |
| Daily tracker | y_installs, y_due, t_installs, t_due, t_activity, y_lag, t_promise | `y.py`, `trend.py`, `activity.py`, `promise.py`, `flags.py` | `b2i_yesterday_snapshot.json` |
| CSP behaviour | `c_csp` | `csp.py` | `b2i_csp_snapshot.json` |
| November (one-off) | `november/*.sql` (the Overview queries with dates fixed to 1–30 Nov) | `november/finish_nov.py` | `docs/data/b2i_nov_snapshot.json` (committed; the workflow does not rebuild it) |
| October (one-off) | `october/*.sql` | `october/finish_oct.py` | `b2i_oct_snapshot.json` |
| Shipped features (release tracker) | `grow298/sql/NN_name.sql`, sixteen queries; the dataset name is the file name without its number | `grow298/build.py` (runs every query; writes nothing unless all succeed and pass a row check) | `docs/grow298/data/<name>.json` + `asof.json` (git-ignored) |

**Cohort window (Overview and Deep dive):**
- **Window:** `BETWEEN DATE_TRUNC('month', DATEADD(day,-5,today_IST)) AND DATEADD(day,-5,today_IST)`. It grows each day and restarts on the 6th of each month. On the 1st–5th it shows the previous full month.
- **Why the 5-day lag:** it gives each task time to finish.
- **CleverTap window:** the CleverTap filter starts 2 days before the cohort.

**Flags (Daily tracker):** yesterday is compared with the previous 28 days (acceptance-step checks only from 3 Nov):
- **Off:** 2+ standard deviations worse.
- **Watch:** 1.5–2 standard deviations worse.
- **Better than usual:** 2+ standard deviations better.

**GitHub Action** (`.github/workflows/refresh.yml`, "Refresh and publish"):
- **One schedule, every 3 hours, in this repo** (`23 */3 * * *` in `refresh.yml`). It is the only schedule; the Ship Tracker repo has none (user's decision, 25 Nov).
- **Other ways it starts:** every push to `main` (publishes at once, no data refresh), and by hand (`workflow_dispatch`).
- **GitHub starts scheduled runs late and skips many.** Over 28 Nov – 1 Dec it started this 3-hourly schedule only two or three times a day, and on 1 Dec not at all for 15 hours.
- **Mac trigger (since 1 Dec 2026):** a launchd job on the owner's Mac (`tools/mac-trigger/`, label `in.wiom.b2i-refresh-trigger`) checks every 30 minutes while the Mac is awake, and once on wake. It starts this workflow (`workflow_dispatch`, with the `gh` login on that Mac) when the data on the live site is 3 or more hours old, no refresh is running, and it has not started one in the last 90 minutes. Log: `~/Library/Logs/b2i-refresh-trigger.log`. While the Mac is asleep or off, only GitHub's schedule can refresh.
- **The two do not double up.** A scheduled run begins with "Was the data refreshed recently?" and does nothing when the data on the site is under 2.5 hours old. Manual and Mac-started runs always refresh. If it keeps missing, an external scheduler can call this workflow's `workflow_dispatch`.
- **Freshness check:** `check_fresh.py` requires the TAS tables to have synced past 00:30 IST. Until then the data is not refreshed.
- **A push does not refresh the main data.** A push to `main` (page or query change) publishes using the main data files already on the live site; only the 3-hourly schedule (and a manual run) refreshes those. **Exception:** the release tracker data (`grow298/build.py`) and the unanswered-bookings tracker file are rebuilt on a push too, so a changed tracker query shows its numbers a few minutes after the push.
- **A run always publishes the page.** The data refresh is cut off at 50 minutes. It normally takes 2 to 3, but on 25 and 30 Nov every query ran about five times slower (20 to 35 minutes in all); a 28-minute cut-off missed by one query on 30 Nov. If the refresh is skipped, cut off or fails, the run reuses the data files already on the live site and shows a warning, so a page change still goes live.
- **Steps:** `refresh_all.py` → `build_site.py` (wraps `index.html` with `site_shim.js`) → copy the 4 JSON files into `docs/data/` → publish `docs/` to GitHub Pages as an artifact.
- **Nothing is committed.** Pages is set to "GitHub Actions" as its source. `docs/index.html` and the 4 refreshed JSON files are git-ignored; only `docs/data/b2i_oct_snapshot.json` (static) is in the repo. This keeps the repo from growing by about 6 MB a day.
- **Shipped features tab:** it shows the release tracker page built in this repo (`grow298/`, section 7), not the Ship Tracker site any more. The step "Refresh the GROW-298 release tracker data" runs the sixteen queries on every refresh and on a push, is capped at 15 minutes and cannot fail the run; when it does not succeed, the run keeps the tracker data files already on the live site (the file list is in `refresh.yml`, keep it in step with `G298_SETS` in `build_site.py`).
- **Ship Tracker:** every scheduled or manual run still starts the separate Ship Tracker site's refresh by pushing branch `claude/refresh-trigger` to that private repo with the `TRACKER_DEPLOY_KEY` secret. That site is no longer shown in a tab here. A push to `main` does not start it.
- **Build stamp (11 Dec):** `build_site.py` adds `?v=<build time>` to the frame address (`grow298/`) and to the tracker's `calcs.js` and `app.js`, so a reload never mixes an old saved page or script with new data. GitHub Pages lets browsers keep files for 10 minutes, and an open tab shows what it loaded until it is reloaded: when someone reports a card that was already removed, check the live files first, then ask for a reload.
- **Unanswered-bookings tracker data (2 Dec):** each run also writes `data/unanswered_tracker.json` to the site with `unanswered_tracker.py` (query `unanswered_tracker.sql`), for the separate tracker at vikashpd.github.io/unanswered-bookings-tracker, which copies it every 3 hours so it needs no Metabase key of its own. It refreshes when the freshness check passes or on a push, is capped at 10 minutes, and otherwise keeps the file already on the site. Git-ignored like the other data files.
- **History (25 Nov):** tried and removed the same day: a "Refresh now" link, a 30-minute schedule here, and a chain where the Ship Tracker's schedule started this workflow (`start-refresh.yml`, trigger branch, `B2I_DEPLOY_KEY`).

**claude.ai copy:** follow `README.md`:
1. Upload the 4 JSON files as assets.
2. Run `make_batch.py prepare`, then send its writes as an ArtifactData batch.
3. Run `make_batch.py commit`, then delete the old asset ids.

`state.json` tracks the dataset versions, asset ids and the page version (store doc `files/index.html`; v23 on 25 Nov).

**Known issues:**
- **Metabase cap:** Metabase returns at most 2,000 rows per query.
- **Hung queries:** a query can occasionally hang. The 24 Nov local run stuck on `build.py`, so check for a stale `refresh_all.py` process before rerunning.

## 5. Findings from one-off analyses (SQL in `analyses/`)

**"Other (free text)" at the accept → technician step (Nov):**

| Theme | Share |
|---|---|
| Really "no coverage at the address" | ~52% |
| Customer unreachable | ~19% |
| Customer not interested, or asked for later | ~14% |

- About 75–80% of these notes match a reason that is already on the list.
- Watch: staff shortages around the festival, customers expecting "₹10 internet", and customers switching to Airtel or Jio.

**Technician assigned, then timed out (`CSP_NO_SHOW`, technician never reached customer home)**

Customer outcome:

| | Nov cohort (6–18 Nov) | October |
|---|---|---|
| Tasks | 273 (7.2% of tasks with a technician) | 1,070 (10.6%) |
| Ever installed | 20 (7.3%) | 106 (9.9%) |
| Days late vs the original slot (median) | 5 | 5.5 |
| First FPN → install (median) | 6.4 d | 6.6 d |
| Installed on or before the original slot | 0 | 0 |

**Why these bookings were not reassigned** (corrected 23 Nov; the earlier label "Never sent to another CSP" was wrong):
- **Not reassigned:** Nov 87 bookings, Oct 348. For these, the timed-out task was the last task.
- **The system did try:** for Nov 84/87 and Oct 348/348, the allocation service attempted a reroute at the timeout. It logged `ROUTING_FAILURE`, usually `LOOP_EXHAUSTED`.
- **Why it failed:**

| | Oct | Nov |
|---|---|---|
| Only the timed-out CSP covered the customer, and it was blocked (`P51_COOLDOWN` or `INELIGIBLE_EXPOSURE_BAND`) | 203 (58%) | 46 (53%) |
| Other CSPs nearby, but all excluded (`PERMANENT_REFUSAL`: declined earlier; `P195_PING_PONG`: booking already bounced; load limit) | 145 | 38 |

- These exclusion meanings are read from the code names. They haven't been confirmed in the backend specs.
- **Takeaway:** this is a coverage gap, not a reassignment bug. Two possible levers:
  - Allow one more attempt with the same CSP in single-CSP areas, or escalate to ops.
  - Time out sooner than 4 days after the slot.

**Escalation pushes for "technician assigned, not arrived"** (CleverTap `pn_type`):

| Period | Push | Notes |
|---|---|---|
| Mid-Sep → about 26 Oct | `ES_INSTALL_TECHNICIAN_ASSIGNED_ESCALATION` | About 1,100–1,800 delivered per week |
| 27 Oct → 15 Nov | Nothing | |
| From about 16 Nov | 3 PM `install_not_started` nudge | 2,452 delivered in its first week |

- The slot-confirmed escalation is a different push. It stopped on 25 Sep.
- **October's 1,070 timed-out tasks:** the escalation reached 72% of them, but only 9.6% were opened.
- **November's 273:** 441 nudges were sent, 166 delivered and 20 opened.

**Headline numbers:**

| | October | 1–18 Nov |
|---|---|---|
| FPNs | 31,732 | 18,338 |
| CSP took the task | 34.6% | 38.7% |
| No response | 52.0% | 47.6% |
| FPN → installed | 20.2% | 19.9% |
| Bookings installed | 40.3% | 37.8% |

- **When the first CSP takes the booking:** about 54–57% are installed.
- **After one reassignment:** about 23–31% are installed.

**After a late install is freed: does another CSP install it? (11 Dec 2026)**

The release objective (section 7) is that a CSP installs or cancels fast so another CSP can take the booking. Late installs at CSPs on app 1.2.25 or later, each counted for 4 days from the day it became late (before 548; after 208, late from 4 to 7 Dec). SQL in `~/Projects/wiom-csp-adoption-tracker/analyses/missed-slot-objective/`.

| | Before | After |
|---|---|---|
| Decided within 24 hours of becoming late (install started or task ended) | 36% | 46% (clear) |
| Decided within 48 hours | 49% | 63% (clear) |
| Left untouched for 3 days until the system cancelled | 43% | 27% (clear) |
| CSP cancelled that customer's install | 30% | 45% (clear) |
| Installed by the same CSP | 20% | 25% (not clear) |
| Booking installed by any CSP within the 4 days | 23% | 26% (not clear) |

| Of the bookings the CSP cancelled or left to the system | Before (402) | After (150) |
|---|---|---|
| Offered to another CSP (at once, median 0 hours) | 60% | 57% |
| Accepted by another CSP | 31% | 29% |
| Installed by another CSP within the 4 days | 4% | 2% |

- Before the release, with weeks to finish, only 26 of 402 freed bookings (6.5%) were ever installed by another CSP. So deciding faster is working, and the hand-over to another CSP is weak and was weak before. The "why not reassigned" finding above (single-CSP coverage, other CSPs excluded) is the likely reason about 4 in 10 are never offered again; that link was not re-checked on these bookings.
- A booking keeps its `CONNECTION_ID` (`INSTALL_EXECUTION_CANDIDATES`) across CSPs. Checked against a hash of customer name and address: no install shows up under a new booking id.

## 6. Open ideas (not built)

| Idea | Status |
|---|---|
| Customer-outcome and escalation view as a click-through on "Timed out, task not moved" | Not built |
| A section on the Shipped features tab built around the release objective: how fast a late install is decided, and whether the booking is installed by another CSP; and rewording the "Impact so far" line that treats more CSP cancels as a concern | Proposed to the user on 11 Dec, not built. The numbers are in section 5 |
| Refresh exactly on time | GitHub's scheduler runs late; exact timing needs an external scheduler calling this repo's `refresh.yml` `workflow_dispatch` (not set up) |

## 7. Shipped features tab: the missed-slot sheet release tracker

**What shipped.** CSP app 1.2.25 (GROW-298) with the backend part GROW-296, released 3 Dec 2026 about 6 PM IST. When an install runs late (its slot day has passed, a technician is assigned, no work started), the app shows the CSP's owner or manager a bottom sheet with two choices: "install today" or "connection not possible". From 10 Dec an 11 AM reminder push (CleverTap campaign `1796800060`, `pn_type = ES_INSTALL_MISSED_SLOT_NUDGE`) goes to the owners of CSPs with a late install.

**Objective, in the user's words (11 Dec).** Get the customer internet fast. If a CSP cannot install, it should install or cancel fast so that another CSP takes the booking and installs. So a CSP cancelling a late install early is a good outcome on this tab, not a problem.

**Who is counted.** Every before and after number counts only CSPs whose owner or manager has been seen on app 1.2.25 or later (CleverTap `"CT App Version"`, three parts turned into a number, `>= 1002025`; role not TECHNICIAN). After the release a CSP counts from the day it was first seen on it; "before" is the same CSPs before they updated. Before = 19 Nov – 2 Dec, after = from 4 Dec, 3 Dec in neither, finished days only (a day is finished at 9 AM the next morning). Still all CSPs by design: the share of CSPs updated and the reach of the 11 AM push. 918 CSPs were on the new app on 11 Dec.

**Words used on the tab.**

| Word | Meaning |
|---|---|
| Late install | One ticket on one missed day (slot day + 1, + 2 or + 3). A ticket late for three days counts three times. The lower sections call it a missed slot day |
| The sheet | The pop-up on a late install; only owners and managers on the new app get it |
| Answer | By 9 AM the next morning the CSP promised "install today", cancelled that customer's install, or started the install |
| CSP cancelled that customer's install | The CSP ended the install themselves: cancelled, declined or reported failed. Never "dropped" (the user did not understand that word). System and customer cancels are not in it. Data keys are still `dropped` / `csp_closed` |
| Left untouched, cancelled by the system | Nobody acted; the system closed it on the fourth day after the slot day (`CSP_NO_SHOW`) |

**Sections, top to bottom** (page `grow298/page/index.html`, calcs `calcs.js`, drawings `app.js`):

| Section | Anchor | Dataset → calc |
|---|---|---|
| Impact so far (status lines for stakeholders) | `#impact` | several → draw `impact-rows` |
| Is it reaching CSPs? (three cards: have the app, the sheet appeared, the push) | `#rollout` | `app_updates`, `pre_post`, `push_campaign`, `feature_funnel` → `rollout` |
| Before vs after, for CSPs on the new app | `#pre-post` | `pre_post` → `pre_post_rows` |
| How CSPs behave when they get the sheet ("In short" + seven question cards) | `#behaviour` | `sheet_behaviour` → `behaviour` |
| Is visibility the problem? Do CSPs open a late install? (opened by late day 1/2/3, where installs get stuck, CSP by CSP, by install day) | `#ticket-opens` | `ticket_opens` → `ticket_opens_summary` |
| Booking FPN to install done: before vs after (the main tab's eight steps, within 5 days of the FPN) | `#fpn-funnel` | `fpn_funnel` → `fpn_funnel_steps` |
| 11 AM reminder push: impact table, day-by-day tracking chart, reach chart and table | `#push-trend` | `push_impact` → `push_impact_rows`, `push_impact_daily`; `push_campaign` → `push_daily` |
| Outcome (four cards) | `#outcome` | `ticket_days` → `answered_summary`; `removal_daily` → `removal_summary` |
| Delayed install tickets, step by step per day | `#ticket-funnel` | `ticket_funnel` (only `upd = true` rows) → `ticket_funnel_steps` |
| Funnel for CSPs on app 1.2.25 or later, with the 25 CSPs with the most delayed tickets | `#updated-funnel` | `updated_csps` → `updated_funnel`, `updated_csps_top` |
| Missed slot days and the CSP's answer, by day | `#answers-daily` | `ticket_days` → `answered_daily` |
| Share of tasks removed after technician assigned (by week or by day) | `#removed-weekly` | `removal_daily` → `removal_weekly` |
| What happens in the 3-day grace, by slot day | `#grace` | `slot_cohort` → `slot_summary` |
| Technical go-live checks (collapsed) and Definitions | `#golive`, `#definitions` | `app_version`, `backend_signals`, `app_events` → `golive` |

**The sixteen queries** (`grow298/sql/`): `01_ticket_days`, `02_removal_daily`, `03_slot_cohort`, `04_app_events`, `05_app_version`, `06_backend_signals`, `08_app_updates`, `09_feature_funnel`, `10_updated_csps`, `11_ticket_funnel`, `12_pre_post`, `13_sheet_behaviour`, `14_push_campaign`, `15_fpn_funnel`, `16_push_impact`, `17_ticket_opens` (07 was the helpline query, removed). To add one: write the SQL, add the dataset name to `G298_SETS` in `build_site.py` and to the fallback list in `refresh.yml`. Never give a calc the same name as its dataset.

**Rules the user set for this tab.**
- Plain metric names every stakeholder can read; every number has a "before" and a "so what".
- Only CSPs on app 1.2.25 or later; labels say "1.2.25 or later".
- No technician numbers; no metric the release is not aimed at; no "why it did not happen" diagnostics.
- Order: summary, before vs after and CSP behaviour first; day-by-day detail below them.
- Rupee figures per 100 tasks, not per day (the after period has fewer CSPs).
- Removed on the user's word and not to come back unasked: the Health card, CSP Helpline tickets, the event breakdown table, the all-CSP funnel, "Users updated" and "Reach" charts, the on-time-installs line, "sheet did not pop up" data, the "CSP dropped from the drilldown" row.

**Where it stood on 11 Dec 2026** (after = 4–10 Dec, 666 late installs at 189 CSPs; before 1,184 at 221):
- Answered by the next morning 23.8% → 46.4%; opened the late install 62% → 78%; called the customer 25% → 34%; install done that same day 8.6% → 11.6% (all clear).
- With the sheet (408 late installs): 34% promised "install today", 29% cancelled that customer's install, 3% started, 34% closed it without choosing. 142 promises, 46 installed the same day, 64 in the end.
- Late installs that ended: left untouched until the system cancelled 45% → 27%, CSP cancelled 29% → 45%, installed 21% → 24% (not clear).
- Booking FPN to install: 18.5% → 19.5% (not clear; FPNs from 4–6 Dec only).
- 11 AM push: reached phones from 10 Dec (49 of 56 CSP owners, 12 tapped). After one finished push day, late installs still waiting at 11 AM were answered 35.5% against 37.2% on days without the push: no clear effect yet.
- Against the objective: see "After a late install is freed" in section 5.

## Change log

- **16 Dec 2026: "Is visibility the problem? Do CSPs open a late install?" added to the Shipped features tab** (the user asked whether CSPs see missed-slot tickets, at ticket and CSP level, then: "yes, add it"). New query `grow298/sql/17_ticket_opens.sql` (dataset `ticket_opens`), calc `ticket_opens_summary`, draws `opens-*`, section `#ticket-opens` after the behaviour cards. Unlike the rest of the tab, each install is counted once, not once per late day, and only after its 3 late days are over. Only opens by the owner or a manager count (no technician numbers, by the user's rule); with technicians included 95% are opened, not 90%. First read (install days 3 – 12 Dec, 507 installs, 223 CSPs; before 454 at 186): opened the next day 62% → 77%, within 3 days 81% → 90%; got an action 50% → 76%, opened with no action 34% → 17%, never opened and no action 15% → 7%; CSPs that opened every one 74% → 86%. So visibility is not the main problem.
- **16 Dec 2026, refresh time:** the 15:07 IST run hit the 15-minute cap on this tab's data step (Metabase was slow; the step usually takes 2 – 4 minutes) and kept the older data. `ticket_opens` took 12 seconds on a quiet warehouse and 112 on a busy one. The mid-afternoon run took about 14 minutes on 14, 16 and 17 Dec, so on 18 Dec `grow298/build.py` was changed to run three queries at a time: all sixteen finished in about 4 minutes (12 minutes of query time).
- **11 Dec 2026: the push impact is tracked day by day** (the user: "keep tracking this push's impact in the dashboard"). Calc `push_impact_daily`, draw `push-impact-daily`: one bar per finished day from 4 Dec = share of late installs waiting at 11 AM that got an answer afterwards, with a "push starts" line on the first push day. `G298.bars` got a `markerLabel` option. The table and this chart fill in on every refresh; a new day lands after 9 AM the next morning.
- **11 Dec 2026: impact of the 11 AM reminder push added to the push section** (the user: "add impact of 11 AM push as well"). New query `grow298/sql/16_push_impact.sql` (dataset `push_impact`, one row per finished day x flagged x got x tapped), calc `push_impact_rows`, draws `push-impact-take`, `push-impact-rows`, `push-impact-note`; the section heading is now "11 AM reminder push: impact and day by day". Design: late installs at CSPs on 1.2.25+ that had no answer yet at 11:00 (the moment the push goes out), then what happened from 11:00 on; days without the push (4–9 Dec) against days with it (every late install that day, whether or not that CSP got it), z-test. The tapped vs not-tapped split is shown only as a note with a warning (tappers are the more active CSPs). First read, one finished push day (10 Dec, 76 late installs) against 486: opened after 11 AM 69.5% → 73.7%, answered after 11 AM 37.2% → 35.5%, installed that day 10.9% → 6.6%, all "too early to say"; tapped 10 of 17 answered, got-not-tapped 14 of 53. Fifteen queries now.
- **11 Dec 2026: "11 AM reminder push, day by day" moved down** (the user: "why is this above the behaviour and summary things?"). It is now its own section `#push-trend` after the Booking FPN to install funnel and before Outcome, not under the "Is it reaching CSPs?" cards. Rule of thumb for this tab: summary, before vs after and CSP behaviour come first; day-by-day detail goes below them.
- **11 Dec 2026: "Share of tasks removed after technician assigned" has a by-day view** (the user: "make this day wise as well"). A selector (`.g-rm`, state `G298.rm`) switches the chart between week created and day created (days from 19 Nov, release marker on 3 Dec); the by-day view also shows a day table, newest first (draw `removal-day-rows`, wrapper `#removal-day-wrap`). Same dataset `removal_daily`; a day is final when 8 days old, younger days are faded and marked "Still counting".
- **11 Dec 2026: two more charts removed from the Shipped features tab** (the user: "remove these as well"): "Users updated to 1.2.25 or later, running total" and "Reach: active app users on 1.2.25 or later, by day" (draws `updates-chart`, `version-chart`; calcs `updates_daily`, `version_daily`). The datasets `app_updates` and `app_version` stay, the reach cards and the go-live block read them. The user's screenshots that day showed cards already removed (Health, Helpline, the breakdown table, the all-CSP funnel): the browser was showing an old saved copy of the framed page. Fix: `build_site.py` now adds a build stamp to the frame address (`grow298/?v=...`) and to `calcs.js` / `app.js`, so a reload of the dashboard always gets the current page and scripts together.
- **11 Dec 2026: the Understanding issues tab is hidden for now** (the user: "remove understanding issues for this dashboard for now"). In `index.html` the tab button and the `#issues` page are wrapped in HTML comments, so the tab is gone from the dashboard and `#issues` in a link opens the first tab. Nothing was deleted: `build_site.py` still builds `docs/issues/`, `docs/issues/tree/` and `docs/issues/calls/`, and those pages stay reachable at their own addresses. To bring the tab back, remove the two comments.
- **11 Dec 2026: "dropped the install" is now "CSP cancelled that customer’s install"** (the user asked three times what "dropped" meant, then gave this wording). Changed in every label, sentence and definition on the Shipped features tab and in the "Shipped features terms" table on the Definitions tab. Meaning unchanged: the CSP ended the install themselves by 9 AM the next morning (cancelled, declined or reported failed); system and customer cancels are not in it. Data keys stay `dropped` / `csp_closed`. Do not bring "dropped" back on this tab.
- **11 Dec 2026: day-wise trend line for the 11 AM reminder push** (the user asked for it). Card `#push-trend` under the "Is it reaching CSPs?" cards: calc `push_daily` (from `push_campaign`), draws `push-trend` (three lines on one count axis: CSP owners with a late install, got the push on their phone, tapped it; the day still counting is drawn hollow with a dotted join and "so far" on its labels) and `push-trend-rows` (the same numbers as a table, newest first, with share who got it, share who tapped and logged out). Line colours are series 1 (blue) and series 5 (orange); blue with teal failed the palette check in dark mode. Read at 11:30 IST on 11 Dec: 8 Dec 55 picked / 0 got it, 9 Dec 51 / 0, 10 Dec 56 / 49 got it (88%) / 12 tapped, 11 Dec 56 / 3 so far.
- **11 Dec 2026: Shipped features tab: new "Booking FPN to install done: before vs after" funnel** (the user: "give me FPN to install done funnel pre vs post (>= 1.2.25) like the Installation full journey tab"). New query `grow298/sql/15_fpn_funnel.sql` (dataset `fpn_funnel`, two rows), calc `fpn_funnel_steps`, draws `fpn-funnel` and `fpn-take`, section `#fpn-funnel` between the CSP behaviour cards and Outcome. Same eight steps and state rules as `funnel.sql`. Before = FPNs sent 19 Nov – 2 Dec at CSPs on the new app today; after = FPNs sent from 4 Dec to a CSP already on 1.2.25 or later that day; 3 Dec in neither. A step counts within 5 days (120 h) of the FPN and only FPNs at least 5 days old are counted (a probe showed 98.8% of installs happen within 5 days, 92.7% within 3). First read (11 Dec): before 14,879 FPNs → 33.4% accepted → 27.0% technician assigned → 19.1% reached home → 18.5% installed; after 2,318 FPNs (4–6 Dec) → 35.5% → 29.8% → 20.1% → 19.5%. November on the main tab (all CSPs) is 36.9 / 28.2 / 19.7 / 19.0, so the shape agrees.
- **11 Dec 2026: every "after" number on the Shipped features tab now counts only CSPs on app 1.2.25 or later** (the user: "app version >= 1.2.25 for post, please update and check logic as well"). The lower sections used all CSPs on any app version. `01_ticket_days`, `02_removal_daily` and `03_slot_cohort` now join the same `ver` step as `12_pre_post` (owner or manager seen on `>= 1002025`): after = CSP updated on or before the day (ticket-days), by slot day + 1 (slot cohort and removal; created day when there is no slot day); before = the same CSPs. Check: ticket-days totals now equal the before vs after table exactly (before 1,184 / 282 answered / 102 installed; after 666 / 309 / 77 / 142 "install today" / 46 kept). The per-day step funnel (`ticket_funnel_steps`) keeps only `upd = true` rows and lost its "At 1.2.25 CSPs" column. The "All CSPs: delayed tickets since the release" card and its updated vs not-updated table are gone (calcs `feature_funnel_steps`, `feature_compare`; the `feature_funnel` dataset stays, `rollout` reads it). "Spend lost per day" became "spend lost per 100 tasks with a technician" (`spend_per_100_rs`), because the after period has fewer CSPs than the before period and a per-day rupee figure would look lower for that reason alone. Removed % before the release is now 5.4% (219 of 4,022, the same CSPs), not the all-CSP figure. Labels that read as exactly 1.2.25 now say "1.2.25 or later". Version logic checked on the data: every "CT App Version" is three-part; 1.2.25 to 1.2.29 pass, nothing older does, nothing on 1.2.25+ exists before 3 Dec; 918 CSPs are on the new app (3 on 3 Dec, 565 on 4 Dec, 251 on 5 Dec). Still all CSPs by design: the adoption share and the 11 AM push reach.
- **11 Dec 2026: removed from the Shipped features tab** (the user: "remove this", twice): the "Health" card, the "CSP Helpline tickets about installation and leads" card (query `07_helpline.sql`, calcs `helpline_summary` / `helpline_weekly`, dataset `helpline` all deleted) and the event breakdown table "How CSPs reached and answered the sheet, and what failed" (calc `breakdowns`; `app_events` stays, `golive` reads it). Also "Install finished that same day" → "Install done that same day" in the before vs after table and the sentence above it. Fourteen queries again (07 gone, 15 added).

- **10 Dec 2026: all "sheet did not pop up" data removed from the page** (the user: "remove this data, why would someone want it"). Gone: the "The sheet did not pop up" bar and the "why" list under question 1, the "without the sheet" comparison in the "In short" line, the "never saw the sheet" bar and note under question 6, and the pointer on the reach card. Question 1 now compares two bars only (sheet popped up / before the release), with one note giving the all-late-installs figure (47% vs 24%). The `nosheet` block and its helper steps were taken out of `13_sheet_behaviour.sql`; the query is kept as `09_why_sheet_did_not_show.sql` in the adoption-tracker analyses folder in case it is asked for again. The user also restated that the app version must be 1.2.25 or newer: every query already uses `>= 1002025` (checked 08–13), at CSP level (one owner or manager on it).
- **10 Dec 2026: no technician numbers in the "why the sheet did not pop up" list** (the user: "I don't want technician numbers"; second time this was said for this tab). Opens by a technician are now left out in `13_sheet_behaviour.sql` (`opn` keeps owner and manager only), so the 41 technician-only late installs fold into "No owner or manager opened the late install that day" (169 of 228); the rest is unchanged (41 older app, 15 already moved, 2 no backend line, 1 unexplained). The rollout card no longer quotes "never opened / opened without the sheet" counts, because those come from `pre_post` where an open by anyone at the CSP counts. Still counting anyone at the CSP, technicians included: the table rows "CSP opened the ticket that day" and "CSP called the customer from the app".
- **10 Dec 2026: why the sheet did not pop up, shown under question 1** (the user: "why sheet did not pop up? I am only looking at CSPs who have updated the app"). Every one of the 583 late installs (4–9 Dec) is at a CSP that counts as updated, but the CSP counts once ONE owner or manager is on 1.2.25+. Of the 228 without the sheet, by the first reason that applies: 128 nobody at the CSP opened the late install that day; 41 only a technician opened it (the sheet is for owner and manager); 41 the owner or manager who opened it was on an older app; 15 the install had already started or been dropped when it was opened; 2 the backend wrote no missed-slot line that morning; 1 opened on the new app while still late with no sheet recorded. So when an owner or manager on the new app opened a late install, the sheet appeared 355 of 356 times: the app works, the gap is opening and who opens. New block `nosheet` in `13_sheet_behaviour.sql` (CTEs `line`, `opn`, `op`, `ns`; the 9 AM line = `INSTALL_ATTENTION_EVENT_LOG` reason `INSTALL_SLOT_MISSED_DAY1 / DAY2 / LAST_DAY`), drawn as a list in `beh-response`; the rollout card points to it.
- **10 Dec 2026: the on-time-installs line and card were removed from the behaviour section** (the user: "we are not solving this", the release is about answering late installs, not about installing on the install day). Gone: the sixth "In short" line and card 8 with its chart (`beh-ontime`). The `ontime` / `ontime_day` blocks are still in `13_sheet_behaviour.sql` and the dataset, unused. Card 1's answer was rewritten because the user could not tell what "About 2 in 3 answer. Without the sheet, about 1 in 5. Before the release about 1 in 4" meant: it now names the three groups (sheet popped up / did not pop up / before the release, no sheet at all) and a note says the first two are not a clean comparison (the sheet only appears when a CSP opens the late install, and those CSPs are the more active ones), so the fair before and after is all late installs together (47% vs 24% on 10 Dec).
- **10 Dec 2026: the "CSP dropped from the drilldown" row was removed from the before vs after table** (the user asked for it). The `pre_post_rows` calc still returns it, because the Impact "Watch" line reads it; the table drawing skips `key === 'csp_closed'`. The sentence in behaviour card 1 that pointed to "the table above" for drops was shortened.
- **10 Dec 2026: the 11 AM reminder is now counted on phones (CleverTap push campaign 1796800060).** The user gave the campaign id. Read at 11:30 IST on 10 Dec (event data through 11:06): the campaign's first send was 10 Dec 11:01 (`pn_type = ES_INSTALL_MISSED_SLOT_NUDGE`, deep link INSTALL_TASK_DRILLDOWN, owners only). The backend run has written one `EsInstallMissedSlotNudge` outbox record per CSP owner every day since 8 Dec (55 / 51 / 56), **but on 8 and 9 Dec no push reached any phone** (no `pn_delivered` of this type at all), so the card that said "live since 8 Dec, 106 reminders sent" was counting backend events, not pushes. New query `grow298/sql/14_push_campaign.sql` → dataset `push_campaign` (per day: backend CSPs, push_due, delivered, tapped, logged out, due/not-due delivered; matched by CSP and day; found by pn_type so a recreated campaign is still counted); the `rollout` calc reads it instead of `backend_signals`, and the rollout card and the Impact "Live" line now speak of pushes on phones. Five minutes after the first send: delivered to 16 of 56 CSPs (18 devices), 3 logged out, 0 taps yet. **Finding to pass to whoever set up the campaign:** the backend marks `push_due = true` only for CSPs who have not opened the late install since its first missed-slot line (25 of 56 on 10 Dec), and the design says the push is withheld otherwise; yet 11 of the 16 CSPs reached had `push_due = false` and only 5 of the 25 due ones had it so far, so the campaign does not appear to filter on `push_due` (inferred from the data; the campaign set-up in CleverTap was not looked at). The effect of the push on answers can be read from 11 Dec after 9 AM (late installs of 10 Dec, pushed vs not). `push_campaign` was added to `G298_SETS` and the workflow's fallback list.
- **10 Dec 2026: Calls to Tickets page counts tickets like the Tree and the Issue Lens** (the user said yes to matching them). It showed 102 bugs and 45 requests where the other two pages show 104 and 43: two tickets filed as "understanding" with root cause "business request" (BUG-700, BUG-708) were a request on the Calls page. Fixed at the source, `~/Projects/csp-issue-lens/calls/build_calls_vs_tickets.py`: a ticket is a request only when it was filed as a feature request or request (`kind(..., ticket=True)`); a call has no "filed as", so a business-request call stays a request. Tickets also keep the tree's root-cause name "No issue / CSP error" (`TRCMAP`); calls keep "No issue / misrouted". Call counts did not move (1,567 call issues, 287 tickets; Money & payouts tickets now 37 bugs and 8 requests). The page footnote states the rule and names the three topics that carry a wider name on the Calls page than on the tree (Login / app access, Seva Stithi rating optical power & speed, Customer recharge plan & helpline); those names were left as they are because calls cover more than the tickets did. Public copy regenerated with `issues/make_public_data.py`: only `issues/calls/cvt_tickets.json` and `issues/calls/page.html` changed.
- **9 Dec 2026: whole-dashboard consistency and plain-word pass** (the user: remove inconsistencies end to end and make every tab readable the way the Shipped features tab is). Every tab was read on the live site and its numbers added up; the overview, daily tracker, deep dive, findings and month tabs agree internally and with each other. Fixed: (1) **"FPN shown" was smaller than "tapped + closed"** on the October tab (18,985 shown vs 22,269 acted on) because it counted only the `fpn_delivered` event; `shape.py` (and the october/november copies) now sets shown = tapped, closed or seen, and the two fixed month snapshots were corrected in place (Oct 26,570 = 83.7%, Nov 27,819 = 89.8%; the live tab moves from 4,705 to 4,706 at the next refresh). (2) The **"no response" deadline** text said "about 16 hours" everywhere; the data shows half expired within about 16 h in October, 14 h in November and 3 h in early December, so the fixed figure was removed from the reason text and the Definitions row gives all three. (3) The **reschedule note** read backwards when no CSP on 1.2.18 rescheduled; it is now drawn by `cversionnote` and hidden at 0. (4) The **day-by-day chart** repeated date labels when the window had few days. (5) The daily-tracker check "Reached customer home → installed" (87.7%, tasks due yesterday) sat next to the day's funnel (97.5%, all installs) with a description that did not say which; `flags.py` now says "of tasks due yesterday". (6) Shipped tab said the system cancels "3 days after" the install day while the other tabs say "four days after the slot day"; all now say "on the fourth day after". Plain words: a "Words used on every tab" line under the status bar (booking, FPN, task, slot day, typical time), an "In short: out of every 100 Booking FPNs" block (`inshort`) on the overview and both month tabs, "Typical time" instead of "Median", "9 in 10 within" instead of "p90", "points" instead of "pts", everyday sub-lines on the journey steps (`BJ.plainDetail`, display only, data labels unchanged), FPN reach labels without "push"/"popup", plain wording for the off/watch rule and the usual range, and a "Shipped features terms" table on Definitions that ties install day = slot day and "left untouched, cancelled by the system" = "system timeout, task not moved". **Not changed, needs the user's word:** the Understanding-issues pages disagree with each other (Calls page: 102 bugs and 45 requests; Tree and Issue Lens: 104 bugs and 43 requests, because 2 tickets filed as "understanding" with root cause "business request" are a request on one page and a bug on the other; also "No issue / misrouted" vs "No issue / CSP error", and two topic names differ). Those pages are generated from `~/Projects/csp-issue-lens`, where a rename is already on hold.
- **9 Dec 2026: cross-section consistency check of the Shipped features tab** (the user asked whether any data conflicts). Counts shared by sections agree (494 late installs = 298 with the sheet + 196 without; 109 promises, 34 kept; 232 answered; 57 installed the same day; 106 reminders; 907 CSPs). Three real inconsistencies were fixed: (1) "How a late install ends" counted tickets that entered the window only on day +2 or +3, which over-counts the ones that end removed; it now counts only tickets late on the morning after the install day (before = install days 18-29 Nov, after = from 3 Dec, removal time passed): removed by the system 44.9% to 28.6%, dropped by the CSP 28.5% to 45.6%, installed 20.6% to 24.5% (not clear). The old cut said 48.9% to 35.7%; the new "before" now sits close to the Missed slots table (43.7%, all CSPs). (2) The Updated vs not-updated table included 3 Dec although the page says the release day is in neither period; `feature_compare` now starts 4 Dec (not updated: 165 to 64 ticket-days). (3) Whole percentages were rounded twice (24.49% to 24.5 to "25%" in a sentence, "24%" on the bar); the `behaviour` calc no longer rounds and Impact computes from counts. Labels were added where two honest numbers differ by base: the "install today answers kept" Outcome card is all CSPs (115 promises vs 109 at CSPs on the new app; the 6 extra are at CSPs the page does not count as updated, cause not checked), card 1 says a promise that is dropped the same day counts as a promise there and as dropped in the table (19 of them), and the Impact "too early" line on system cancels points to question 5. Not conflicts, by design: the removal "before" figure (5.7%) still moves until 10 Dec because tasks created on 2 Dec are not 8 days old yet; the "Funnel for CSPs on app 1.2.25" counts from each CSP's update moment and includes today's unfinished day (583 ticket-days, 127 promises). The last chart prints its bar labels without the % sign down to 15px bars (`topMin`).
- **9 Dec 2026: "Impact so far" rewritten in the same plain style**, and one word for one thing across the page: **answer** (not "respond") = by the next morning the CSP promised “install today”, dropped the install, or started it. Impact lines use whole percentages (`G298.P0`), counts for promises ("promised 83 times and installed 26 the same day"), "cancelled by the system" instead of "system removals", "11 AM reminder" instead of "push events", and "small enough to be chance" instead of "within chance". The system-cancel line keeps one decimal because it is read against the 5% target.
- **9 Dec 2026: "How CSPs behave when they get the sheet" section** (the user: the CEO wants to understand CSP behaviour with the sheet: what they do with it, how often they get it, whether they learn, whether a promise becomes an install, whether installs start happening on time). New query `grow298/sql/13_sheet_behaviour.sql` → dataset `sheet_behaviour` (long format, one row per block × group, aggregates only), calc `behaviour` (never name a calc like its dataset), drawings `beh-summary`, `beh-response`, `beh-daily`, `beh-exposure`, `beh-promise`, `beh-final`, `beh-practice`, `beh-ontime` in `app.js` (helpers `G298.beh`, `G298.split` flat 100% bars with a value line under each, `G298.z`, `G298.readOf`). Sections `#behaviour` ("In short", six status lines written from the data) and `.g-beh` (eight question cards; `beh-matter` was split out of `beh-final`) sit between "Before vs after" and "Outcome". After the user asked whether every stakeholder could understand it, the section was rewritten in everyday words: three terms defined once at the top (late install, the sheet, dropped), every card opens with a one-line answer in bold, sentences use whole percentages and "about 2 in 3" (`G298.inN`, `G298.P0`), "promised “install today”" instead of "said", "did nothing" instead of "no answer", "left untouched until the system cancelled it" instead of "removed by the system". `sheet_behaviour` was added to `G298_SETS` in `build_site.py` and to the fallback list in `refresh.yml`. Values on 9 Dec (late installs 4–8 Dec, 494, sheet on 298): with the sheet 66.1% answered (36.2% "install today", 28.2% dropped, 33.9% closed the sheet), without it 17.9%, before 23.8%; 131 CSPs shown the sheet, 62 on two or more late installs, about 2.2 views per late install per day; 109 "install today" answers: 31.2% installed that day, 46.8% in the end, 27.5% dropped later, 17.4% removed by the system; late tickets that ended: removed by the system 48.9% → 35.7% (clear), dropped by the CSP 26.7% → 40.8% (clear), installed 18.8% → 21.9% (not clear); same 54 CSPs first sheet day vs later days: answered 52.7% → 62.6% (not clear yet); installs due on a day and finished that day 70.7% → 66.9% (lower; cannot be pinned on the sheet, almost all installing CSPs are on the new app so there is no comparison group). Do not split on-time installs by "shown the sheet vs not": a CSP is shown the sheet because it had a late install, so that split is biased by construction.
- **9 Dec 2026: plain-word metric names in the before vs after table** (the user: a stakeholder cannot read "Tickets × missed days"). The top sections (header line, Impact so far, Is it reaching CSPs, Before vs after) now say **late install** for one ticket on one missed day; the sections below keep the team term "missed slot day" and the Outcome note says the two are the same. Each table row has a plain label plus a one-line meaning (`help` on `pre_post_rows`), each percentage shows "n of N" under it, the columns are "What we measure / Before the release / After the release / Change / Is the change real?", the read is "Clearly higher / Clearly lower / Too early to say / New, nothing to compare" (mapped in the drawing; the calc field `read` keeps its old values because `impact-rows` tests it), and the exact T+1/T+2 rules sit in a collapsed "Exact counting rules" block. The user renamed "CSP closed the ticket" to **"CSP dropped from the drilldown"** (cancel or failure report by the CSP from the ticket drilldown); the Impact line says "dropped" too.
- **8 Dec 2026: the header line uses the same figures as "Impact so far".** The live header sentence read from `answered_summary` (all CSPs, any app version: 44.7% vs 23.3%) while "Impact so far" reads from `pre_post_rows` (CSPs on 1.2.25+: 46.1% vs 23.8%), so two close but different numbers sat at the top. The header now reads `pre_post_rows` (`id=ticket_days.answered`). The Outcome card that still uses `answered_summary` is titled "…, all CSPs" and says why it is a little lower.
- **8 Dec 2026: "Go-live checks" replaced by "Is it reaching CSPs?"** (the user: raw go-live counts add no value for a stakeholder; every card must say what it was before and what it means). Three cards drawn by `rollout-cards` from the calc `rollout`: CSPs that have the new app (share of CSPs active in 7 days, how many are left, share of missed install days at updated CSPs), missed install days where the sheet was shown (with why not for the rest: never opened / opened without the sheet), and the 11 AM reminder push (owners sent on the latest day, live since). The old five technical cards are kept, collapsed, as "Technical go-live checks (for the team)" above the definitions (`<details id="golive">`). The 11 AM push first fired on 8 Dec 2026 (55 CSP owners).
- **8 Dec 2026: "Impact so far" summary at the top of the Shipped features tab** (first section, above the go-live checks; the user asked for a short stakeholder summary). Five lines, each with a status tag (Working / Watch / Not yet / Too early / Not live) and one plain sentence, written by the drawing `impact-rows` in `grow298/page/app.js` from live numbers: `pre_post_rows` + `pre_post` (answers, closed by CSP, "install today" kept, installed the same day), `removal_summary` (system removals, readable once tasks created after the release are 8 days old) and `golive.nudge_records` (11 AM push). The wording switches with the data, so do not hard-code numbers there.
- **8 Dec 2026: the before vs after section counts only per ticket per missed day.** The user did not want the "per task with a technician" group, so it was removed from the page, the calc and `12_pre_post.sql` (system removals stay in the Outcome cards below). The section now spells out its two definitions: one row counts one ticket on one missed day (T+1, T+2, T+3 after slot day T; a ticket open all three days counts three times; not per CSP), and "Answered by next 9 AM" means by 9 AM on the day after the missed day (for T+1 the cut-off is 9 AM on T+2). A "CSPs these tickets belong to" row was added. Values on 8 Dec (after = 4–7 Dec): 1,184 → 401 ticket-days, answered 23.8% → 46.1%, installed the same day 8.6% → 10.7% (no clear change).
- **7 Dec 2026: Shipped features tab has a "Before vs after, for CSPs on app 1.2.25 or newer" section** (first section after the go-live checks; the user asked for every after number to be limited to CSPs on 1.2.25+). Source `grow298/sql/12_pre_post.sql` → dataset `pre_post` → calc `pre_post_rows` (never name a calc the same as its dataset: the stand-in runtime then loops forever) → drawing `prepost-rows`. Two groups: per missed slot day (before 19 Nov – 2 Dec at the same CSPs, after from 4 Dec on days the CSP was already updated, finished days only) and per task with a technician by slot day (before slot days 19 Nov – 1 Dec, after slot days from 3 Dec, shown once final on slot day +4). The Read column is a two-proportion test at 95%. First values: answered 23.9% → 44.8%, closed by the CSP 13.8% → 24.0%, installed the same day 8.6% → 9.7% (no clear change), removed by the system 6.6% → 6.7% (one final slot day).
- **1 Dec 2026: November tab.** A fixed view of the whole month (tasks created 1–30 Nov), next to October under "Installation full journey" (`#november`, `n_` datasets, `docs/data/b2i_nov_snapshot.json`). Built from the Overview queries with fixed dates (`november/`), so the workflow never re-runs it. Taken 1 Dec 13:19 IST: 30,978 FPNs, 5,883 installs (19.0%), 15,567 bookings (37.8% installed); 455 tasks (1.5%) were still open, so the install share can rise to about 20% at most. The first 21 days match the Overview (20,919 tasks). **Rebuild once after about 10 Dec** (command in `november/README.md`) so the late-November tasks have ended, then remove the "had not ended yet" note if it reads 0.
- **1 Dec 2026: two install counts on the month tabs.** The October and November tabs follow the FPNs sent in the month to their end, so their install count includes installs done in the next month (Oct 6,394, of which 287 in Nov; Nov 5,883, of which 21 in Dec at snapshot time). The user wants the calendar count shown too: installs that happened in the month, by install date, the same number as the Daily tracker's month view (**Oct 6,236, Nov 6,150**). Each month tab now has a first tile "Installs that happened in <month>", the old tile reads "Installs from FPNs sent in <month>", and a note explains both. Fields `month_installs`, `month_installs_own`, `month_installs_earlier`, `installed_after_month` are added to `o_summary` and `n_summary` by `november/month_installs.py` (`month_installs.sql`).
- **30 Nov 2026: the day's funnel is counted per booking.** `t_activity.sql` counts distinct bookings (connections) at each step for each day, week and month (its own grain rows, so weeks and months are not sums of days), and keeps the per-task counts in `*_tasks` columns. On 29 Nov: 1,317 FPNs went to 762 bookings (565 of them new that day); accepted 382 bookings (388 tasks); the later steps are the same per booking and per task. The Daily tracker's funnel, the trend chart, the "All periods" table and the three activity checks in `flags.py` use the per-booking numbers. "Where yesterday's installs came from" (`y_lag.sql`) is still per installing task.
- **30 Nov 2026: both levels are shown.** Yesterday's funnel draws two bars per step (per booking, and a lighter per-task bar) with both percentages; the trend chart and the "All periods" table have a "Per booking / Per task" switch (`window.YT.level`, `YT_LV()` maps a field to its `_tasks` twin). `activity.py` writes `act_*_tasks` and `act_*_tasks_pct` on the trend rows and `task_count`, `pct_of_below_tasks`, `pct_of_offered_tasks` on the funnel rows.
- **30 Nov 2026: "i" buttons on every metric.** A small i sits beside each metric name on every tab (headline numbers, funnel steps, card and section titles, table headers, groups, legends, daily checks). A click opens what it means, with a link to the Definitions tab. The last `<script>` in `index.html` builds one glossary from the Definitions tables, `BJ_REASON_HELP`, each check's own description in `y_flags`, and `BJ_INFO_EXTRA` (new wording for names that had none; `BJ_INFO_ALIAS` for other spellings), then attaches the buttons and re-attaches them after every redraw. To cover a new metric, add its on-screen name and meaning to `BJ_INFO_EXTRA`. The framed pages (Shipped features, Understanding issues) are separate pages and are not covered.
- **30 Nov 2026: "Supposed to be installed yesterday"** moved below the "Tasks due on the day" chart and shows three groups (no separate Late group; bookings installed after the slot day are one row inside Delayed when there are any).
