'use client'
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

const REMOVE = /^(hapus|hapus permanen|×|gabung & hapus|pindahkan lalu hapus)$/i

/**
 * Makes every back-office form feel immediate without touching each one: a removed item leaves the list the moment
 * its button is pressed, the pressed button shows it is working, and a thin bar runs along the top until the server's
 * new page arrives. Buttons with data-confirm ask first.
 */
export function Instant() {
  const path = usePathname()
  const query = useSearchParams()
  useEffect(() => {
    let timer = 0
    const done = () => {
      clearTimeout(timer)
      document.documentElement.classList.remove('is-saving')
      for (const el of document.querySelectorAll('[aria-busy="true"]')) el.removeAttribute('aria-busy')
      for (const el of document.querySelectorAll('.is-busy')) el.classList.remove('is-busy')
    }
    // the server's answer re-renders the page: the first change after a submit means it has landed
    let settle = 0
    const watch = new MutationObserver(() => {
      if (!document.documentElement.classList.contains('is-saving')) return
      clearTimeout(settle)
      settle = window.setTimeout(done, 120)
    })
    const main = document.querySelector('main')
    if (main) watch.observe(main, { childList: true, subtree: true, characterData: true })

    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement
      const by = e.submitter as HTMLElement | null
      const ask = by?.dataset.confirm ?? form.dataset.confirm
      if (ask && !confirm(ask)) return e.preventDefault()
      if (!form.checkValidity()) return
      const label = (by?.textContent ?? '').trim()
      if (by && (by.dataset.remove !== undefined || REMOVE.test(label) || /^hapus/i.test(by.getAttribute('aria-label') ?? ''))) {
        const row = by.closest<HTMLElement>('[data-row], li, tr')
        if (row) row.classList.add('is-leaving')
      }
      form.setAttribute('aria-busy', 'true')
      by?.classList.add('is-busy')
      document.documentElement.classList.add('is-saving')
      clearTimeout(timer)
      timer = window.setTimeout(done, 15000) // never leave the page looking busy
    }
    document.addEventListener('submit', onSubmit, true)
    return () => {
      document.removeEventListener('submit', onSubmit, true)
      watch.disconnect()
      clearTimeout(timer)
      clearTimeout(settle)
    }
  }, [])
  // a new address means whatever was sent has finished
  useEffect(() => {
    document.documentElement.classList.remove('is-saving')
  }, [path, query])
  return null
}
