# GridWork

GridWork is a terminal program for running and tracking coding agents from one append-only event log.

**Archived experiment. No longer developed.**

## What was built

GridWork delivered a Rust event contract, a PostgreSQL kernel and a terminal
console. The [demo](demo.md) uses invented projects and agent records written
through `gw`. A bug that hid delivered events in Flow was found and fixed while preparing this page.

## What looked finished and was not

The host starts each agent's native terminal screen and forwards key presses.
There are structured adapters as well, but those ran through a separate
harness. Some harness cases pass with empty or hand-made input, and they never
went through the kernel. The TUI can decide a gate and record the outcome.
The host never wired that decision back to the agent's permission channel.

Tabs, splits and panes that attach to hosted sessions are real. The replay
panel always starts with an empty timeline. A decoder and a recording format
exist, but no runtime connects the two to the panel. A stop request for an
attempt records an intent without stopping a process. Workflows, worktrees and
budgets are recorded. Carrying them out stayed outside the kernel.
[Integration status](integration-status.md) · [Roadmap](../ROADMAP.md)

## The checker you can run on its own

`gwk-cert` reads an exported event stream and reports which entries break GridWork's rules. It checks sequence order, versions, legal state changes, changes after a final state, duplicate retry keys, and payload size.

The [state tables](../crates/gwk-domain/src/fsm.rs) specify every legal move. The checker [uses those same tables](../crates/gwk-cert/src/check.rs#L115) and treats a state as final when it has no outgoing move. The existing stream suite has 36 cases, including deliberately broken streams and a check for look-alike letters in aggregate names. The [new fixture test](../crates/gwk-cert/tests/stream.rs) also checks the three documented findings and the exit code.

```sh
cargo run --locked -p gwk-cert -- crates/gwk-cert/fixtures/valid-stream.json
```

```text
[]
gwk-cert: certified — 16 events, 0 findings
```

```sh
cargo run --locked -p gwk-cert -- crates/gwk-cert/fixtures/invalid-stream.json
```

```text
[
  {
    "code": "seq_not_increasing",
    "seq": "2",
    "event_id": "evt-map-3",
    "message": "global_sequence 2 after 2 (must be strictly increasing; gaps are fine)"
  },
  {
    "code": "idempotency_duplicate",
    "seq": "2",
    "event_id": "evt-map-3",
    "message": "idempotency_key cancel-map appears twice for this aggregate — a retry must not append twice"
  },
  {
    "code": "terminal_mutation",
    "seq": "2",
    "event_id": "evt-map-3",
    "message": "canceled is terminal; nothing leaves a terminal"
  }
]
gwk-cert: NOT certified — 3 events, 3 finding(s)
```

It understands only this project's event format. It verifies that the stream kept the rules. It cannot tell whether the stream is genuine.

## Four decisions and what they changed

**Order the log at commit.** Two writers can obtain increasing sequence numbers and still commit in the opposite order. GridWork locks one writer row for the lifetime of the append transaction. The row supplies the next sequence, advances alongside the event and projections, and rolls back with them on failure. A reader can use the committed sequence as its cursor. [Event store](../crates/gwk-kernel/src/store.rs#L292)

**Limit the daemon's database login.** Initialization uses a schema owner once and grants a separate runtime login. Startup rejects an admin credential in the daemon environment and checks the runtime role's actual privileges. A role that can update or delete log rows is refused. [Daemon configuration](../crates/gwk-kernel/src/config.rs#L113) · [Database privilege checks](../crates/gwk-kernel/src/admin.rs#L229)

**Report what recovery verified.** A checkpoint records evidence about a particular state. Recovery can check a comparable checkpoint. If it lacks evidence for the current boundary, it reports `Unverified` and gives the reason. [Recovery verdict](../crates/gwk-kernel/src/recover.rs#L146)

**Keep terminal state on the host.** The PTY host maintains a virtual screen and publishes snapshots and deltas. The console can reattach and reconstruct a screen without owning the child process. Session input and resize refer to the hosted lifetime. [Virtual terminal](../crates/gwk-pty/src/lib.rs) · [Session publisher](../crates/gwk-pty-host/src/publish.rs#L205)

## How it was built and checked

AI agents wrote most of the code. The checks below were run by AI agents. Before this archive edit the tree had 17 crates plus the `xtask` build tool, 137,157 lines of tracked Rust, and 1,527 Rust or Tokio test annotations. On Rust 1.97.1, 1,051 default-member checks passed, and 187 additional cases passed against a disposable PostgreSQL 16.16 instance. The focused checker suite passed 41 cases after the bad-stream fixture was added.

The [performance harness](../crates/gwk-kernel/tests/perf.rs) measures command latency under offered load, sustained append rate, subscription delivery, and database growth. The archive check did not rerun it. The [engine harness record](PARITY.md)
describes what it actually checked, including the cases using hand-made or
empty input. There were no provider logins in the archive check.

## Run it

With Rust 1.94 or newer, run `cargo run --locked -p gwk-cert -- crates/gwk-cert/fixtures/valid-stream.json` from a checkout. For the daemon and terminal console, follow the [isolated PostgreSQL walkthrough](quickstart.md).

**Licence** · Apache-2.0 · **Last checked** · 2026-12-27
