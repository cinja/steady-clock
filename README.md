<img src=".claude-plugin/icon.png" alt="Steady Clock" width="96" align="right">

# Steady Clock

A Claude Code mod that tells Claude what time it is, so Claude can keep to a time budget you set, for example "You have 30 minutes for this".

Claude has no clock of its own. Steady Clock hands it the local time and the elapsed session time at regular intervals, without flooding the conversation.

## How it works

- **First prompt:** the current time comes along, with a line on what the notes are for. The same goes for the first prompt after `/clear`, `/resume` or a rewind.
- **While Claude works:** a timer appends the current time to the conversation once per interval. An idle session gets no notes.
- **On a later prompt:** the current time comes along when the last note is at least one interval old, so a busy back-and-forth gets no extra notes.

Notes are only ever appended to the conversation. The system prompt stays untouched, so the prompt cache keeps holding, also across sessions and on resume.

A note reads:

```text
Current time: 2026-12-12 13:26:32 UTC+01:00. Session running for 12 min.
```

Times are local, with the UTC offset, so a change between standard and daylight saving time stays unambiguous.

## Installation

At the prompt of a Claude Code terminal session:

```text
/plugin install steady-clock --marketplace cinja/steady-clock
```

From a shell:

```sh
claude plugin install steady-clock --marketplace cinja/steady-clock
```

Answer `y` to add the marketplace, then pick a scope.

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `cinja/steady-clock`, then **Add plugin**.

## Configuration

| Option            | Default | Meaning                                                  |
| ----------------- | ------- | -------------------------------------------------------- |
| `intervalMinutes` | `15`    | Minutes between time notes while Claude works (min. 1). |

Change it in `/config`. The change reloads the mod and restarts the timer from that moment.

## Usage

Give Claude a time budget in your prompt, e.g. "Spend at most 20 minutes on this, then report where you are." Steady Clock supplies the time; Claude keeps track of the budget.

## Limitations

- An idle session gets no notes; the first prompt after a pause carries the time once the last note is at least one interval old.
- Between notes, the latest time Claude knows can be up to one interval old.
- Changing `intervalMinutes` restarts the timer from that moment, not aligned to the session start.
- Subagents get no notes of their own; the timer runs on the main conversation only.
- Steady Clock supplies the time; keeping to the budget is still up to Claude.

## Security

Steady Clock reads the clock and its own session state, nothing else: no network, no files, no processes, no settings. The time notes go only to the model, as hidden context.

## Development

```sh
claude plugin validate . --strict   # check manifest, hooks module and types
claude plugin test .                # run hooks/register.test.ts
claude --plugin-dir .               # run a session with the mod loaded from this folder
```

## License

[MIT](LICENSE)
