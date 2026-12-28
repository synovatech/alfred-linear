---
linear: TCP-1388
---

# TCP-1388: end `ci.yml` with a `CI` job that passes only when every other job passed

## Intent

Part of KIN-932: every Synova repo will require exactly two status checks, `Review Gate` and `CI`, through the org ruleset. `CI` is an aggregate job at the end of each repo's own `ci.yml`, so a repo can add, rename or split jobs without touching the ruleset. alfred-linear's `ci.yml` has one job (id `ci`, name `Typecheck, test, build`) and no aggregate, so it can't satisfy the new required check yet.

## Goals

- `.github/workflows/ci.yml` ends with a job whose check name is exactly `CI`:
  - `needs:` every other job in the file (today only the renamed main job).
  - `if: always()`, so it runs (and reports) even when a needed job failed.
  - Fails unless every needed job's result is `success`: `failure`, `cancelled` and `skipped` all fail it.
- The main job's id changes from `ci` to `checks`, so no other job or check is called `CI`. Its name, steps and timeout stay as they are.
- No `paths:` filter on the workflow (there is none today; keep it that way).
- The header comment no longer says CI isn't a required check.
- Checks: `actionlint .github/workflows/ci.yml` reports nothing; on this ticket's PR a check named `CI` reports and passes.

## Non-goals

- Changing what the main job runs.
- The org ruleset change (a manual step on KIN-932, done by a person once every repo has the job).
- `review-gate.yml` (a shared verbatim copy).

## Anti-goals

- A second job or check named `CI`, including a job whose id is `ci` other than the aggregate.
- Any `paths:`/`paths-ignore:` filter: a required check that never reports leaves PRs pending forever.
- An aggregate that passes when a needed job was skipped or cancelled.

## Constraints

- GitHub Actions only; no third-party actions for the aggregate.
- `make check` stays green (no code change, so it will).

## Approaches

1. **Inline expression over `needs.*.result` (chosen).** One `run:` step tests `!contains(needs.*.result, 'failure') && !contains(…'cancelled') && !contains(…'skipped')` and exits non-zero otherwise. No dependencies, the pattern KIN-932 standardises across repos, and it covers every future job automatically once added to `needs:`.
2. **`re-actions/alls-green` action.** Same result with nicer output, but adds a third-party action dependency to every repo and diverges from the standard pattern.
3. **Rename the existing job to `CI` instead of adding an aggregate.** Simplest today, but breaks as soon as a second job is added, which is the whole point of the convention.

## Design

```yaml
jobs:
  checks:
    name: Typecheck, test, build
    # … unchanged …

  # Required check (with Review Gate) in the org ruleset. Keep it last and add
  # every other job in this file to `needs`.
  ci:
    name: CI
    if: always()
    needs: [checks]
    runs-on: ubuntu-latest
    steps:
      - run: '[ "${{ !contains(needs.*.result, ''failure'') && !contains(needs.*.result, ''cancelled'') && !contains(needs.*.result, ''skipped'') }}" = true ]'
```

The expression is evaluated by Actions before the shell runs, so the step is `[ "true" = true ]` (exit 0) or `[ "false" = true ]` (exit 1).

**Why it fails when a job fails** (the ticket's second Done-when, shown by reasoning): `needs.<job>.result` is one of `success`, `failure`, `cancelled`, `skipped`. With `if: always()` the aggregate runs whatever the result. If `checks` ends `failure`, `contains(needs.*.result, 'failure')` is true, the expression is `false`, and the step exits 1, so `CI` fails. The same holds for `cancelled` and `skipped`. Only `success` yields `true`.

## Assumptions

- **Proof of failure by reasoning, not a temporary failing commit.** The ticket allows either. With merge commits only, a failing commit and its revert would stay in `main`'s history for no lasting value; the truth table above (and in the PR) shows it, and the step's shell test is also checked locally with both values.
- **New header comment** says `CI` (the last job) is one of the two required checks once KIN-932's ruleset change lands, and that every other job must be in its `needs:`. Autoapprove's "green after the last push" note stays.
- **`CLAUDE.md`'s line** "It isn't a required check" is updated to match, since it would otherwise contradict the workflow (one sentence; not asked for, but leaving it would make the repo's guide wrong once KIN-932 is done).
- **Job id `checks`**, the ticket's example. Nothing else references the id `ci` (no other jobs, no `needs: ci`).
- No `timeout-minutes` on the aggregate: it runs a single shell test.

## Left to the builder

Nothing beyond the YAML above and the two comment/doc sentences.

## Rulings during implementation

- The plan's first check counted every `name: CI` line, which also matched the workflow's own top-level `name: CI`; the implementer renamed the workflow to satisfy it. Ruled: the workflow stays named `CI` (KIN-932 calls the workflow `CI`), and the check counts only job names (`^    name: CI$`). Reverted in a follow-up commit; the plan's check is corrected.
