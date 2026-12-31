# Steady Clock

Claude Code mod (function-hooks plugin) that hands Claude the current time so it can keep to a time budget.

Public repository: https://github.com/cinja/steady-clock (MIT). Users install with `/plugin install steady-clock --marketplace cinja/steady-clock`.

## Layout

- `.claude-plugin/plugin.json` – manifest, `userConfig.intervalMinutes` (default 15)
- `.claude-plugin/marketplace.json` – marketplace for `--marketplace cinja/steady-clock`
- `.claude-plugin/icon.svg` – icon source; render the PNG with `resvg .claude-plugin/icon.svg .claude-plugin/icon.png -w 1024 -h 1024`
- `.claude-plugin/icon.png` – plugin icon, named in `plugin.json`
- `.claude-plugin/types/` – engine-generated API types (gitignored); they outrank the online docs
- `hooks/register.ts` – the hooks module
- `hooks/register.test.ts` – tests
- `types/index.d.ts` – `$.state` contract; declare every state key here

## Behavior

- `session.start` starts a `$.clock.every` timer that appends the time via `$.session.append` while a main-loop turn runs.
- `session.end` cancels the timer; a config change reloads the module, which restarts it.
- `session.load` (`/clear`, `/resume`, a rewind) restarts the timer and resets the last note once the swap is done; the session start is reset too, except on a rewind.
- The system prompt stays untouched, for the prompt cache; the first note of a conversation says what the notes are for.
- `prompt.submit` appends the time via `$.session.append` before `next(e)`, leaving the prompt unchanged, on the first prompt and whenever the last note is at least one interval old.

## Commands

- Validate: `claude plugin validate . --strict` (also type-checks module and tests)
- Test: `claude plugin test .`
- Run in a session: `claude --plugin-dir X:/steady-clock`

## Conventions

- Write code, comments, docs, commit messages and UI text in English.
- Work trunk-based: commit directly to `main` in small steps, without branches.
- Write commit messages as Conventional Commits.
- Use LF line endings.
- Run `claude plugin validate . --strict` and `claude plugin test .` before every commit.
- Keep the plugin `name` stable, because changing it breaks installs.
- Version with Semantic Versioning 2.0.0; bump `version` in `plugin.json` for each release, without git tags.
- Keep the description identical in `plugin.json`, both places in `marketplace.json` and the GitHub repository (`gh repo edit cinja/steady-clock --description`), and update all of them together.
- Keep `plugin.json`, the README (including Limitations and Security) and this file in step with behavior changes.
