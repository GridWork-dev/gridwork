# Contributing

GridWork is an archived experiment. This page records how to build and check the code.

## Getting set up

A stable toolchain covers most of it. The full gate reaches past Rust, because four
other things get checked:

| For | Install |
|---|---|
| the MSRV job | `rustup toolchain install 1.94` — the floor is MSRV (1.94) |
| `cargo deny` | `cargo install cargo-deny` |
| the generated TypeScript and site | [Bun](https://bun.sh) — CI pins **1.3.14** |
| the SQL DDL | a PostgreSQL 16 you can point `psql` at |

**You do not need any of them to contribute** — CI installs its own copy of each. Reach
for a row only when you want to reproduce that job locally. One exception worth
knowing: touching `gwk-domain` or `gwk-theme` pulls in Bun whether you like it or not,
because the generated contract has to be regenerated and committed (below).

There is no `rust-toolchain.toml` and no one-command CI equivalent.

## Building the engine crates

Install the Zig version in [pins.env](crates/gwk-pty/pins.env). From the root
of the checkout:

```bash
cargo fetch --locked
./tools/pty-toolchain.sh
eval "$(./tools/pty-toolchain.sh --env)"
cargo build --locked -p gwk-pty-host
```

The script prepares the pinned Ghostty source and Zig packages. Its `--env`
mode prints the environment for an already prepared toolchain.

## The local gate

Rust:

```bash
cargo fmt --all --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --all-targets --locked
cargo test --doc --locked
cargo deny check
```

Those run over the **default members**, deliberately not `--workspace` — CI does the
same. `--workspace` overrides `default-members` and pulls in `gwk-pty`, which needs the
Zig toolchain row above and whose build script clones ghostty when `GHOSTTY_SOURCE_DIR`
is unset. The engine crates get the same three commands in their own CI jobs, under
`./tools/pty-toolchain.sh --env`.

The generated contract, if you touched `gwk-domain` or `gwk-theme`:

```bash
cargo run --locked -p xtask -- contract --check
cd contracts && bun install --frozen-lockfile && bun test && bun x tsc --noEmit && cd -
./tools/check-theme-sync.sh
```

Historical publication gates:

```bash
./tools/leak-scan.sh
./tools/check-claims.sh
./tools/leak-scan.sh --history main..HEAD   # what CI's commit-messages job covers
```

The three jobs left — `msrv`, `schema`, `site` — need the extra toolchains, and CI is
usually the cheaper place to run them. Locally they are:

```bash
cargo +1.94 check --all-targets --locked
psql "$PGURL" -v ON_ERROR_STOP=1 -f schema/0001_contract.sql
cd site
bun install --frozen-lockfile
bun run check:docs
bun run typecheck
bun run build
cd ..
./tools/check-theme-sync.sh
./tools/check-claims.sh
```

**`cargo deny check` is stricter locally than the merge gate.** CI splits it: bans,
licenses, and sources block a merge; `advisories` runs as its own non-blocking job, so
a newly published advisory can't redden an unchanged PR. If `advisories` is the only
red X on your PR, it is not your PR.

## Regenerating the contract

`gwk-domain` and `gwk-theme` are the source of truth; the TypeScript, the goldens, and
the theme JSON are generated from them. Edit a type and you must regenerate:

```bash
cargo run -p xtask -- contract     # writes contracts/bindings.ts, goldens/, signal-theme.json
```

Commit what it writes. Two things that will confuse you the first time:

- **`bun test` rewrites `contracts/goldens-ts/` as a side effect** — that is the test,
  not a mess. CI runs `git diff --exit-code contracts/goldens-ts` right after, so a
  diff there means the TypeScript decode path changed what it read. Commit it or
  explain it; don't reflexively `git checkout` it away.
- The SQL DDL is checked against the Rust edge tables by `crates/gwk-domain/tests/ddl_parity.rs`.
  Change an edge and `schema/0001_contract.sql` changes with it, in the same commit.

## Two gates that will surprise you

**`tools/check-claims.sh`** pins claims that appear in more than one file — MSRV, the
install command, archive status, binary name and terminal-only stance.
Copy drifts one file at a time, so editing the archive status in `README.md` alone goes
red until the site, `ROADMAP.md`, and the threat model agree. When it fails it tells you
which file and which pattern.

**`tools/leak-scan.sh`** keeps private-estate identifiers out of public history. Three
rules that catch people:

- **Reviewed binary files only.** The encoding gate allows the share card at
  `site/og.png` and four demo assets by exact path and digest.
  The credential and local identifier scans still read their bytes.
- **No absolute home paths** — the `/home/<user>/` and `/Users/<user>/` shapes — and no
  credential assignments (`_TOKEN`, `_SECRET`, `_API_KEY`, `_PASSWORD` immediately
  followed by `=` and a value), private-key blocks, CGNAT addresses, or agent-session
  URLs. Operator machines load extra estate-specific patterns from an untracked
  `tools/leak-scan.local`, so a clean local run is necessary, not sufficient.
- **CI scans commit messages, the range diff, and every individual commit patch** — not
  just the final tree. That happens in the separate `commit-messages` job; the bare
  `./tools/leak-scan.sh` only reads the tracked tree, so use
  `./tools/leak-scan.sh --history main..HEAD` to cover the same ground before you push.
  Adding a bad value and removing it in a later commit does *not* clear the gate — the
  fix is to rebase it out of history.

The publication gates prove they can fail: CI feeds the leak scanner three seeded
violations — a home path, an agent-session URL, and a leak that exists only in an
intermediate commit — and deliberately changes the archive notice for
`check-claims.sh`. The build fails if either scanner accepts its seed.

## Licensing and provenance

Inbound = outbound: by submitting a contribution you license it under
[Apache-2.0](LICENSE), the project license, and you attest you have the right to
contribute the work under it. There is no CLA and no DCO sign-off.

## The one hard content rule

This project independently implements terminal multiplexing and agent orchestration.
**Do not submit code copied, ported, or mechanically translated from AGPL-licensed (or
any incompatibly-licensed) projects.** Concept-level inspiration is fine; derived code
is not, and terminal-engine-adjacent changes get an additional independent review for
exactly this reason. The full procedure — who may read what, derivation citations, the
second review — is public policy in [CLEANROOM.md](CLEANROOM.md). The paths it covers
are listed in `.github/cleanroom-paths.txt`.

## AI assistance

AI agents wrote most of the code. The project's development convention
recorded assistance with an `AI-Assisted-By: <tool>` trailer.

## Commits

[Conventional Commits](https://www.conventionalcommits.org): `feat(scope):`,
`fix(scope):`, `chore(scope):`, `docs(scope):`. One logical change per commit.

## Code floor (the short version)

- Typed errors in library crates; context catch-alls only at binary boundaries.
- No `unwrap()` in non-test code (CI-denied); `expect()` only with a message proving
  the invariant.
- `unsafe` is workspace-forbidden; the single future FFI adapter crate is the only
  sanctioned exception.
- Bounded channels everywhere; no blocking work on async executor threads.
- Newtypes for identifiers; `#[serde(deny_unknown_fields)]` at external boundaries;
  raw terminal bytes stay `[u8]` end to end.
