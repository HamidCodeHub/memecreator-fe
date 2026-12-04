import { useEffect, useState } from 'react'
import type { JobStep } from './api'
import { useI18n } from './i18n'
import { LaughLoader } from './LaughLoader'

/** How far the server got with a set (from the request's step, done and total). */
export type Progress = { step: JobStep; done: number; total: number }

/**
 * What people see while their set is made: the laughing logo (LaughLoader), three steps (writing the jokes,
 * drawing, done) with the current one marked, one sentence about what is happening now, the seconds so far, and
 * that leaving or reloading is fine.
 * Real progress from the server, so a page that sits still for 20 s still shows it's alive.
 */
export function SetProgress({
  progress,
  photo,
  template,
  startedAt,
  already,
  topic,
}: {
  /** null: just sent, nothing heard from the server yet */
  progress: Progress | null
  /** a set from the person's photo */
  photo: boolean
  /** the template all memes use, if the person picked one */
  template: string | null
  /** when the request was sent (ms since epoch), for the seconds counter */
  startedAt: number
  /** the person asked for a new set while this one was still being made */
  already: boolean
  topic: string
}) {
  const { t } = useI18n()
  const step: JobStep = progress?.step ?? 'WRITING'
  const current = step === 'DRAWING' ? 1 : step === 'SAVING' ? 2 : 0

  let message: string
  if (step === 'QUEUED') message = t.generator.stepQueued
  else if (step === 'DRAWING' && progress) message = t.generator.stepDrawing(progress.done, progress.total)
  else if (step === 'SAVING') message = t.generator.stepSaving
  else if (photo) message = t.generator.loadingPhoto
  else if (template) message = t.generator.loadingTemplate(template)
  else message = t.generator.loadingAny

  const names = [t.generator.stepWrite, t.generator.stepDraw, t.generator.stepDone]

  return (
    <div className="set-progress">
      {already && <p className="notice notice-info">{t.generator.alreadyRunning(topic)}</p>}
      <LaughLoader label={t.generator.onTheWay} />
      <ol className="progress-steps" aria-label={t.generator.stepsLabel}>
        {names.map((name, i) => (
          <li
            key={name}
            className={i < current ? 'is-done' : i === current ? 'is-current' : undefined}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className="progress-dot" aria-hidden="true" />
            {name}
            {i === 1 && step === 'DRAWING' && progress && progress.total > 0 && (
              <span className="progress-count">
                {' '}
                {progress.done}/{progress.total}
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="status progress-status">
        <span role="status" aria-live="polite">
          {message}
        </span>{' '}
        <Elapsed since={startedAt} />
      </p>
      <p className="progress-hint">{t.generator.canLeave}</p>
    </div>
  )
}

/** Seconds since the request was sent; hidden from screen readers (it would be read out every second). */
function Elapsed({ since }: { since: number }) {
  const { t } = useI18n()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <span className="progress-elapsed" aria-hidden="true">
      {t.generator.elapsed(seconds)}
    </span>
  )
}
