# Threat model

What GridWork defends against, what it deliberately does not, and where each
mitigation lives. Written for contributors: if your change touches one of
these boundaries, the relevant stance is review criteria, not background
reading. Reporting: see `SECURITY.md`.

GridWork is an archived experiment. The kernel, engine adapters and console
landed. The workspace multiplexer and integrated Context Runtime remained
unfinished. Each boundary below is marked **in force**, **partial**, or
**designed, not yet built**.

## Assets

The event log (operational history + audit trail), payload blobs
(transcripts, diffs — often sensitive), the authority policy (what agents may
do unattended), credentials in the host environment, and the operator's
repositories and working trees.

## Trust boundaries

1. **Agent ↔ kernel.** Same-user processes share a trust domain. The policy
   gate applies to correctly attributed commands and provides no isolation
   from hostile processes running as the daemon user.

2. **Client ↔ kernel socket.** Local processes that can open the socket;
   remote users via SSH.
3. **Terminal output ↔ operator's terminal.** Bytes produced by agents and
   arbitrary programs are rendered in the operator's terminal.
4. **Stream import boundary.** Event streams and blobs can be exported and
   re-imported (backup, migration, certification).

## Threats and stances

### 1. Prompt-injected agents (confused deputy)

The permission gate stops honest mistakes. It provides no protection against
a hostile process running as the same user. The kernel receives the actor
kind from the caller and evaluates grants and records receipts for classified
commands. A page raises attention without mutating the target.

The table has eight entries in six classes: attempt-stop intent, evidence
for configuration changes, terminal input, terminal resize/stop, terminal
start, and template declaration/retirement. The last pair records a receipt
after a separate actor check. Other commands may have their own checks.

**Status: partial.** Policy and receipts work within a single trusted account.
Separate accounts or OS isolation are required for stronger boundaries.

### 2. Terminal escape injection (ANSI/OSC)

Malicious output can abuse escape sequences to spoof UI, alter the scrollback,
or (in vulnerable terminals) trigger worse.
**Stance:** raw agent/program bytes stay `[u8]` end to end internally; the
TUI renders through a virtual-terminal model rather than replaying raw bytes
to the host terminal, and anything echoed outside that model is
escape-stripped. The host forwards input as terminal bytes. Output and input
use separate directions of the PTY.

**Status: partial.** In force: `gwk-pty` keeps raw child-process bytes `[u8]` end
to end and feeds them to a server-side virtual-terminal model — the grid, not the
byte stream, is what every consumer renders from — and the TUI's session
drill-down lens renders from those typed snapshot/delta cells, escape-stripping
every echoed glyph through the shared safe-text path before it reaches the
operator's terminal. Live workspace panes use the same renderer and safe-text path.

### 3. Hostile or buggy socket clients

Any admitted process can send frames and supply its own actor kind. The
socket checks the peer user ID. The permission gate provides no protection
against a hostile process running as that user.
**Stance:** filesystem permissions bound WHO connects (see
`docs/protocol.md`); strict framing bounds and `deny_unknown_fields`
decoding bounds what they can send. Compare-and-set and retry keys protect
ordinary command ordering. PTY input, resize, and stop are separately capability-negotiated, authority-gated,
and receipted; declared-template starts are authority-gated and receipted on baseline JSON,
while only the resident receiving role negotiates `pty_start`. Delivery-bearing commands are
refused through generic command submission so capability checks and post-commit host delivery
cannot be skipped. Pending delivery is durable, short-leased, and retry-serialized without
holding a database lock across host work; explicit host refusals settle terminally, failures
before dispatch remain retryable, and disconnects plus expired or orphaned claims after dispatch
settle as terminally indeterminate rather than risking a duplicate side effect. A surviving host
can reconcile retained applied evidence after reconnect, but the kernel never redelivers merely
because a lease expired. Settled commands and the apply-before-ack crash interval are deduplicated
by event-derived delivery id. Low-entropy input carriers are bound with a domain-separated keyed
MAC rather than a recoverable plain digest. Lifecycle controls carry an
exact generation. Executable data lives only in
the operator-declared kernel catalog rather than in start requests. Catalog environments store
only `env:NAME` references; values resolve inside the resident host and never enter immutable
events or projections. That reference discipline covers environment VALUES and nothing else:
a template's `command`, `args`, and `cwd` are persisted verbatim in the append-only event log
and in the catalog projection, neither of which the runtime role may update or delete. There is
no redaction path, and the catalog is readable by any same-EUID peer through a projection read.
A credential must therefore travel as `env:NAME` — passing one as an argument writes it into the
log permanently. Children receive only that resolved declared environment, and every
resident grid is bounded before allocation to 1,000
cells per axis and 100,000 cells total. Same-EUID peer validation reinforces socket permissions.
No network listener exists before the authentication decision required by ADR 0002.

