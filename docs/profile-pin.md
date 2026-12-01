# Profile PIN

Each profile can have an optional 4-digit PIN. It is required to open the profile, to back it up from the player screen,
and to delete it. A profile without a PIN is asked to set one every time it is opened (the kid can press "Skip for now").
The PIN button in the top bar sets, changes or removes it (changing or removing needs the current PIN).

## It is stored in plain text on purpose

This is a lock against siblings, not security. The PIN is kept unencrypted in the browser so a parent can look it up when
a kid forgets it:

- DevTools → Application → Local Storage → key `clanfall:v2:p:<NAME>:pin`, or
- in the console: `localStorage.getItem("clanfall:v2:p:NAME:pin")`.

To remove a forgotten PIN: `localStorage.removeItem("clanfall:v2:p:NAME:pin")`.

The PIN is NOT included in backup files. Restoring a profile from a backup gives it no PIN, so it asks to set a new one.
Anyone with access to the browser's DevTools can bypass it; that is accepted.
