import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  ApiError,
  fetchActiveSet,
  fetchRequestedSet,
  isMemeSet,
  makeMemes,
  makePhotoMemes,
  newRequestId,
  type JobView,
  type MemeSet,
  type TemplateCard,
} from './api'
import { CaptionFrame } from './CaptionFrame'
import { MemeCard, memeFileName } from './MemeCard'
import { PhotoAttach, PhotoPreview, photoProblem } from './PhotoAttach'
import { SetProgress, type Progress } from './SetProgress'
import { TemplatePicker } from './TemplatePicker'
import { serverText } from './errors'
import { resetWhen, useI18n, type Lang } from './i18n'
import type { Messages } from './messages'
import { planChanged, usePlan } from './plan'
import { appHref, followLink } from './router'

/** Languages the captions can be written in (each in its own language) */
const CAPTION_LANGUAGES = [
  { value: 'English', label: 'English' },
  { value: 'Italian', label: 'Italiano' },
  { value: 'German', label: 'Deutsch' },
]

const MAX_TOPIC = 300
const SET_SIZE = 6

type State =
  | { kind: 'idle' }
  | {
      kind: 'loading'
      topic: string
      /** a set from a photo */
      photo: boolean
      /** the template all memes use, if one was picked */
      template: string | null
      /** what the server last said; null until it says something */
      progress: Progress | null
      /** the person asked for a new set while this one was still being made */
      already: boolean
      startedAt: number
    }
  | { kind: 'done'; set: MemeSet; away?: boolean }
  | { kind: 'error'; message: string }


/**
 * The set being made, kept in sessionStorage: the server makes it in the background, so a reloaded page (or a
 * phone coming back from another app) picks it up again by its id instead of the person spending another prompt.
 */
type Pending = {
  id: string
  topic: string
  startedAt: number
  photo?: boolean
  /** the picked template's name, for the progress text */
  template?: string | null
}

const PENDING_KEY = 'mfl.pendingSet'
/** The server keeps requests in memory for 30 minutes (then in its database for a day) */
const PENDING_MAX_AGE = 25 * 60_000
/** Just after sending, the server may not have the request yet: a "don't know it" is asked again */
const PENDING_YOUNG = 15_000

function savePending(p: Pending | null) {
  try {
    if (p) sessionStorage.setItem(PENDING_KEY, JSON.stringify(p))
    else sessionStorage.removeItem(PENDING_KEY)
  } catch {
    /* storage off: only the retry within the page works */
  }
}

function loadPending(): Pending | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as Pending | null
    if (p && typeof p.id === 'string' && typeof p.startedAt === 'number') {
      if (Date.now() - p.startedAt < PENDING_MAX_AGE) return p
      sessionStorage.removeItem(PENDING_KEY)
    }
  } catch {
    /* nothing usable */
  }
  return null
}

/** The connection dropped before the answer came (the phone switched apps, the tunnel gave up): the set may be made */
const answerLost = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 520)

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Resolves when the page is on screen (requests from a hidden page on a phone are often cut off) */
function whenVisible(): Promise<void> {
  if (document.visibilityState === 'visible') return Promise.resolve()
  return new Promise((resolve) => {
    const on = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', on)
      resolve()
    }
    document.addEventListener('visibilitychange', on)
  })
}

/** A tile stands for a meme that's already drawn (while the rest are still being drawn). */
const isDrawn = (p: Progress | null, i: number) =>
  p !== null && ((p.step === 'DRAWING' && i < p.done) || p.step === 'SAVING')

function errorMessage(e: unknown, t: Messages, lang: Lang, photo: boolean): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return serverText(e, lang, t.generator.hourlyLimit)
    if (e.code === 'BUSY') return t.generator.busy
    if (e.code === 'RESTARTED') return t.generator.restarted
    if (e.status === 413) return t.photo.tooBig
    if (e.status === 400) return serverText(e, lang, photo ? t.photo.notPhoto : t.generator.badTopic)
    if (e.status === 502 || e.status === 503) return t.common.aiUnavailable
    if (e.status === 0) return e.message
  }
  return t.generator.failed
}

