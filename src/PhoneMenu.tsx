import { ChevronRight, Heart, LayoutGrid, LogIn, LogOut, Mail, Sparkles, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type MouseEvent } from 'react'
import type { User } from './api'
import { LANGUAGES, useI18n } from './i18n'
import { Logo } from './Logo'
import { usePlan } from './plan'
import { appHref, appPath, goToSignIn, navigate } from './router'
import { Avatar } from './Avatar'
import { PUBLIC_PAGES, SOCIAL } from './site'
import type { Theme } from './theme'

/** Matches the CSS: the phone header and this menu exist at this width and below. */
export const PHONE_QUERY = '(max-width: 720px)'

type Item = { href: string; label: string; icon: LucideIcon }

/**
 * The phone menu: slides in from the left over the page (a modal dialog: Esc, the ✕ or a tap on the dimmed page
 * closes it, and the keyboard stays inside while it is open). Pages, then the settings (language, dark mode), then
 * Sign in / Sign out, the social pages and the legal links, so new pages never crowd the header.
 */
export function PhoneMenu({
  open,
  onClose,
  user,
  path,
  onSignOut,
  theme,
  onToggleTheme,
}: {
  open: boolean
  onClose: () => void
  user: User | null
  path: string
  onSignOut: () => void
  theme: Theme
  onToggleTheme: () => void
}) {
  const { t, lang, setLang } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const canUse = !!user?.termsAccepted

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // Turning the phone to a wider layout (or resizing the window) closes the menu: the full header is back
  useEffect(() => {
    if (!open) return
    const mq = window.matchMedia(PHONE_QUERY)
    const onChange = () => {
      if (!mq.matches) onClose()
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [open, onClose])

  const items: Item[] = canUse
    ? [
        { href: '/', label: t.header.makeMemes, icon: Sparkles },
        { href: '/templates', label: t.header.templates, icon: LayoutGrid },
        { href: '/profile#favorites-title', label: t.header.favorites, icon: Heart },
        { href: '/contact', label: t.header.contact, icon: Mail },
      ]
    : [
        { href: '/', label: t.header.makeMemes, icon: Sparkles },
        { href: '/contact', label: t.header.contact, icon: Mail },
      ]

  /** In-app link: close the menu, show the page, and scroll to "#section" if the link has one. */
  function go(e: MouseEvent<HTMLAnchorElement>) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    const url = new URL(e.currentTarget.href, window.location.href)
    const page = appPath(url.pathname)
    const section = url.hash.slice(1)
    onClose()
    navigate(page)
    if (section) {
      // the page renders after the navigation event; then bring the section into view
      window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ block: 'start' }), 60)
    }
  }

  function signOut() {
    onClose()
    onSignOut()
  }

  function signIn(e: MouseEvent<HTMLAnchorElement>) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    onClose()
    goToSignIn()
  }

  return (
    <dialog
      ref={dialog}
      id="site-menu"
      className="phone-menu"
      aria-label={t.header.menu}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // a tap on the dimmed page, outside the panel
      }}
    >
      <div className="phone-menu-panel">
        <div className="phone-menu-top">
          <a href={PUBLIC_PAGES[lang].home} className="header-brand" aria-label={t.header.home}>
            <Logo className="logo-menu" />
          </a>
          <button type="button" className="icon-button" aria-label={t.header.closeMenu} onClick={onClose}>
            <X size={24} aria-hidden="true" />
          </button>
        </div>

        {!user && path !== '/' && (
          <a href={appHref('/')} onClick={signIn} className="phone-menu-signin">
            <LogIn size={20} aria-hidden="true" />
            {t.header.signIn}
          </a>
        )}

        {user &&
          (canUse ? (
            <a
              href={appHref('/profile')}
              onClick={go}
              className="phone-menu-account"
              aria-current={path === '/profile' ? 'page' : undefined}
            >
              <Avatar user={user} size={44} />
              <span className="phone-menu-account-text">
                <span className="phone-menu-account-name">{user.name ?? user.email ?? t.header.profile}</span>
                {open && <PromptsLeft />}
              </span>
              <ChevronRight size={18} aria-hidden="true" className="phone-menu-chevron" />
            </a>
          ) : (
            <div className="phone-menu-account">
              <Avatar user={user} size={44} />
              <span className="phone-menu-account-name">{user.name ?? user.email}</span>
            </div>
          ))}

        <nav aria-label={t.header.mainNav}>
          <ul className="phone-menu-list">
            {items.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <a
                  href={appHref(href)}
                  onClick={go}
                  className="phone-menu-link"
                  aria-current={href === path ? 'page' : undefined}
                >
                  <Icon size={22} aria-hidden="true" />
                  <span>{label}</span>
                  <ChevronRight size={18} aria-hidden="true" className="phone-menu-chevron" />
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section className="phone-menu-settings" aria-labelledby="phone-menu-settings">
          <h2 id="phone-menu-settings" className="phone-menu-label">
            {t.header.settings}
          </h2>
          <div className="phone-menu-setting">
            <span id="phone-menu-lang">{t.header.language}</span>
            <div className="segmented" role="group" aria-labelledby="phone-menu-lang">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  aria-label={l.name}
                  aria-pressed={lang === l.code}
                  onClick={() => setLang(l.code)}
                >
                  {l.code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="phone-menu-setting">
            <span id="phone-menu-dark">{t.header.darkMode}</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-labelledby="phone-menu-dark"
              aria-checked={theme === 'dark'}
              onClick={onToggleTheme}
            >
              <span className="switch-thumb" aria-hidden="true" />
            </button>
          </div>
        </section>

        <div className="phone-menu-end">
          {user && (
            <button type="button" className="phone-menu-link phone-menu-signout" onClick={signOut}>
              <LogOut size={22} aria-hidden="true" />
              <span>{t.header.signOut}</span>
            </button>
          )}
          <div className="phone-menu-footer">
            <ul className="social" aria-label={t.footer.social}>
              {SOCIAL.map((s) => (
                <li key={s.name}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={t.footer.on(s.name)}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                      <path d={s.icon.path} fill="currentColor" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
            <nav className="phone-menu-legal" aria-label={t.footer.legal}>
              <a href="/terms.html">{t.common.termsOfUse}</a>
              <a href="/privacy.html">{t.common.privacyPolicy}</a>
            </nav>
          </div>
        </div>
      </div>
    </dialog>
  )
}

/** "7 of 10 prompts left today." under the name; nothing for unlimited plans or while it loads. */
function PromptsLeft() {
  const { t } = useI18n()
  const plan = usePlan(noop)
  if (!plan || plan.remainingToday === null) return null
  return <span className="phone-menu-account-plan">{t.generator.promptsLeft(plan.remainingToday, plan.promptsPerDay)}</span>
}

function noop() {
  /* a lapsed session shows up on the page itself */
}
