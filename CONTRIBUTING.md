# Contributing to iCDU

If you fly an aircraft that iCDU doesn’t support yet, you can help by trying a profile in the simulator. You don’t need to write code.

[Search the issues](https://github.com/TrakDah/iCDU/issues?q=is%3Aissue) for the aircraft developer and model. Join an existing thread or [start a community aircraft project](https://github.com/TrakDah/iCDU/issues/new?template=02-aircraft.yml). Tell other pilots which variant you fly, what you can test and where you need help.

## Building an aircraft profile

Start with the [profile guide](user-template/PROFILES.md). Give your profile a unique ID and a name that helps pilots tell it apart from other profiles for the same aircraft. Share your work in the aircraft thread so others can try it.

**Several implementations can coexist.** For example, one profile might read text directly from the aircraft while another uses a video pop-out. Explain when a pilot would prefer each one. If the differences are small, try improving the existing profile together.

We credit the original author and welcome other contributors. Being first to support an aircraft gives no one an exclusive role in its development.

## Testing and verification

When you post your findings in an issue or pull request, please cover the following questions.

- Which aircraft, variant, add-on version, MSFS build and iCDU version did you use?
- Which profile revision did you test, and which device and browser did you use?
- Did the display match the cockpit? Try the side keys, page changes, text entry and clearing a mistake.
- For video, did the selected MCDU stay selected when you opened another instrument? Did the picture return after switching apps?
- What failed, what remains untested and who can help check it?

Please remove personal paths and network addresses from screenshots and log excerpts.

**Community members can perform all simulator testing.** Maintainers can assign Verified status from those reports even if they don’t own the aircraft. Credit authors and testers separately, using the names or handles they wish to share.

| Status | Meaning |
| --- | --- |
| **Verified** | The project has accepted the simulator test results for the stated aircraft and variants. |
| **Experimental** | Testing is incomplete. Describe what works and any known limitations. |

The official ZIP can include both Verified and Experimental profiles.

## Choosing the default

**Several profiles can be Verified. Only one is the default for a given aircraft variant.** Maintainers choose the default based on cockpit accuracy, reliability, performance, setup effort and ongoing maintenance. Pilots can select an alternative on the **Profiles** page.

When proposing a different default, compare both profiles on the same variant. Explain the trade-offs and check which profile automatic selection loads, then confirm that an explicit user choice takes precedence. A previous default can stay available if it still serves a useful purpose.

## Sending a change

Forks are welcome. To contribute upstream, open a focused pull request with a short explanation, a link to any related issue and your test results. For documentation fixes, describe what you checked.

For code changes, follow the [development guide](docs/development.md), run `npm test` and mention any skipped tests. Discuss major changes in an issue before investing substantial time. Keep video capture limited to one shared source and leave unrelated simulator windows alone.

Submit only material you can share under the [project license](LICENSE). Keep proprietary simulator and aircraft files out of the repository.

Maintainers decide what goes into official iCDU releases. If you distribute a fork independently, please identify it clearly and tell users where to report issues for your version.
