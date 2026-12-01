"""Turn the November run of the overview pipeline into docs/data/b2i_nov_snapshot.json with n_-prefixed datasets.
November is a fixed month (tasks created 1-30 Nov 2026). The old customer-schedule flow only ran on 1-2 Nov;
shape.py already handles it (step 2 becomes "CSP took the task")."""
import json
d=json.load(open('b2i_snapshot.json'))
ds=d['datasets']
s=ds['summary']['rows'][0]
s.update(cohort_from='2026-11-01',cohort_to='2026-11-30')
# tasks that have not ended yet (still moving when the snapshot was taken)
s['still_open']=sum(r['tasks'] for r in ds['exits']['rows'] if r['outcome']=='Still open')
s['still_open_pct']=round(100*s['still_open']/s['tasks'],1)
s['snapshot']=d['generated_at']
d['datasets']={'n_'+k:v for k,v in ds.items()}
d['cohort']='Install tasks created 1–30 Nov 2026 (IST); the older customer-schedule flow ran only on 1–2 Nov'
d['shape_code']+='\n\n# ---- november/finish_nov.py ----\n'+open('finish_nov.py').read()
json.dump(d,open('../b2i_nov_snapshot.json','w'),default=str)
json.dump(d,open('../docs/data/b2i_nov_snapshot.json','w'),default=str)
print({k:s[k] for k in ['tasks','installed','install_pct','accept_pct','noaction_pct','decline_pct','bookings','booking_install_pct','old_flow_tasks','still_open','still_open_pct']})
print([(r['step'],r['tasks']) for r in ds['steps']['rows']])
