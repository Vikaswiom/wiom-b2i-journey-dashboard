"""Data for the unanswered-bookings tracker (vikashpd.github.io/unanswered-bookings-tracker).

Runs unanswered_tracker.sql (install tasks that reached Technician Assigned, by slot day, from 1 Oct 2026)
and writes the JSON that the tracker copies every 3 hours from this site (data/unanswered_tracker.json).
Aggregate counts only. A partial or odd result is never written, so the site keeps its last good file.
Usage: python3 unanswered_tracker.py [output path, default unanswered_tracker.json]"""
import datetime as dt, json, os, subprocess, sys, urllib.request
key = os.environ.get('METABASE_API_KEY') or subprocess.check_output(['security','find-generic-password','-s','wiom-metabase-api-key','-w']).decode().strip()
base = os.environ.get('METABASE_URL', 'https://metabase.wiom.in').rstrip('/')
out_path = sys.argv[1] if len(sys.argv) > 1 else 'unanswered_tracker.json'
sql = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'unanswered_tracker.sql')).read()
req = urllib.request.Request(base + '/api/dataset', data=json.dumps({"database":113,"type":"native","native":{"query":sql}}).encode(), headers={'x-api-key':key,'Content-Type':'application/json'})
r = json.load(urllib.request.urlopen(req, timeout=540))
if r.get('error') or r.get('status') == 'failed': sys.exit('tracker query failed: ' + str(r.get('error'))[:300])
cols = [c['name'].lower() for c in r['data']['cols']]
F = ['assigned', 'installed', 'csp_reason', 'customer_cancelled', 'no_answer', 'open_now']
missing = [c for c in ['d'] + F if c not in cols]
if missing: sys.exit(f'tracker query is missing columns {missing}')
rows = sorted(({'d': str(x[cols.index('d')])[:10], **{f: int(x[cols.index(f)] or 0) for f in F}} for x in r['data']['rows']), key=lambda row: row['d'])
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).replace(microsecond=0)
bad = []
if len(rows) < 50: bad.append(f'only {len(rows)} slot days')
if rows and rows[0]['d'] != '2026-10-01': bad.append('first slot day is ' + rows[0]['d'])
if rows and rows[-1]['d'] < (now.date() - dt.timedelta(days=3)).isoformat(): bad.append('latest slot day is ' + rows[-1]['d'])
if len({row['d'] for row in rows}) != len(rows): bad.append('a slot day appears twice')
if any(row['assigned'] <= 0 or row['no_answer'] > row['assigned'] or min(row[f] for f in F) < 0 for row in rows): bad.append('counts that do not add up')
if bad: sys.exit('not writing tracker data: ' + '; '.join(bad))
os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
with open(out_path + '.tmp', 'w') as f:
    json.dump({'generated_at': now.isoformat(), 'source': 'Wiom Metabase (Snowflake): install tasks that reached Technician Assigned, grouped by slot day', 'rows': rows}, f, indent=1)
os.replace(out_path + '.tmp', out_path)
print(out_path, len(rows), 'slot days,', rows[0]['d'], 'to', rows[-1]['d'])
