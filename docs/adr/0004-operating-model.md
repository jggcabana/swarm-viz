# ADR 0004: Opus thinkers, Sonnet workers, in the Claude Code harness

Date: 2026-12-05. Status: accepted (owner instruction). Reversible.

## Decision

- **Commander (Claude Opus 5.5):** designs, owns the model and runtime contracts, writes briefs in the plan 12 format, reviews, merges, pushes and keeps `NOW.md`.
- **Workers (Claude Sonnet 5.5):** the `implementer` subagent (`.claude/agents/implementer.md`, `model: sonnet`). One brief per worker, each in its own git worktree, at most three concurrently, with disjoint `write_paths`.
- **Review:** `reviewer` (Sonnet; never the authoring instance) for low and medium effort; `reviewer-deep` (Opus) for the runtime and the relay adapter.
- **Scope gate:** `scripts/check-scope.ps1` runs before every merge. The PreToolUse scope hook reads the brief from `NOW.md`'s `assignment:` line, so it guards only single-assignment runs. With concurrent worktrees `NOW.md` says `assignment: none` and the script is the gate (plan 12 §3.1 allows this).
- This replaces the Codex/sol worker model for this repository only. SwarmRelay and SwarmDeck keep theirs.

## Rejected

- Codex sol workers: the owner chose a Claude-native model for this project.
- The commander implementing directly: it defeats the thinker/worker split and burns Opus on legwork.