export function Generator({
  initialTopic,
  onSignedOut,
  onTermsNeeded,
  template,
  onTemplateChange,
}: {
  /** A topic the visitor typed on the public website before signing in */
  initialTopic?: string
  onSignedOut: () => void
  /** The backend says the current terms aren't accepted (they changed): show the terms again */
  onTermsNeeded: () => void
  /** the template all memes should use; null: the AI picks */
  template: TemplateCard | null
  onTemplateChange: (t: TemplateCard | null) => void
}) {
  const { t, lang, locale, captionLanguage } = useI18n()
  const [topic, setTopic] = useState(initialTopic ?? '')
  // The captions are in the site's language unless the person picks another one (until the site language changes)
  const [language, setLanguage] = useState(captionLanguage)
  useEffect(() => setLanguage(captionLanguage), [captionLanguage])
  const [state, setState] = useState<State>({ kind: 'idle' })
  /** "Use your photo": memes are made from it, and the topic becomes optional */
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const resultsRef = useRef<HTMLElement>(null)
  const ids = { topic: useId(), language: useId(), hint: useId() }

  const plan = usePlan(onSignedOut)
  /** null: no daily limit (or not known yet) */
  const promptsLeft = plan?.remainingToday ?? null
  const outOfPrompts = promptsLeft === 0

  const loading = state.kind === 'loading'
  const trimmed = topic.trim()

  /** id of the set this page is waiting for; null when none (or after leaving the page) */
  const activeRef = useRef<string | null>(null)
  /** id of the set being followed with fetchRequestedSet (one loop at a time) */
  const followingRef = useRef<string | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state

  function finish(id: string, set: MemeSet, away = false) {
    if (activeRef.current !== id) return
    activeRef.current = null
    savePending(null)
    setState({ kind: 'done', set, away })
    planChanged()
    requestAnimationFrame(() => resultsRef.current?.focus())
  }

  function fail(id: string, err: unknown, wasPhoto: boolean) {
    if (activeRef.current !== id) return
    activeRef.current = null
    savePending(null)
    if (err instanceof ApiError && err.code === 'DAILY_LIMIT') {
      setState({ kind: 'idle' })
      planChanged()
      return
    }
    if (err instanceof ApiError && err.status === 401) {
      onSignedOut()
      return
    }
    if (err instanceof ApiError && err.code === 'TERMS_NOT_ACCEPTED') {
      setState({ kind: 'idle' })
      onTermsNeeded()
      return
    }
    setState({ kind: 'error', message: errorMessage(err, t, lang, wasPhoto) })
  }
  // loops started in an earlier render use the current texts and callbacks
  const failRef = useRef(fail)
  failRef.current = fail

  /** Shows what the server last said about the set this page is waiting for. */
  function showProgress(id: string, view: JobView) {
    if (activeRef.current !== id) return
    setState((st) =>
      st.kind === 'loading' ? { ...st, progress: { step: view.step, done: view.done, total: view.total } } : st,
    )
  }

  /** Shows the wait for a set: this page's (just sent), or one found in storage or on the server. */
  function startWaiting(p: Pending, opts: { already?: boolean; view?: JobView } = {}) {
    activeRef.current = p.id
    savePending(p)
    setState({
      kind: 'loading',
      topic: p.topic,
      photo: p.photo ?? false,
      template: p.template ?? null,
      progress: opts.view ? { step: opts.view.step, done: opts.view.done, total: opts.view.total } : null,
      already: opts.already ?? false,
      startedAt: p.startedAt,
    })
  }

  /** Starts waiting for a set the server is already making, and follows it. */
  function adopt(p: Pending, opts: { already?: boolean; view?: JobView } = {}) {
    startWaiting(p, opts)
    void follow(p, opts.view?.version ?? 0)
  }
  const adoptRef = useRef(adopt)
  adoptRef.current = adopt

  /**
   * Follows the set by its id (never makes a new one) while the page is on screen: each answer is news (progress)
   * or the end. The server holds each request up to 20 s until something changes.
   */
  async function follow(p: Pending, since: number) {
    if (followingRef.current === p.id) return
    followingRef.current = p.id
    let version = since
    try {
      let offline = 0
      while (activeRef.current === p.id) {
        await whenVisible()
        if (activeRef.current !== p.id) return
        let found: MemeSet | JobView | null
        try {
          found = await fetchRequestedSet(p.id, version)
        } catch (err) {
          if (answerLost(err) && ++offline < 20) {
            await sleep(3000)
            continue
          }
          failRef.current(p.id, err, p.photo ?? false) // e.g. 503 AI_UNAVAILABLE: it didn't count
          return
        }
        offline = 0
        if (found === null) {
          // The server doesn't know the request
          if (Date.now() - p.startedAt < PENDING_YOUNG) {
            await sleep(3000) // it may not have arrived yet
            continue
          }
          failRef.current(p.id, undefined, p.photo ?? false) // never made, so not counted
          return
        }
        if (isMemeSet(found)) {
          finish(p.id, found)
          return
        }
        version = found.version
        showProgress(p.id, found)
      }
    } finally {
      if (followingRef.current === p.id) followingRef.current = null
    }
  }
  const followRef = useRef(follow)
  followRef.current = follow

  useEffect(() => {
    // Back on a page that was reloaded (or left) while a set was being made: follow that set
    const p = loadPending()
    if (p) {
      adoptRef.current(p)
      setTopic((current) => current || p.topic) // the box shows what the memes are about
    } else {
      // A set being made in another tab or on another device, or one that finished while no page was open
      fetchActiveSet()
        .then((view) => {
          if (!view || activeRef.current !== null || stateRef.current.kind !== 'idle') return
          if (view.status === 'DONE' && view.set) {
            setState({ kind: 'done', set: view.set, away: true })
            planChanged()
          } else if (view.status === 'QUEUED' || view.status === 'RUNNING') {
            setTopic((current) => current || (view.topic ?? ''))
            adoptRef.current(
              { id: view.requestId, topic: view.topic ?? '', startedAt: Date.now(), photo: view.kind === 'PHOTO' },
              { view },
            )
          }
        })
        .catch(() => {
          /* nothing to pick up (or signed out: the plan request handles that) */
        })
    }
    // Back from another app while waiting: the answer may never come through the suspended request
    const onVisible = () => {
      const id = activeRef.current
      const pending = loadPending()
      if (document.visibilityState === 'visible' && id && pending?.id === id) void followRef.current(pending, 0)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      activeRef.current = null // the set stays pending in storage and is shown next time
    }
  }, [])

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if ((!trimmed && !photo) || loading || outOfPrompts) return
    const wasPhoto = photo !== null
    const pending: Pending = {
      id: newRequestId(),
      topic: trimmed,
      startedAt: Date.now(),
      photo: wasPhoto,
      template: wasPhoto ? null : (template?.name ?? null),
    }
    startWaiting(pending)
    let answer: JobView | MemeSet
    try {
      answer = photo
        ? await makePhotoMemes(photo, trimmed, language, pending.id)
        : await makeMemes(trimmed, language, template?.id ?? null, pending.id)
    } catch (err) {
      if (answerLost(err)) {
        void follow(pending, 0) // the set may be queued and counted: follow it instead of losing the prompt
        return
      }
      fail(pending.id, err, wasPhoto)
      return
    }
    if (activeRef.current !== pending.id) return
    if (isMemeSet(answer)) {
      finish(pending.id, answer) // an older server answers with the set itself
      return
    }
    if (answer.alreadyRunning) {
      // This account is already making a set (another tab or device): show that one, no new prompt was used
      adopt(
        { id: answer.requestId, topic: answer.topic ?? '', startedAt: Date.now(), photo: answer.kind === 'PHOTO' },
        { already: true, view: answer },
      )
      return
    }
    if (answer.status === 'DONE' && answer.set) {
      finish(pending.id, answer.set)
      return
    }
    showProgress(pending.id, answer)
    void follow(pending, answer.version)
  }

  function pickExample(text: string) {
    setTopic(text)
    inputRef.current?.focus()
  }

  return (
    <main className="workspace">
      <form
        className={`composer${dragging ? ' is-dragging' : ''}`}
        onSubmit={submit}
        onDragOver={(e) => {
          if (loading || !e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(e) => {
          if (loading || !e.dataTransfer.files.length) return
          e.preventDefault()
          setDragging(false)
          const f = e.dataTransfer.files[0]
          const problem = photoProblem(f, t)
          setPhotoError(problem)
          if (!problem) setPhoto(f)
        }}
      >
        <label htmlFor={ids.topic} className="composer-label">
          {photo ? (
            <>
              {t.generator.photoLabel} <span className="optional">{t.common.optional}</span>
            </>
          ) : (
            t.generator.topicLabel
          )}
        </label>
        <textarea
          id={ids.topic}
          ref={inputRef}
          className="topic"
          rows={2}
          maxLength={MAX_TOPIC}
          value={topic}
          placeholder={photo ? t.generator.photoPlaceholder : t.generator.topicPlaceholder}
          aria-describedby={ids.hint}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => {
            // Enter makes memes; Shift+Enter adds a line
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void submit()
            }
          }}
        />
        <div className="composer-row">
          {!photo && (
            <TemplatePicker value={template} onChange={onTemplateChange} onSignedOut={onSignedOut} disabled={loading} />
          )}
          <PhotoAttach photo={photo} onChange={setPhoto} onError={setPhotoError} disabled={loading} />
          <div className="field-inline">
            <label htmlFor={ids.language}>{t.generator.captionLanguage}</label>
            <select id={ids.language} value={language} onChange={(e) => setLanguage(e.target.value)}>
              {CAPTION_LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <span id={ids.hint} className="counter">
            {topic.length}/{MAX_TOPIC}
          </span>
          <button type="submit" className="primary" disabled={(!trimmed && !photo) || loading || outOfPrompts}>
            {loading ? t.generator.making : state.kind === 'done' ? t.generator.makeNew : t.generator.make}
          </button>
        </div>

        {photoError && (
          <p className="field-error" role="alert">
            {photoError}
          </p>
        )}

        {plan && promptsLeft !== null && !outOfPrompts && (
          <p className="prompts-left">
            {t.generator.promptsLeft(promptsLeft, plan.promptsPerDay)}{' '}
            {plan.plan === 'FREE' && (
              <a href={appHref('/premium')} onClick={followLink}>
                {t.generator.needMore}
              </a>
            )}
          </p>
        )}

        {state.kind !== 'done' && !loading && !photo && !outOfPrompts && (
          <div className="examples">
            <span>{t.generator.tryLabel}</span>
            {t.generator.examples.map((ex) => (
              <button key={ex} type="button" className="chip" onClick={() => pickExample(ex)}>
                {ex}
              </button>
            ))}
          </div>
        )}
      </form>

      {state.kind === 'loading' && (
        <SetProgress
          progress={state.progress}
          photo={state.photo}
          template={state.template}
          startedAt={state.startedAt}
          already={state.already}
          topic={state.topic}
        />
      )}

      <p className={`status${state.kind !== 'idle' && state.kind !== 'error' ? ' sr-only' : ''}`} role="status" aria-live="polite">
        {state.kind === 'done' && t.generator.ready(state.set.memes.length)}
      </p>

      {state.kind === 'error' && (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      )}

      {plan && outOfPrompts && !loading && (
        <section className="limit-card" role="status" aria-labelledby="limit-title">
          <h2 id="limit-title" className="limit-title">
            {t.generator.limitTitle(plan.promptsPerDay)}
          </h2>
          <p className="limit-text">
            {t.generator.limitBack(resetWhen(plan.resetsAt, t, locale))}
            {plan.plan === 'FREE' && ` ${t.generator.premiumMore}`}
          </p>
          {plan.plan === 'FREE' && (
            <a href={appHref('/premium')} className="primary as-link" onClick={followLink}>
              {t.generator.seePremium}
            </a>
          )}
        </section>
      )}

      {(state.kind === 'idle' || state.kind === 'error') && photo && <PhotoPreview photo={photo} />}

      {(state.kind === 'idle' || state.kind === 'error') && !photo && !outOfPrompts && (
        <CaptionFrame
          className="frame-preview"
          top={trimmed || t.generator.frameTop}
          placeholder={!trimmed}
          bottom={t.generator.frameBottom}
        />
      )}

      {state.kind === 'loading' && (
        <section className="grid" aria-label={t.generator.onTheWay} aria-busy="true">
          {Array.from({ length: state.progress?.total || SET_SIZE }, (_, i) => (
            <div
              key={i}
              className={`tile tile-pending${isDrawn(state.progress, i) ? ' tile-drawn' : ''}`}
              style={{ animationDelay: `${i * 120}ms` }}
            />
          ))}
        </section>
      )}

      {state.kind === 'done' && (
        <section ref={resultsRef} tabIndex={-1} className="results" aria-labelledby="results-title">
          <h2 id="results-title" className="results-title">
            {state.set.topic ? t.generator.resultsAbout(state.set.topic) : t.generator.resultsPhoto}
          </h2>
          {state.away && <p className="results-note">{t.generator.madeWhileAway}</p>}
          {state.set.memes.length < SET_SIZE && (
            <p className="results-note">
              {t.generator.partial(state.set.memes.length, SET_SIZE)}
            </p>
          )}
          <div className="grid">
            {state.set.memes.map((m, i) => (
              <MemeCard
                key={m.url}
                meme={m}
                fileName={memeFileName(state.set.topic || 'my-photo', i, m.url)}
                style={{ animationDelay: `${i * 70}ms` }}
                onSignedOut={onSignedOut}
                onEdited={(edited) =>
                  setState((st) =>
                    st.kind === 'done'
                      ? { kind: 'done', set: { ...st.set, memes: st.set.memes.map((x, k) => (k === i ? edited : x)) } }
                      : st,
                  )
                }
              />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
