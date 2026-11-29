import type { User } from './api'

export function Avatar({ user, size = 32 }: { user: User; size?: number }) {
  return user.picture ? (
    <img className="avatar" src={user.picture} alt="" referrerPolicy="no-referrer" width={size} height={size} />
  ) : (
    <span className="avatar avatar-initial" aria-hidden="true" style={{ width: size, height: size }}>
      {(user.name ?? user.email ?? '?').charAt(0).toUpperCase()}
    </span>
  )
}
