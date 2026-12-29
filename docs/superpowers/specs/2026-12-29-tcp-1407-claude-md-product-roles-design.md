---
linear: TCP-1407
---

# TCP-1407: name the product roles in CLAUDE.md

**Size:** a small change (short design).

## Intent

The Autobots will read who holds each product role from the `## Linear` section of the repo's root `CLAUDE.md`: Autofix assigns tickets to the Product Builder (KIN-844), and Autoapprove requests PR review from them (KIN-1181). Without the lines, PR reviews keep going to every collaborator.

## Goals

- Add exactly these three lines to `## Linear`, directly after the last `- Project:` line:

  ```
  - Product Owner: Adam Horner (adamhorner)
  - Product Builder: Adam Horner (adamhorner)
  - Product Architect: Adam Horner (adamhorner)
  ```

- `grep -cE '^- Product (Owner|Builder|Architect): ' CLAUDE.md` prints 3.

## Non-goals and anti-goals

- No other change to `CLAUDE.md` (in particular the `- Project:` line, which the bots read, and the `## Linear SDK notes` section), and no code change.

## Approaches

1. **Insert the three lines after the `- Project:` line (chosen).** The ticket fixes the text and the position.
2. A separate `## Product roles` section: rejected, because KIN-844 and KIN-1181 read the roles from `## Linear`.
3. Lines under `## Linear SDK notes`: rejected; the ticket's Watch out calls it out as the wrong place.

## Decisions (from the ticket)

- Adam holds all three roles in this repo (the CTO, 29 December).
- Format: the person's Linear name, then the GitHub login in brackets.

## Assumptions

- None beyond the ticket. There is no Spec line and no linked Notion page. This is a docs-only change: `make check` still passes, and no tests are needed because no behaviour changes.
- Ruling made during the build: the per-task review is also the final whole-branch review, because the branch is one 3-line `CLAUDE.md` edit plus these docs.
