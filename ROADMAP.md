# Roadmap

Archived experiment. No longer developed. The work reached stage 5, with integration gaps in stages 3 and 4. Stage 5 began, and separately built context components never became the integrated stage 6.

## 1 · Contract *(shipped)*

The shared language everything else speaks. Seven crates were published at 0.0.3 under Apache-2.0.

- Domain types, event schemas, and four state machines in `gwk-domain`. Each machine is
  an enum with a fixed edge table: terminality is
  derived from it, so a state and its legal moves cannot drift apart. The invariant
  suite walks those tables exhaustively and a mutation battery proves the suite
  actually catches a tampered edge
- One pure transition function every writer goes through. It returns what happened as a
  value — applied, illegal edge, stale version, unauthorized actor — and never panics
- A storage port with a conformance suite any backend runs against its own event store,
  plus `gwk-cert`: a checker that replays an exported event stream against the contract
- A generated TypeScript contract for non-Rust consumers, CI-checked against the
  committed artifact, with a golden round trip that decodes in Bun and re-verifies in
  Rust by value
- A SQL DDL that CI applies to a pinned PostgreSQL and then attacks: truncating a state
  table must fail, and clearing a set lease fence must fail

## 2 · Kernel *(shipped)*

- A daemon owning an append-only event store — the sole writer. One writer row, locked
  for the length of each append, so sequence order *is* commit order across processes;
  the daemon enforces single-writer authority via `WriterLock` and the durable boot
  epoch, while low-level `EventStore::append` calls require the current fence token
  once one is granted (omitting it is refused, not skipped)
- Replayable projections written in the same transaction as their events, so a
  committed log and its projections cannot disagree. Rebuildable — into a scratch
  database, compared by hash, never swapped as a side effect (`gwk.receipt` and
  `gwk.attention_item` also record paged authority refusals and refused PTY
  commands without a log event and are excluded from replay and checkpoint
  digests)
- Content-addressed blobs: a chunked AEAD container sealed against truncation, envelope
  encryption, and pin / unpin / sweep / crypto-shred retention
- The attention queue: one prioritized feed of everything that needs a human
- Authority policy as data — evaluated under the writer lock, every decision leaving an
  immutable receipt; a page raises attention and changes nothing
- A framed protocol over a Unix socket: strict decoding, bounded frames, bounded queues,
  per-connection byte rates, and event subscriptions that tell a cut-off consumer the
  cursor it actually received
- `gw`, the headless CLI over that same protocol — the one the TUI uses — with
  stable exit codes and canonical JSON when piped

Tested against PostgreSQL 16, including crash, race and process-boundary
cases. A performance test exists. No current results are published.

## 3 · Engines *(host wired, structured control incomplete)*

- The unpublished host runs native agent terminal interfaces under PTYs,
  exposes snapshots and deltas, and forwards input and lifecycle controls.
- The adapters' structured control code is exercised by a standalone
  [local harness](docs/PARITY.md). The harness does not use the kernel.

## 4 · Console *(five views built)*

- Hall, Work, Fleet, Flow and Term use kernel projections or event subscriptions.
- After a lost connection, Flow can warn about duplicate events that it does not show twice.

- A recording format, decoder and replay panel exist. They were never connected.

## 5 · Workspace *(begun, unfinished)*

The checked-in workspace code provides tabs, pane splits and focus, persisted
layout, and binding to hosted terminal sessions. Hosted panes support reattachment. The workspace has no scrollback. The complete everyday multiplexer
and integrated distribution were never finished. See the
[TUI workspace code](crates/gwk-tui/src/workspace) and the
[production client wiring](crates/gridwork/src/tui.rs).

## 6 · Context runtime *(integration unfinished)*

There are shared context types, a deterministic compiler and an independent
verifier for resolved manifests. The planned end-to-end runtime for selecting
and recording the skills, memory, and knowledge supplied to agents never shipped.

## 1.0 *(unreached)*

The historical `cargo install gridwork` release includes the CLI, kernel and
console. It requires PostgreSQL. The separate PTY host, embedded backend and
single-step setup were never packaged together.

## Principles it was built on

- One append-only log records the kernel's history; user interfaces are projections of it.
- The kernel is the sole writer; clients are thin.
- Terminal only. No web console.
