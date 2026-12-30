# Operator dashboard

`bun ops` builds and serves `packages/ops` at http://localhost:4700, on this
machine only (`bun ops:dev` for hot reload on :4701). It needs `gh` signed in,
the clinic tailnet, and the SSH key the deploys use.

- **Clinics:** every host in `infra/ansible/inventory.yml`, polled over HTTP every
  5 minutes while the dashboard runs. Backup, license and disk are read over SSH
  only when asked, because each SSH login posts to Discord. It does not replace
  the heartbeat: nothing is checked while it is closed.
- **Dependencies:** Renovate's issue and pull requests. "Open a
  PR" ticks that update's box in the issue.
- **Advice:** "Sort updates" has Claude read the release notes and group the updates by
  whether to ship them now, given `packages/ops/PLANS.txt`. It uses your Claude Code sign-in.
- **Agents:** "Upgrade and test" gives every ticked update to one T3 Code
  agent in its own worktree. It opens one draft PR; it never merges or ships.
- **Deploy:** shows the next version, its changelog and a video of the "What's new"
  walkthrough on each role's phone, then runs `bun ship` after you confirm. It ships
  this checkout, so it must be a clean, up-to-date `main`. It asks for the clinic
  server's sudo password unless `LUSTRE_SUDO_PASSWORD_FILE` is set, and keeps it only
  until the deploy ends. Recording needs Waydroid with the dev app (`bun waydroid:build`).

Check history is kept for 30 days in `~/.local/share/lustre-ops/ops.sqlite`.
