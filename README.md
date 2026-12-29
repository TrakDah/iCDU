<p align="center">
  <img src="docs/icdu-747.png" width="100%" alt="iCDU — Your aircraft’s CDU. In your browser. A tablet showing the 747-8 CDU beside a Scandinavian Airlines 747 in Microsoft Flight Simulator 2024.">
</p>

<h3 align="center">
  <a href="https://github.com/TrakDah/iCDU/releases/download/v1.0.0-beta.5/MSFS-CDU-1.0.0-beta.5-23eddae.zip">Download iCDU for Windows · 1.0.0-beta.5 · ZIP</a>
</h3>

<p align="center">
  <a href="https://flightsim.to/addon/123088/title-icdu-open-source-tablet-cdu-mcdu-for-msfs-2024">Also on Flightsim.to</a> ·
  <a href="https://github.com/TrakDah/iCDU/releases/tag/v1.0.0-beta.5">Release notes &amp; checksums</a> ·
  <a href="#get-flying">Quick start</a> ·
  <a href="#supported-aircraft">Aircraft</a> ·
  <a href="#community-aircraft-support">Community</a> ·
  <a href="#help-and-feedback">Help</a>
</p>

Keep the cockpit in view on your PC. Tap **LEGS** on your iPad to check the next waypoint, or enter a route from a laptop. The keys operate the CDU or MCDU in **Microsoft Flight Simulator 2024**, and the aircraft’s own flight management system supplies the display.

Install iCDU on your Windows sim PC. On your tablet or laptop, all you need is a browser on the same home network. No account or tablet app required.

## Get flying

> [!IMPORTANT]
> Use a **trusted private network**. Anyone who can reach the page can operate the CDU. Keep port 8095 off the internet. For simulation only.
>
> Before installing, read the [disclaimer](DISCLAIMER.md) and [compatibility notes](docs/GLOBAL-OVERRIDES.md). The Community package overrides two shared simulator scripts. This can affect other add-ons even when you fly a different aircraft.

