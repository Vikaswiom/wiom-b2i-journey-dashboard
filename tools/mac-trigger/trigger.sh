#!/bin/bash
# Starts the B2I dashboard refresh from this Mac when the data on the live site is 3 or more hours old.
# Runs every 30 minutes while the Mac is awake, and once when it wakes (launchd, see the .plist beside this file).
# It does not collide with GitHub's own schedule:
#   - it does nothing while the data is under 3 hours old (whoever refreshed it),
#   - it does nothing while a refresh is already running or queued,
#   - it waits at least 90 minutes between its own starts,
#   - and a scheduled run on GitHub skips itself when the data is under 2.5 hours old.
# Uses the GitHub login already on this Mac (gh). No token is stored here.
REPO="Vikaswiom/wiom-b2i-journey-dashboard"
URL="https://vikaswiom.github.io/wiom-b2i-journey-dashboard/data/b2i_yesterday_snapshot.json"
MAX_AGE_MIN="${MAX_AGE_MIN:-180}"
MIN_GAP_MIN="${MIN_GAP_MIN:-90}"
# DRY_RUN=1 logs what it would do without starting anything (used to test the job)
DIR="$HOME/Library/Application Support/b2i-refresh-trigger"
LOG="$HOME/Library/Logs/b2i-refresh-trigger.log"
STATE="$DIR/last_trigger"
GH="$(command -v gh || echo /opt/homebrew/bin/gh)"
export LC_ALL=C PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
mkdir -p "$DIR"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
# keep the log short
[ -f "$LOG" ] && [ "$(wc -l < "$LOG")" -gt 600 ] && tail -n 300 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"

# 1. how old is the data on the site? (the network can take a moment after wake)
SNAP=""
for i in 1 2 3 4 5 6; do
  SNAP=$(curl -fsS --max-time 40 "$URL?t=$(date +%s)" 2>/dev/null | grep -o '"snapshot": *"[^"]*"' | head -1 | sed 's/.*: *"//; s/"$//')
  [ -n "$SNAP" ] && break
  sleep 10
done
if [ -z "$SNAP" ]; then log "skip: could not read the dashboard data (no network?)"; exit 0; fi
EPOCH=$(date -j -f "%Y-%m-%dT%H:%M%z" "$(echo "$SNAP" | sed -E 's/([+-][0-9]{2}):([0-9]{2})$/\1\2/')" +%s 2>/dev/null)
if [ -z "$EPOCH" ]; then log "skip: could not read the data time ($SNAP)"; exit 0; fi
NOW=$(date +%s); AGE=$(( (NOW - EPOCH) / 60 ))
if [ "$AGE" -lt "$MAX_AGE_MIN" ]; then log "ok: data is $AGE min old ($SNAP), nothing to do"; exit 0; fi

# 2. is a refresh already running or queued? (pushes only publish the page, they do not count)
ACTIVE=$("$GH" run list --repo "$REPO" --workflow refresh.yml --limit 10 --json status,event -q '[.[] | select(.status != "completed" and .event != "push")] | length' 2>/dev/null)
if [ -z "$ACTIVE" ]; then log "skip: GitHub not reachable or not signed in (gh)"; exit 0; fi
if [ "$ACTIVE" -gt 0 ]; then log "skip: data is $AGE min old but a refresh is already running"; exit 0; fi

# 3. did this Mac start one recently?
if [ -f "$STATE" ]; then
  LAST=$(cat "$STATE"); GAP=$(( (NOW - LAST) / 60 ))
  if [ "$GAP" -lt "$MIN_GAP_MIN" ]; then log "skip: data is $AGE min old, but this Mac started a refresh $GAP min ago"; exit 0; fi
fi

# 4. start it
if [ -n "$DRY_RUN" ]; then log "DRY RUN: would start a refresh (data is $AGE min old, no refresh running)"; exit 0; fi
if "$GH" workflow run refresh.yml --repo "$REPO" >/dev/null 2>&1; then echo "$NOW" > "$STATE"; log "STARTED a refresh: data was $AGE min old ($SNAP)"
else log "FAILED to start a refresh (gh workflow run)"; fi
