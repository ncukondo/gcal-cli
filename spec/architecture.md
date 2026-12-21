# Architecture Specification

## Directory Structure

```
gcal-cli/
├── spec/                     # Specifications (this directory)
│   ├── overview.md
│   ├── commands.md
│   ├── config.md
│   ├── output.md
│   ├── auth.md
│   └── architecture.md
├── src/
│   ├── index.ts              # Entry point, CLI setup
│   ├── commands/
│   │   ├── index.ts          # Command registration
│   │   ├── list.ts           # gcal list
│   │   ├── search.ts         # gcal search
│   │   ├── add.ts            # gcal add
│   │   ├── show.ts           # gcal show
│   │   ├── update.ts         # gcal update
│   │   ├── delete.ts         # gcal delete
│   │   ├── calendars.ts      # gcal calendars
│   │   ├── auth.ts           # gcal auth
│   │   └── tasks/
│   │       ├── index.ts      # tasks subcommand registration
│   │       ├── lists.ts      # gcal tasks lists
│   │       ├── list.ts       # gcal tasks list
│   │       ├── show.ts       # gcal tasks show
│   │       ├── add.ts        # gcal tasks add
│   │       ├── update.ts     # gcal tasks update
│   │       ├── done.ts       # gcal tasks done
│   │       ├── undone.ts     # gcal tasks undone
│   │       └── delete.ts     # gcal tasks delete
│   ├── lib/
│   │   ├── api.ts            # Google Calendar API wrapper
│   │   ├── tasks-api.ts      # Google Tasks API wrapper
│   │   ├── auth.ts           # OAuth handling
│   │   ├── google.ts         # The Google API clients in use
│   │   ├── fetch.ts          # fetch that follows HTTPS_PROXY
│   │   ├── config.ts         # Config file management
│   │   ├── timezone.ts       # Timezone resolution
│   │   ├── filter.ts         # Event filtering (busy/free/confirmed)
│   │   └── output.ts         # Output formatting
│   └── types/
│       └── index.ts          # TypeScript type definitions
├── tests/
│   ├── integration/          # Integration tests
│   └── e2e/                  # E2E tests (local only)
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── .env.example
```

## Module Responsibilities

### `src/index.ts`

- Parse CLI arguments with commander
- Route to appropriate command handler
- Handle top-level errors

### `src/commands/*`

Each command file exports a function that:
1. Validates arguments
2. Calls lib functions
3. Outputs result via `output.ts`

### `src/lib/api.ts`

- Wraps Google Calendar API calls
- Handles pagination
- Normalizes response data to internal types
- Supports both timed and all-day events

### `src/lib/tasks-api.ts`

- Wraps Google Tasks API calls
- Handles pagination
- Normalizes response data to internal types (Task, TaskList)
- Supports CRUD operations and status changes (done/undone)

### `src/lib/auth.ts`

- OAuth flow implementation
- Token storage/retrieval
- Token refresh logic

### `src/lib/config.ts`

- TOML parsing (use `smol-toml`)
- Config file discovery
- Calendar filtering logic
- CLI calendar override handling

### `src/lib/timezone.ts`

- Timezone resolution (CLI > config > system)
- Datetime conversion utilities

### `src/lib/filter.ts`

- Filter events by transparency (busy/free)
- Filter events by status (confirmed/tentative)
- Combine multiple filter conditions

### `src/lib/output.ts`

- Text formatting (default)
- JSON formatting
- Error response generation

## Dependencies

```json
{
  "dependencies": {
    "commander": "^12.0.0",
    "gaxios": "^6.7.1",
    "googleapis": "^130.0.0",
    "date-fns": "^3.0.0",
    "date-fns-tz": "^3.0.0",
    "smol-toml": "^1.0.0"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "typescript": "^5.0.0",
    "vitest": "^2.0.0",
    "oxlint": "latest",
    "@oxc/oxfmt": "latest"
  }
}
```

## Build & Distribution

### Development

```bash
bun run src/index.ts
```

### Build (npm package)

```bash
bun run build   # bun scripts/build.ts
```

`scripts/build.ts` runs `Bun.build` (`target: "node"`). The bundle starts with
`#!/usr/bin/env node`, taken from `src/index.ts`, so the installed CLI runs on Node.

**The shebang must not be `bun`:**

- Bun loads `bunfig.toml` (including the scripts its `preload` names) and `.env*` from the
  current directory before it runs a script. The CLI must not depend on, or run, files that
  happen to be in the folder it is started from. Flags in the shebang are no substitute:
  Bun versions before `--no-env-file` ignore it without an error.
- The bundler adds a `// @bun` pragma for a `bun` shebang. Bun reads a file that has the
  pragma as Latin-1, but the bundler leaves some non-ASCII text raw, so the installed CLI
  printed it garbled (#77).

`tests/integration/dist-runtime.test.ts` and `dist-encoding.test.ts` guard these. When Bun
itself is told to run the CLI (`bunx --bun`, or `bunx` where Node is missing), Bun still
loads those files first; the CLI cannot prevent that.

What running on Node requires of the source:

- No `Bun.*` or `bun:` API in `src/` (scripts and tests may use them).
- Outside the googleapis clients, make requests with `proxyFetch` (`src/lib/fetch.ts`), not
  the global `fetch`, which ignores `HTTPS_PROXY` in Node.
- Import Google APIs from `src/lib/google.ts`, not from `googleapis`, whose entry point loads
  every Google API: a 22MB bundle and 0.7s of startup instead of 1.4MB and 0.15s.

`bun run src/index.ts` and the tests run on Bun from the repository root, so a `.env` there
is still read during development.

### Build (single binary)

```bash
bun run build:bin
```

Not distributed. The script turns off the loading of `bunfig.toml` and `.env` from the
current directory, which a compiled binary does by default.

## Error Handling Pattern

```typescript
try {
  const result = await doOperation();
  output.success(result, options.format);
  process.exit(0);
} catch (error) {
  output.error(errorToCode(error), error.message, options.format);
  process.exit(getExitCode(error));
}
```
