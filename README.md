# Git branch switcher

A minimal multi-root Git branch switcher for DeepSeek Harness. It adds one row just above the
composer that shows each Git repository as a repository name followed by a
branch chip, and switches a local branch when the chip is clicked.

## What it shows

For the current session, the switcher reads the workspace directory list shown by the Host:

1. the main working directory (the session's primary root), which is always included,
2. the attached directories whose access is read-write or follow-the-session.

Attached directories marked read-only in the workspace directory dialog are hidden, because the
switcher only offers repositories the user can modify. Directories that are not Git repositories are
also hidden. Each remaining repository is shown once, in that order, as a repository name followed
by the current branch. A detached HEAD shows `detached <short-hash>`; a repository without commits
shows `no commits`. Long repository and branch names truncate with an ellipsis; hovering either one
shows the full value.

## Better Sidebar tab

When `dsh-better-sidebar` is installed, the plugin also adds a **Branches** tab (分支) to the
sidebar workbench. It lists the same repositories with an inline branch menu, so the switcher is
visible without opening a chat composer. Open it from the sidebar's **+** menu; on the first load it
opens once automatically. The tab is contributed by this plugin through
`dsh-better-sidebar`'s public `registerTab` API; no file of that package is modified. The tab is
optional: without the sidebar plugin the composer row still works.

## Switching a branch

Click a branch chip to open the local-branch menu. The current branch is marked, and the current branch (or the first item when
nothing is current) receives focus so the menu works with the keyboard
(`Up`/`Down`/`Home`/`End`, `Enter`, `Escape`, `Tab`).
Choosing a branch runs `git switch <branch>` on the Host, falling back to `git checkout <branch>` on
older Git releases, then refreshes every chip. A failed switch stays in the menu with the Git error
text; a successful one closes the menu and updates the chip immediately.

The row refreshes after a switch and when the page window regains focus, so a branch changed in a
terminal is picked up without a reload.

## Scope

By default the row shows the current session's workspace directory (main directory plus writable
attached directories). To include every registered workspace and its writable attached directories
as well, set the plugin row config in `cordis.patch.yml`:

```yaml
- id: git-branch-switcher
  config:
    scope: all
```

## Behavior and limits

- Only local branches are listed; remote-tracking branches and tags are not offered.
- The switch runs only inside a directory the Host resolved from its own session or workspace
  registries; a directory the browser invents is refused.
- Uncommitted changes, conflicts, or a locked index can refuse the switch. The Git error is shown in
  the menu and nothing is changed on disk.
- Branch reads and switches are user actions: the plugin registers no agent tool, and reads and
  writes are not routed through the agent's file sandbox policy.
- Attached directories marked read-only, non-Git directories, and repositories that Git cannot
  inspect are hidden rather than reported.
- The row renders nothing when the session has no Git repository, when the session is not live, or
  while the first read is in flight. A failed read shows a clickable **Git unavailable** chip; a
  failed background refresh adds a retry marker after the chips.
- The plugin stores no branch state. Disabling the plugin removes the row and changes no repository.

See [CHANGELOG.md](CHANGELOG.md) for the change history.

## Requirements

The Host half needs the `connection` service (the web application ships it), the `sessions` service,
and optionally the multi-root workspace registry (`multiRootRegistry`) for attached directories and
the `workspaceRegistry` for the opt-in `scope: all`. Without them it still shows the session's own
working directory.
The Git executable is resolved from `PATH`, with a fallback lookup through `ctx.subprocess`.
