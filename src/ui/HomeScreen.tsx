// Home: go on with the model in progress, pick another one, or make a program of your own.
import { t } from '../i18n'
import { countDone, currentModel, nextStep } from '../journey/current'
import { isTesting, MODEL_PACKS, modelsThatAre } from '../journey/packs'
import { hub } from '../state'
import './home.css'
import { BlocksIcon, GrownUpIcon, HubIcon, LinkIcon, PlayIcon, SoundIcon } from './icons'
import { route } from './journey/nav'
import {
  Button,
  HubStatus,
  ModelPicture,
  PICTURE_BACKGROUNDS,
  PictureCard,
  ReadyTag,
  ScreenHeader,
  SpeakButton,
  TestingMark,
} from './kit'
import { go, goConnect, goGrownUps } from './nav'

const openModel = (model: string) => {
  route.value = { at: 'path', model }
  go('code')
}
const openFree = () => {
  route.value = { at: 'free' }
  go('code')
}

export function HomeScreen() {
  const status = hub.status.value
  const { pack: current } = currentModel()
  return (
    <>
      <ScreenHeader
        logo
        title={t('home.title')}
        note={
          modelsThatAre('testing').length > 0 && (
            <p class="rb-header-note">
              <TestingMark />
              {t('ready.home')}
            </p>
          )
        }
      >
        {status === 'connected' || status === 'connecting' ? (
          <HubStatus />
        ) : (
          <Button label={t('connect.button')} tone="go" icon={<LinkIcon />} onClick={goConnect} />
        )}
        <Button label={t('place.hub')} icon={<HubIcon />} iconOnPhone onClick={() => go('hub')} />
        <Button
          label={t('place.sounds')}
          icon={<SoundIcon />}
          iconOnPhone
          onClick={() => go('sounds')}
        />
        <Button label={t('place.grownups')} icon={<GrownUpIcon />} iconOnly onClick={goGrownUps} />
      </ScreenHeader>
      <div class="home-cards">
        <CurrentCard />
        {MODEL_PACKS.filter((p) => p !== current).map((p) => (
          <PictureCard
            key={p.id}
            class="home-model"
            data-model={p.id}
            caption={t(p.nameKey)}
            tag={isTesting(p) && <ReadyTag is="testing" />}
            picture={<ModelPicture id={p.id} />}
            background={PICTURE_BACKGROUNDS[p.id]}
            onClick={() => openModel(p.id)}
          />
        ))}
        <div class="home-own">
          <Button label={t('home.free')} icon={<BlocksIcon />} size="l" onClick={openFree} />
          <SpeakButton text={t('home.read', { name: t(current.nameKey) })} iconOnly />
        </div>
      </div>
    </>
  )
}

/** The big yellow card: the model in progress, how far it is and what comes next. */
function CurrentCard() {
  const { pack, stage } = currentModel()
  const next = nextStep(pack)
  const { done, total } = countDone(pack)
  const line = { new: 'home.start', started: 'home.next', finished: 'home.finished' } as const
  return (
    <button
      type="button"
      class="rb-card home-current"
      data-model={pack.id}
      data-stage={stage}
      onClick={() => openModel(pack.id)}
    >
      <span class="rb-picture">
        <ModelPicture id={pack.id} />
      </span>
      <span class="home-current-row">
        <span class="home-current-text">
          <span class="home-current-name">
            {t(pack.nameKey)}
            {isTesting(pack) && <ReadyTag is="testing" />}
          </span>
          {next && <span>{t(line[stage], { title: t(next.titleKey) })}</span>}
          <span class="home-steps" role="img" aria-label={t('journey.progress', { done, total })}>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} class={i < done ? 'is-done' : ''} />
            ))}
          </span>
        </span>
        <span class="home-go" aria-hidden="true">
          <PlayIcon />
        </span>
      </span>
    </button>
  )
}
