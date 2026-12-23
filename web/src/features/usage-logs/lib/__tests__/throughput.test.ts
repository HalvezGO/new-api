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
import { describe, expect, test } from 'vitest'

import {
  getEffectiveUseTimeSeconds,
  getTokensPerSecond,
  getTokensPerSecondAfterFirstToken,
} from '../format'

describe('usage log throughput', () => {
  test('computes overall TPS over the whole request duration', () => {
    expect(getTokensPerSecond(289, 35)).toBeCloseTo(8.2571, 3)
  })

  test('returns null when there is no positive duration or tokens', () => {
    expect(getTokensPerSecond(100, 0)).toBeNull()
    expect(getTokensPerSecond(0, 10)).toBeNull()
    expect(getTokensPerSecond(-1, 10)).toBeNull()
  })

  test('computes post-first-token TPS over the generation window', () => {
    // 289 tokens generated in 35s - 33.7s first-token wait = 1.3s window.
    expect(getTokensPerSecondAfterFirstToken(289, 35, 33700)).toBeCloseTo(
      222.3077,
      3
    )
  })

  test('omits the post-first-token TPS when the first-token time is unknown', () => {
    expect(getTokensPerSecondAfterFirstToken(289, 35, undefined)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(289, 35, null)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(289, 35, 0)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(289, 35, -1000)).toBeNull()
  })

  test('omits the post-first-token TPS when no positive generation window remains', () => {
    expect(getTokensPerSecondAfterFirstToken(289, 35, 35000)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(289, 35, 40000)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(0, 35, 33700)).toBeNull()
  })

  test('omits the post-first-token TPS when the generation window is too short', () => {
    // 172 tokens in a 3ms window would otherwise report 57,333 t/s.
    expect(getTokensPerSecondAfterFirstToken(172, 3.4, 3397)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(241, 7.1, 7099)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(20, 1.199, 1000)).toBeNull()
    expect(getTokensPerSecondAfterFirstToken(20, 1.2, 1000)).toBeCloseTo(100, 3)
  })

  test('prefers millisecond duration and falls back to whole seconds', () => {
    expect(
      getEffectiveUseTimeSeconds({ use_time: 0, use_time_ms: 900 })
    ).toBeCloseTo(0.9, 3)
    expect(
      getEffectiveUseTimeSeconds({ use_time: 12, use_time_ms: 12345 })
    ).toBeCloseTo(12.345, 3)
    expect(getEffectiveUseTimeSeconds({ use_time: 12 })).toBe(12)
  })

  test('computes both TPS values from the effective duration', () => {
    const useTime = getEffectiveUseTimeSeconds({
      use_time: 0,
      use_time_ms: 900,
    })
    expect(getTokensPerSecond(74, useTime)).toBeCloseTo(82.222, 3)
    expect(getTokensPerSecondAfterFirstToken(74, useTime, 500)).toBeCloseTo(
      185,
      3
    )
  })
})
