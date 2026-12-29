import Image from "next/image";
import Link from "next/link";

import { CopyCommand } from "@/components/copy-command";

const sourceUrl = "https://github.com/GridWork-dev/gridwork";
const sourceFilesUrl = `${sourceUrl}/blob/main`;

const architecture = [
  [
    "One log",
    "The console reads projections of the kernel’s append-only event log.",
    "/docs/architecture",
  ],
  [
    "PostgreSQL kernel",
    "The daemon writes the log and records tasks, runs, worktrees, and budgets.",
    "/docs/architecture",
  ],
  [
    "Terminal console",
    "The intended human surface is a TUI, with no web console.",
    "/docs/architecture",
  ],
  [
    "Agent terminals",
    "The PTY host starts each agent’s own terminal screen and passes it key presses.",
    "/docs/protocol",
  ],
] as const;

const stages = [
  ["01", "Contract", "shipped", "The shared language and conformance surface."],
  ["02", "Kernel", "shipped", "The sole writer, projections, blobs, attention, and authority."],
  [
    "03",
    "Engines",
    "partial",
    "The host runs terminals. A separate harness exercised adapter control.",
  ],
  ["04", "Console", "five views built", "Hall, Work, Fleet, Flow and Term."],
  ["05", "Workspace", "unfinished", "Tabs, splits, and panes that attach to hosted sessions."],
  [
    "06",
    "Context runtime",
    "unfinished",
    "Context types, manifest compiler, and verifier. Integration never shipped.",
  ],
] as const;

const crates = [
  [
    "gwk-domain",
    "https://docs.rs/gwk-domain",
    "Shared types, events, state machines — the contract",
    "0.0.3",
  ],
  [
    "gwk-cert",
    "https://docs.rs/gwk-cert",
    "Stream checker, plus the storage suite a backend runs against its own event store",
    "0.0.3",
  ],
  [
    "gwk-theme",
    "https://docs.rs/gwk-theme",
    "The 15 SIGNAL design tokens — one source for the site, the TUI, and the generated TypeScript",
    "0.0.3",
  ],
  [
    "gwk-kernel",
    "https://docs.rs/gwk-kernel",
    "Daemon: event store, projections, blobs, attention, authority, the wire",
    "0.0.3",
  ],
  [
    "gwk-tui",
    "https://docs.rs/gwk-tui",
    "The client: modes, five lenses, palette — the console the installed binary renders",
    "0.0.3",
  ],
  [
    "gridwork",
    "https://docs.rs/gridwork",
    "Ships the gw binary — the CLI that speaks the kernel's protocol",
    "0.0.3",
  ],
  ["gwk", "https://docs.rs/gwk", "Namespace root for the gwk-* crates. No API", "0.0.3, name only"],
  ["xtask", null, "Codegen and release glue. Not published", "in-tree"],
  [
    "gwk-pty",
    null,
    "PTY engine: server-side VT, render-state deltas, reattach",
    "in tree, unpublished",
  ],
  [
    "gwk-pty-host",
    null,
    "Resident PTY engine host: session registry, spawn, detach/reattach routing",
    "in tree, unpublished",
  ],
  [
    "gwk-adapter-*",
    null,
    "Native terminal launchers and standalone control adapters",
    "in tree, unpublished",
  ],
  [
    "gwk-parity",
    null,
    "The engine parity matrix harness — runs locally, never in CI",
    "in tree, unpublished",
  ],
  [
    "gwk-text",
    null,
    "Pure column arithmetic and extended grapheme boundaries",
    "in tree, unpublished",
  ],
  [
    "gwk-context",
    null,
    "Context Runtime vocabulary: truth stages, participation, precedence, content digests, and the storage read port",
    "in tree, unpublished",
  ],
  [
    "gwk-context-compiler",
    null,
    "The deterministic Context compiler: precedence, narrowing, and budget cuts into one immutable resolved manifest",
    "in tree, unpublished",
  ],
  [
    "gwk-context-verifier",
    null,
    "The independent Context verifier: re-derives a finished manifest's own claims, and depends on the compiler nowhere",
    "in tree, unpublished",
  ],
] as const;

