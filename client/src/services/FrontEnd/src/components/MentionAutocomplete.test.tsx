import React from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import MentionAutocomplete from './MentionAutocomplete'

vi.mock('~/hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }))
vi.mock('~/components/Avatar', () => ({ UserAvatar: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function setup() {
  const requests: Array<(username: string | null) => void> = []
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve, reject) => {
    requests.push(username => {
      if (username === null) return reject(new Error('Search failed'))
      resolve(Response.json({ users: [{ tokenId: 1, username }] }))
    })
  })))

  const onSelect = vi.fn()
  const textareaRef = { current: document.createElement('textarea') }
  const input = (text: string) => (
    <MentionAutocomplete text={text} cursorPosition={text.length}
      textareaRef={textareaRef} onSelect={onSelect} />
  )
  const view = render(input('@a'))
  const type = (text: string) => view.rerender(input(text))
  const reply = (index: number, username: string | null) =>
    act(async () => { requests[index](username) })

  return { ...view, type, reply, onSelect }
}

it.each(['alice', null])('ignores an obsolete search result (%s)', async stale => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { type, reply, onSelect } = setup()
  type('@ab')
  await reply(1, 'abby')
  await reply(0, stale)
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(onSelect).toHaveBeenCalledWith('abby', 0, 3)
  expect(error).not.toHaveBeenCalled()
})

it.each(['Enter', 'Tab'])('prevents stale selection with %s while waiting', async key => {
  const { type, reply, onSelect, getByRole, queryByRole } = setup()
  await reply(0, 'alice')
  expect(getByRole('button').textContent).toContain('@alice')
  type('@ab')
  fireEvent.keyDown(window, { key })
  expect(onSelect).not.toHaveBeenCalled()
  expect(queryByRole('button')).toBeNull()
  await reply(1, 'abby')
  fireEvent.keyDown(window, { key })
  expect(onSelect).toHaveBeenCalledWith('abby', 0, 3)
})

it('keeps the latest results when the same query is entered again', async () => {
  const { type, reply, getByRole } = setup()
  type('@ab')
  type('@a')
  await reply(2, 'amy')
  await reply(1, 'abby')
  await reply(0, 'alice')
  expect(getByRole('button').textContent).toContain('@amy')
})

it('keeps suggestions closed after deleting the query', async () => {
  const { type, reply, queryByRole } = setup()
  type('@')
  await reply(0, 'alice')
  expect(queryByRole('button')).toBeNull()
})
