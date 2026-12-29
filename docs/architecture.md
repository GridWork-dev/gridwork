# Architecture

The implementation contract behind the roadmap: what owns truth, what the
pieces are, and which decisions are locked versus deliberately deferred.
Locked decisions change only by a recorded amendment, not by drift.

> This is the original design contract. For the implementation boundary,
> see [what was never connected](integration-status.md).
>
> The PostgreSQL kernel records tasks, runs, worktree references and budgets.
> It does not execute workflows, manage Git worktrees or enforce budgets.
> The separate PTY host runs terminal sessions and forwards input. The
> production client wires tabs, splits and hosted panes. It has no scrollback.

## Truth ownership

The event log owns **operational history** — not every byte in the system.

| Truth | Owner |
| --- | --- |
| Tasks, attempts, messages, commands, gates, budgets, telemetry | the append-only event log (`gwk.event`) — paged authority refusals and refused PTY commands write `gwk.receipt` (and for pages, `gwk.attention_item`) rows without an event |
| Current-state views, queues, boards, watermarks | projections — derived from the log, never hand-edited (replayable tables rebuild from `gwk.event`; `gwk.receipt` and `gwk.attention_item` are excluded from replay and checkpoint digests) |
| Large payloads (transcripts, diffs, recordings) | content-addressed blobs, referenced from events by digest (`payload_ref`) |
| Working trees, repositories | git — the log records *references* (SHAs, branches, lease state), never file contents |
| Ephemeral runtime observation (liveness, load) | TTL'd observed state — explicitly OUTSIDE the log and the FSMs |

One consequence is the design rule: there is no second operational database.
Except for `gwk.receipt` and `gwk.attention_item` (which also record paged
authority refusals and refused PTY commands without an event in `gwk.event` and
are excluded from checkpoint digests), every projection is rebuildable from the
log.

## Topology

**One artifact.** `gw` is a single binary with three modes: the kernel daemon
(owns the store and every write), the CLI (headless verbs over the same
protocol), and the TUI (the only human surface — there is no web console).
Clients are thin; policy, state machines, and authority live behind the
kernel boundary.

`gw` — kernel, CLI, and the TUI's lenses — is the whole install surface
through the Console stage. The PTY engine host is a separate, unpublished
process (`gwk-pty-host`); the TUI consumes its output as wire data and never
links it, so `cargo install gridwork` stays free of it until the host has its
own release. That release never happened.

**Transport.** Local clients connect over a Unix domain socket. Remote use is
SSH to the host, then the same socket — the kernel does not listen on a
network interface, and will not until a recorded authentication decision
introduces one deliberately. Filesystem permissions on the socket are the
local trust boundary, reinforced by a same-EUID peer check. See
`docs/decisions/0001-wire-codec.md` and
`docs/decisions/0002-listener-before-auth.md`.

**Singleton fencing.** One kernel writes per store. Strictly increasing fence
tokens (invalidated on re-grant) guard low-level `EventStore::append` calls;
the daemon command path enforces single-writer authority through `WriterLock`
and the durable boot epoch instead. Leases in `gwk.lease` are advisory and
carry no fence token.

## The append actor

`global_sequence` is assigned by a **dedicated append actor at commit time**,
in commit order. It is unique and strictly increasing, and explicitly NOT
gapless. Database serial/identity columns were rejected as an ordering proof:
they allocate at insert time while transactions commit in another order, so a
reader paging an allocation-ordered column can observe N+1 before N commits
and then never see N. Assigning at commit closes the hole by construction —
`schema/0001_contract.sql` encodes this, and the storage conformance suite
(`gwk-cert::conformance`) checks it for a backend.

## The storage ports

Storage is engine-neutral behind two traits in `gwk-domain::port`. `EventStore`
is the log: atomic append with an expected-version CAS, read-by-cursor,
watermark, and fencing. `BlobStore` is the out-of-line content spine:
streaming upload, read, stat, pin/unpin, sweep, and crypto-shred over
plaintext-addressed blobs. The first production backend is PostgreSQL; an embedded backend was planned and never built. Engine-specific mechanics
(queues, notification channels, lock strategies) are confined to backend and
deployment layers, never contract semantics. For PostgreSQL that boundary is
literal: `gwk-kernel` owns the driver, and everything it needs beyond the
contract lives in a separate `gwk_internal` schema, so which schema an object
sits in tells you whether it is contract or mechanism.

## Projections and watermarks

Every consumer holds a durable cursor (`global_sequence`). Notifications are
an optimization, never load-bearing: a consumer that sleeps through every
wakeup recovers the complete suffix by re-reading from its cursor. Rebuild is
deterministic — replaying the same log yields the same replayable projections,
byte for byte (`gwk.receipt` and `gwk.attention_item` are excluded because
paged authority refusals and refused PTY commands write them without a log
event).

## Payloads and blobs

Events carry bounded inline JSON metadata (64 KiB serialized). Anything
larger lives outside the log as an **encrypted, content-addressed blob**
referenced by digest, media type, and size. Blobs carry a retention class;
deletion is by retention sweep or crypto-shred (destroying the key), and an
`evidence_pin` exempts a blob from sweeps while it backs an audit trail. The
log itself never shrinks. The persisted format and key hierarchy are locked by
`docs/decisions/0003-payload-encryption.md`.

## Crash recovery

The kernel checkpoints its coordination state (open attempts, held leases,
pending approvals, budget cursor) as data — but a checkpoint is EVIDENCE, not a
restore point, and the difference is deliberate.

Recovery is: replay the log from the beginning through the same code that wrote
the projections in the first place, then use the checkpoint to check the
result. It is not "load the checkpoint and replay the tail". The schema forbids
that, twice, with triggers no privilege can step around: a projection row must
be born in its initial state at version 1, and the table cannot be truncated.
Those guards are what make a projection row unforgeable by anything except the
log, so the only way to buy a faster restart would be to open a hole in them.
On a system that restarts rarely, that is a bad trade.

What the checkpoint buys is an honest verdict. A clean shutdown takes a final
snapshot at the watermark, and a restart that finds one can compare hashes and
report the projections as verified. After a crash the newest checkpoint sits
behind the watermark and there is no way to reconstruct the expected hash
without replaying, so recovery reports `unverified` rather than implying a
check it never ran — which is a statement about proof, not a degraded kernel:
the tail is still transactionally coupled to its events either way.

Where the log and any other source disagree, the log wins. Attempts whose real
outcome cannot be established terminate as `unknown`, never a fabricated
`failed` or `succeeded`.

## Contract surfaces

The Rust crate `gwk-domain` is canonical. Three derived surfaces are checked,
not trusted: the generated TypeScript (`contracts/bindings.ts`, with golden
round-trip fixtures decoded at runtime in CI), the SQL DDL
(`schema/0001_contract.sql`, applied clean against the pinned
PostgreSQL major in CI), and the contract crate's embedded copy of that DDL
(`crates/gwk-domain/src/contract_sql.rs`, which a published crate needs because
`include_str!` cannot reach outside its own package). `gwk-cert` checks
event streams against the same tables the types are built from. Naming rules:
`docs/contract/NAMING.md`.

## Platforms

Linux and macOS are first-class targets. Windows is supported via WSL2 on a
best-effort basis; a native Windows port is out of scope pre-1.0.
