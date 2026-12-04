import { Languages, LogIn, Menu, Moon, Sun, UserRound } from 'lucide-react'
import { useCallback, useState } from 'react'
import type { User } from './api'
import { Avatar } from './Avatar'
import { LANGUAGES, useI18n, type Lang } from './i18n'
import { Logo } from './Logo'
import { PhoneMenu } from './PhoneMenu'
import { PUBLIC_PAGES } from './site'
import { appHref, followLink, signInLink } from './router'
import { useTheme } from './theme'

/**
 * The bar on top of every page. Left: the account (name → profile) and Sign out. Middle: the site name, which leads
 * to the public website's home page (memesforlaughs.com/, outside the app) for everyone. Right:
 * the pages, Sign in (when signed out) and Contact us as buttons, dark mode and the language.
 * On phones (see PHONE_QUERY) it is one short row instead: the menu button, the logo in the middle and the profile
 * picture (or a Sign in button); everything else is in the menu (PhoneMenu).
 * The public website (memecreator, templates/site/fragments.html) has the same bar: keep them alike.
 */
export function SiteHeader({ user, path, onSignOut }: { user: User | null; path: string; onSignOut: () => void }) {
  const canUse = !!user?.termsAccepted
  /** Signed out, the app's home page is the sign-in page: no Sign in buttons on top of it */
  const offerSignIn = !user && path !== '/'
  const [theme, toggleTheme] = useTheme()
  const { t, lang, setLang } = useI18n()
  const current = (p: string) => (path === p ? 'page' : undefined)
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  return (
    <header className="site-header">
      <div className="phone-header">
        <button
          type="button"
          className="icon-button phone-menu-button"
          aria-label={t.header.openMenu}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu size={26} aria-hidden="true" />
        </button>
        <a href={PUBLIC_PAGES[lang].home} className="header-brand" aria-label={t.header.home}>
          <Logo className="logo-phone" />
        </a>
        {user && canUse ? (
          <a
            href={appHref('/profile')}
            onClick={followLink}
            className="phone-avatar"
            aria-label={t.header.yourProfile}
            aria-current={current('/profile')}
          >
            <Avatar user={user} size={36} />
          </a>
        ) : !offerSignIn ? (
          <span aria-hidden="true" />
        ) : (
          <a href={appHref('/')} onClick={signInLink} className="phone-signin" aria-label={t.header.signIn}>
            <UserRound size={20} aria-hidden="true" />
          </a>
        )}
      </div>
      <PhoneMenu
        open={menuOpen}
        onClose={closeMenu}
        user={user}
        path={path}
        onSignOut={onSignOut}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <div className="site-header-inner">
        <div className="header-account">
          {user ? (
            <>
              {canUse ? (
                <a
                  href={appHref('/profile')}
                  onClick={followLink}
                  aria-current={current('/profile')}
                  className="account-link"
                  title={t.header.yourProfile}
                >
                  <Avatar user={user} />
                  <span className="account-name">{user.name ?? user.email ?? t.header.profile}</span>
                </a>
              ) : (
                <span className="account-link">
                  <Avatar user={user} />
                  <span className="account-name">{user.name ?? user.email}</span>
                </span>
              )}
              <button type="button" className="quiet" onClick={onSignOut}>
                {t.header.signOut}
              </button>
            </>
          ) : null}
        </div>

        <a href={PUBLIC_PAGES[lang].home} className="header-brand" aria-label={t.header.home}>
          <Logo className="logo-header" />
        </a>

        <nav className="site-nav" aria-label={t.header.mainNav}>
          {canUse && (
            <>
              <a href={appHref('/')} onClick={followLink} aria-current={current('/')} className="nav-link">
                {t.header.makeMemes}
              </a>
              <a href={appHref('/templates')} onClick={followLink} aria-current={current('/templates')} className="nav-link">
                {t.header.templates}
              </a>
            </>
          )}
          {offerSignIn && (
            <a href={appHref('/')} onClick={signInLink} className="signin-button">
              <LogIn size={18} aria-hidden="true" />
              {t.header.signIn}
            </a>
          )}
          <a href={appHref('/contact')} onClick={followLink} aria-current={current('/contact')} className="contact-button">
            {t.header.contact}
          </a>
        </nav>

        <div className="header-tools">
          <button
            type="button"
            className="icon-button theme-toggle"
            aria-label={t.header.darkMode}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? t.header.toLight : t.header.toDark}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
          </button>
          <label className="lang-switch" title={t.header.language}>
            <Languages size={18} aria-hidden="true" />
            <span className="sr-only">{t.header.language}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} lang={l.code} aria-label={l.name}>
                  {l.code.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </header>
  )
}
