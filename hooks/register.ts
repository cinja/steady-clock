import type { EngineInterface, Register, Timer } from 'claude-code'

const STARTED_AT = { plugin: 'steady-clock', key: 'startedAt' } as const
const LAST_NOTE_AT = { plugin: 'steady-clock', key: 'lastNoteAt' } as const

const PURPOSE =
  'The current time arrives periodically while you work and with prompts; ' +
  'use it to keep to any time budget the user has set.'

const pad = (n: number) => String(n).padStart(2, '0')

/** Local date and time with UTC offset, e.g. `2026-12-12 13:25:04 UTC+01:00`. */
export function formatLocal(ms: number): string {
  const d = new Date(ms)
  const off = -d.getTimezoneOffset()
  const abs = Math.abs(off)
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ` +
    `UTC${off >= 0 ? '+' : '-'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60_000))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return h > 0 ? `${h} h ${m} min` : `${m} min`
}

/** The session start, recorded on first read; kept in `$.state` across reloads. */
async function startedAt($: EngineInterface): Promise<number> {
  const { value } = await $.state.get(STARTED_AT)
  if (value !== undefined) return value
  const now = await $.clock.now()
  await $.state.set(STARTED_AT, now)
  return now
}

/**
 * The note with the current time; records when it was handed out. The first one
 * of a conversation also says what the notes are for.
 */
async function timeNote($: EngineInterface): Promise<string> {
  const now = await $.clock.now()
  const start = await startedAt($)
  const { value: lastNoteAt = 0 } = await $.state.get(LAST_NOTE_AT)
  await $.state.set(LAST_NOTE_AT, now)
  return (
    `Current time: ${formatLocal(now)}. ` +
    `Session running for ${formatDuration(now - start)}.` +
    (lastNoteAt === 0 ? ` ${PURPOSE}` : '')
  )
}

/** Appends the time note as a row the model reads with its next request. */
async function appendNote($: EngineInterface): Promise<void> {
  await $.session.append({
    message: { type: 'user', content: [{ type: 'text', text: await timeNote($) }] },
  })
}

/**
 * Appends the time note once per interval, only while the main loop works: an
 * idle session would queue the rows until the next prompt, which carries the
 * time on its own.
 */
function startTimer($: EngineInterface, intervalMs: number, isWorking: () => boolean): Timer {
  return $.clock.every(intervalMs, async () => {
    if (isWorking()) await appendNote($)
  })
}

export const register: Register = (on, options) => {
  // A change of `intervalMinutes` in /config reloads this module: the engine
  // stops the old environment's timers and runs session.start again, which
  // starts a timer with the new interval.
  const intervalMs = Math.max(1, Number(options.intervalMinutes ?? 15)) * 60_000

  let timer: Timer | undefined
  let mainTurnId: string | undefined
  const isWorking = () => mainTurnId !== undefined

  on('session.start', async ($, e, next) => {
    await startedAt($)
    timer?.cancel()
    timer = startTimer($, intervalMs, isWorking)
    return next(e)
  })

  on('session.end', ($, e, next) => {
    timer?.cancel()
    timer = undefined
    return next(e)
  })

  // A swap of the conversation (/clear, /resume, a rewind) ends the old session
  // within `next` and raises no session.start. The one now bound starts with a
  // note of its own; a rewind (`messages`) stays in the session it runs in.
  on('session.load', async ($, e, next) => {
    const loaded = await next(e)
    if (loaded.id === undefined) return loaded
    if (e.messages === undefined) await $.state.set(STARTED_AT, await $.clock.now())
    await $.state.set(LAST_NOTE_AT, 0)
    timer?.cancel()
    timer = startTimer($, intervalMs, isWorking)
    return loaded
  }).catch(($, e, next) => next(e))

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) mainTurnId = e.turnId
    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    if (e.turnId === mainTurnId) mainTurnId = undefined
    return next(e)
  })

  // The first prompt brings the current time along, a later one when the last
  // note is at least one interval old, so a busy back-and-forth is not flooded
  // with notes. The note is its own row, which rides the prompt's request; the
  // prompt stays as typed.
  on('prompt.submit', async ($, e, next) => {
    const { value: lastNoteAt = 0 } = await $.state.get(LAST_NOTE_AT)
    if ((await $.clock.now()) - lastNoteAt >= intervalMs) await appendNote($)
    return next(e)
  }).catch(($, e, next) => next(e))
}
