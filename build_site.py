"""Build docs/index.html (GitHub Pages) from index.html, the one source page also used by the claude.ai artifact."""
import json, re, time
# Build stamp added to the framed pages and their scripts, so a browser never mixes an old saved page or script with new data.
STAMP = time.strftime('%Y%m%d%H%M', time.gmtime())
st=json.load(open('state.json'))
files={ds:'data/'+fname for fname,ent in st['files'].items() for ds in ent['datasets']}
page=open('index.html').read().replace('<meta name="dash-one-writer">\n','')
head='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CSP Booking-to-Install Journey</title>
<meta name="robots" content="noindex, nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap">
<style>
:root { color-scheme: light;
  --color-bg: #fbfbfa; --color-fg: #1f1e1c; --color-fg-muted: #6b6862; --color-panel: #ffffff; --color-border-line: #e4e2dc;
  --color-ok: #2f8f5b; --color-warn: #c47a12; --color-bad: #c6403a;
  --series-1: #3a6fd8; --series-2: #8a5cc7; --series-3: #1c9aa8; --series-4: #c75c8a;
  --cds-chart-muted: #b9b5ad; --cds-chart-grid: #ebe9e3; --cds-chart-axis: #c9c6be; --cds-text-secondary: #6b6862;
  --cds-surface-popover: #ffffff; --cds-border: #dcd9d2; --cds-shadow-popover: 0 6px 24px rgba(0,0,0,.12);
  --font-anthropic-sans: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif; --font-anthropic-serif: "Source Serif 4", Georgia, serif;
  --cds-font-size-caption: 12px; --cds-font-size-body: 14px; --cds-font-size-heading: 18px; --cds-font-size-title: 30px; --cds-font-weight-medium: 600;
  --cds-gap-xs: 4px; --cds-gap-sm: 8px; --cds-gap-md: 14px; --cds-gap-lg: 20px; --cds-gap-xl: 32px;
  --cds-pad-xs: 4px; --cds-pad-sm: 8px; --cds-pad-md: 12px; --cds-pad-lg: 18px; --cds-pad-xl: 24px; --cds-radius: 10px;
  --cds-dur-slow: 500ms; --cds-ease-out: cubic-bezier(.2,.8,.2,1); }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark;
  --color-bg: #161615; --color-fg: #ecebe7; --color-fg-muted: #a09c94; --color-panel: #1f1f1d; --color-border-line: #33322f;
  --color-ok: #5cc28a; --color-warn: #e0a24a; --color-bad: #ec6d66;
  --series-1: #7aa2f0; --series-2: #b48ee6; --series-3: #4cc4d1; --series-4: #e88ab3;
  --cds-chart-muted: #5d5a54; --cds-chart-grid: #2b2a27; --cds-chart-axis: #45433f; --cds-text-secondary: #a09c94;
  --cds-surface-popover: #262624; --cds-border: #3a3936; --cds-shadow-popover: 0 6px 24px rgba(0,0,0,.5); } }