**Status: in force.** The daemon binds a Unix socket inside a directory it
resolves and checks the ownership and mode of, refuses a peer whose effective
uid is not its own, and reads a length prefix before allocating anything —
bodies bounded by `FRAME_BODY_MAX_BYTES`, the hello by a lower cap, and every
control frame decoded with `deny_unknown_fields` plus duplicate-key and
trailing-value rejection. Commands are CAS-guarded and idempotency-keyed in the
storage layer, so a misbehaving client can be refused without reordering
anything. A frame the codec refuses takes down ITS connection and no other.
There is still no network listener of any kind, which is how ADR 0002's
requirement is met rather than something implemented.

### 4. Log tampering and projection poisoning

An attacker (or bug) rewriting history, or feeding a poisoned projection.
**Stance:** append-only is enforced at the contract level (triggers) and the
storage level (privilege hardening in deployment); the append actor, writer
lock, and boot epoch prevent write races (with fence tokens on low-level
`EventStore::append`); replayable projections are rebuildable from the log
(`gwk.receipt` and `gwk.attention_item` are excluded because paged authority
refusals and refused PTY commands write them without a log event), so a
poisoned cache is recoverable by rebuild. **Explicit non-claim:** `gwk-cert` checks
internal consistency of a stream — it cannot detect a coherent FORGERY from
stream input alone. Tamper *evidence* is a storage/provenance property
(append-only enforcement, host controls), not a stream-inspection property.

**Status: in force.** The database triggers cover the append-only event log, the
receipt ledger and the ingestion ledger (UPDATE and DELETE refused) and the four
FSM state tables (task, attempt, message, command — rows born at their initial
state, deletes refused, every transition a legal edge). Across all of them
TRUNCATE is refused at the statement level and each guard is `ENABLE ALWAYS`, so
a replica-mode session cannot switch them off.

Writer fencing is enforced on the low-level `EventStore::append` path: once a
token has been granted, presenting the current one is mandatory and omitting it
is refused — dropping the token is not a way around the check. The daemon
command path enforces single-writer authority through `WriterLock` and the
durable boot epoch instead, while `gwk.lease.fence_token` is never assigned or
checked. A single writer row locked `FOR UPDATE` to commit serializes every
append ACROSS processes, so sequence order is commit order.

Replayable projections exist, are written in the same transaction as their
events, and are rebuildable — into a SCRATCH database, compared by hash, never
swapped as a side effect, because replacing live state is an operator act with
its own blast radius. (`gwk.receipt` and `gwk.attention_item` also record paged
authority refusals and refused PTY commands without a log event, so they are
excluded from replay and checkpoint digests.) The live tables refuse to be reset at all, which is what
makes a projection row unforgeable by anything except a replay of the log. One
consequence is deliberate and worth stating: a checkpoint cannot be restored, so
recovery replays, and after a crash it answers "unverified" rather than implying
a check it did not run. The `gwk-cert` non-claim still describes the shipped
certifier exactly.

### 5. Path traversal and symlink games

Worktree, blob, and evidence paths cross the kernel boundary.
**Stance:** kernel-side path resolution with containment asserts (resolve,
then require the result inside the allowed root); worktree identity is by id
and lease, not caller-supplied paths; blob access is by digest, never by
client-named file path.

