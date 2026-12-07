# Phase 17 — Dirty Worktree Preservation

The staging copy was created from the current filesystem rather than from HEAD, preserving intended dirty source and documentation outside explicit exclusions. The original baseline recorded 81 modified tracked entries and 309 untracked entries.

Excluded from staging: .git metadata, .env/.env.local, nested .local/.agents/.codex machine trees, node_modules, Gradle/native build caches, dist/build output, test-result directories, logs, key/certificate extensions, dumps and other temporary output.

The source worktree remains untouched. A complete file-by-file preservation claim is withheld for excluded ignored machine trees and secret-bearing files.

