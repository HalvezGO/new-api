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
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import type { UsageLog } from '../../data/schema'
import { useCommonLogsColumns } from '../columns/common-logs-columns'
import { UsageLogsProvider } from '../usage-logs-provider'

vi.mock('@/lib/lobe-icon', () => ({
  getLobeIcon: () => null,
}))

vi.mock('@/features/pricing/hooks/use-pricing-data', () => ({
  usePricingData: () => ({ models: [] }),
}))

const retryFailures = [
  {
    retry_index: 0,
    channel_id: 21,
    channel_name: 'retry-channel',
    status_code: 429,
    error_code: 'rate_limit',
    reason: 'upstream rejected the first attempt',
    waited_ms: 100,
  },
  {
    retry_index: 1,
    channel_id: 22,
    channel_name: 'retry-channel-2',
    status_code: 500,
    error_code: 'upstream_error',
    reason: 'upstream failed on the second attempt',
    waited_ms: 200,
  },
]

function buildLog(includeRetryFailures: boolean): UsageLog {
  return {
    id: 1,
    user_id: 1,
    created_at: 1700000000,
    type: 2,
    content: 'log content',
    username: 'tester',
    token_name: 'test-token',
    model_name: 'gpt-4o',
    quota: 0,
    prompt_tokens: 12,
    completion_tokens: 0,
    use_time: 3,
    is_stream: false,
    channel: 21,
    channel_name: 'retry-channel',
    token_id: 1,
    group: 'default',
    ip: '',
    other: JSON.stringify({
      admin_info: { use_channel: [21, 22] },
      ...(includeRetryFailures ? { retry_failures: retryFailures } : {}),
    }),
    request_id: 'req_retry_chain_test',
    upstream_request_id: '',
    status: 2,
  }
}

function ChannelCellHarness(props: { log: UsageLog }) {
  const columns = useCommonLogsColumns(true, false)
  const table = useReactTable({
    data: [props.log],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })
  const cell = table
    .getRowModel()
    .rows[0]?.getVisibleCells()
    .find((item) => item.column.id === 'channel')

  return (
    <div>
      {cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null}
    </div>
  )
}

function cellTree(log: UsageLog) {
  return (
    <UsageLogsProvider>
      <ChannelCellHarness log={log} />
    </UsageLogsProvider>
  )
}

function renderCell(log: UsageLog) {
  return render(cellTree(log))
}

test('the retry chain details link opens the retry history dialog', async () => {
  const user = userEvent.setup()
  renderCell(buildLog(true))

  await user.click(screen.getByRole('button', { name: 'Retry Chain' }))
  await user.click(screen.getByRole('button', { name: 'Details' }))

  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('Status Code')).toBeVisible()
  expect(dialog.getByText('upstream rejected the first attempt')).toBeVisible()
  expect(dialog.getByText('#21 (retry-channel)')).toBeVisible()
})

test('keeps the open retry history dialog on the selected log when the row refreshes without retries', async () => {
  const user = userEvent.setup()
  const { rerender } = renderCell(buildLog(true))

  await user.click(screen.getByRole('button', { name: 'Retry Chain' }))
  await user.click(screen.getByRole('button', { name: 'Details' }))

  expect(
    within(await screen.findByRole('dialog')).getByText(
      'upstream rejected the first attempt'
    )
  ).toBeVisible()

  rerender(cellTree(buildLog(false)))

  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('upstream rejected the first attempt')).toBeVisible()
  expect(
    dialog.getByText('upstream failed on the second attempt')
  ).toBeVisible()
})

test('the retry chain hides the details link without retry records', async () => {
  const user = userEvent.setup()
  renderCell(buildLog(false))

  await user.click(screen.getByRole('button', { name: 'Retry Chain' }))

  expect(screen.getByText('21 → 22')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
})
