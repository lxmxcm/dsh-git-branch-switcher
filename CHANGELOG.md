# Changelog

## 1.8.0

- Render the Git changes tab as a stacked diff view: each file has a header with its name, path,
  `+N -M` statistics, and a stage/unstage checkbox; diffs use unified hunks with old/new line
  numbers, context lines, and green/red additions/removals.

## 1.7.0

- Turn the branch picker into a floating card like the server menu: it overlays the panel, has a
  search box, branch glyphs, the current-branch check, a refresh action, and **+ 新建分支**; the
  branch row no longer expands the list in place.

## 1.6.1

- Fix `git status --porcelain -z` parsing: the NUL separator was a literal `\0` string, so file
  paths were concatenated with `\x00` and `git diff` failed with "must be a string without null
  bytes". Paths, staging groups, and per-file diffs are correct now.
- Fix the same escaping in the relative-path guard, the Windows backslash normalization, the branch
  whitespace check, and the Git-version fallback regex.
- Label a failed diff as "读取改动失败" instead of a branch-switch failure.

## 1.6.0

- The change row now opens the Git changes tab and auto-selects the first changed file, so its diff
  appears immediately in the right sidebar.
- **本地** no longer opens the Git changes tab: it opens a server menu listing **本地** and the saved
  Remote servers, and switches the Session's server selection through the Remote servers route.
- The branch picker keeps its search, branch glyphs, and **+ 新建分支**.

## 1.5.0

- Make the change, **本地**, and **提交或推送** rows open a **Git changes** tab in the right sidebar:
  staged/changes/untracked groups, per-file diffs, stage/unstage (single and all), a commit-message
  box with **提交**, and **推送**.
- Add Host endpoints for `changes`, `diff`, `stage`, `unstage`, `commit`, `push`, and
  `createBranch`; Git mutations share the per-repository lock.
- Restyle the branch picker with a **本地分支** heading, branch glyphs, a search box, and
  **+ 新建分支** (creates and switches a local branch).

## 1.4.0

- Render each repository as a collapsible Git-panel group with change statistics (`+N -M` or
  untracked/clean), **本地**, the current branch (local-branch list), and **提交或推送** (opens the
  built-in Git tab).
- Read the working-tree change statistics on the Host with `git diff --numstat HEAD` and
  `git status --porcelain`.

## 1.3.0

- Register the switcher as a native right-sidebar tab through the host's `sidebarRightTabs` API and
  contribute a **Git 分支管理** card to the host start page, instead of depending on
  `dsh-better-sidebar`'s service.
- The start page card is ordered first so it is visible without opening the add menu.

## 1.2.0

- Move the switcher to a native right-sidebar tab titled **Git 分支管理** and remove the composer
  row. The tab is registered through `dsh-better-sidebar`'s public `registerTab` API and opens once
  automatically on the first load.
- Keep the read-write filter: only the session's main working directory and attached directories
  marked read-write or follow-the-session are listed.

## 1.1.0

- Add an optional **Branches** (分支) tab to the `dsh-better-sidebar` sidebar workbench, listing the
  same repositories with an inline branch menu. It is registered by this plugin through the public
  `registerTab` API; no file of the sidebar package is modified. The composer row remains.
- Add this changelog.

## 1.0.0

- Add the DSH Git branch switcher bundle: a concise row above the composer with one chip per
  repository and its current branch.
- Read the live session's workspace directory and its attached directories marked read-write or
  follow-the-session; hide read-only and non-Git directories.
- List only local branches and switch with `git switch`, falling back to `git checkout` on older
  Git releases; serialize switches per repository.
- Align the row with the composer card, truncate long labels with full-value tooltips, and add
  keyboard support, retry states, and a host-theme surface.
- Support `scope: all` to include every registered workspace and its writable attached
  directories.
- Ship an original icon, English and Chinese locale metadata, and this README.