1. **On your PC**, close MSFS. Extract the entire [Windows ZIP](https://github.com/TrakDah/iCDU/releases/download/v1.0.0-beta.5/MSFS-CDU-1.0.0-beta.5-23eddae.zip) into an empty folder and run `Install.cmd`.
2. **Choose a folder and startup mode.** Press Enter at each prompt to accept the defaults. Review the proposed changes, then type **Y** to install. Keep the address the installer shows you.
3. **Start MSFS** and load a [supported aircraft](#supported-aircraft). If you opted out of automatic start, run `Start-iCDU.cmd` from your installation folder.
4. **On your tablet**, open the address in your browser, including `:8095`. For a **Pop-out** aircraft, hold <kbd>Right Alt</kbd> and left-click the captain’s MCDU screen in the cockpit. Leave that window open.

On iPad, use **Add to Home Screen** in Safari to put iCDU one tap away.

[Full installation guide](installer/README.txt) · [What’s been tested in this beta](RELEASE-NOTES.md)

## Supported aircraft

| Aircraft | Display | Profile status |
|---|---|---|
| Working Title Boeing 737 MAX and 747-8 | Text | Verified |
| Working Title Boeing 787-10 and HorizonSim 787-9 (Trent and GE) | Text | Verified |
| Working Title Cessna Citation CJ4 | Text | Verified |
| FlyByWire A32NX | Text | Verified |
| FlyByWire A380X · MFD with touch, FMS 1 and 2 | Pop-out | Release candidate |
| iniBuilds A310, A320neo V2 (A20N and VIP), A321LR and A330 | Pop-out | Verified |
| iniBuilds L-1011 TriStar · INS 1 and captain’s PMS | Text | Experimental |
| PMDG 777-200LR · [needs a setting in PMDG’s options file](docs/pmdg.md) | Text | Verified |
| PMDG 737, and the other PMDG 777 variants · [needs a setting in PMDG’s options file](docs/pmdg.md) | Text | Experimental, not yet tried in the simulator |

Each aircraft has its own status. *Verified*: tested in the simulator. *Release candidate*: works in the simulator, a few points left to confirm. *Experimental*: not fully tested, or not at all. The status reflects testing across builds. See the [beta.5 test notes](RELEASE-NOTES.md) for what has been checked on this build.

### Text displays

Leave the cockpit display in place. The Community package sends the display text to iCDU.

**Flying the 787?** Choose **787** in the layout switcher and rotate your tablet to landscape to put the keypad beside the display. The Boeing layout buttons change the panel on your device while the connected aircraft keeps its own commands.

### Pop-out displays

iCDU uses one live video feed. FFmpeg is included in the Windows ZIP.

- **Select window** locks iCDU to the MCDU you see on your tablet and resizes that window to fit. Select it before opening a PFD or other instrument.
- **Hide on computer** moves the selected window off the desktop while the tablet keeps showing it. Tap the eye again to bring it back. Keep the window open and avoid minimizing it.
- **Pop out your other instruments first, then hide.** MSFS may open a new window where the hidden one is, off your screen. If that happens, the bar shows an amber **WINDOW OFF SCREEN** button. Tap it to put the window on your main screen. The button works on every aircraft, also those shown as text.
- **Switching apps** pauses video for that page. Five seconds after the last viewer leaves, the PC stops capturing. Return to the page and the stream reconnects automatically.

## Community aircraft support

**Don’t see your aircraft above?** If you own it and can try a profile in the sim, you can help. Even checking whether the captain’s CDU pops out can get another pilot started.

I develop support for the aircraft I own and fly. For other aircraft, pilots can team up to build a profile, test it on different variants and find a developer if the display needs new code. Opening a thread doesn’t commit me to buying the aircraft or including it in a release.

[Find your aircraft in Issues](https://github.com/TrakDah/iCDU/issues?q=is%3Aissue+in%3Atitle+aircraft) · [Start an aircraft thread](https://github.com/TrakDah/iCDU/issues/new?template=02-aircraft.yml) · [Share a profile](CONTRIBUTING.md)

## Make it yours

Tap the gear or open `/profiles` on your iCDU server to see which aircraft and profile are active. You can assign a profile to one livery or to the aircraft. Review and approve a community profile before using it. If its commands change, iCDU suspends the assignment until you approve it again.

To make your own, open `user\profiles` in the folder where you installed iCDU and copy `.template` to a folder such as `my-a310`. Edit the copy. Updates replace the template. The [profile guide](user-template/PROFILES.md) also explains how to adjust the side keys on an existing panel.

## Help and feedback

- **No video?** Check that the MCDU window is open and unminimized. If the keys do nothing on an iniBuilds Airbus, check Active Pause.
- **Hidden window after a crash?** With only the MCDU popped out, run `Restore-MCDU-window.cmd` in iCDU’s folder. If multiple windows match, the tool leaves them in place.
- **No text?** Check that `z-msfsdeck-cdu` is in the active Community folder, then restart MSFS.
- **Updating or removing iCDU?** Close MSFS. Run `Install.cmd` from the new package to upgrade or `Uninstall.cmd` to remove it. See the [installation guide](installer/README.txt) for paths and troubleshooting.

[Report a bug](https://github.com/TrakDah/iCDU/issues/new?template=01-bug.yml) · [Suggest an improvement](https://github.com/TrakDah/iCDU/issues/new?template=03-idea.yml) · [Browse issues](https://github.com/TrakDah/iCDU/issues)

Please include your iCDU version, aircraft and variant, MSFS version, device, browser and steps to reproduce. Remove personal paths and network addresses from any log excerpts.

## Development & acknowledgements

I started iCDU because I wanted to use an old iPad to operate the CDU in the 747. Then I loaded another aircraft.

I design and test iCDU in my spare time, with extensive help from Claude and ChatGPT on implementation, architecture, interface design and debugging. The name started as a joke between friends. *I see, do you?*

Bug reports, community profiles and pull requests are welcome. I can’t promise a response time. Occasionally I like to actually fly. 🙂

— **TrakDah**

[Contributing](CONTRIBUTING.md) · [Build from source](docs/development.md) · [Architecture](docs/architecture.md) · [Release notes](RELEASE-NOTES.md) · [GPL-3.0-or-later](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
