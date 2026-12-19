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
import { act, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'

import { resetServerClock, syncServerClock } from '../../lib/server-clock'
import { TimingMetricsCell } from '../timing-metrics-cell'

describe('usage log in-progress timing display', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en', 'translation', {
      'First token': 'First token',
      Duration: 'Duration',
      'N/A': 'N/A',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    resetServerClock()
  })

  test('shows the first-token latency as soon as it is known for a pending row', () => {
    render(
      <TimingMetricsCell
        useTimeSec={0}
        completionTokens={0}
        frtMs={1500}
        isStream
        isPending
      />
    )

    expect(screen.getByText('1.5s')).toBeInTheDocument()
  })

  test('keeps the pending duration counting from the row creation time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
    const createdAt = Math.floor(Date.now() / 1000) - 12

    render(
      <TimingMetricsCell
        useTimeSec={0}
        completionTokens={0}
        isStream
        isPending
        createdAt={createdAt}
      />
    )

    expect(screen.getByText('12.0s')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(screen.getByText('14.0s')).toBeInTheDocument()
  })

  test('uses the server-aligned clock and millisecond request start', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
    const clientNow = Date.now()
    const skewMs = 5000
    syncServerClock(clientNow + skewMs, clientNow)
    const startedAtMs = clientNow + skewMs - 12000

    render(
      <TimingMetricsCell
        useTimeSec={0}
        completionTokens={0}
        frtMs={1400}
        isStream
        isPending
        createdAt={Math.floor(startedAtMs / 1000)}
        startedAtMs={startedAtMs}
      />
    )

    expect(screen.getByText('12.0s')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getByText('13.0s')).toBeInTheDocument()
  })

  test('does not show a pending duration shorter than the first-token latency', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
    const createdAt = Math.floor(Date.now() / 1000)

    render(
      <TimingMetricsCell
        useTimeSec={0}
        completionTokens={0}
        frtMs={1400}
        isStream
        isPending
        createdAt={createdAt}
      />
    )

    expect(screen.getAllByText('1.4s')).toHaveLength(2)
  })

  test('uses the new row start time when a pending row replaces a completed row', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))

    const { rerender } = render(
      <TimingMetricsCell useTimeSec={3} completionTokens={10} isStream />
    )

    act(() => {
      vi.advanceTimersByTime(6000)
    })

    const createdAt = Math.floor(Date.now() / 1000) - 6
    rerender(
      <TimingMetricsCell
        useTimeSec={0}
        completionTokens={0}
        isStream
        isPending
        createdAt={createdAt}
      />
    )

    expect(screen.getByText('6.0s')).toBeInTheDocument()
  })

  test('keeps the settled values once the row completes', () => {
    render(
      <TimingMetricsCell
        useTimeSec={3.5}
        completionTokens={10}
        frtMs={1500}
        isStream
      />
    )

    expect(screen.getByText('1.5s')).toBeInTheDocument()
    expect(screen.getByText('3.5s')).toBeInTheDocument()
  })
})
