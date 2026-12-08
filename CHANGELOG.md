# Changelog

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
