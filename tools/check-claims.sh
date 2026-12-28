#!/usr/bin/env bash
# check-claims.sh — canonical public claims must agree everywhere they appear.
# Copy drifts one file at a time; this gate makes a one-file edit red until
# every surface says the same thing.
set -euo pipefail

cd "$(dirname "$0")/.."
fail=0
landing=site/app/page.tsx

need() { # need <file> <pattern> <claim-name>
  if ! grep -qiE -- "$2" "$1"; then
    echo "check-claims: '$3' missing from $1 (expected /$2/)" >&2
    fail=1
  fi
}

# Every extraction below ends in `|| true`. Under `set -e` a bare `v=$(grep … )`
# that matches nothing kills the script AT THE ASSIGNMENT — exit 1, no output, no
# "FAIL" line — which reads like a crash rather than a claim that went missing.
# Non-fatal capture lets the emptiness checks below actually run and say so.

# C1 — MSRV: one number, five surfaces
msrv=$(grep -oE 'rust-version = "[0-9.]+"' Cargo.toml | grep -oE '[0-9.]+' || true)
if [ -z "$msrv" ]; then
  # Guard, not paranoia: an empty msrv would degrade every pattern below to a bare
  # "MSRV " prefix that matches any version — the gate would pass while drifting.
  echo "check-claims: no rust-version in Cargo.toml — cannot pin MSRV" >&2
  fail=1
else
  need README.md "MSRV ${msrv//./\\.}" "MSRV $msrv"
  need CONTRIBUTING.md "MSRV \\(${msrv//./\\.}\\)" "MSRV $msrv"
  need .github/workflows/ci.yml "toolchain: \"${msrv//./\\.}\"" "MSRV $msrv toolchain"
  # The landing source states it twice (build line, crate-table caption). It was omitted here
  # and sat six minor versions behind unnoticed (1.88 against 1.94); `need` is
  # case-insensitive, so one pattern covers both spellings.
  need "$landing" "msrv ${msrv//./\\.}" "MSRV $msrv"
fi

# C1b — bun: one number, every CI input and the Renovate constraint
# Same shape as C1 and found the same way. Renovate proposed bun 1.3.14 -> 1.4.0 on
# #177 as a `uses-with` update: that moves the ci.yml inputs while `constraints.bun`
# in renovate.json stays put, and nothing tied the two together — so that drift would
# have landed silently, where the MSRV rewrite in the same PR was loud only because
# C1 already existed. The constraint is the source because it is what Renovate itself
# resolves against. Counted rather than `need`ed: ci.yml states the version three
# times and a bare grep passes on one surviving match, so a partial rewrite — the
# likely shape of a hand-edit — would read clean. site.yml, the static-site deploy,
# states it once more; each workflow is checked on its own.
bun=$(grep -oE '"bun": "[0-9.]+"' renovate.json | grep -oE '[0-9.]+' || true)
if [ -z "$bun" ]; then
  echo "check-claims: no bun constraint in renovate.json — cannot pin bun" >&2
  fail=1
else
  for wf in .github/workflows/ci.yml .github/workflows/site.yml; do
    bun_seen=$(grep -cE 'bun-version:' "$wf" || true)
    bun_pinned=$(grep -cE "bun-version: \"${bun//./\\.}\"" "$wf" || true)
    if [ "$bun_seen" -eq 0 ]; then
      echo "check-claims: no bun-version input in $wf — the bun pin has no subject" >&2
      fail=1
    elif [ "$bun_seen" -ne "$bun_pinned" ]; then
      echo "check-claims: bun $bun pinned in $bun_pinned of $bun_seen $wf bun-version inputs" >&2
      fail=1
    fi
  done
fi

# C2 — the install command, future-tensed everywhere until the crate publishes
need README.md 'cargo install gridwork' "install command"
need ROADMAP.md 'cargo install gridwork' "install command"
need "$landing" 'cargo install gridwork' "install command"

# C3 — terminal-only surface ("web console" appears only inside its negation;
# README line-wraps the phrase, so match the noun and rely on presence)
need README.md 'web console' "terminal-only"
need ROADMAP.md 'No web console' "terminal-only"
need "$landing" 'no web console' "terminal-only"

# C4 — The public repository describes the archived state.
for file in README.md ROADMAP.md "$landing" site/content/docs/quickstart.mdx; do
  need "$file" 'Archived experiment\. No longer developed\.' "archive status"
done
need ROADMAP.md '^## 5 · .*\(begun, unfinished\)' "workspace status"

# Public prose should stand on its own.
if git grep -il -F 'owner to write' -- README.md docs site/content site/app site/public/llms.txt; then
  echo 'check-claims: unfinished author prompt in public copy' >&2
  fail=1
fi

