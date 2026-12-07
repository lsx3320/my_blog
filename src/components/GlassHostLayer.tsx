import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { GlassLayer, type GlassMaterial } from '@/components/liquid-glass/glass-layer'

// Glass on markup this page already owns. The engine measures the canvas's own parent
// element, so the island renders each layer straight into its host with a portal: the
// element keeps its id, its listeners and its Astro-scoped CSS, and only gains glass.
// Hosts must carry `data-glass-host`; see PageNoteGlass for the same trick without portals.
export type GlassHostTarget = {
  /** CSS selector of the element that becomes glass. */
  selector: string
  material?: GlassMaterial
  /** Buttons swell under the pointer; a field that only holds text does not. */
  swell?: boolean
  /** Gel pull follows the pointer; these controls stay where they are. */
  pull?: boolean
  tint?: number
  blur?: number
}

export default function GlassHostLayer({ targets }: { targets: GlassHostTarget[] }) {
  const [hosts, setHosts] = useState<Array<HTMLElement | null>>([])

  useEffect(() => {
    setHosts(targets.map((target) => document.querySelector<HTMLElement>(target.selector)))
  }, [targets])

  return (
    <>
      {targets.map((target, index) => {
        const host = hosts[index]
        if (!host) return null
        return createPortal(
          <GlassLayer
            material={target.material ?? 'tinted'}
            swell={target.swell ?? true}
            pull={target.pull ?? false}
            tint={target.tint ?? 0.6}
            blur={target.blur ?? 0}
          />,
          host,
          target.selector,
        )
      })}
    </>
  )
}
