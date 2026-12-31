import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { formatDuration, formatLocal } from './register'

const T0 = Date.UTC(2026, 11, 12, 12, 0, 0)
const MIN = 60_000
const NOTE = /^Current time: .+ Session running for (\d+ h )?\d+ min/

/** The engine's bottom answers for the events the mod hooks. */
function engine(on: On) {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
}

const texts = (session: ReturnType<typeof mock.session>) =>
  session.appended().map(row => {
    const block = row.message.content[0]
    return block?.type === 'text' ? block.text : ''
  })

const complete = (turnId: string) =>
  ({ turnId, answer: '', durationMs: 0, isAborted: false, reason: 'answer' }) as const

test('formats the local time with its UTC offset', () => {
  expect(formatLocal(T0)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC[+-]\d{2}:\d{2}$/)
  expect(formatDuration(59_000)).toBe('0 min')
  expect(formatDuration(125 * MIN)).toBe('2 h 5 min')
})

test('the timer appends the time each interval while a turn runs', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })

  await clock.advance(14 * MIN)
  expect(texts(session)).toHaveLength(0)

  await clock.advance(1 * MIN)
  expect(texts(session)).toHaveLength(1)
  expect(texts(session)[0]).toMatch(NOTE)
  expect(texts(session)[0]).toContain('Session running for 15 min')

  await clock.advance(15 * MIN)
  expect(texts(session)).toHaveLength(2)
})

test('an idle session gets no rows', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.turn.complete(complete('t1'))

  await clock.advance(60 * MIN)
  expect(texts(session)).toHaveLength(0)
})

test('a subagent turn alone does not count as work of the main loop', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'sub', turnId: 's1', agentId: 'a1' })

  await clock.advance(30 * MIN)
  expect(texts(session)).toHaveLength(0)
})

test('session end stops the timer', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 's', resume: {} as never })

  await clock.advance(60 * MIN)
  expect(texts(session)).toHaveLength(0)
})

test('the interval comes from the options', { options: { intervalMinutes: 1 } }, async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })

  await clock.advance(3 * MIN)
  expect(texts(session)).toHaveLength(3)
})

const submit = (text: string) => ({ text, wait: false, origin: { kind: 'composer' } }) as const

test('a prompt brings the time along at most once per interval, as its own row', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const first = await $.prompt.submit(submit('hi'))
  expect(first.text).toBe('hi')
  expect(first.context ?? []).toHaveLength(0)
  expect(texts(session)).toHaveLength(1)
  expect(texts(session)[0]).toMatch(NOTE)

  await clock.advance(14 * MIN)
  await $.prompt.submit(submit('and'))
  expect(texts(session)).toHaveLength(1)

  await clock.advance(1 * MIN)
  await $.prompt.submit(submit('continue'))
  expect(texts(session)).toHaveLength(2)
  expect(texts(session)[1]).toContain('Session running for 15 min')
  expect(texts(session)[1]).not.toContain('time budget')
})

test('the first note says what the notes are for', async ($, on) => {
  mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit(submit('hi'))
  expect(texts(session)[0]).toContain(`Current time: ${formatLocal(T0)}`)
  expect(texts(session)[0]).toContain('time budget')
})

// The kit cannot answer `session.load` with `{ id }`, which is core's alone, so
// a swap that goes through is checked in a real session.
test('a refused swap changes nothing', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)
  on('session.load', () => ({ skip: 'on hold' }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit(submit('hi'))
  await clock.advance(5 * MIN)
  await $.session.load({})
  await $.prompt.submit(submit('and'))
  expect(texts(session)).toHaveLength(1)
})

test('a timer note counts as the last note for prompts', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  const session = mock.session(on)
  engine(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  await clock.advance(15 * MIN)
  expect(texts(session)).toHaveLength(1)
  await $.turn.complete(complete('t1'))

  await clock.advance(5 * MIN)
  await $.prompt.submit(submit('continue'))
  expect(texts(session)).toHaveLength(1)
})
