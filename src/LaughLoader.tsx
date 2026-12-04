// The loading mark: the real logo icon laughing (a small wobble) inside a spinning ring, with a short label.
// CSS only (see .laugh-loader in styles.css). The ring is ink on light pages and marker yellow on dark ones.
// It is decorative: the place that shows it keeps its own role="status" text for screen readers.
import { LOGO_ICON } from './Logo'

export function LaughLoader({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={className ? `laugh-loader ${className}` : 'laugh-loader'} aria-hidden="true">
      <div className="laugh-loader-mark">
        <span className="laugh-loader-ring" />
        <svg className="laugh-loader-icon" viewBox="0 0 120 120" dangerouslySetInnerHTML={{ __html: LOGO_ICON }} />
      </div>
      {label && <span className="laugh-loader-label">{label}</span>}
    </div>
  )
}
