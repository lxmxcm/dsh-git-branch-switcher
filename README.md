# Git branch switcher

A minimal multi-root Git branch switcher for DeepSeek Harness. It registers a **Git branches**
(Git 分支管理) tab in the native right sidebar and contributes a matching card to the host start
page, lists each Git repository in the current session's writable workspace roots with its current
branch, and switches a local branch when one is chosen. The composer row is no longer mounted.

## What it shows

For the current session, the tab reads the workspace directory list shown by the Host:

1. the main working directory (the session's primary root), which is always included,
2. the attached directories whose access is read-write or follow-the-session.

Attached directories marked read-only in the workspace directory dialog are hidden, because the
switcher only offers repositories the user can modify. Directories that are not Git repositories are
also hidden. Each remaining repository is shown once, in that order, as a repository name followed
by the current branch. A detached HEAD shows `detached <short-hash>`; a repository without commits
shows `no commits`. Long repository and branch names truncate with an ellipsis; hovering either one
shows the full value.

## Right sidebar tab and start page card

The plugin registers one native right-sidebar tab through the host's
`ctx.sidebarRightTabs` service and contributes a guide card for the host start page. The card is
titled **Git 分支管理** and appears in the right sidebar's **开始** page (first, by `order`); clicking
it opens the tab. The tab renders each writable repository as a collapsible workspace group with
change statistics (`+N -M`, untracked count, or `无变更`), **本地**, the current branch, and
**提交或推送**. The change and **提交或推送** rows open the **Git changes** tab for that repository: staged,
changes, and untracked groups, a stacked diff view (each file header shows name/path, `+N -M`, and a
stage checkbox, followed by unified hunks with old/new line numbers), stage/unstage (single and
all), a commit-message box with **提交**, and **推送**. **本地** opens a server menu listing **本地** and the saved Remote servers and
switches the Session's server selection; the Git commands in this tab still run on the DSH Host. The
branch row opens a picker with a search box, branch glyphs, the current-branch check, and
**+ 新建分支** (creates and switches a local branch). The tab is available in the right sidebar's add menu as usual. Client plugins load at
startup, so reload the page after installing or updating this plugin.

The tab is the plugin's only UI: the composer row is not mounted.

## Switching a branch

In the tab, click a repository's branch button to open its local-branch list. The current branch is
marked, and the list has a filter box. Choosing a branch runs `git switch <branch>` on the Host,
falling back to `git checkout <branch>` on older Git releases, then refreshes the tab. A failed
switch stays in the list with the Git error text; a successful one closes the list and updates the
branch immediately.

The tab refreshes after a switch and when the page window regains focus, so a branch changed in a
terminal is picked up without a reload.

## Scope

By default the tab shows the current session's workspace directory (main directory plus writable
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
  the tab and nothing is changed on disk.
- Branch reads and switches are user actions: the plugin registers no agent tool, and reads and
  writes are not routed through the agent's file sandbox policy.
- Attached directories marked read-only, non-Git directories, and repositories that Git cannot
  inspect are hidden rather than reported.
- The tab renders an empty state when the session has no Git repository, while the first read is in
  flight, or when the session is not live. A failed read shows a retry button; a failed background
  refresh keeps the previous list.
- The plugin stores no branch state. Disabling the plugin removes the tab and changes no repository.

See [CHANGELOG.md](CHANGELOG.md) for the change history.

## Requirements

The right-sidebar tab needs the host's `sidebarRightTabs` and `sidebarRight` services (part of the
web application's right sidebar). The Host half needs the `connection` service (the web application ships it), the
`sessions` service, and optionally the multi-root workspace registry (`multiRootRegistry`) for
attached directories and the `workspaceRegistry` for the opt-in `scope: all`. Without them it still shows the session's own
working directory. The Git executable is resolved from `PATH`, with a fallback lookup through
`ctx.subprocess`.
