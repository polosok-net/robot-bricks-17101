# Robot Bricks: unofficial web app for LEGO® BOOST Creative Toolbox (17101)

Robot Bricks is a free, open-source web app for the LEGO® BOOST Creative Toolbox (set 17101).
Connect the Move Hub from your browser, drive its motors, read its sensors and code it with icon
blocks. Guided activities cover all five models: Vernie the Robot, Frankie the Cat, Guitar4000,
the M.T.R. 4 rover and the AutoBuilder. The AutoBuilder is ready; the other four are still being
tested.

**Open the app: [robot-bricks.pages.dev](https://robot-bricks.pages.dev)**

LEGO set 1 January 2027 as the end date for downloads of its own BOOST app, and it points owners to
its Powered Up app. Robot Bricks is an independent alternative that needs no account or firmware
change. After the first visit, it also works offline in Chrome and Edge.

| ![Start page: what Robot Bricks is, with the buttons Start and Try it without a hub](docs/screenshots/start-page.png) | ![Home: the Factory in progress, and the Cat, Guitar, Rover and Robot](docs/screenshots/home.png) |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Start page**                                                                                                        | **Home:** pick a model to build                                                                   |
| ![An activity: a Play block and a belt block on the canvas, with help beside it](docs/screenshots/activity.png)       | ![My hub: the hub with its motors, colour sensor, light and tilt](docs/screenshots/my-hub.png)    |
| **An activity:** make the belt move                                                                                   | **My hub:** motors, sensors and light                                                             |

It is a hobby project and talks to the hub directly over Bluetooth, using LEGO's public
[Wireless Protocol 3.0](https://lego.github.io/lego-ble-wireless-protocol-docs/).

> LEGO® is a trademark of the LEGO Group of companies which does not sponsor, authorize or
> endorse this site. Robot Bricks is not an official LEGO® product. Building instructions are
> available in LEGO's own apps.

## What it does

- **Start page:** what Robot Bricks is and which devices it works on. It is always at `/`, and the
  app is at `/app`. "Try it without a hub" opens one Factory activity with a pretend hub (`/?try`).
  The page is plain HTML, written into `index.html` during the build.
- **Connect:** pair the Move Hub over Web Bluetooth, or look around without one ("Not now").
- **Home:** carry on with the model in progress, pick another one or make your own program.
- **My hub:** a live drawing of the hub and everything plugged into it, with its name, firmware,
  battery and button state. You can also turn the hub off here.
- **Motors:** run A, B, both together (A+B) or the external motor (C/D). Hold a button to run,
  make one turn forwards or back, stop, and see the live position.
- **Sensors:** live readings from the tilt sensor and the colour and distance sensor.
- **Light:** set the hub LED colour.
- **Sounds:** built-in sounds, plus your own recordings. Each recording gets its own stamp and is
  stored only on your device.
- **For grown-ups:** what you need, help, privacy, and where LEGO keeps the building books.
- **Code:** snap icon blocks into horizontal strips, set their values in pop-ups, and press Play and
  Stop. Several strips can run at once. Programs are saved on the device and can be exported as
  files.
- **Guided journeys:** build a model step by step and code it at each milestone (below).

## Guided journeys

**Home** offers a guided journey for each of the five models of set 17101: Factory, Cat,
Guitar, Rover and Robot. Each journey starts with **First steps** (the starter vehicle),
which counts for every model. A child who has already done it can skip it.

- **You build from LEGO's own PDFs.** Download the set's building instructions from LEGO's
  building-instructions site. Robot Bricks does not include, copy or host them. Each build card
  names the manual (for example "AutoBuilder"© manual) and says only which pages to open
  and which steps to build. The cable map shows which port drives what.
- **Milestones and activities.** Where the build reaches a milestone, an activity opens: the
  editor with a small, fixed set of blocks, a short tutorial and a goal. On models with a part
  such as a gripper, arm, head or strum bar, a "Get ready" step first moves that part to find its
  position. Later themes unlock in order, and free play with all of a model's blocks opens after
  the builds. Activities whose building steps are not in the PDFs are shown as "coming later".
- **Our own work.** Activity names, tutorials, icons and sounds are made for Robot Bricks.
  Progress and activity programs stay on the device.
- **Values to tune on the hub.** Motor angles, speeds, directions, sensor distances and
  colours may need tuning on a real model. Each is a named constant marked `// tune on hub` near
  the top of its pack in `src/journey/models/` (for example the gripper stroke, the lift arm and head angles, the cat's sit and tail swings,
  the guitar's fret distances and strum angle, and which of A and B is the left wheel or
  track). The general ones (tilt threshold, motor timeouts) are in `src/program/blocks.ts`.

## Models still being tested

Each model is `ready` or `testing`: the `readiness` line in its file in `src/journey/models/`. A
testing model carries a label, and a grown-up has to answer a sum before it opens
(`src/ui/gate.ts`). Change the line to `ready`, and the label, the sum and every sentence about
testing that model disappear. Once all models are ready, the app no longer mentions testing.

The links to the code and to a coffee page are switched on in `src/site.ts`.

## Where it runs

| Device                   | Browser                                                  |
| ------------------------ | -------------------------------------------------------- |
| Mac, Windows             | Chrome or Edge                                           |
| Android                  | Chrome                                                   |
| iPad / iPhone            | [Bluefy](https://apps.apple.com/app/id1492822055) (free) |
| Safari, Firefox (any OS) | not supported; they have no Web Bluetooth                |

On Linux, Chrome has Web Bluetooth turned off by default.

Bluetooth works only on `https://` pages or on `localhost`.

## Development

```sh
npm install
npm run dev          # http://localhost:5173 ; add ?sim to try the simulated hub
npm test             # unit tests (Vitest)
npm run e2e          # end-to-end tests against the simulated hub (Playwright)
E2E_REAL_AUDIO=1 npm run e2e  # the same with real audio; without it the tests fake audio (e2e/quietAudio.ts)
npm run lint && npm run typecheck
npm run build        # static site in dist/
npm run screenshots  # take the screenshots above again, and replace those that changed
```

After each merge to `main`, `.github/workflows/screenshots.yml` takes the screenshots again and
commits those that changed. It fails if a screen can no longer be reached or if the README and the
pictures don't match. The steps to each screen are in `scripts/screenshots.ts`.

The code layout:

- `src/lwp3/`: protocol encode/decode
- `src/transport/`: Web Bluetooth
- `src/sim/`: a simulated Move Hub that speaks LWP3, for development and tests
- `src/hub/`: the hub model (Preact signals)
- `src/program/`: block programs: the block registry and the runtime
- `src/journey/`: the guided journeys: model packs, milestones, tutorials and progress
- `src/ui/`: screens, including the block editor (`src/ui/editor/`) and the journeys
  (`src/ui/journey/`)
- `src/audio/`: sounds, recordings and the sounds made in code

## Built with

- [Preact](https://preactjs.com) and [Preact Signals](https://github.com/preactjs/signals): the
  screens and the live values
- [idb](https://github.com/jakearchibald/idb): programs and recordings kept on the device
- [Workbox](https://github.com/GoogleChrome/workbox), through
  [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa): working offline
- [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org),
  [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev): building and testing

The build writes the licences of everything inside the app to `licences.txt`.

The Bluetooth connection and the hub protocol are our own code, written from LEGO's
[Wireless Protocol 3.0 documentation](https://lego.github.io/lego-ble-wireless-protocol-docs/).
Two open-source projects were a great help as references. Thank you!

- [node-poweredup](https://github.com/nathankellenicki/node-poweredup): the hub's ports, the
  sensors' modes and how to read the colour and distance sensor
- [pylgbst](https://github.com/undera/pylgbst): the tilt sensor's mode that counts taps

## Ground rules for contributors

- No LEGO logos, Minifigure or brick imagery. Don't use the LEGO or BOOST names except
  descriptively ("works with the LEGO® BOOST Move Hub").
- Never add assets from LEGO's apps or other LEGO material. Every new asset must be
  original or openly licensed, and must be listed in `ASSETS-LICENSES.md`.
- No analytics, cookies or third-party CDNs.

## Licence

The code is released under the [MIT licence](LICENSE). Sounds, fonts and other assets are listed
with their own licences in [ASSETS-LICENSES.md](ASSETS-LICENSES.md), and the packages inside the
built app in its `licences.txt`.
