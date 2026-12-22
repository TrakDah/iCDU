# Your own iCDU aircraft profiles

An aircraft profile tells iCDU how to show an aircraft's CDU and which simulator commands its keys send.
iCDU's own profiles are in the program folder. Your own profiles go here, in
the `user\profiles\` folder next to MSFS-CDU.exe (after a normal installation
`%LOCALAPPDATA%\MSFS-CDU\user\profiles\`). Every folder that has a `profile.json` is one profile.
Folders whose name starts with a dot, like this `.template`, are skipped. Always work in a copy: `.template` itself
is replaced on every upgrade and removed on uninstall.

## Make a profile

1. Copy the `.template` folder and give the copy a name without a dot, for example `my-a310`.
2. Open `profile.json` in the copy and change:
   - `id`: lower-case letters, digits and `-`. It must be unique and must not be the id of an official profile.
   - `name`: the name shown on the iPad.
   - `match`: which aircraft it is for, usually `simObject` (the aircraft's folder under `SimObjects\Airplanes`).
     The profile page on the iPad shows the loaded aircraft's SimObject.
3. Save. iCDU picks up the change by itself. Open **Profiles** on the iPad (the gear at the top of the CDU page,
   or `http://<PC address>:8095/profiles`).
4. Your profile is never used automatically. Choose it for the aircraft on the profile page and approve it.

## What you can change

`profile.json` in `.template` explains every line in `//` comments, marked **[free]** (change as you like),
**[approve]** (changes what keys send: approve again) or **[fixed]** (do not change). Comments are allowed in your
profiles too.

- `screen.lskLines`: where the side keys line up with the video picture (top and bottom margins as a share of the
  picture's height). Changing it does not need a new approval.
- `screen.popoutSize`, `controls.pressMs`, `controls.holdMs`, `name`, `version`, `match`: no new approval needed.
- Commands (`controls.letters`, `lsk`, `keys`, `namespace`, `layout`, `screen.source`): changing any of these
  means iCDU stops using the profile until you approve it again on the profile page.

To adjust one of iCDU's own profiles without copying it, put a file named after its id in
`user\overrides\` (next to `user\profiles\`), for example `a310-ini.json`:

```json
{ "schema": "icdu-profile/1", "screen": { "lskLines": [0.094, 0.080] } }
```

## Safety

A profile is data only: it can not run code. iCDU checks every command. Commands that control the simulator itself
or critical systems are always blocked. Commands in a namespace iCDU does not know are *experimental*: they are off
until you allow experimental profiles on the profile page and approve the profile.

If a profile has an error, the profile page lists it with the file and line, and the other profiles keep working.
