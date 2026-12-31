/** Epoch milliseconds. */
export type SteadyClockMs = number

declare module 'claude-code' {
  interface PluginState {
    'steady-clock': {
      /** When the session started, as first seen by the mod; a `/clear` or `/resume` starts a new one. */
      startedAt: SteadyClockMs
      /** When the last time note was handed to the model; 0 before a conversation's first. */
      lastNoteAt: SteadyClockMs
    }
  }
}
