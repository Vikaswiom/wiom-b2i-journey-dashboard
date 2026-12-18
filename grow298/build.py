"""Data for the GROW-298 missed-slot sheet release tracker (Shipped features tab, docs/grow298/).

Runs every grow298/sql/*.sql on Metabase (Snowflake, db 113) and writes <out>/<dataset>.json (dataset = file name
without its number prefix) plus <out>/asof.json. Aggregate counts only. Nothing is written unless every query
succeeds and passes a sanity check, so the site keeps its last good files.
Usage: python3 grow298/build.py [out dir, default grow298/data]"""
import concurrent.futures, datetime as dt, glob, json, os, subprocess, sys, time, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'data')
key = os.environ.get('METABASE_API_KEY') or subprocess.check_output(['security', 'find-generic-password', '-s', 'wiom-metabase-api-key', '-w']).decode().strip()
base = os.environ.get('METABASE_URL', 'https://metabase.wiom.in').rstrip('/')

def q(sql, tries=3):
    body = json.dumps({"database": 113, "type": "native", "native": {"query": sql}}).encode()
    for i in range(tries):
        try:
            req = urllib.request.Request(base + '/api/dataset', data=body, headers={'x-api-key': key, 'Content-Type': 'application/json'})
            r = json.load(urllib.request.urlopen(req, timeout=540))
            if r.get('error') or r.get('status') == 'failed': raise RuntimeError(str(r.get('error'))[:300])
            cols = [c['name'].lower() for c in r['data']['cols']]
            return [dict(zip(cols, row)) for row in r['data']['rows']]
        except (urllib.error.URLError, ConnectionError, TimeoutError, RuntimeError):
            if i == tries - 1: raise
            time.sleep(20 * (i + 1))

# Three queries at a time: one after another took about 14 minutes when Metabase was busy, against a 15-minute cap.
def one(p):
    t = time.time(); rows = q(open(p).read())
    print(f'{os.path.basename(p)[3:-4]}: {len(rows)} rows in {time.time() - t:.0f}s', flush=True)
    return rows
paths = sorted(glob.glob(os.path.join(HERE, 'sql', '*.sql')))
t0 = time.time()
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    res = dict(zip([os.path.basename(p)[3:-4] for p in paths], pool.map(one, paths)))
print(f'all queries in {time.time() - t0:.0f}s')
bad = [n for n in ('ticket_days', 'removal_daily', 'slot_cohort', 'app_version') if len(res.get(n, [])) < 10]
if bad: sys.exit('not writing GROW-298 data, too few rows in: ' + ', '.join(bad))
os.makedirs(out, exist_ok=True)
for n, rows in res.items():
    json.dump(rows, open(os.path.join(out, n + '.json'), 'w'), separators=(',', ':'), default=str)
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).replace(microsecond=0)
json.dump({'generated_at': now.isoformat()}, open(os.path.join(out, 'asof.json'), 'w'))
print('wrote', len(res), 'datasets to', out)
