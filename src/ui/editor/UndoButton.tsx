import { t } from '../../i18n'
import { UndoIcon } from '../icons'
import { Button } from '../kit'
import type { EditHistory } from './history'

/** Takes back the last change to the program, again and again. */
export const UndoButton = ({ history }: { history: EditHistory }) => (
  <Button
    class="ed-undo"
    label={t('editor.undo')}
    icon={<UndoIcon />}
    iconOnly
    disabled={!history.canUndo.value}
    onClick={() => history.undo()}
  />
)
