import type { ComponentChildren } from 'preact'

/** go: the one main action. stop: stops or deletes. look: the next step. quiet: no card. */
/** motor: runs a motor, or records. */
/** ink: the main action of a grown-up. */
export type Tone = 'motor' | 'ink' | 'plain' | 'go' | 'stop' | 'look' | 'quiet'

export interface ButtonProps {
  label: string
  icon?: ComponentChildren
  tone?: Tone
  size?: 'm' | 'l'
  /** Only the picture shows; the label is read aloud and shown on hover. */
  iconOnly?: boolean
  /** Only the picture shows on narrow screens and phones, where the room is short. */
  iconOnPhone?: boolean
  type?: 'button' | 'submit'
  disabled?: boolean
  pressed?: boolean
  /** Opens and closes something below it. */
  expanded?: boolean
  class?: string
  onClick?: () => void
}

export function Button(props: ButtonProps) {
  const { label, icon, tone = 'plain', size = 'm', iconOnly, iconOnPhone } = props
  const cls = [
    'rb-btn',
    `is-${tone}`,
    `is-${size}`,
    iconOnly ? 'icon-only' : '',
    iconOnPhone && icon ? 'icon-on-phone' : '',
    props.class ?? '',
  ]
  return (
    <button
      type={props.type ?? 'button'}
      class={cls.filter(Boolean).join(' ')}
      aria-label={label}
      title={iconOnly || iconOnPhone ? label : undefined}
      aria-pressed={props.pressed}
      aria-expanded={props.expanded}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {icon}
      {!iconOnly && <span class="rb-btn-label">{label}</span>}
    </button>
  )
}

/** A link to another site that looks like a button. It opens in a new tab. */
export function ButtonLink(props: {
  label: string
  href: string
  icon?: ComponentChildren
  tone?: Tone
  class?: string
}) {
  return (
    <a
      class={`rb-btn is-${props.tone ?? 'plain'} is-m ${props.class ?? ''}`}
      href={props.href}
      target="_blank"
      rel="noreferrer noopener"
    >
      {props.icon}
      <span class="rb-btn-label">{props.label}</span>
    </a>
  )
}
