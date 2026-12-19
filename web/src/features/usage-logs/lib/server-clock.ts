/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
let offsetMs = 0
const listeners = new Set<() => void>()

function notifyListeners() {
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Aligns the browser clock with the log API's server clock. Both timestamps
 * are sampled close together when a log response arrives, so the offset
 * absorbs client/server clock skew for live pending-duration timers.
 */
export function syncServerClock(
  serverTimeMs: number,
  clientTimeMs = Date.now()
) {
  if (!Number.isFinite(serverTimeMs) || serverTimeMs <= 0) return
  const next = serverTimeMs - clientTimeMs
  if (Math.abs(next - offsetMs) < 1) return
  offsetMs = next
  notifyListeners()
}

export function resetServerClock() {
  if (offsetMs === 0) return
  offsetMs = 0
  notifyListeners()
}

export function getServerNowMs() {
  return Date.now() + offsetMs
}

export function subscribeServerClock(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
