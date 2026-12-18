// The code screens: the journey screens (milestone path, build cards, activities) and free play,
// the general editor with the user's own programs.
import { useSignal } from '@preact/signals'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { t } from '../../i18n'
import { BASIC_BLOCK_TYPES } from '../../program/blocks'
import { Runtime } from '../../program/runtime'
import { emptyProgram, newId, type Program } from '../../program/types'
import { hub } from '../../state'
import { BackIcon, CheckIcon, CloseIcon, FolderIcon, PenIcon, PlusIcon, TrashIcon } from '../icons'
import { askConfirm, askText, Button, useModal } from '../kit'
import { needsGrownUp } from '../gate'
import { COMPACT_QUERY, useMedia } from '../media'
import { JourneyScreen } from '../journey/JourneyScreen'
import { useSaver } from '../saver'
import { Editor } from './Editor'
import { createEditorEnv } from './env'
import { EditHistory } from './history'
import { starterProgram } from './model'
import { UndoButton } from './UndoButton'
import {
  deleteProgram,
  downloadProgram,
  importText,
  lastProgramId,
  listPrograms,
  nameFromFile,
  nextProgramName,
  saveProgram,
  setLastProgramId,
  type SavedProgram,
} from './programStore'

export function CodeScreen() {
  return <JourneyScreen freePlay={(onBack) => <FreePlay onBack={onBack} />} />
}

/** Free play offers the basic blocks; model blocks belong to their model's journey. */
const FREE_PALETTE = BASIC_BLOCK_TYPES

