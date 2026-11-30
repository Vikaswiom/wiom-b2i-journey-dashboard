import json, datetime, collections
snap=json.load(open('b2i_yesterday_snapshot.json'))
# The day's funnel is counted per booking (a booking sent to several CSPs counts once per step per period).
# t_activity.sql returns one row per period for each grain, so weeks and months are distinct bookings too, not sums of days.
L=open('t_activity.out').read().strip().split('\n'); h=[c.lower() for c in L[0].split('\t')]
A={}
for l in L[1:]:
    r=dict(zip(h,l.split('\t'))); g=r.pop('grain'); per=r.pop('period'); A[(g,per)]={k:int(float(v)) for k,v in r.items()}
r1=lambda a,b: round(100*a/b,1) if b else None
for r in snap['datasets']['trend']['rows']:
    v=A.get((r['grain'],r['period']),{})
    for k in ['offered','accepted','assigned','arrived','happy_code','installed','offered_tasks','accepted_tasks','assigned_tasks','arrived_tasks','installed_tasks','offered_new']: r['act_'+k]=v.get(k,0)
    # the same four ratios per task (one task = one booking sent to one CSP)
    r['act_installed_per_assigned_tasks_pct']=r1(r['act_installed_tasks'],r['act_assigned_tasks'])
    r['act_arrived_per_assigned_tasks_pct']=r1(r['act_arrived_tasks'],r['act_assigned_tasks'])
    r['act_accepted_per_offered_tasks_pct']=r1(r['act_accepted_tasks'],r['act_offered_tasks'])
    r['act_installed_per_offered_tasks_pct']=r1(r['act_installed_tasks'],r['act_offered_tasks'])
    r['act_installed_per_assigned_pct']=r1(r['act_installed'],r['act_assigned'])
    r['act_arrived_per_assigned_pct']=r1(r['act_arrived'],r['act_assigned'])
    r['act_accepted_per_offered_pct']=r1(r['act_accepted'],r['act_offered'])
    r['act_installed_per_offered_pct']=r1(r['act_installed'],r['act_offered'])
snap['datasets']['trend']['sql']=snap['datasets']['trend']['sql']+'\n\n-- and (day activity) --\n\n'+open('t_activity.sql').read()
# yesterday activity funnel (bottom = offered)
yd=max(per for (g,per) in A if g=='day'); v=A[('day',yd)]
order=[('offered','Booking FPN sent'),('accepted','Accepted by a CSP'),('assigned','Technician assigned'),('arrived','Technician reached customer home'),('installed','Installed')]
rows=[];prev=None;prev_t=None
for i,(k,n) in enumerate(order):
    tk=v[k+'_tasks']
    # bookings = distinct bookings at the step; tasks = the same value, kept under its old name for older page copies;
    # fpn_tasks = Booking FPNs sent to CSPs (per task) and new_bookings = bookings getting their first FPN, on the first row only
    rows.append(dict(step_no=i+1,key=k,step=n,bookings=v[k],tasks=v[k],fpn_tasks=v['offered_tasks'] if k=='offered' else None,new_bookings=v['offered_new'] if k=='offered' else None,
                     pct_of_below=None if prev is None else r1(v[k],prev),pct_of_offered=r1(v[k],v['offered']),
                     task_count=tk,pct_of_below_tasks=None if prev_t is None else r1(tk,prev_t),pct_of_offered_tasks=r1(tk,v['offered_tasks']))); prev=v[k]; prev_t=tk
snap['datasets']['y_activity']=dict(rows=rows,sql=open('t_activity.sql').read())
# lag
LL=open('y_lag.out').read().strip().split('\n')
lag=[]
nm={'offered':'Booking FPN sent to CSP','accepted':'Accepted by the CSP','assigned':'Technician assigned','arrived':'Technician reached customer home','installed':'Installed'}  # per installing task
bo={'Same day':1,'1 day before':2,'2–3 days before':3,'4+ days before':4,'Not recorded':5}
for l in LL[1:]:
    s,b,n=l.split('\t'); lag.append(dict(step=nm[s],key=s,lag=b,lag_order=bo[b],installs=int(n),pct_of_installs=r1(int(n),v['installed'])))
snap['datasets']['y_lag']=dict(rows=lag,sql=open('y_lag.sql').read())
snap['shape_code']=snap['shape_code']+'\n\n# ---- activity.py ----\n'+open('activity.py').read()
json.dump(snap,open('b2i_yesterday_snapshot.json','w'),default=str)
print(rows); print(sum(x['installs'] for x in lag if x['key']=='assigned'))
