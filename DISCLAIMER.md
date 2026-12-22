# Disclaimer

iCDU (program files: MSFS-CDU) is an independent, non-commercial add-on for Microsoft Flight Simulator 2024. Please
read this before installing it.

## No affiliation

iCDU is not made, endorsed or supported by Microsoft, Asobo Studio, Working Title, iniBuilds, FlyByWire Simulations,
HorizonSim or any other developer of the simulator or of the aircraft it supports. All product names, aircraft
names and trademarks belong to their owners and are used only to say which aircraft iCDU works with. Do not ask
those developers for support with iCDU.

## Simulation only

iCDU is for flight simulation and entertainment. It must never be used for real-world navigation, flight planning
or aircraft operation.

## Beta software, no warranty

This is beta software. It is provided "as is", without warranty of any kind, to the extent permitted by law; see
sections 15 and 16 of the GNU General Public License in `LICENSE`. You use it at your own risk.

## What iCDU changes on your PC

The installer lists every change and asks before making it; `Uninstall.cmd` undoes them (see `README.txt`). In
short: a program folder where you choose, one autostart entry in the simulator's `exe.xml` if you want it (backed up
first), the Community package `z-msfsdeck-cdu`, and, if you approve it, a Windows Firewall rule for TCP port 8095 on
Private networks.

## Compatibility risks

- The Community package replaces two shared simulator files (`dataStorage.js` and `Highlight.js`) with iCDU's own
  implementations. They load for every aircraft and add-on, not only the supported ones. They are tested against the
  originals, but a simulator update that changes the originals can make other aircraft or add-ons misbehave while
  iCDU is installed. Removing `z-msfsdeck-cdu` from the Community folder restores the simulator's own files. See
  `GLOBAL-OVERRIDES.md`.
- Another package that replaces the same files (for example another web CDU) cannot be installed at the same time.
- iCDU depends on how each supported aircraft is built. An aircraft or simulator update can stop a key, a screen
  or a whole aircraft from working until iCDU is updated.
- For video aircraft, iCDU moves or resizes only the one popped-out window you choose on the CDU page, and puts it
  back when you release it or when iCDU exits.

## Network

Anyone who can open the CDU page can press keys in your aircraft. Use iCDU only on a trusted private home network
and never open port 8095 to the internet. iCDU has no telemetry and contacts no internet service.

## Community profiles

Aircraft profiles you write or get from others decide which simulator commands the keys send. iCDU checks them,
blocks commands outside the command families it knows for CDUs (unless you turn on experimental profiles on the
Profiles page) and never uses a community profile until you approve it, but you are responsible for the profiles
you choose to use.
