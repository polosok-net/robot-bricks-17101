import type { ComponentChildren } from 'preact'

/** A white card with a solid lower edge. */
export function Card(props: { title?: string; class?: string; children: ComponentChildren }) {
  return (
    <section class={`rb-card ${props.class ?? ''}`}>
      {props.title && <h2>{props.title}</h2>}
      {props.children}
    </section>
  )
}

export type PictureBackground = 'blue' | 'yellow' | 'green' | 'pink' | 'lilac'

/** Each model has its own, the same on every screen. */
export const PICTURE_BACKGROUNDS: Record<string, PictureBackground> = {
  factory: 'yellow',
  cat: 'pink',
  guitar: 'green',
  rover: 'lilac',
  robot: 'blue',
}

/** A picture with a short caption and, for steps, a number. With `onClick` it is a button. */
export function PictureCard(props: {
  caption: string
  /** A label beside the caption, so it covers nothing of the picture. */
  tag?: ComponentChildren
  picture: ComponentChildren
  background?: PictureBackground
  number?: number
  class?: string
  'data-model'?: string
  /** Lights up, for a sound that is playing. */
  active?: boolean
  onClick?: () => void
}) {
  const cls = `rb-card rb-picture-card ${props.active ? 'is-active' : ''} ${props.class ?? ''}`
  const inner = (
    <>
      <span class={`rb-picture bg-${props.background ?? 'blue'}`}>{props.picture}</span>
      <span class="rb-caption">
        {props.number !== undefined && <span class="rb-number">{props.number}</span>}
        <span>{props.caption}</span>
        {props.tag}
      </span>
    </>
  )
  return props.onClick ? (
    <button type="button" class={cls} data-model={props['data-model']} onClick={props.onClick}>
      {inner}
    </button>
  ) : (
    <div class={cls}>{inner}</div>
  )
}
