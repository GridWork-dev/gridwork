# GridWork

One terminal for several coding agents: their screens side by side, their work in one append-only log.

**Archived experiment. No longer developed.** Built July to September 2026, with security updates until November. AI agents wrote most of the code.

The hard part was the log. Two writers can take their numbers in one order and commit in the other. A reader paging by number can then miss an event. GridWork hands out the number under a row lock held until commit. [Read the story](docs/story.md)

![GridWork showing invented tasks, a review queue, live events, and recorded attempts](docs/media/demo.gif)

## What works

The Rust contract and PostgreSQL kernel shipped. Five terminal views were built. The binary is `gw`. The kernel records tasks, runs, worktree references and budgets.
The kernel also stores encrypted blobs and ships a [generated TypeScript contract](contracts/bindings.ts). In December 2026, 187 tests passed against PostgreSQL 16.16, including crash and concurrency cases. The terminal code has a [clean-room policy](CLEANROOM.md).

The separate, unpublished PTY host starts each agent's own terminal screen
and passes it key presses. The [control protocol harness](docs/PARITY.md)
tested parts of three adapters separately from the kernel.

The permission gate stops honest mistakes. A hostile process running as the
daemon user is inside the same trust boundary. [Threat model](docs/security/THREAT_MODEL.md)

## Where it stopped

Workspace tabs, splits and hosted panes are wired. The recording format,
decoder and replay panel were never connected. The end-to-end agent control,
context runtime and bundled setup were unfinished.
[Integration status](docs/integration-status.md) · [Six-stage roadmap](ROADMAP.md)

## Known limits

- **Leases are advisory.** `AcquireLease` does not reject overlapping exclusive
  leases across different lease IDs, never assigns `gwk.lease.fence_token`, and
  does not block a deposed holder from submitting worktree or attempt commands.
  `RenewLease`, `ReleaseLease`, and `ExpireLease` check `expected_version`
  first (`stale_version` on mismatch), refuse mutations once a lease has left
  `held` (`validation`), and compare `expires_at <= clock_timestamp()` under
  the writer lock — matching `ttl_sweep` — so an elapsed lease cannot be
  renewed or released before the sweep runs, and a live or TTL-less lease
  cannot be expired early.
- **Wall-clock TTLs and caller-stamped grants.** Lease deadline checks,
  `ttl_sweep`, stale-attempt burial, and PTY delivery leases compare against
  PostgreSQL's wall clock, so clock jumps can prematurely expire live work or
  delay expiry. Non-PTY authority grants (`issue_command` and `config_change`
  evidence) compare expiry against the caller-supplied `issued_at` timestamp
  rather than the database clock.
- **Writer fencing scope.** `EventStore::grant_fence` fences callers of the
  low-level `EventStore::append` trait; the daemon command path relies on
  `WriterLock` and the durable boot epoch instead.
- **Rows outside log replay.** Paged authority refusals and refused PTY
  commands write `gwk.receipt` (and for pages, `gwk.attention_item`) rows
  without an event in `gwk.event`, so those two tables cannot be rebuilt from
  the log and are excluded from checkpoint digests.
- **PostgreSQL integration tests.** To run the server-backed suite locally,
  follow [crates/gwk-kernel/tests/README.md](crates/gwk-kernel/tests/README.md)
  and skip `the_phase_performance_envelope_holds` in debug builds.

## Try the stream checker

From a checkout, use stable Rust (MSRV 1.94).

```sh
cargo run --locked -p gwk-cert -- crates/gwk-cert/fixtures/valid-stream.json
```

`gwk-cert` reads an exported event stream and reports which entries break GridWork's rules. It checks ordering, versions, allowed state changes, changes after a final state, duplicate retry keys, and payload size.

```text
[]
gwk-cert: certified — 16 events, 0 findings
```

<details>
<summary>Try a stream with three mistakes</summary>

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

</details>

The [fixed tables](crates/gwk-domain/src/fsm.rs) in `gwk-domain` define the legal moves. A state is final when no move leaves it. The stream suite's 37 active tests include deliberate rule violations, and the checker catches common look-alike letters in names such as `task` and `message`. It only understands GridWork's event format.

It has one important gap. The checker still checks event format, sequence, versions, and duplicate retry keys. It checks moves only when event names end in `_state_changed`, so `task_transitioned` moves go unchecked. GridWork's own kernel writes names like that one, so a wrong move in a log exported from this kernel goes unnoticed. That kernel also starts messages with `message_sent` and commands with `command_issued`, which the checker reports as missing creation events. Use it on streams that follow the names in the sample files. Even there, a clean result does not prove that the stream is genuine.

## Try the kernel and console

```sh
cargo build --locked -p gridwork
```

[Start a disposable PostgreSQL 16 kernel](docs/quickstart.md), then open the console with `gw tui`. The kernel uses separate schema-owner and runtime logins and starts sealed. The historical `cargo install gridwork` release includes the CLI and console. Use a disposable database for experiments. There is no web console.

The published 0.0.3 release keeps the Flow view empty because of a bug. Build from source for the fix.

## Crates

| Crate | Role | Release |
| --- | --- | --- |
| [`gridwork`](https://docs.rs/gridwork) | The `gw` CLI and interactive entry point | 0.0.3 |
| [`gwk-domain`](https://docs.rs/gwk-domain) | Shared types, events and state transitions | 0.0.3 |
| [`gwk-cert`](https://docs.rs/gwk-cert) | Stream checker and storage conformance suite | 0.0.3 |
| [`gwk-kernel`](https://docs.rs/gwk-kernel) | PostgreSQL writer, projections and socket protocol | 0.0.3 |
| [`gwk-tui`](https://docs.rs/gwk-tui) | Terminal views and workspace code | 0.0.3 |
| [`gwk-theme`](https://docs.rs/gwk-theme) | Shared palette | 0.0.3 |
| [`gwk`](https://docs.rs/gwk) | Reserved namespace | 0.0.3 |
| `gwk-text` | Grapheme and column calculations | In tree |
| `gwk-pty` | Server-side terminal state and recordings | In tree |
| `gwk-pty-host` | Resident terminal session host | In tree |
| `gwk-adapter-*` | Claude Code, Codex, and OpenCode adapters | In tree |
| `gwk-parity` | Adapter parity harness | In tree |
| `gwk-context` | Shared context types and read interface | In tree |
| `gwk-context-compiler` | Deterministic manifest compiler | In tree |
| `gwk-context-verifier` | Independent manifest verifier | In tree |
| `xtask` | Code generation and packaging tools | In tree |

[Architecture](docs/architecture.md) · [Protocol](docs/protocol.md) · [Build and tests](CONTRIBUTING.md) · [Operations](docs/operations.md) · [Threat model](docs/security/THREAT_MODEL.md) · [Demo source](tools/record-demo.py)

## Five files to read first

- [Event store](crates/gwk-kernel/src/store.rs) — a locked row makes event sequence follow commit order.
- [State tables](crates/gwk-domain/src/fsm.rs) — legal moves are data and final states follow from them.
- [Recovery](crates/gwk-kernel/src/recover.rs) — a restart reports what it can verify.
- [Blob container](crates/gwk-kernel/src/blob/container.rs) — authenticated chunks include a final marker.
- [Socket listener](crates/gwk-kernel/src/wire/listen.rs) — directory and peer checks constrain local access.

## Licence

[Apache-2.0](LICENSE). See [NOTICE](NOTICE) for third-party material.
