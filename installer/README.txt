iCDU - your aircraft's CDU on an iPad (Microsoft Flight Simulator 2024)
========================================================================

iCDU shows the aircraft's own CDU or MCDU on an iPad (or any tablet or browser) on your home network, and
you can type on it. There is no flight management logic of its own: the keys press the aircraft's real CDU,
and the screen is copied from it. iCDU is the product name; the program files are still called MSFS-CDU.

Read DISCLAIMER.md before you install. iCDU is independent and not affiliated with Microsoft, Asobo or any
aircraft developer.

SUPPORTED AIRCRAFT
iCDU recognises the aircraft by its SimObject folder and preset, not by the livery name, so every livery of a
supported aircraft works. Each aircraft has a profile; the Profiles page shows which one is in use.

  Aircraft                                        Screen   Status
  Boeing 737 MAX (Working Title)                  text     verified
  Boeing 747-8 (Working Title)                    text     verified
  Boeing 787-10 (Working Title), HorizonSim 787-9 text     verified
  Cessna Citation CJ4 (Working Title)             text     verified
  FlyByWire A32NX                                 text     verified
  FlyByWire A380X (MFD with touch)                video    release candidate
  iniBuilds A310                                  video    verified
  iniBuilds A320neo V2 (A20N and VIP presets)     video    verified
  iniBuilds A321LR                                video    verified
  iniBuilds A330                                  video    verified
  iniBuilds L-1011 TriStar (INS 1 + captain's PMS) text    experimental
  PMDG 777-200LR (needs a setting, see below)     text     verified
  PMDG 737 and other 777s (same setting)          text     experimental, not tried in the sim

"text": the Community package reads the CDU text inside the sim and sends it to iCDU, which draws it.
"video": the aircraft does not share its MCDU text, so iCDU films the popped-out MCDU window (see below).
Keys always go straight to the aircraft through SimConnect.
PMDG: add EnableDataBroadcast=1 and EnableCDUBroadcast.0=1 under [SDK] in 737_Options.ini or 777_Options.ini.
Full instructions: https://github.com/TrakDah/iCDU/blob/main/docs/pmdg.md

INSTALL
1. Close the sim.
2. Double-click Install.cmd. It asks two questions:
   - Where should iCDU be installed? Press Enter for the suggested folder (iCDU in your user folder, for example
     C:\Users\<you>\iCDU), or paste the path of another folder. If a folder is not suitable (Program Files, the
     simulator's own folders, a folder with other files in it), it says why and asks again.
   - Start iCDU automatically with the simulator? Press Enter for yes. If you answer n, start iCDU yourself with
     Start-iCDU.cmd in iCDU's folder. It has no window, and stops when the sim closes or after 10 minutes without
     the sim.
   It then lists exactly what it will change, and changes nothing until you type Y. Typing anything else cancels
   with nothing changed.
   - iCDU (MSFS-CDU.exe), its own ffmpeg, its logs and your profiles are all in the folder you chose.
   - With automatic start: one entry in the simulator's exe.xml (a backup copy of exe.xml is made first).
   - A small package goes to your Community folder (z-msfsdeck-cdu). It sends the CDU screen. It replaces two
     shared simulator files with iCDU's own versions; see GLOBAL-OVERRIDES.md.
   - An example aircraft profile and a guide go to user\profiles\.template in iCDU's folder.
   - The administrator question is only for the firewall rule iCDU (TCP port 8095, Private networks only). You may
     say no; Windows then asks the first time iCDU starts.
   - Nothing is added to PATH. INSTALLED-FILES.txt in iCDU's folder lists everything iCDU has put on this PC, also
     what is outside that folder. (The uninstaller uses install.json next to it.)
   At the end the installer shows the address to open on the iPad. If the PC has more than one network
   (for example a VPN), it lists them all; use the one on the same router as the iPad.
   To upgrade, run Install.cmd from the new version. It finds the folder iCDU is in and suggests it, so Enter is
   enough: logs, your profiles and your choices are kept.
   To move iCDU, run Install.cmd and paste a new folder. Your profiles and choices are copied there, and the
   originals stay in user\ in the old folder; the program files and logs in the old folder are deleted.
   Versions before 1.0.0-beta.3 were always installed in %LOCALAPPDATA%\MSFS-CDU and can be moved the same way.
3. Start the sim and load a supported aircraft.

NETWORK AND SAFETY
The CDU page presses keys in your aircraft. Anyone who can open the page can do that too.
- Use iCDU only on a trusted private home network: not on a guest, hotel or public Wi-Fi.
- Never forward or open port 8095 to the internet (no port forwarding, no "DMZ" for this PC).
- What iCDU does to limit this: it only answers devices with private (home network) addresses and refuses
  everything else; the firewall rule allows TCP port 8095 on Private networks only; screens and scripts are
  accepted only from the PC itself; key presses, the window buttons and profile changes are only accepted from
  iCDU's own page, not from other web pages.
  There is no password: the network is the boundary.
- iCDU has no telemetry and contacts no internet service.

THE IPAD
1. Same home network (router) as the PC. The PC can be on a cable.
2. Open Safari at the address the installer showed, for example http://192.168.1.100:8095/
   The address is also in the log (line "CDU: http://...").
3. Share -> Add to Home Screen: the CDU then opens full screen.
4. Optional: Settings -> Display & Brightness -> Auto-Lock: Never keeps the screen on during a flight. It is not
   required: after the iPad has been locked, iCDU reconnects by itself when you return to the page.

VIDEO AIRCRAFT (iniBuilds A310, A320neo V2, A321LR, A330)
1. In the cockpit, hold Right Alt and click the captain's MCDU screen. It opens in its own window.
2. Leave that window open (do not minimize it). iCDU shows the window you popped out last.
3. Two buttons in the bar at the top of the page control that window on the PC. iCDU only touches the window you
   chose with them:
   - Select window: keep showing this window even if you pop out others, and size it to the MCDU.
     Tap again (Release window) to give it back its size. iCDU then follows the next window you pop out.
   - Hide on computer: move the window off your screen (iCDU still shows it; this also selects it).
     Tap again (Show on computer) to put it back where it was.
   Tip: pop out all the instruments you want first and tap Hide last. While the MCDU is hidden, or after it has been, MSFS may
   open a new window in the same place, off your screen. The bar then shows an amber button, WINDOW OFF SCREEN: tap it, and
   iCDU puts that window in the middle of your main screen. Nothing is moved until you tap.
The keys work without a popped-out window. iniBuilds aircraft ignore MCDU keys while the sim is in Active Pause.
Filming uses the ffmpeg.exe that comes with iCDU (in the ffmpeg folder); nothing else is needed.
If iCDU stops while the window is hidden: double-click Restore-MCDU-window.cmd in iCDU's folder. It only moves the window when
exactly one popped-out instrument window is open; with several it moves nothing and says so. Close the others and
run it again.

AIRCRAFT PROFILES
- Profiles page: tap the gear icon on the CDU page. It shows the loaded aircraft, the profile in use and any
  problems, and lets you choose another profile for this aircraft (all liveries, or only this livery) or go back
  to automatic.
- Your own (community) profiles: copy user\profiles\.template in iCDU's folder to a new folder next to it
  and edit profile.json in the copy; PROFILES.md in that folder explains every line. Do not edit .template itself:
  it is replaced on every upgrade and removed on uninstall. Changes are picked up without a restart.
  An own profile is never used until you choose and approve it on the Profiles page. If its commands change
  later, it is set aside until you approve it again. Your choices are kept in user\selection.json.
- Personal adjustments of an official profile (for example the side-key alignment over the video picture, key
  labels or press times): a file user\overrides\<profile id>.json. Only appearance and timing can be changed
  there, never commands. See PROFILES.md.
- Official profiles are in the program folder (profiles\) and are replaced on every upgrade; everything in user\
  is yours and is never changed by the installer.

UNINSTALL
Double-click Uninstall.cmd in iCDU's folder (or in the downloaded folder: it finds the installation). It lists what it will
remove and asks first. The exe.xml entry, the Community package, the program files with logs, the example
profile and the firewall rule are removed. Your own profiles and choices in user\ in iCDU's folder are
kept; delete that folder yourself if you do not want them. Other add-ons, other exe.xml entries and the exe.xml
backup copies are kept.

TROUBLESHOOTING
- Log file: logs\msfs-cdu.log in iCDU's folder
- The keys work but the screen is empty (text aircraft): z-msfsdeck-cdu is missing from the Community folder,
  or another web CDU package that replaces the same file is installed (only one at a time).
- The screen is empty (video aircraft): pop out the captain's MCDU (Right Alt + click) and do not minimize it.
- The page does not load on the iPad: make sure the iPad is not on a guest network, that Windows sees your
  home network as a "Private network", and that you use the PC's address on that network (not a VPN address).
- An own profile is not used: open the Profiles page; problems with a profile file are listed there with the
  line number.

FILES IN THIS PACKAGE
README.txt (this file), DISCLAIMER.md, LICENSE (GPL-3.0), THIRD-PARTY-NOTICES.md and licenses\,
GLOBAL-OVERRIDES.md, VERSION.txt, SHA256SUMS.txt (checksums of every file), Install.cmd, Uninstall.cmd,
install.ps1, Start-iCDU.cmd, Restore-MCDU-window.cmd, MSFS-CDU.exe, ffmpeg\, profiles\, user-template\, z-msfsdeck-cdu\.
The complete source code is published next to this package (MSFS-CDU-<version>-source.zip).
