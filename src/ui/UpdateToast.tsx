import { useEffect } from 'preact/hooks'
import { useRegisterSW } from 'virtual:pwa-register/preact'
import { t } from '../i18n'
import { CloseIcon } from './icons'
import { Button } from './kit'

export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    if (!offlineReady) return
    const id = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(id)
  }, [offlineReady])

  if (needRefresh) {
    return (
      <div class="toast" role="status">
        {t('update.available')}
        <Button
          label={t('update.reload')}
          tone="go"
          onClick={() => void updateServiceWorker(true)}
        />
        <Button
          label={t('editor.dismiss')}
          icon={<CloseIcon />}
          iconOnly
          onClick={() => setNeedRefresh(false)}
        />
      </div>
    )
  }
  if (offlineReady) {
    return (
      <div class="toast passing" role="status">
        {t('offline.ready')}
      </div>
    )
  }
  return null
}
