'use client'
import { useEffect, useState } from 'react'
import { Logo } from './logo'

/**
 * Intro screen: the logo appears, the name under it, then the screen lifts away.
 * Timing is pure CSS, so it leaves even if JS fails. Shown once per browser session. While it shows, the page
 * cannot be scrolled (html[data-intro] plus a paused smooth scroll).
 */
export function Preloader({ name }: { name: string }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    try {
      sessionStorage.setItem('intro-seen', '1')
    } catch {}
    // The page stays put under the intro: no scrolling until the screen starts to lift (the lock itself is set
    // before first paint by the script below, so a quick flick during loading can't move the page either).
    const free = () => {
      delete document.documentElement.dataset.intro
      window.dispatchEvent(new Event('intro:end'))
    }
    if (document.documentElement.dataset.intro) window.scrollTo(0, 0)
    const u = setTimeout(free, 2300)
    const t = setTimeout(() => setGone(true), 3200)
    return () => {
      clearTimeout(u)
      clearTimeout(t)
      free()
    }
  }, [])
  if (gone) return null
  return (
    <>
      {/* runs before first paint: skip the intro on repeat visits without a flash */}
      <script dangerouslySetInnerHTML={{ __html: "try{var d=document.documentElement;if(sessionStorage.getItem('intro-seen'))d.classList.add('intro-seen');else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)d.dataset.intro='on'}catch(e){}" }} />
      <div className="preloader" aria-hidden>
        <Logo className="preloader-mark" animated />
        <p className="preloader-name">{name}</p>
      </div>
    </>
  )
}
