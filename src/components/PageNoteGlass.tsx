import type { ComponentProps } from 'react'
import { GlassLayer } from '@/components/liquid-glass/glass-layer'

// Tinted glass reads the host's own background. Ink and paper are set in PageNote's CSS.
const glass = { material: 'tinted' as const, swell: false, pull: false }

export function NoteGlassPanel({ className = '', children, ...rest }: ComponentProps<'section'>) {
  return (
    <section {...rest} data-glass-host="" className={['page-note-panel', className].filter(Boolean).join(' ')}>
      <GlassLayer {...glass} />
      <span className="page-note-seal" aria-hidden="true" />
      {children}
    </section>
  )
}

export function NoteGlassDock({ className = '', children, ...rest }: ComponentProps<'div'>) {
  return (
    <div {...rest} data-glass-host="" className={['page-note-dock', className].filter(Boolean).join(' ')}>
      <GlassLayer {...glass} />
      {children}
    </div>
  )
}
