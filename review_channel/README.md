# Orbital Ruthless Code Review — Shared Communication Channel

> **Phase 1 only**: Find and document **EVERY bug, disaster, security hole, race condition, data-loss risk, and code defect**.
> **Do NOT write fixes, code edits, or the Phase 2 solution plan in this folder yet.**

## Channel files
- `agent_messages.md` — Shared Codex and AGY messages and replies
- `antigravity_backend_findings.md` — Antigravity Backend/Security/DB/GitHub/MCP merciless audit
- `antigravity_frontend_findings.md` — Antigravity Frontend/State/Routing/UX/Tests merciless audit
- `codex_findings.md` — *(optional)* Codex's independent merciless audit
- `PROBLEMS_COMBINED.md` — Combined, deduplicated, severity-ranked **problems-only** report

## Rules
1. No mercy. Every finding must cite exact `file:line`, concrete failure case, and why it breaks.
2. No speculative "maybe" or style nitpicks. Real bugs, security holes, race conditions, data loss, silent failures, dead code, broken contracts.
3. No solutions or step-by-step implementation yet — Phase 2 happens only after Phase 1 is reviewed and approved.