html, body { margin: 0; background: var(--color-bg); color: var(--color-fg); font-family: var(--font-anthropic-sans); font-size: 14px; }
#dash-root { max-width: 1200px; margin: 0 auto; padding-block: 24px 48px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
[hidden] { display: none !important; }
.dash-select { font: inherit; font-size: 13px; color: var(--color-fg); background-color: var(--color-panel); border: 1px solid var(--color-border-line); border-radius: 8px; padding: 6px 10px; }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
<script>window.__DASH_FILES__ = '''+json.dumps(files)+''';</script>
<script>'''+open('site_shim.js').read()+'''</script>
</head>
<body>
<div id="dash-root">
'''
assert page.count('data-src="grow298/"') == 1
page = page.replace('data-src="grow298/"', 'data-src="grow298/?v=' + STAMP + '"')
open('docs/index.html','w').write(head+page+'\n</div>\n</body>\n</html>\n')
print('docs/index.html', len(head+page), 'bytes;', len(files), 'datasets')

# "Understanding issues" tab: the CSP Issue Lens page, built as its own page (docs/issues/) and shown in a frame.
# Same head as above with its own title, datasets and runtime stand-in. Its data is static (issues/tickets.json).
import os, shutil, glob
os.makedirs('docs/issues/data', exist_ok=True)
ihead = head.replace('<title>CSP Booking-to-Install Journey</title>', '<title>CSP Issue Lens</title>') \
    .replace(json.dumps(files), json.dumps({'tickets': 'data/tickets.json'})) \
    .replace(open('site_shim.js').read(), open('issues/shim.js').read()) \
    .replace('--cds-chart-muted: #b9b5ad;', '--cds-chart-muted: #b9b5ad; --cds-chart-status-critical: #c6403a;') \
    .replace('--cds-chart-muted: #5d5a54;', '--cds-chart-muted: #5d5a54; --cds-chart-status-critical: #ec6d66;')
assert 'issues' not in head and 'tickets.json' in ihead and 'dash.calc' not in head and 'calc:' in ihead and ihead.count('status-critical') == 2
ipage = open('issues/index.html').read().replace('<meta name="dash-one-writer">\n', '')
open('docs/issues/index.html', 'w').write(ihead + ipage + '\n</div>\n</body>\n</html>\n')
shutil.copy('issues/tickets.json', 'docs/issues/data/tickets.json')
print('docs/issues/index.html', len(ihead + ipage), 'bytes')

# The Understanding tree is a self-contained page (its own styles, script and embedded rows): add a document skeleton only.
os.makedirs('docs/issues/tree', exist_ok=True)
tree = open('issues/tree.html').read()
open('docs/issues/tree/index.html', 'w').write('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="robots" content="noindex, nofollow">\n<style>html, body { margin: 0; }</style>\n' + tree.split('<div class="wrap">')[0] + '</head>\n<body>\n<div class="wrap">' + tree.split('<div class="wrap">', 1)[1] + '\n</body>\n</html>\n')
print('docs/issues/tree/index.html', len(tree), 'bytes')

# The Calls to Tickets page: self-contained too; its two data files sit beside it. The tree's box is not height-capped
# here, because the dashboard frame grows to fit the page.
os.makedirs('docs/issues/calls', exist_ok=True)
cpage = open('issues/calls/page.html').read()
open('docs/issues/calls/index.html', 'w').write('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="robots" content="noindex, nofollow">\n<style>html, body { margin: 0; }</style>\n' + cpage.split('<div class="wrap">')[0] + '<style>.stage { max-height: none !important; }</style>\n</head>\n<body>\n<div class="wrap">' + cpage.split('<div class="wrap">', 1)[1] + '\n</body>\n</html>\n')
for f in ('cvt_calls.json', 'cvt_tickets.json'): shutil.copy('issues/calls/' + f, 'docs/issues/calls/' + f)
print('docs/issues/calls/index.html', len(cpage), 'bytes')


# Shipped features tab: the GROW-298 missed-slot sheet release tracker, its own page (docs/grow298/) shown in a frame.
# Same head with its own title, datasets, extra chart colours and runtime stand-in. Its data files are written into
# docs/grow298/data/ by grow298/build.py in the refresh workflow (or kept from the live site when that fails).
G298_SETS = ['ticket_days', 'removal_daily', 'slot_cohort', 'app_events', 'app_version', 'backend_signals', 'app_updates', 'feature_funnel', 'updated_csps', 'ticket_funnel', 'pre_post', 'sheet_behaviour', 'push_campaign', 'fpn_funnel', 'push_impact', 'ticket_opens']
os.makedirs('docs/grow298/data', exist_ok=True)
ghead = head.replace('<title>CSP Booking-to-Install Journey</title>', '<title>GROW-298 missed-slot sheet · release tracker</title>') \
    .replace(json.dumps(files), json.dumps({k: 'data/' + k + '.json' for k in G298_SETS})) \
    .replace(open('site_shim.js').read(), open('grow298/shim.js').read()) \
    .replace('--cds-chart-muted: #b9b5ad;', '--cds-chart-muted: #b9b5ad; --cds-chart-status-critical: #c6403a; --cds-chart-reference: #8f8b83; --series-5: #d08a2e; --series-6: #5f8f3e;') \
    .replace('--cds-chart-muted: #5d5a54;', '--cds-chart-muted: #5d5a54; --cds-chart-status-critical: #ec6d66; --cds-chart-reference: #8a867e; --series-5: #e6a95c; --series-6: #8cc06a;')
assert ghead.count('status-critical') == 2 and 'ticket_days' in ghead
gpage = open('grow298/page/index.html').read()
assert gpage.count('src="calcs.js"') == 1 and gpage.count('src="app.js"') == 1
gpage = gpage.replace('src="calcs.js"', 'src="calcs.js?v=' + STAMP + '"').replace('src="app.js"', 'src="app.js?v=' + STAMP + '"')
open('docs/grow298/index.html', 'w').write(ghead + gpage + '\n</div>\n</body>\n</html>\n')
for f in ('calcs.js', 'app.js'): shutil.copy('grow298/page/' + f, 'docs/grow298/' + f)
if os.path.isdir('grow298/data'):   # local builds: use the last local pull
    for f in glob.glob('grow298/data/*.json'): shutil.copy(f, 'docs/grow298/data/')
print('docs/grow298/index.html built')
