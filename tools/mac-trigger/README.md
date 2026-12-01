# Mac trigger for the dashboard refresh

GitHub's own schedule starts the refresh late or not at all. This small job on the owner's Mac starts it whenever the data on the live site is 3 or more hours old.

- `trigger.sh` checks the data's age and starts `refresh.yml` with the GitHub login already on the Mac (`gh`). No token is stored.
- It runs every 30 minutes while the Mac is awake, and once on wake. While the Mac is asleep or off, only GitHub's schedule can refresh.
- It never doubles up with GitHub's schedule: see the comments at the top of `trigger.sh`, and the "Was the data refreshed recently?" step in `.github/workflows/refresh.yml`.
- Log: `~/Library/Logs/b2i-refresh-trigger.log`.

## Install
```
mkdir -p "$HOME/Library/Application Support/b2i-refresh-trigger"
cp trigger.sh "$HOME/Library/Application Support/b2i-refresh-trigger/trigger.sh"
sed "s|__HOME__|$HOME|g" in.wiom.b2i-refresh-trigger.plist > "$HOME/Library/LaunchAgents/in.wiom.b2i-refresh-trigger.plist"
launchctl bootstrap gui/$(id -u) "$HOME/Library/LaunchAgents/in.wiom.b2i-refresh-trigger.plist"
```

## Turn off
```
launchctl bootout gui/$(id -u)/in.wiom.b2i-refresh-trigger
rm "$HOME/Library/LaunchAgents/in.wiom.b2i-refresh-trigger.plist"
```
