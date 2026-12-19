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
import { CircleAlert } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import {
  dotColorMap,
  textColorMap,
  type StatusVariant,
} from '@/components/status-badge'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { formatUseTime } from '@/lib/format'
import { cn } from '@/lib/utils'

import { getFirstResponseTimeColor, getResponseTimeColor } from '../lib/format'
import { getServerNowMs, subscribeServerClock } from '../lib/server-clock'
import type { LogOtherData } from '../types'

/**
 * Softened fills for the full-height timing bar. The bar sits directly beside
 * dense numeric text, so the saturated `dotColorMap` tones (tuned for small
 * dots and badges) read as too high-contrast at that size; a translucent fill
 * keeps the status legible while matching the page's muted palette.
 */
const barColorMap: Record<StatusVariant, string> = {
  ...dotColorMap,
  success: 'bg-success/90',
  warning: 'bg-warning/80',
  danger: 'bg-destructive/80',
  neutral: 'bg-neutral/80',
}

interface TimingMetricsCellProps {
  useTimeSec: number
  completionTokens: number
  frtMs?: number
  isStream: boolean
  /**
   * When true the request is still in flight: the duration ticks from row
   * creation, and the first token shows its latency as soon as it is known.
   */
  isPending?: boolean
  /**
   * Row creation time (Unix seconds). While pending, the duration label ticks
   * from it so the row shows how long the request has been running.
   */
  createdAt?: number
  /** Request start time in Unix milliseconds for pending rows. */
  startedAtMs?: number
  className?: string
  /**
   * Compact layout for the mobile card: labels flow horizontally instead of
   * stacking.
   */
  compact?: boolean
  /**
   * `bar` (default) draws a full-height color segment beside the labels,
   * matching the dense desktop table. `dot` swaps that segment for small
   * status dots inline with each label, matching the lighter-weight status
   * indicator used elsewhere on the mobile card.
   */
  indicator?: 'bar' | 'dot'
}

const PENDING_CLOCK_TICK_MS = 250
const pendingClockListeners = new Set<() => void>()
let pendingClockTimer: number | undefined

function subscribePendingClock(listener: () => void) {
  pendingClockListeners.add(listener)
  const unsubscribeServer = subscribeServerClock(listener)
  if (pendingClockTimer === undefined) {
    pendingClockTimer = window.setInterval(() => {
      for (const notify of pendingClockListeners) {
        notify()
      }
    }, PENDING_CLOCK_TICK_MS)
  }
  return () => {
    unsubscribeServer()
    pendingClockListeners.delete(listener)
    if (pendingClockListeners.size === 0 && pendingClockTimer !== undefined) {
      window.clearInterval(pendingClockTimer)
      pendingClockTimer = undefined
    }
  }
}

function subscribeNothing() {
  return () => {}
}

function getCurrentClockMs() {
  return (
    Math.floor(getServerNowMs() / PENDING_CLOCK_TICK_MS) * PENDING_CLOCK_TICK_MS
  )
}

/**
 * Ticks while a request is in flight so its duration label keeps counting
 * instead of freezing on a placeholder. Pending rows share one ticker and use
 * the server-aligned clock plus the request-start millisecond anchor, matching
 * the settled duration's time base.
 */
function usePendingElapsedSeconds(
  createdAt: number | undefined,
  startedAtMs: number | undefined,
  enabled: boolean
): number | null {
  const nowMs = useSyncExternalStore(
    enabled ? subscribePendingClock : subscribeNothing,
    getCurrentClockMs,
    getCurrentClockMs
  )
  if (!enabled) {
    return null
  }
  if (startedAtMs != null && startedAtMs > 0) {
    return Math.max(0, (nowMs - startedAtMs) / 1000)
  }
  if (createdAt == null || createdAt <= 0) {
    return null
  }
  return Math.max(0, nowMs / 1000 - createdAt)
}

export function TimingMetricsCell(props: TimingMetricsCellProps) {
  const { t } = useTranslation()
  const indicator = props.indicator ?? 'bar'
  const isPending = props.isPending === true
  const pendingElapsed = usePendingElapsedSeconds(
    props.createdAt,
    props.startedAtMs,
    isPending
  )
  const showFirstToken = props.isStream
  const firstTokenSeconds =
    props.frtMs != null && props.frtMs > 0 ? props.frtMs / 1000 : null
  const firstTokenVariant: StatusVariant =
    firstTokenSeconds == null
      ? 'neutral'
      : getFirstResponseTimeColor(firstTokenSeconds)
  const totalTimeVariant = getResponseTimeColor(
    props.useTimeSec,
    props.completionTokens
  )
  let firstTokenLabel: string
  if (firstTokenSeconds != null) {
    firstTokenLabel = formatUseTime(firstTokenSeconds)
  } else if (isPending) {
    // The stream has not produced its first token yet.
    firstTokenLabel = '—'
  } else {
    firstTokenLabel = t('N/A')
  }
  let totalTimeLabel: string
  if (!isPending) {
    totalTimeLabel = formatUseTime(props.useTimeSec)
  } else if (pendingElapsed != null) {
    // The request cannot finish before its first token. Server/browser clock
    // skew or a row created after the request started can make the live timer
    // look shorter than the first-token latency already shown on this row.
    const elapsedSeconds =
      firstTokenSeconds != null
        ? Math.max(pendingElapsed, firstTokenSeconds)
        : pendingElapsed
    totalTimeLabel = formatUseTime(elapsedSeconds)
  } else {
    totalTimeLabel = '—'
  }

  const labels = (
    <div
      className={cn(
        'flex min-h-8 min-w-0 flex-col justify-center gap-0.5 text-xs leading-tight',
        props.compact &&
          'min-h-0 flex-row flex-wrap items-center gap-x-2.5 gap-y-1'
      )}
    >
      {showFirstToken && (
        <div className='flex items-baseline gap-1.5'>
          {indicator === 'dot' && (
            <span
              aria-hidden
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                dotColorMap[firstTokenVariant]
              )}
            />
          )}
          <span className='text-muted-foreground shrink-0'>
            {t('First token')}
          </span>
          <span className={cn('tabular-nums', textColorMap[firstTokenVariant])}>
            {firstTokenLabel}
          </span>
        </div>
      )}
      <div className='flex items-baseline gap-1.5'>
        {indicator === 'dot' && (
          <span
            aria-hidden
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              dotColorMap[totalTimeVariant]
            )}
          />
        )}
        <span className='text-muted-foreground shrink-0'>{t('Duration')}</span>
        <span className={cn('tabular-nums', textColorMap[totalTimeVariant])}>
          {totalTimeLabel}
        </span>
      </div>
    </div>
  )

  if (indicator === 'dot') {
    return (
      <div className={cn('flex items-stretch', props.className)}>{labels}</div>
    )
  }

  return (
    <div className={cn('flex items-stretch gap-2', props.className)}>
      <span
        aria-hidden
        className={cn(
          'flex w-1 shrink-0 flex-col overflow-hidden rounded-full',
          !showFirstToken && barColorMap[totalTimeVariant]
        )}
      >
        {showFirstToken && (
          <>
            <span className={cn('flex-1', barColorMap[firstTokenVariant])} />
            <span className={cn('flex-1', barColorMap[totalTimeVariant])} />
          </>
        )}
      </span>
      {labels}
    </div>
  )
}

