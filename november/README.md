# November tab
Fixed month (tasks created 1–30 Nov 2026). Rebuild with: `cp ../build.py ../shape.py ../notes.py ../q.py . && python3 build.py && python3 shape.py && python3 finish_nov.py && python3 month_installs.py`
(The 7 queries are the Overview queries with the dates fixed to 1–30 Nov; `finish_nov.py` writes ../docs/data/b2i_nov_snapshot.json with n_-prefixed datasets.)
`month_installs.py` adds the installs that happened in the month (by install date) to both the October and November snapshots.
