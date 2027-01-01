---
{"term": "Chief", "aliases": ["chief of staff", "coordinator agent", "routing coordinator"], "module": "graph-workflow-engineering"}
---

A persistent, thin entry-point agent that routes incoming asks across projects and isolated worker threads, tracks ownership, and summarizes asynchronous reports. A Chief intentionally avoids executing domain work itself so its routing context stays clean, fast, and least-privileged, and it escalates blocked worker questions directly to the human rather than answering them.
