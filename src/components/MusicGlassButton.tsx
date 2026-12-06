import { GlassButton } from '@/components/liquid-glass'

// Tinted glass paints this fill. A paper disc washed out to white, so the resting
// seal is ink with a paper icon in both themes. Playing covers it in cinnabar.
const glass =
  'music-glass !size-11 !p-0 !bg-[#1c1b17] !text-[#f7f4ec] !border-[#1c1b17]/70 ' +
  '!shadow-[0_8px_18px_rgb(28_27_23/0.18)] ' +
  'aria-[pressed=false]:hover:!bg-[#2a261f] ' +
  'aria-pressed:!bg-[#c23b22] aria-pressed:!text-[#f7f4ec] aria-pressed:!border-[#8d2918] ' +
  'focus-visible:!ring-[#c23b22] focus-visible:!ring-offset-2 focus-visible:!ring-offset-[#f7f4ec] ' +
  'dark:focus-visible:!ring-offset-[#1c1b17] focus-visible:!outline-[#c23b22] ' +
  '[&_svg]:!size-[18px]'

export default function MusicGlassButton() {
  return (
    <GlassButton
      id="music-toggle"
      type="button"
      size="md"
      material="tinted"
      pull={false}
      aria-label="播放背景音乐"
      aria-pressed={false}
      title="播放背景音乐"
      className={glass}
    >
      <svg id="music-play-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
      <svg id="music-pause-icon" className="hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="14" y="4" width="4" height="16" rx="1" />
        <rect x="6" y="4" width="4" height="16" rx="1" />
      </svg>
    </GlassButton>
  )
}