export function FreePlay({ onBack }: { onBack?: () => void } = {}) {
  const program = useSignal<Program>(emptyProgram())
  const [entry, setEntry] = useState<SavedProgram | null>(null)
  const [list, setList] = useState<SavedProgram[]>([])
  const [menu, setMenu] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const compact = useMedia(COMPACT_QUERY)
  const runtime = useMemo(() => new Runtime(hub, createEditorEnv()), [])
  // Each program has its own steps to undo.
  const history = useMemo(() => new EditHistory(program), [entry?.id])

  const fail = () => setNotice(t('code.saveFailed'))

  const { save, flush, drop } = useSaver<SavedProgram>((p) => saveProgram(p).catch(fail))

  /** A program with blocks of a model that only a grown-up may open stays closed, and says so. */
  const mayOpen = (p: Program) => {
    const pack = needsGrownUp(p)
    if (pack) setNotice(t('code.needsGrownUp', { name: t(pack.nameKey) }))
    return !pack
  }

  const open = (e: SavedProgram) => {
    flush()
    program.value = e.program
    setEntry(e)
    setLastProgramId(e.id)
  }

  const refresh = () =>
    listPrograms()
      .then((l) => {
        setList(l)
        return l
      })
      .catch(() => {
        fail()
        return [] as SavedProgram[]
      })

  const create = async (name: string, p: Program) => {
    const now = Date.now()
    const e: SavedProgram = { id: newId('p'), name, created: now, updated: now, program: p }
    await saveProgram(e).catch(fail)
    open(e)
    await refresh()
  }

  useEffect(() => {
    let alive = true
    void refresh().then((l) => {
      if (!alive) return
      const last = lastProgramId()
      const allowed = l.filter((x) => !needsGrownUp(x.program))
      const pick = allowed.find((x) => x.id === last) ?? allowed[0]
      if (pick) open(pick)
      else void create(nextProgramName(l), starterProgram())
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(id)
  }, [notice])

  const onEdit = (p: Program) => {
    if (entry) save({ ...entry, program: p, updated: Date.now() })
  }

  const rename = async (e: SavedProgram) => {
    void runtime.stop() // the question covers Stop
    const name = await askText({ title: t('code.renamePrompt'), value: e.name, maxLength: 60 })
    if (!name) return
    flush()
    const next = {
      ...e,
      name: name.slice(0, 60),
      program: e.id === entry?.id ? program.value : e.program,
    }
    await saveProgram(next).catch(fail)
    if (e.id === entry?.id) setEntry(next)
    await refresh()
  }

  const remove = async (e: SavedProgram) => {
    void runtime.stop()
    const yes = await askConfirm({
      title: t('code.deleteConfirm', { name: e.name }),
      yes: t('code.delete'),
      danger: true,
    })
    if (!yes) return
    if (e.id === entry?.id) drop()
    await deleteProgram(e.id).catch(fail)
    const l = await refresh()
    if (e.id === entry?.id) {
      const next = l.find((x) => !needsGrownUp(x.program))
      if (next) open(next)
      else await create(nextProgramName(l), starterProgram())
    }
  }

  const onFile = async (ev: Event) => {
    const input = ev.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    let text: string
    try {
      text = await file.text()
    } catch (err) {
      setNotice(t('code.importFailed', { error: String(err) }))
      return
    }
    const r = importText(text)
    if (!r.ok) {
      setNotice(t('code.importFailed', { error: r.error }))
      return
    }
    const name = r.name ?? nameFromFile(file.name)
    setMenu(false)
    if (!mayOpen(r.program)) return
    await create(name || nextProgramName(list), r.program)
    setNotice(t('code.imported', { name }))
  }

  const menuButton = entry && (
    <button
      type="button"
      class="rb-btn is-plain prog-btn"
      aria-haspopup="dialog"
      aria-expanded={menu}
      aria-label={`${t('code.programs')}: ${entry.name}`}
      title={t('code.programs')}
      onClick={() => {
        flush()
        void refresh()
        setMenu(!menu)
      }}
    >
      <FolderIcon />
      <span class="rb-btn-label">{entry.name}</span>
    </button>
  )
  const undo = <UndoButton history={history} />

  return (
    <div class="code-screen">
      {entry && (
        <Editor
          key={entry.id}
          program={program}
          history={history}
          runtime={runtime}
          palette={FREE_PALETTE}
          onEdit={onEdit}
          toolbarStart={
            <>
              {onBack && (
                <Button
                  label={t('code.backToModels')}
                  icon={<BackIcon />}
                  iconOnly
                  onClick={() => {
                    flush()
                    onBack()
                  }}
                />
              )}
              {!compact && menuButton}
              {!compact && undo}
            </>
          }
          toolbarEnd={
            compact && (
              <>
                {undo}
                {menuButton}
              </>
            )
          }
          overlay={
            menu && (
              <ProgramMenu
                list={list}
                currentId={entry.id}
                onClose={() => setMenu(false)}
                onOpen={(e) => {
                  setMenu(false)
                  if (e.id !== entry.id && mayOpen(e.program)) open(e)
                }}
                onNew={() => {
                  setMenu(false)
                  void create(nextProgramName(list), starterProgram())
                }}
                onRename={(e) => void rename(e)}
                onDelete={(e) => void remove(e)}
                onExport={() => downloadProgram(entry.name, program.value)}
                onImport={() => fileRef.current?.click()}
              />
            )
          }
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="import-file"
        onChange={(e) => void onFile(e)}
      />
      {notice && (
        <div class="rb-card code-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}

function ProgramMenu(props: {
  list: SavedProgram[]
  currentId: string
  onClose(): void
  onOpen(e: SavedProgram): void
  onNew(): void
  onRename(e: SavedProgram): void
  onDelete(e: SavedProgram): void
  onExport(): void
  onImport(): void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, props.onClose)
  return (
    <>
      <div class="pop-backdrop" onPointerDown={props.onClose} />
      <div
        ref={ref}
        class="rb-card prog-menu"
        role="dialog"
        aria-modal="true"
        aria-label={t('code.programs')}
      >
        <div class="prog-head">
          <h2>{t('code.programs')}</h2>
          <Button
            label={t('editor.dismiss')}
            icon={<CloseIcon />}
            iconOnly
            onClick={props.onClose}
          />
        </div>
        <div class="prog-scroll">
          <div class="prog-actions">
            <Button label={t('code.new')} icon={<PlusIcon />} tone="go" onClick={props.onNew} />
            <Button label={t('code.import')} onClick={props.onImport} />
            <Button label={t('code.export')} onClick={props.onExport} />
          </div>
          <ul class="prog-list">
            {props.list.map((e) => {
              const now = e.id === props.currentId
              return (
                <li key={e.id} class={now ? 'current' : ''}>
                  <button
                    type="button"
                    class="prog-open"
                    aria-label={t('code.open', { name: e.name })}
                    aria-current={now ? 'true' : undefined}
                    onClick={() => props.onOpen(e)}
                  >
                    {now && <CheckIcon />}
                    <span class="prog-name">{e.name}</span>
                    {now && <span class="rb-visually-hidden">{t('code.current')}</span>}
                  </button>
                  <Button
                    label={t('code.renameOne', { name: e.name })}
                    icon={<PenIcon />}
                    iconOnly
                    onClick={() => props.onRename(e)}
                  />
                  <Button
                    label={t('code.deleteOne', { name: e.name })}
                    icon={<TrashIcon />}
                    iconOnly
                    onClick={() => props.onDelete(e)}
                  />
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </>
  )
}