# C5 — the binary name claim
need README.md 'The binary is .gw.' "binary name"
need "$landing" '<code>gw</code>' "binary name"

# C6 — pre-1.0 support stance
need SECURITY.md 'no supported releases' "no supported releases"
need README.md "Use a disposable database" "disposable database for experiments"

# C7 — the contract-freeze stage is HISTORICAL and permanent: the Contract stage is
# stage 1 forever. Pinned to the literal so a future current-stage bump renumbering
# it goes red — which dropping it from C4 alone would not catch.
need docs/contract/NAMING.md 'Frozen at the Contract stage \(stage 1 of 5\)' "contract-freeze stage"
need site/content/docs/contract/index.mdx 'Frozen at the Contract stage \(stage 1 of 5\)' "site contract-freeze stage"
# The archived parity record and its mirror must disclose the harness boundary.
need docs/PARITY.md 'It did not use the kernel' "harness boundary"
need site/content/docs/parity.mdx 'It did not use the kernel' "site harness boundary"

# C8 — the crates table names the same crate SET on all THREE surfaces: the
# README table, the landing-page array, and `crates/` itself.
#
# The third surface is the point. This gate used to compare the two
# hand-maintained lists to each other, and two hand-maintained lists agreeing is
# not a census: a crate absent from BOTH satisfies the check. That is not
# hypothetical — `gwk-context-compiler` shipped with no row on either surface and
# this gate was green, because the two omissions agreed with each other. The
# filesystem is the only side of the comparison nobody edits to make a check pass.
#
# Two exceptions, DECLARED rather than pattern-matched, so a third one has to be
# written down instead of being absorbed by a rule that already matches:
#   - the adapter family is deliberately one row, `gwk-adapter-*`;
#   - `xtask` is in the table and does not live under `crates/`.
adapter_prefix='gwk-adapter-'
adapter_row='gwk-adapter-*'

disk_manifests=0
for manifest in crates/*/Cargo.toml; do
  if [ -f "$manifest" ]; then
    disk_manifests=$((disk_manifests + 1))
  fi
done

# The count first. A glob that matched nothing collapses to an empty set, and an
# empty set is equal to no table but satisfies every containment test ever
# written — the exact shape of failure this rewrite exists to remove.
if [ "$disk_manifests" -lt 10 ]; then
  echo "check-claims: enumerated $disk_manifests crate manifests under crates/ — the enumeration is broken, not the table" >&2
  fail=1
fi

expected_crates=$(
  {
    echo xtask
    for manifest in crates/*/Cargo.toml; do
      [ -f "$manifest" ] || continue
      name=$(basename "$(dirname "$manifest")")
      case "$name" in
        "$adapter_prefix"*) echo "$adapter_row" ;;
        *) echo "$name" ;;
      esac
    done
  } | LC_ALL=C sort -u || true
)
readme_crates=$(grep -E '^\| \[?`' README.md | sed -E 's/^\| \[?`([^`]+)`.*/\1/' | LC_ALL=C sort -u || true)
site_crates=$(sed -n '/^const crates = \[/,/^\] as const;/p' "$landing" | tr -d '\n ' | grep -oE '\["[^"]+"' | tr -d '["' | LC_ALL=C sort -u || true)

# Compared against the derived set rather than against each other, so an omission
# common to both surfaces is a finding instead of an agreement.
if [ "$readme_crates" != "$expected_crates" ]; then
  echo "check-claims: README crate table disagrees with crates/ — README=[$(echo "$readme_crates" | tr '\n' ' ')] expected=[$(echo "$expected_crates" | tr '\n' ' ')]" >&2
  fail=1
fi
if [ "$site_crates" != "$expected_crates" ]; then
  echo "check-claims: landing-page crate array disagrees with crates/ — site=[$(echo "$site_crates" | tr '\n' ' ')] expected=[$(echo "$expected_crates" | tr '\n' ' ')]" >&2
  fail=1
fi

