---
{"term": "Worker thread", "aliases": ["sub-agent", "delegated worker"], "module": "graph-workflow-engineering"}
---

An isolated execution environment—with its own context window, toolset, and workspace such as a git worktree—that carries out one delegated task and reports back a distinct status (`done`, `blocked`, `exhausted`, or `failed`). Isolation keeps noisy tool output out of the Chief's context and enables safe parallel work.