export default function HomePage() {
  return (
    <>
      <a className="landing-skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="landing-status-bar">
        <div className="landing-status-inner">
          <Link className="landing-brand" href="/" aria-label="GridWork home">
            <span aria-hidden="true">▌</span> gridwork
          </Link>

          <span className="landing-status-segment landing-status-optional">apache-2.0</span>
          <Link className="landing-stage" href="/docs/roadmap">
            archived experiment
          </Link>
          <span className="landing-status-segment landing-status-optional">pre-1.0</span>

          <nav className="landing-nav" aria-label="Primary navigation">
            <Link href="/docs">Docs</Link>
            <Link className="landing-nav-optional" href="/docs/roadmap">
              Roadmap
            </Link>
            <a className="landing-nav-optional" href={sourceUrl} rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-shell landing-hero-grid">
            <div className="landing-hero-copy">
              <h1 id="landing-title">GridWork</h1>
              <p className="landing-lede">
                An archived terminal program for running coding-agent terminals and tracking work in
                an append-only event log.
              </p>

              <div className="landing-actions">
                <Link className="landing-button landing-button--primary" href="/docs">
                  Read the docs
                </Link>
                <a className="landing-button" href={sourceUrl} rel="noreferrer">
                  View source
                </a>
              </div>

              <dl className="landing-spec-ledger">
                <div>
                  <dt>binary</dt>
                  <dd>
                    <code>gw</code>
                    <span>a single Rust binary</span>
                  </dd>
                </div>
                <div>
                  <dt>truth</dt>
                  <dd>
                    append-only event log
                    <span>every view is a projection</span>
                  </dd>
                </div>
                <div>
                  <dt>surface</dt>
                  <dd>
                    terminal-native
                    <span>no web console</span>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="landing-terminal">
              <Image
                src="/og.png"
                width={1280}
                height={640}
                alt="GridWork's Tasks view with three invented coding tasks and agent attempts"
                priority
                style={{ width: "100%", height: "auto", display: "block" }}
              />
            </div>
          </div>
        </section>

        <section className="landing-install landing-shell" aria-label="Install GridWork">
          <h2 className="landing-sr-only">Install GridWork</h2>
          <div className="landing-install-block">
            <div className="landing-install-line landing-install-line--copyable">
              <code>cargo install gridwork</code>
              <CopyCommand />
            </div>
            <div className="landing-install-line">
              <code>cargo build --locked # stable Rust · msrv 1.94</code>
            </div>
            <p className="landing-install-warning">
              <strong>Archived experiment. No longer developed.</strong> The published 0.0.3 release
              keeps the Flow view empty because of a bug. Build from source for the fix. The CLI
              needs PostgreSQL 16 and separate admin and runtime roles.{" "}
              <Link href="/docs/quickstart">Try it locally</Link>.
            </p>
          </div>
        </section>

        <section className="landing-truth landing-shell" aria-labelledby="truth-title">
          <div className="landing-section-heading">
            <h2 id="truth-title">Where it actually is</h2>
            <p>
              The kernel shipped. Five console views were built. The engine host ran terminals. Full
              structured control and the integrated Context Runtime remained unfinished.
            </p>
          </div>

          <div className="landing-truth-ledger">
            <section aria-labelledby="working-title">
              <h3 id="working-title">
                <span aria-hidden="true">◆</span> Working
              </h3>
              <ul>
                <li>The contract and kernel are published.</li>
                <li>The kernel was tested against PostgreSQL 16.</li>
                <li>A performance test exists. No current results are published.</li>
                <li>
                  The headless <code>gw</code> CLI speaks the kernel protocol.
                </li>
                <li>
                  <code>gw tui</code> opens five views. Source builds show the live event log.
                </li>
              </ul>
            </section>

            <section aria-labelledby="not-built-title">
              <h3 id="not-built-title">
                <span aria-hidden="true">◇</span> Unfinished
              </h3>
              <ul>
                <li>The recording format, decoder, and replay panel were never connected.</li>
                <li>
                  Tabs and panes work. Workspace scrollback and the integrated Context Runtime were
                  unfinished.
                </li>
                <li>Engine host packaging. The host remained a separate, unpublished process.</li>
              </ul>
            </section>
          </div>

          <p className="landing-section-route">
            <Link href="/docs/roadmap">Read the six-stage roadmap</Link>
          </p>
        </section>

        <section
          className="landing-architecture landing-shell"
          aria-labelledby="architecture-title"
        >
          <div className="landing-section-heading">
            <h2 id="architecture-title">The architecture stays legible</h2>
            <p>
              Four boundaries define what owns truth, how clients behave, and where engine control
              belongs.
            </p>
          </div>

          <ul className="landing-architecture-ledger">
            {architecture.map(([title, description, href]) => (
              <li key={title}>
                <Link href={href}>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span>Read the boundary</span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="landing-section-route">
            <Link href="/docs/architecture">Read the architecture</Link>
          </p>
        </section>

        <section className="landing-roadmap landing-shell" aria-labelledby="roadmap-title">
          <div className="landing-section-heading">
            <h2 id="roadmap-title">Six stages, in order</h2>
            <p>The work reached stage 5, with integration gaps in the engine and console stages.</p>
          </div>

          <ol className="landing-stage-list">
            {stages.map(([number, name, status, description]) => (
              <li key={number}>
                <span className="landing-stage-number">{number}</span>
                <div>
                  <div className="landing-stage-heading">
                    <h3>{name}</h3>
                    <span data-status={status}>{status}</span>
                  </div>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="landing-principles">
            <h3>Principles it was built on</h3>
            <ul>
              <li>The console reads projections from the append-only log.</li>
              <li>The kernel is the sole writer; clients are thin.</li>
              <li>Terminal only. No web console.</li>
            </ul>
          </div>

          <p className="landing-section-route">
            <Link href="/docs/roadmap">Full roadmap</Link>
          </p>
        </section>

        <section className="landing-provenance landing-shell" aria-labelledby="provenance-title">
          <div className="landing-section-heading">
            <h2 id="provenance-title">How it was built</h2>
            <p>
              Built July to September 2026, with security updates until December. AI agents wrote
              most of the code.
            </p>
          </div>

          <p className="landing-section-route">
            <a href={sourceUrl} rel="noreferrer">
              Inspect the public repository
            </a>
          </p>
        </section>

        <section className="landing-cleanroom landing-shell" aria-labelledby="cleanroom-title">
          <div className="landing-section-heading">
            <h2 id="cleanroom-title">Clean-room means a traceable boundary</h2>
            <p>
              Apache-2.0 engine work is derived from permitted specifications and observations,
              never incompatible source.
            </p>
          </div>

          <div className="landing-cleanroom-panel">
            <div className="landing-verdict landing-verdict--permitted">
              <h3>Permitted</h3>
              <ul>
                <li>Public specifications cited by stable derivation ID.</li>
                <li>Observed wire behavior captured in the public registry.</li>
              </ul>
            </div>
            <div className="landing-verdict landing-verdict--forbidden">
              <h3>Forbidden</h3>
              <ul>
                <li>
                  Code copied, ported, or mechanically translated from an incompatibly licensed
                  project.
                </li>
                <li>
                  Copyleft terminal-multiplexer source in a gated engine author&apos;s context.
                </li>
              </ul>
            </div>
            <p className="landing-second-reader">
              <strong>Independent second reader.</strong> The clean-room policy requires an
              additional fresh-context review with no exposure to the implementing session. The
              reader is not a second human, and the status check does not claim reviewer
              independence.
            </p>
          </div>

          <p className="landing-section-route">
            <Link href="/docs/derivation">Read the derivation trail</Link>
          </p>
        </section>

        <section className="landing-crates landing-shell" aria-labelledby="crates-title">
          <div className="landing-section-heading">
            <h2 id="crates-title">Crates</h2>
            <p>
              The published CLI includes the kernel and console. The engine host, adapters, and
              context crates remain in the repository.
            </p>
          </div>

          {/* A horizontally scrollable region has to be focusable or a keyboard user
              cannot reach the overflow. The rule cannot see that; this is the pattern
              it is meant to allow. The directive sits on the attribute, not on the
              opening tag: `disable-next-line` matches the line the attribute is on,
              and this tag spans several. */}
          <section
            className="landing-crates-scroll"
            aria-labelledby="crates-title"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
          >
            <table>
              <caption>Published and in-tree crates · stable Rust, MSRV 1.94</caption>
              <thead>
                <tr>
                  <th scope="col">Crate</th>
                  <th scope="col">What</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {crates.map(([name, href, description, status]) => (
                  <tr key={name}>
                    <th scope="row">{href ? <a href={href}>{name}</a> : <code>{name}</code>}</th>
                    <td>{description}</td>
                    <td>{status}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    For local builds, see{" "}
                    <a href={`${sourceFilesUrl}/CONTRIBUTING.md`} rel="noreferrer">
                      CONTRIBUTING.md
                    </a>
                    .
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-texture" aria-hidden="true">
          ⠁⠃⠇⠏⠟⠿⠾⠶⠦⠤⠠ ⠁⠉⠙⠹⠸⠰⠠ ⠂⠆⠇⠧⠷⠿⠻⠹⠸⠰
        </div>
        <div className="landing-shell landing-footer-inner">
          <p>
            <strong>GridWork</strong>
            <span>One log. One kernel. Terminal only.</span>
            <span>
              by{" "}
              <a href="https://gridwork.dev" rel="noreferrer">
                GridWork
              </a>
            </span>
          </p>

          <div className="landing-footer-columns">
            <nav aria-labelledby="footer-docs-title">
              <h2 id="footer-docs-title">Docs</h2>
              <ul>
                <li>
                  <Link href="/docs/architecture">Architecture</Link>
                </li>
                <li>
                  <Link href="/docs/protocol">Protocol</Link>
                </li>
                <li>
                  <Link href="/docs/parity">Parity</Link>
                </li>
                <li>
                  <Link href="/docs/contract">Contract</Link>
                </li>
                <li>
                  <Link href="/docs/security">Threat model</Link>
                </li>
                <li>
                  <Link href="/docs/derivation">Derivation</Link>
                </li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-project-title">
              <h2 id="footer-project-title">Project</h2>
              <ul>
                <li>
                  <a href={sourceUrl} rel="noreferrer">
                    GitHub
                  </a>
                </li>
                <li>
                  <Link href="/docs/roadmap">Roadmap</Link>
                </li>
                <li>
                  <a href={`${sourceFilesUrl}/CONTRIBUTING.md`} rel="noreferrer">
                    Contributing
                  </a>
                </li>
                <li>
                  <a href={`${sourceFilesUrl}/CLEANROOM.md`} rel="noreferrer">
                    Clean-room policy
                  </a>
                </li>
                <li>
                  <a href={`${sourceFilesUrl}/LICENSE`} rel="noreferrer">
                    Apache-2.0
                  </a>
                </li>
                <li>
                  <a href={`${sourceFilesUrl}/SECURITY.md`} rel="noreferrer">
                    SECURITY.md
                  </a>
                </li>
                <li>
                  <Link href="/privacy">Privacy</Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      </footer>
    </>
  );
}
