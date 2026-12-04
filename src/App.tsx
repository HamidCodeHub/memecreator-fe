import { useCallback, useEffect, useState } from 'react'
import { ApiError, confirmEmail, fetchMe, fetchTemplates, signOut, type TemplateCard, type User } from './api'
import { Contact } from './Contact'
import { FavoritesProvider } from './favorites'
import { Generator } from './Generator'
import { useI18n, type Lang } from './i18n'
import { LaughLoader } from './LaughLoader'
import { Premium } from './Premium'
import { Profile } from './Profile'
import { ResetPassword } from './ResetPassword'
import { navigate, usePath } from './router'
import { SignIn, type Notice } from './SignIn'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { TermsGate } from './TermsGate'
import { Templates } from './Templates'

type EmailLink = { kind: 'verify' | 'reset'; token: string }

/**
 * What a visitor asked for on the public website ("Make this meme" on a template page, the topic box on the home
 * page): /app/?topic=…&template=…. Kept in sessionStorage until the generator shows, so it survives signing in
 * (Google and Facebook leave the page and come back to /app/ without the query).
 */
type Intent = { topic: string; template: string | null }
const INTENT_KEY = 'mfl.intent'

function saveIntent(i: Intent) {
  try {
    sessionStorage.setItem(INTENT_KEY, JSON.stringify(i))
  } catch {
    /* storage off: the topic is lost if signing in leaves the page */
  }
}

function loadIntent(): Intent | null {
  try {
    const i = JSON.parse(sessionStorage.getItem(INTENT_KEY) ?? 'null') as Intent | null
    if (i && typeof i.topic === 'string') return { topic: i.topic.slice(0, 300), template: i.template ?? null }
  } catch {
    /* nothing usable */
  }
  return null
}

function clearIntent() {
  try {
    sessionStorage.removeItem(INTENT_KEY)
  } catch {
    /* nothing to clear */
  }
}

/**
 * Reads ?login=failed, ?verify=…, ?reset=…, and ?topic=…&template=…&lang=… from the public pages once, then removes
 * them from the address bar.
 */
function readUrl(): { loginFailed: boolean; link: EmailLink | null; lang: Lang | null } {
  const params = new URLSearchParams(window.location.search)
  const loginFailed = params.has('login')
  const verify = params.get('verify')
  const reset = params.get('reset')
  const topic = params.get('topic')
  const template = params.get('template')
  const langParam = params.get('lang')
  const lang: Lang | null = langParam === 'it' || langParam === 'en' ? langParam : null
  if (topic !== null || template) saveIntent({ topic: (topic ?? '').trim(), template: template || null })
  const names = ['login', 'verify', 'reset', 'topic', 'template', 'lang']
  if (names.some((p) => params.has(p))) {
    names.forEach((p) => params.delete(p))
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''))
  }
  const link: EmailLink | null = verify ? { kind: 'verify', token: verify } : reset ? { kind: 'reset', token: reset } : null
  return { loginFailed, link, lang }
}

export function App() {
  const { t, lang, setLang } = useI18n()
  // undefined = still checking the session
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [start] = useState(readUrl)
  const [resetToken, setResetToken] = useState<string | null>(start.link?.kind === 'reset' ? start.link.token : null)
  const [notice, setNotice] = useState<Notice | null>(
    start.loginFailed ? { kind: 'error', text: t.app.loginFailed } : null,
  )
  const [loadError, setLoadError] = useState(false)
  const path = usePath()
  const signedOut = useCallback(() => setUser(null), [])
  /** The template picked for the next memes (in the generator, or "Use this template" on the templates page) */
  const [template, setTemplate] = useState<TemplateCard | null>(null)
  /** A topic / template the visitor chose on the public website, waiting for the generator */
  const [intent] = useState(loadIntent)

  // The public page's language (/it/... links carry lang=it)
  useEffect(() => {
    if (start.lang) setLang(start.lang)
  }, [start, setLang])

  // Once the generator can show: fill in the visitor's template (the topic goes in through initialTopic)
  const ready = !!user && user.termsAccepted
  useEffect(() => {
    if (!ready || !intent) return
    clearIntent()
    if (intent.template) {
      fetchTemplates()
        .then((all) => {
          const picked = all.find((t) => t.id === intent.template)
          if (picked) setTemplate(picked)
        })
        .catch(() => {
          /* the AI picks the templates instead */
        })
    }
  }, [ready, intent])

  useEffect(() => {
    const verifyToken = start.link?.kind === 'verify' ? start.link.token : null
    const load = verifyToken
      ? confirmEmail(verifyToken).catch(async (e) => {
          setNotice({
            kind: 'error',
            text: lang === 'en' && e instanceof ApiError && e.message ? e.message : t.app.badConfirmLink,
          })
          return fetchMe()
        })
      : fetchMe()
    load.then(setUser).catch(() => {
      setLoadError(true)
      setUser(null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once; the texts are the ones shown at that moment
  }, [start])

  function signedIn(u: User) {
    setNotice(null)
    setResetToken(null)
    setUser(u)
  }

  /** The backend refused because the terms changed: reload the user, which shows the terms again. */
  function termsNeeded() {
    fetchMe()
      .then(setUser)
      .catch(() => setUser(null))
  }

  function accountDeleted() {
    setUser(null)
    setNotice({ kind: 'info', text: t.app.deleted })
    navigate('/')
  }

  async function handleSignOut() {
    try {
      await signOut()
    } finally {
      setUser(null)
      navigate('/')
    }
  }

  if (user === undefined) {
    return (
      <div className="boot" role="status" aria-busy="true">
        <LaughLoader />
        <span className="sr-only">{t.app.loading}</span>
      </div>
    )
  }

  let page
  if (path === '/contact') {
    page = <Contact user={user} />
  } else if (!user && resetToken) {
    page = <ResetPassword token={resetToken} onSignedIn={signedIn} onCancel={() => setResetToken(null)} />
  } else if (!user) {
    page = (
      <>
        {loadError && (
          <p className="notice notice-error banner" role="alert">
            {t.app.serverDown}
          </p>
        )}
        <SignIn notice={notice} onSignedIn={signedIn} />
      </>
    )
  } else if (!user.termsAccepted) {
    page = <TermsGate user={user} onAccepted={setUser} onSignedOut={signedOut} onDeleted={accountDeleted} />
  } else {
    page = (
      <FavoritesProvider onSignedOut={signedOut}>
        {/* Kept mounted on the other pages, so the last memes are still there on the way back */}
        <div hidden={path === '/profile' || path === '/templates' || path === '/premium'}>
          <Generator
            initialTopic={intent?.topic}
            onSignedOut={signedOut}
            onTermsNeeded={termsNeeded}
            template={template}
            onTemplateChange={setTemplate}
          />
        </div>
        {path === '/profile' && <Profile user={user} onSignedOut={signedOut} onDeleted={accountDeleted} />}
        {path === '/premium' && <Premium onSignedOut={signedOut} />}
        {path === '/templates' && (
          <Templates
            onSignedOut={signedOut}
            onUse={(t) => {
              setTemplate(t)
              navigate('/')
            }}
          />
        )}
      </FavoritesProvider>
    )
  }

  return (
    <div className="site">
      <SiteHeader user={user} path={path} onSignOut={handleSignOut} />
      <div className="site-main">{page}</div>
      <SiteFooter />
    </div>
  )
}
