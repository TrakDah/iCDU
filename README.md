<p align="center">
  <img src="docs/icdu.svg" width="290" alt="iCDU">
</p>

<h1 align="center">Your aircraft’s CDU. In your browser.</h1>

<p align="center">
  Free and open source for <strong>Microsoft Flight Simulator 2024</strong> on Windows<br>
  <a href="https://github.com/TrakDah/iCDU/releases"><strong>Releases</strong></a> ·
  <a href="installer/README.txt">Installation guide</a> ·
  <a href="#supported-aircraft">Aircraft</a> ·
  <a href="#community-aircraft-support">Community aircraft support</a> ·
  <a href="https://github.com/TrakDah/iCDU/issues">Report a bug</a>
</p>

Keep your cockpit view on the PC and put the CDU on your tablet. Tap **LEGS** on the 747, enter a waypoint or check fuel predictions on the A320. Your inputs go to the aircraft in the simulator, and its own flight management system supplies the display.

iCDU runs on your sim PC. Open it from an iPad, another tablet or a laptop on the same home network. There’s no account to create and no tablet app to install.

## Get flying

**Before you install**, read the [disclaimer](DISCLAIMER.md) and [compatibility notes](docs/GLOBAL-OVERRIDES.md). The Community package overrides two shared simulator scripts. This can affect other add-ons even when you fly a different aircraft.

**Use a trusted private network.** Anyone who can reach the page can operate the CDU. There’s no login. Keep port 8095 off the internet. For simulation only.

1. Open [Releases](https://github.com/TrakDah/iCDU/releases) and look for the **Windows beta**. Choose the `MSFS-CDU-<version>-<commit>.zip` package. Files marked `source` and GitHub’s automatic source downloads are for developers.
2. Close MSFS, extract the **whole ZIP** and run `Install.cmd`. Press Enter for the suggested folder and automatic start, or choose your own. Read the proposed changes, then type **Y** to install. Keep the address it shows you.
3. Start MSFS and load a supported aircraft. On your tablet, open the PC address from the installer, including `:8095`. On an iPad, you can use Safari’s **Add to Home Screen** for quicker access.
4. If your aircraft uses a **pop-out**, hold **Right Alt** and left-click the captain’s MCDU screen in the cockpit. Leave that window open.

## Supported aircraft

| Aircraft | Display | Profile status |
|---|---|---|
| Working Title Boeing 737 MAX and 747-8 | Text | Verified |
| Working Title Boeing 787-10 and HorizonSim 787-9 (Trent) | Text | Verified |
| Working Title Cessna Citation CJ4 | Text | Verified |
| FlyByWire A32NX | Text | Verified |
| iniBuilds A310, A320neo V2 (A20N and VIP), A321LR and A330 | Pop-out | Verified |
| iniBuilds L-1011 TriStar · INS 1 and captain’s PMS | Text | Experimental |

**Text** displays use data from the simulator through the Community package. You can leave the cockpit screen in place. Choose the **787** layout and rotate your tablet to landscape to put the keypad beside the display. The Boeing layout buttons change the panel on your device while the connected aircraft keeps its own commands.

**Pop-out** displays share one live video feed from the PC. The Windows package includes FFmpeg. If you also pop out your PFD or other instruments, get the MCDU showing first, then tap **Select window** to keep iCDU on it. Selecting a window resizes it to fit the MCDU. **Hide on computer** moves it off the desktop while the tablet keeps showing it. Tap the eye again to bring it back. Keep the window open and avoid minimizing it.

**Taking a break?** When you switch apps, iCDU pauses video for that page. Five seconds after the last viewer leaves, the PC stops capturing. Return to the page and the stream reconnects automatically.

## Community aircraft support

**Don’t see your aircraft above?** You may already have the most useful thing to offer the project — a copy of the aircraft and time to try it in the sim.

I maintain iCDU and develop support for aircraft I own and fly. Other aircraft are a community effort. One pilot can build a profile, another can test it in a different variant, and a developer can help if the display needs new code.

[Search the issues](https://github.com/TrakDah/iCDU/issues?q=is%3Aissue) for the developer and model. Join an existing thread or [start a Community aircraft support thread](https://github.com/TrakDah/iCDU/issues/new?template=02-aircraft.yml). Tell other pilots what you can try and where you need help. Even a quick check that the captain’s CDU pops out in MSFS can get someone started.

You can share a profile in the thread and submit a pull request for review. Opening a thread doesn’t commit me to buying the aircraft, developing support or including it in a release.

## Make it yours

Tap the gear or open `/profiles` on your iCDU server to see which aircraft and profile are active. You can assign a profile to one livery or to the aircraft. Review and approve a community profile before using it. If its commands change, iCDU suspends the assignment until you approve it again.

To make your own, open `user\profiles` in the folder where you installed iCDU and copy `.template` to a folder such as `my-a310`. Edit the copy. Updates replace the template. The [profile guide](user-template/PROFILES.md) also explains how to adjust the side keys on an existing panel.

## Help and feedback

- **No video?** Check that the MCDU window is open and unminimized. If the keys do nothing on an iniBuilds Airbus, check Active Pause.
- **Hidden window after a crash?** With only the MCDU popped out, run `Restore-MCDU-window.cmd` in iCDU’s folder. If multiple windows match, the tool leaves them in place.
- **No text?** Check that `z-msfsdeck-cdu` is in the active Community folder, then restart MSFS.
- **Updating or removing iCDU?** Close MSFS. Run `Install.cmd` from the new package to upgrade or `Uninstall.cmd` to remove it. See the [installation guide](installer/README.txt) for paths and troubleshooting.

[Open an issue](https://github.com/TrakDah/iCDU/issues) with your iCDU version, aircraft and variant, MSFS version, device, browser and steps to reproduce. Please remove personal paths and network addresses from any log excerpts.

## Development & acknowledgements

I started iCDU because I wanted to use an old iPad to operate the CDU in the 747. Then I loaded another aircraft.

I design and test iCDU in my spare time, with extensive help from Claude and ChatGPT on implementation, architecture, interface design and debugging. The name started as a joke between friends. *I see, do you?*

Bug reports, community profiles and pull requests are welcome. I can’t promise a response time. Occasionally I like to actually fly. 🙂

— **TrakDah**

[Contributing](CONTRIBUTING.md) · [Build from source](docs/development.md) · [Architecture](docs/architecture.md) · [Release notes](RELEASE-NOTES.md) · [GPL-3.0-or-later](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
