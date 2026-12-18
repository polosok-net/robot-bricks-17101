// Installs the model packs: their blocks in the registry, their glyphs and labels in the editor.
// Every pack's glyphs live in `src/journey/models/<id>Icons.tsx` and export a `<ID>_ICONS`
// record; they are picked up here, so a new pack needs no change to this file.
import { installAllPacks, onPackLabel } from '../../journey/packs'
import { clearMotorZeros } from '../../journey/zero'
import { hub } from '../../state'
import { registerBlockIcon, registerBlockLabel, type Glyph } from '../editor/blockIcons'

const ICON_MODULES = import.meta.glob<Record<string, unknown>>('../../journey/models/*Icons.tsx', {
  eager: true,
})

let done = false

export function setupJourneys(): void {
  if (done) return
  done = true
  for (const mod of Object.values(ICON_MODULES))
    for (const [name, icons] of Object.entries(mod))
      if (name.endsWith('_ICONS'))
        for (const [id, glyph] of Object.entries(icons as Record<string, Glyph>))
          registerBlockIcon(id, glyph)
  onPackLabel(registerBlockLabel)
  installAllPacks()
  // A hub that was switched off restarts its motor encoders at 0: forget calibrated homes.
  hub.status.subscribe((s) => {
    if (s !== 'connected') clearMotorZeros()
  })
}
