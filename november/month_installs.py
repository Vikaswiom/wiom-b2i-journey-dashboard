"""Add "installs that happened in the month" (by install date) to the October and November snapshots.
The month tabs follow the FPNs sent in the month to their end, so their install count includes installs done
in the next month. This adds the calendar count beside it, the same number as the Daily tracker's month view.
Run after finish_nov.py:  python3 month_installs.py"""
import json, subprocess
out=subprocess.check_output(['python3','../q.py','month_installs.sql'],text=True).strip().split('\n')
assert out[0].split('\t')==['CREATED_MONTH','INSTALL_MONTH','N'], out[:2]
rows=[(c,i,int(n)) for c,i,n in (l.split('\t') for l in out[1:])]
for month,fname,pre in [('2026-10','b2i_oct_snapshot.json','o_'),('2026-11','b2i_nov_snapshot.json','n_')]:
    total=sum(n for c,i,n in rows if i==month)
    own=sum(n for c,i,n in rows if i==month and c==month)
    path='../docs/data/'+fname
    d=json.load(open(path)); s=d['datasets'][pre+'summary']['rows'][0]
    assert s['installed']>=own, (month, s['installed'], own)
    s.update(month_installs=total, month_installs_own=own, month_installs_earlier=total-own, installed_after_month=s['installed']-own)
    json.dump(d,open(path,'w'),default=str)
    print(month,{k:s[k] for k in ['month_installs','month_installs_own','month_installs_earlier','installed','installed_after_month']})