**Status: partial.** Blob containment is by construction rather than by
assertion: an address parses only as 64 lowercase hex characters, and the storage
path is that digest sharded under the store's own root — there is no input
through which a separator or a `..` could reach the path at all, so there is no
canonicalize-and-compare step to get wrong. The socket's parent directory is
resolved and checked before the bind, and a path that is a symlink is refused
rather than followed. Worktree and evidence paths are still only RECORDED —
no kernel code opens one yet — so for those the resolve-then-contain rule
remains the rule code will be built to.

### 6. Secret echo into transcripts and the log

Agents and tools print environment values; transcripts become blobs; the log
is long-lived.
**Stance:** inline payloads are bounded metadata — bulk output goes to blobs
with retention classes and crypto-shred deletion; a redaction pass gates
transcript capture; CI leak-scans the public repository — the tracked tree
plus the commit content across each pushed and pull-request range — with a
seeded violation proving the gate can fail. Secrets never appear in contract
types. ADR 0003 locks the chunked AEAD container, envelope encryption, and tombstone-first
crypto-shred ordering.

**Status: partial.** In force: the CI leak scan — the tracked tree plus commit
content across each pushed and PR range, with its seeded proof of failure — the
inline payload byte bound, and the blob store itself. The store is what ADR 0003
specified: a chunked AEAD container whose final chunk is sealed AS final, so a
truncated container is detected rather than read as a shorter blob; envelope
encryption, with each blob's key wrapped under a KEK the store never writes
down; and tombstone-first crypto-shred, where the key is destroyed only after
the tombstone commits — so a read of a shredded blob is REFUSED rather than
reported missing, permanently. Retention is pin / unpin / sweep, and a sweep
reclaims only what nothing references, checkpoints included. The redaction pass
gating transcript capture is designed, not yet built.

### 7. Resource exhaustion

Unbounded frames, unbounded payloads, runaway agents.
**Stance:** hard frame and payload bounds at the protocol layer; per-attempt
budgets (tokens, tool calls, wall clock, cost) as contract data with
kill-and-alert semantics; bounded channels internally — backpressure over
buffering.

**Status: partial.** In force: the frame and inline-payload bounds, decided from
the length prefix before anything is allocated; a per-connection byte RATE in
each direction, which makes a peer that outruns its allowance WAIT rather than
lose its connection; bounded queues inside a connection, with responses drained
ahead of event batches; and a bounded admission count in front of the writer that
REFUSES when full instead of queueing — overload becomes a typed answer the
caller can act on rather than an unbounded pile of connections on one row. A
consumer that stops reading loses its stream and is told the cursor it actually
received, so resuming does not skip what it never got. Budgets remain contract
data only: kill-and-alert needs a running engine host to kill, and while the
resident host process now exists, it does not yet enforce budgets.

### 8. Provenance of agent-authored code

Most commits are agent-authored; a poisoned suggestion is a supply-chain
vector.
**Stance:** The same CI gates ran regardless of author. The clean-room policy
requires independent review for changes near the terminal engine.

**Status: partial.** The repository cannot prove human review.

### 9. Protocol versions and permission prompts

The kernel refuses an unknown wire major and negotiates capabilities during
hello. The TUI can submit gate decisions and the kernel records them. The
resident host does not relay those decisions back to the agent's structured
control protocol. The [adapter harness](../PARITY.md) exercises separate
pieces of that interaction outside the kernel.

**Status: partial.** Kernel negotiation and gate recording are wired.
The end-to-end relay is unfinished.

### 10. Self-asserted actor identity

The actor label is supplied by the client and used by authority checks.
Receipts record the submitted label. They do not authenticate a person.
The socket admits processes of the daemon's effective user ID. That account
is one trust domain, and running an agent under it grants access to that
domain. The gate stops honest mistakes within it.

**Status: disclosed limitation.** No separate identity is established for
each process.

## Non-goals

Defending the host from its own operator; sandboxing arbitrary code the
operator chooses to run (that is the OS/container layer's job); detecting
forged-but-coherent imported streams (see threat 4); multi-tenant isolation —
GridWork is a single-operator system pre-1.0.
