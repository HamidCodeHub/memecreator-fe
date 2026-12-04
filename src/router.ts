// A tiny router for the app's pages ("/", "/profile", "/templates", "/contact", "/premium"). History API, no
// library. The app is served under /app/ (the public website has the root): code works with the app's own paths
// ("/profile"); appHref turns them into addresses ("/app/profile").
import { useEffect, useState, type MouseEvent } from 'react'

const EVENT = 'memecreator:navigate'

/** Where the app is served (Vite's base without the trailing slash) */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')

/** "/profile" -> "/app/profile", "/" -> "/app/" */
export function appHref(path: string): string {
  return path === '/' ? `${BASE}/` : `${BASE}${path}`
}

/** "/app/profile" -> "/profile", "/app" and "/app/" -> "/" */
export function appPath(pathname: string): string {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname
  return rest === '' ? '/' : rest
}

export function navigate(path: string) {
  const [page, hash] = path.split('#')
  const target = appHref(page || '/') + (hash ? `#${hash}` : '')
  if (target === window.location.pathname + window.location.hash) return
  window.history.pushState(null, '', target)
  window.dispatchEvent(new Event(EVENT))
  window.scrollTo(0, 0)
}

export function usePath(): string {
  const [path, setPath] = useState(() => appPath(window.location.pathname))
  useEffect(() => {
    const update = () => setPath(appPath(window.location.pathname))
    window.addEventListener('popstate', update)
    window.addEventListener(EVENT, update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener(EVENT, update)
    }
  }, [])
  return path
}

/**
 * Sign in buttons: the sign-in form is the app's home page for people who aren't signed in. Shows it (from another
 * page) and brings it into view with the keyboard focus on its first control.
 */
export function goToSignIn() {
  const show = () => {
    const panel = document.querySelector<HTMLElement>('.signin-panel')
    if (!panel) return
    panel.scrollIntoView({ block: 'start', behavior: 'smooth' })
    panel.querySelector<HTMLElement>('a[href], button, input')?.focus({ preventScroll: true })
  }
  if (appPath(window.location.pathname) === '/') {
    show()
  } else {
    navigate('/')
    window.setTimeout(show, 60) // the page renders after the navigation event
  }
}

/** onClick for Sign in links: no page reload, and the sign-in form comes into view (new-tab clicks still work). */
export function signInLink(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  goToSignIn()
}

/** onClick for <a href={appHref('/...')}> links inside the app: no page reload (new-tab clicks still work). */
export function followLink(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  const url = new URL(e.currentTarget.href, window.location.href)
  navigate(appPath(url.pathname) + url.hash)
}
