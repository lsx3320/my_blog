import { GlassButton } from '@/components/liquid-glass'

// Light rest is a warm paper wash. Near-white #f7f4ec is cooled to grey by the
// glass, so the fill starts a little deeper and still reads as paper. Ink icons
// stay readable. Dark rest stays ink. Playing is cinnabar in both themes.
const glass =
  'music-glass !size-11 !p-0 !bg-[rgb(242_226_198/0.94)] !text-[#1c1b17] !border-[#1c1b17]/16 ' +
  '!shadow-[0_8px_18px_rgb(28_27_23/0.12)] ' +
  'dark:!bg-[#1c1b17] dark:!text-[#f7f4ec] dark:!border-[#f7f4ec]/18 dark:!shadow-[0_10px_22px_rgb(0_0_0/0.38)] ' +
  'aria-[pressed=false]:hover:!bg-[rgb(232_210_170/0.96)] dark:aria-[pressed=false]:hover:!bg-[#2a261f] ' +
  'aria-pressed:!bg-[#c23b22] aria-pressed:!text-[#f7f4ec] aria-pressed:!border-[#8d2918] ' +
  'dark:aria-pressed:!bg-[#c23b22] dark:aria-pressed:!text-[#f7f4ec] ' +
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
