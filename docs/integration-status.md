# What was built and left unconnected

GridWork is an archived experiment. Its kernel records tasks, workflow runs,
worktree references and budgets. It does not run workflows, create Git
worktrees or enforce budgets. `gw attempt stop` records an intent and stops
no process. The separate PTY host can stop a hosted terminal session.

| Piece | What the archive contains |
| --- | --- |
| Agent control adapters | The harness exercises structured CLI control separately. The resident host starts native terminal screens and forwards key presses. |
| Agent transcripts and gate relay | A transcript sender and structured approval relay components exist. The sender is used by tests and the host does not return TUI gate decisions to an agent's structured control channel. |
| Terminal recordings | A format, decoder and replay panel exist. No runtime path stores and reloads a recording into the panel. |
| Scrollback and column handling | The terminal library has history support, and `gwk-text` has its own tests. The workspace does not wire either into a scrollback surface. |
| Context Runtime | Separate compiler and verifier crates work with resolved context manifests. Neither runs as part of the installed agent workflow. |
| Workspace and packaging | Workspaces, tabs, splits and hosted panes are wired. A complete multiplexer and bundled setup never shipped. |
