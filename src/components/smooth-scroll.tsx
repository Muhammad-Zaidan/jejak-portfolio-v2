'use client'
import Lenis from 'lenis'
import { useEffect } from 'react'

/** Inertial page scrolling, as on the reference sites. Off for people who ask for less motion. */
export function SmoothScroll() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ autoRaf: true, lerp: 0.09, anchors: true })
    // Held still while the intro screen is up (see Preloader).
    const go = () => lenis.start()
    if (document.documentElement.dataset.intro) lenis.stop()
    window.addEventListener('intro:end', go)
    // the site index holds the page still while it is open
    const stop = () => lenis.stop()
    window.addEventListener('scroll:lock', stop)
    window.addEventListener('scroll:unlock', go)
    return () => {
      window.removeEventListener('intro:end', go)
      window.removeEventListener('scroll:lock', stop)
      window.removeEventListener('scroll:unlock', go)
      lenis.destroy()
    }
  }, [])
  return null
}