# C9 — Renovate's verify job count is derived from ci.yml.
counts=$(awk '
  /^jobs:/                      { in_jobs = 1; next }
  !in_jobs                      { next }
  /^  [A-Za-z0-9_-]+:/          { jobs++; is_verify = ($1 == "verify:"); in_needs = 0 }
  is_verify && /^    needs:/    { in_needs = 1; next }
  is_verify && /^    [A-Za-z]/  { in_needs = 0 }
  in_needs && /^      - /       { needs++ }
  END                           { print jobs + 0, needs + 0 }
' .github/workflows/ci.yml)
ci_jobs=${counts% *}
verify_needs=${counts#* }
# Count first, verdict second. An awk that matched nothing prints "0 0", and
# every `need` below would then search for "aggregates 0" and fail with a
# confusing message about prose rather than the real fault, which is that this
# gate lost its grip on the workflow.
if [ "$ci_jobs" -lt 2 ] || [ "$verify_needs" -lt 1 ]; then
  echo "check-claims: could not read job counts from ci.yml (jobs=$ci_jobs needs=$verify_needs)" >&2
  fail=1
else
  need renovate.json "aggregates $verify_needs jobs" "verify aggregate count"
fi

# C10 — a published crate's stated version equals the version it will publish AT.
# C8 above pins the crate NAME SET across the two surfaces, which is why both
# listed gwk-tui and neither was flagged while the README called it "in tree,
# unpublished" and the site gave it a null docs link — on the day it went to
# crates.io, inside its own published README. Names agreeing is not statuses
# agreeing, and comparing the two surfaces to EACH OTHER cannot catch them being
# wrong together. So this derives from crates/<name>/Cargo.toml, the same file
# `cargo publish` reads.
#
# Deliberately local: no network. A gate that phones crates.io would be red
# whenever the network is, and would test the registry rather than the claim.
# The crate list comes from the MANIFESTS, never from the README. Deriving it
# from the README's linked rows is the version of this check that does not work:
# delinking gwk-tui back to an "in tree, unpublished" row would drop it out of
# the list entirely and the gate would pass, which is the precise defect being
# guarded. Removing a claim must not remove its check.
#
# Publishable == the manifest does not say `publish = false`. That makes
# "publish-flagged but absent from the table" a red state, deliberately: gwk-tui
# sat publish-flagged and described as unpublished for weeks, and that gap is
# what shipped a README calling it unpublished inside its own published crate.
published=$(for m in crates/*/Cargo.toml; do
  grep -qE '^publish = false' "$m" || basename "$(dirname "$m")"
done | LC_ALL=C sort || true)
if [ -z "$published" ]; then
  echo "check-claims: no publishable crates found under crates/ — cannot pin versions" >&2
  fail=1
else
  for crate in $published; do
    manifest="crates/$crate/Cargo.toml"
    if [ ! -f "$manifest" ]; then
      echo "check-claims: README links crate '$crate' with no crates/$crate/Cargo.toml" >&2
      fail=1
      continue
    fi
    ver=$(grep -m1 -oE '^version = "[0-9]+\.[0-9]+\.[0-9]+"' "$manifest" | grep -oE '[0-9.]+' || true)
    if [ -z "$ver" ]; then
      echo "check-claims: no version in $manifest — cannot pin '$crate'" >&2
      fail=1
      continue
    fi
    need README.md "\`$crate\`\\]\\(https://docs\\.rs/$crate\\).*\\| $ver" "README $crate version $ver"
    # The site array spreads name and version across separate lines, so it is
    # asserted below as a set rather than per-crate here — a `\n` in a grep
    # pattern is a literal backslash-n and would pass while testing nothing.
    need "$landing" "\"$crate\"" "site lists $crate"
  done
  # The site array states the same numbers in a different shape, so assert the
  # set of versions it carries rather than trying to pair them up in grep.
  site_versions=$(grep -oE '"0\.0\.[0-9]+(, name only)?"' "$landing" | grep -oE '0\.0\.[0-9]+' | LC_ALL=C sort -u || true)
  readme_versions=$(grep -oE '^\| \[`[a-z-]+`\].*\| 0\.0\.[0-9]+' README.md | grep -oE '0\.0\.[0-9]+$' | LC_ALL=C sort -u || true)
  if [ -z "$site_versions" ] || [ "$site_versions" != "$readme_versions" ]; then
    echo "check-claims: published-version disagreement — README=[$(echo "$readme_versions" | tr '\n' ' ')] site=[$(echo "$site_versions" | tr '\n' ' ')]" >&2
    fail=1
  fi

  # The THIRD surface, and the last one found: JSON-LD softwareVersion. It sat
  # at 0.0.2 straight through the 0.0.3 release and neither the README nor the
  # landing array could see it, because it is machine-readable metadata nobody
  # reads by eye. It is also the surface where being wrong costs most — a
  # crawler ingests it as a fact rather than weighing it as prose.
  binver=$(grep -m1 -oE '^version = "[0-9]+\.[0-9]+\.[0-9]+"' crates/gridwork/Cargo.toml | grep -oE '[0-9.]+' || true)
  if [ -z "$binver" ]; then
    echo "check-claims: no version in crates/gridwork/Cargo.toml — cannot pin structured data" >&2
    fail=1
  else
    need site/app/structured-data.tsx "softwareVersion: \"${binver//./\\.}\"" "JSON-LD softwareVersion $binver"
  fi
fi

if [ "$fail" -ne 0 ]; then
  echo "check-claims: FAIL" >&2
  exit 1
fi
echo "check-claims: clean"