interface StreamTpsCellProps {
  isStream: boolean
  compact?: boolean
  /** Task logs are asynchronous jobs; stream vs non-stream does not apply. */
  isTask?: boolean
  /** The task request returned its result inline, so it is a synchronous call. */
  isSyncTask?: boolean
  tokensPerSecond?: number | null
  /**
   * Throughput over the generation window only (total duration minus the
   * first-token wait). Rendered in parentheses after the overall TPS so the
   * list keeps both the end-to-end and the post-first-token view.
   */
  tokensPerSecondAfterFirstToken?: number | null
  /**
   * Consume-log status: 1 renders the in-progress placeholder, 2 the failed
   * badge, 3 the timed-out badge (a row whose serving process died), each of
   * which replaces the throughput line.
   */
  status?: number
  isPending?: boolean
  streamStatus?: LogOtherData['stream_status']
  /**
   * The request ended because the caller hung up. Shows the alert marker even
   * when the failed row has no stream status of its own.
   */
  clientGone?: boolean
  className?: string
}

export function StreamTpsCell(props: StreamTpsCellProps) {
  const { t } = useTranslation()
  const showStreamError =
    props.clientGone === true ||
    (props.isStream && props.streamStatus && props.streamStatus.status !== 'ok')
  const isPending = props.isPending === true || props.status === 1
  const isFailed = props.status === 2
  const isTimedOut = props.status === 3
  let streamLabelTone = 'text-muted-foreground'
  if (isPending || isTimedOut) {
    streamLabelTone = 'text-warning'
  } else if (props.isStream) {
    streamLabelTone = 'text-info'
  }
  let tpsLabel = '—'
  if (!isPending && !isFailed && !isTimedOut) {
    if (props.tokensPerSecond != null) {
      tpsLabel = `${Math.round(props.tokensPerSecond)} t/s`
      if (props.tokensPerSecondAfterFirstToken != null) {
        tpsLabel = `${tpsLabel} (${Math.round(props.tokensPerSecondAfterFirstToken)} t/s)`
      }
    }
  }
  let streamLabel = props.isStream ? t('Stream') : t('Non-stream')
  if (props.isTask) {
    streamLabel = props.isSyncTask ? t('Sync') : t('Async')
  }
  if (isPending) {
    streamLabel = t('In progress')
  } else if (isFailed) {
    streamLabel = t('Failed')
  } else if (isTimedOut) {
    streamLabel = t('Timed out')
  }

  return (
    <div
      className={cn(
        'flex shrink-0 flex-col items-start justify-center gap-0.5 text-xs leading-tight',
        props.compact && 'flex-row flex-wrap items-center gap-1.5',
        props.className
      )}
    >
      <span
        className={cn(
          'inline-flex items-center gap-1 font-medium',
          streamLabelTone
        )}
      >
        {streamLabel}
        {isPending && (
          <span
            aria-hidden
            className='bg-warning size-1.5 shrink-0 animate-pulse rounded-full'
          />
        )}
        {showStreamError && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                aria-label={
                  props.clientGone ? 'client_gone' : t('Stream Status')
                }
                render={<CircleAlert className='text-destructive size-3' />}
              />
              <TooltipContent>
                <div className='space-y-0.5 text-xs'>
                  <p>
                    {t('Stream Status')}: {t('Error')}
                  </p>
                  <p>
                    {props.streamStatus?.end_reason ||
                      (props.clientGone ? 'client_gone' : 'unknown')}
                  </p>
                  {(props.streamStatus?.error_count ?? 0) > 0 && (
                    <p>
                      {t('Soft Errors')}: {props.streamStatus?.error_count}
                    </p>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </span>
      {(!props.compact ||
        (props.isStream && props.tokensPerSecond != null)) && (
        <span className='text-muted-foreground/60 px-0.5 tabular-nums'>
          {tpsLabel}
        </span>
      )}
    </div>
  )
}
