/** Epoch milliseconds. */
export type SteadyClockMs = number

declare module 'claude-code' {
  interface PluginState {
    'steady-clock': {
      /** When the session started, as first seen by the mod. */
      startedAt: SteadyClockMs
      /** When the last time note was handed to the model. */
      lastNoteAt: SteadyClockMs
    }
  }
}
