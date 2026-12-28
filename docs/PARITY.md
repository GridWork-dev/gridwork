# Engine parity harness

A local harness checked parts of three adapters against pinned CLI versions on
2026-08-06. It did not use the kernel. Several checks pass on hand-made or empty
input. Here is what the runners actually check.

| Area | Claude Code | Codex | OpenCode |
| --- | --- | --- | --- |
| Lifecycle | Start and end | Start | Start |
| Status | Time to first message or status event. No state comparison. | Same | Same |
| Transcript | Parent/child link checks on a prompt that starts no child. | Same, and an empty transcript can pass | Same, and an empty transcript can pass |
| Permission relay | Hand-made request. CLI queried for its version. | Real request and allow response | Hand-made request. CLI queried for its version. |

None of the runs exercises a denial. See the
[Claude Code](../crates/gwk-parity/src/runners/claude.rs),
[Codex](../crates/gwk-parity/src/runners/codex.rs), and
[OpenCode](../crates/gwk-parity/src/runners/opencode.rs) runners.

## Running agents

The [PTY host](../crates/gwk-pty-host/src/engines.rs) starts each engine's own
terminal interface and sends key presses to it. The adapters' structured
control paths are used by the harness. The OpenCode adapter constructs ACP
settings in a helper exercised by its own test. The running system opens no
ACP connection.

## Version pins

| CLI | Version used |
| --- | --- |
| Claude Code | 2.1.223 |
| Codex | 0.146.0 |
| OpenCode | 1.18.3 |

## Reproduce the historical harness

This needs the three logged-in CLIs at the versions above and the
[engine build prerequisites](../CONTRIBUTING.md#building-the-engine-crates).
The harness runs locally and can launch those CLIs. It does not need PostgreSQL.

```bash
cargo fetch --locked
./tools/pty-toolchain.sh
eval "$(./tools/pty-toolchain.sh --env)"
cargo build --locked -p gwk-parity --bins
cargo run --locked -p gwk-parity --bin parity
```

The integration targets and intended axes are design history. The table at the
top describes the evidence the runners actually collect.

## Original design, never fully met

These were the original targets. The table at the top records the narrower checks the runners performed.

### Axis 1 — lifecycle

| Engine | start | idle | error | end |
| --- | --- | --- | --- | --- |
| Claude Code | `system`/`init` stream message | `Stop` hook (turn finished) — **not yet adapted**, see below | `result` with subtype `error` | `result` message; `SessionEnd` hook on termination |
| Codex | `thread/started` notification | `thread/status/changed` → `idle` | `turn/completed` carrying `error`, or the `error` notification | `thread/closed` |
| opencode | `session.created` event | `session.idle` event | `session.error` event | `session.deleted` event |

### Axis 2 — status truth

| Engine | working / idle | waiting on approval |
| --- | --- | --- |
| Claude Code | stream events as they occur; `Stop` hook for idle | `Notification` hook, matcher `permission_prompt` (notify-only — the decision channel is axis 4) |
| Codex | `thread/status/changed` push: `ThreadStatus` = `notLoaded` \| `idle` \| `systemError` \| `active{activeFlags}` | `activeFlags` contains `waitingOnApproval` — first-class in the status push; `thread/read` as poll fallback |
| opencode | `session.status` push: `idle` \| `busy` \| `retry`; `GET /session/status` as poll fallback | `permission.asked` push; `GET /permission` (pending list) as poll fallback |

### Axis 3 — transcript ingestion

| Engine | Intended transcript and usage data |
| --- | --- |
| Claude Code | Stream messages, child linkage and aggregate spend |
| Codex | Typed items, child status and per-thread token counts |
| OpenCode | Typed messages, child status and per-child cost and tokens |

### Axis 4 — approval relay

| Engine | prompt surfaces as | decision returns as |
| --- | --- | --- |
| Claude Code | `PreToolUse` hook invocation (stdin JSON: `tool_name`, `tool_input`, …) | stdout `hookSpecificOutput.permissionDecision`: `allow` \| `deny` \| `ask` — the **only** decision-returning channel that exists in interactive-TUI mode; `canUseTool` is SDK-hosted only and never available there |
| Codex | server-initiated JSON-RPC requests: `item/commandExecution/requestApproval`, `item/fileChange/requestApproval` | the JSON-RPC response to that same request id, carrying the decision; `serverRequest/resolved` confirms clearance |
| opencode | `permission.asked` event (id, session, tool call, patterns) | `POST /session/{id}/permission/{requestID}/reply` with `once` \| `always` \| `reject`; `permission.replied` confirms |
