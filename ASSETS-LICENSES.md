# Assets and licences

Every asset shipped with Robot Bricks is listed here. No picture, sound or font comes from LEGO's
apps or other LEGO material.

## Sounds (`public/sounds/`)

All sounds are by [Kenney](https://kenney.nl), released under
[CC0 1.0 (public domain)](https://creativecommons.org/publicdomain/zero/1.0/). We converted
them from OGG to mono MP3 (96 kbps); otherwise they are unchanged.

| File             | Source pack                                                   | Original file               |
| ---------------- | ------------------------------------------------------------- | --------------------------- |
| `beep.mp3`       | [Digital Audio](https://kenney.nl/assets/digital-audio)       | `pepSound1.ogg`             |
| `power-up.mp3`   | [Digital Audio](https://kenney.nl/assets/digital-audio)       | `powerUp2.ogg`              |
| `power-down.mp3` | [Digital Audio](https://kenney.nl/assets/digital-audio)       | `phaserDown1.ogg`           |
| `laser.mp3`      | [Digital Audio](https://kenney.nl/assets/digital-audio)       | `laser1.ogg`                |
| `zap.mp3`        | [Digital Audio](https://kenney.nl/assets/digital-audio)       | `zap1.ogg`                  |
| `robot.mp3`      | [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds)       | `computerNoise_000.ogg`     |
| `engine.mp3`     | [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds)       | `engineCircular_000.ogg`    |
| `boom.mp3`       | [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds)       | `explosionCrunch_000.ogg`   |
| `bump.mp3`       | [Impact Sounds](https://kenney.nl/assets/impact-sounds)       | `impactPunch_heavy_000.ogg` |
| `bell.mp3`       | [Impact Sounds](https://kenney.nl/assets/impact-sounds)       | `impactBell_heavy_000.ogg`  |
| `yay.mp3`        | [Interface Sounds](https://kenney.nl/assets/interface-sounds) | `confirmation_002.ogg`      |
| `oops.mp3`       | [Interface Sounds](https://kenney.nl/assets/interface-sounds) | `error_005.ogg`             |

## Icons and graphics

- `public/icons/icon.svg`, `icon-192.png`, `icon-512.png`: the Robot Bricks gear logo, original
  work for this project.
- `public/share.png`: the picture for link previews, drawn from the start page by
  `scripts/share-picture.ts`, original work for this project.
- `docs/screenshots/`: pictures of the app for the README, taken by `scripts/screenshots.ts`,
  original work for this project.
- `src/ui/start/StartPage.tsx`: the strips of blocks on the start page, drawn in code as original
  work for this project. Its other pictures are those of `src/ui/kit/pictures.tsx`.
- `src/ui/icons.tsx`: simple stroke icons, original work for this project.
- `src/ui/soundIcons.tsx`: the sixteen pictures of the sounds (beep to toot) and those of the sound
  blocks, original work for this project.
- `src/ui/stamps.tsx`: the shapes on the recordings' stamps (moon, triangle, drop, star, heart,
  cloud, leaf, flower), original work for this project.
- `src/ui/colors.ts`: the shape that goes with each hub colour, original work for this project.
- `src/ui/HubScreen.tsx` and `src/ui/hub.css`: the wires, the motor dial and the small tilting
  hub, drawn in code as original work for this project.
- `src/ui/kit/pictures.tsx` and `src/ui/kit/ScreenHeader.tsx`: the big pictures (a simplified
  hub with a pressing finger and a blinking light, an open building book, a tablet with two code
  blocks, the crossed-out hand, the little car of First steps, the hub
  and tablet that lost each other, and the abstract factory, cat, guitar, rover and
  robot) and the gear beside the name,
  original work for this project. They are simple drawings, not depictions of LEGO products.
- `src/ui/editor/blockIcons.tsx`: the code block glyphs (including the end flag, the
  send-signal and on-signal masts, the surprise-signal mast with a dice, the tap start block's
  knock on the hub, the record-your-own microphone with a record dot, the higher-or-lower note
  with arrows and the shrinking echo wave), and category glyphs,
  original work for this project.
- `src/ui/RotateCover.tsx`: the "turn your phone sideways" picture (a phone outline turning
  from upright to sideways under a curved arrow, animated in `src/styles/app.css`), original
  work for this project.
- `src/ui/editor/PlayControlView.tsx`: the Play-mode slider and its grab button glyph (a
  gripper over a brick), and the aim control's curved turn arrows and cross-hair "ready"
  glyph, original work for this project.
- `src/ui/editor/BlockView.tsx`, `src/ui/editor/ParamPopup.tsx`, `src/ui/editor/Editor.tsx`
  and `src/ui/editor/CodeScreen.tsx`: block tile, start pill and loop frame shapes, the
  rotation dial, value badges and small UI glyphs, drawn in code as original work for this
  project. The blueprint grid and colours use Robot Bricks's own palette.
- `src/journey/models/factoryIcons.tsx` and `src/journey/models/starterIcons.tsx`: glyphs
  for the Factory and First steps model blocks (belt, gripper, spinner, the five
  layered "robot" brick glyphs, roll out, mix, eject, win/lose, music, hand control, grab
  game, runner, gripper to a height, belt to a spot, countdown lights, the three hourglass
  waits for a colour, a loud sound or something close, vehicle moves, propeller, turbo, the
  near start and the short wait, the hello bubble, toot puff and beep-beep notes), original work for this project.
- `src/ui/journey/GetReady.tsx`: the two-way arrows and the warning triangle, original work for
  this project.
- `src/ui/journey/path.css` and `src/ui/journey/build.css`: the dotted trail with its round stops,
  and the cables of the build card, drawn in CSS as original work for this project.
- `src/ui/journey/glyphs.tsx`, `src/ui/journey/Activity.tsx` and `src/ui/journey/journey.css`:
  the abstract model glyphs (factory, cat, guitar, rover, robot, starter
  vehicle, free play), the small path and card glyphs (back, tick, lock, clock, go, book,
  help, reset, flag, arrows, skip), tutorial pictograms, the spotlight, the celebration burst
  (`src/ui/journey/Win.tsx`) and confetti (drawn in CSS), original work for this project. They are
  simple line drawings, not depictions of LEGO models or bricks.
- `src/journey/models/robotIcons.tsx`: glyphs for the Robot model blocks (robot head looking
  left, right and ahead, happy, grumpy, unwell, tired, sad and excited faces, speech bubbles
  (one with a tick and a cross), tracks, turns, spins, handshake, waits, nothing moves), original work for this project.
- `src/journey/models/roverIcons.tsx`: glyphs for the Rover model blocks (a side view of a
  low vehicle with its lift arm up or down, a lifting weight, a trophy cup, the sensor box,
  turns, scoop, sneak up, bonk, whirlwind, snooze, crowd, race flag, turbo, curves,
  fuel timer, distance start, a wait for a colour, fuel pump, music, engine hum, driving up to a
  brick wall, an aiming cross-hair with turn arrows, and the cards of later activities),
  original work for this project.
- `src/journey/models/catIcons.tsx`: glyphs for the Cat model blocks (a round cat face with
  pointed ears whose eyes and mouth change with the mood, a tail, a milk bottle, a cake with a
  candle, petting, sit and stand arrows, a mouth organ, a drum, a fish, waits for the bottle, a
  nap or something close, nobody plays, an excited face, and the cards of later activities), original work for
  this project. `src/ui/editor/blockIcons.tsx` also has our own glyphs for the "nothing happens
  for a while" start block and the surprise-time wait.
- `src/journey/models/guitarIcons.tsx`: glyphs for the Guitar model blocks (a guitar, banjo,
  ukulele or horn with marks for how it is played, a chord chart, a metronome with a number,
  the neck with a marked fret, the strum bar, drums, a cymbal, a paw, a crowd, a disco ball, a
  record, a speaker, a violin with a bow, the strum bar with speed lines, the neck with up and
  down arrows, and the cards of later activities), original work for this project.
- **Instrument sounds made in code** (`src/audio/instruments.ts`): plucked guitar, electric,
  power-chord, bass, banjo and ukulele strings (Karplus-Strong synthesis), a bowed violin (a
  filtered saw wave with vibrato), a silly horn, drums
  and a cymbal, a cheering crowd, animal noises, a record scratch and three short band grooves
  are rendered at run time. No audio files are shipped for them. The chords and grooves are
  plain building blocks of our own, not copies of existing songs. Original work for this project.
- **Sounds made in code** (`src/audio/synth.ts`): the cat's meows, purr, hiss, growl, lapping,
  munching, snore, toot and blow, the party tune, the mouth-organ riffs and solo,
  the band count-in and groove, and the sung blues are rendered at run time from oscillators
  and filtered noise. No audio files are shipped for them. The tunes and riffs are our own
  compositions; none is a copy of an existing song. Original work for this project.
- The Robot's voice is the browser's own speech synthesis (Web Speech API) reading our own
  lines from `src/i18n/en.ts`, as is the "Read to me" voice; no voice recordings are shipped. Where a browser cannot speak,
  the CC0 `robot` sound above plays instead.
- Journey sounds reuse the CC0 sounds above (`yay` for a win, `oops` for a loss, `power-up`
  and `robot` for game music).

## Fonts

- `public/fonts/andika-regular.woff2` and `public/fonts/andika-bold.woff2`: **Andika** regular and
  bold, © 2004-2022 SIL International, under the
  [SIL Open Font License 1.1](https://openfontlicense.org). The licence text is in
  `public/fonts/OFL.txt` and ships with the site. The files are the unmodified Latin files of the
  npm package `@fontsource/andika` 5.3.1 (about 19 KB each), only renamed. Letters outside
  Latin fall back to the device's own font.

## Protocol

Message formats follow the LEGO Wireless Protocol 3.0 documentation
(https://github.com/LEGO/lego-ble-wireless-protocol-docs, MIT License,
© 2018 LEGO System A/S). No documentation text is included in this repository.
