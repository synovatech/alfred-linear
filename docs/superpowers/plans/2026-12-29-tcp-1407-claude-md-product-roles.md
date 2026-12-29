---
linear: TCP-1407
---

# TCP-1407: product roles in CLAUDE.md Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name the Product Owner, Product Builder and Product Architect under `## Linear` in the root `CLAUDE.md`.

**Architecture:** A three-line docs edit. No code changes.

**Tech Stack:** Markdown.

**Spec:** `docs/superpowers/specs/2026-12-29-tcp-1407-claude-md-product-roles-design.md`

## Global Constraints

- The lines are copied exactly from the spec, in order: Owner, Builder, Architect, each `Adam Horner (adamhorner)`.
- They go directly after the last `- Project:` line under `## Linear`, not under `## Linear SDK notes`.
- Nothing else in `CLAUDE.md` changes, including the `- Project:` line.

## Review Focus

- The `- Project:` line, byte for byte unchanged (the bots parse it): checked by Task 1 Step 3's diff check.
- The lines land under `## Linear SDK notes` by mistake: checked by Task 1 Step 3's section check.

---

### Task 1: Add the role lines

**Files:**
- Modify: `CLAUDE.md` (the `## Linear` section, after `- Project: Alfred Linear — https://linear.app/synovatech/project/alfred-linear-9e8ed2cbcc32`)

**Interfaces:** none.

- [x] **Step 1: Confirm the check fails before the edit**

Run: `grep -cE '^- Product (Owner|Builder|Architect): ' CLAUDE.md`
Expected: `0` (exit 1)

- [x] **Step 2: Insert the three lines directly after the `- Project:` line**

```
- Product Owner: Adam Horner (adamhorner)
- Product Builder: Adam Horner (adamhorner)
- Product Architect: Adam Horner (adamhorner)
```

- [x] **Step 3: Verify**

Run: `grep -cE '^- Product (Owner|Builder|Architect): ' CLAUDE.md` → `3`.
Run: `sed -n '/^## Linear$/,/^## /p' CLAUDE.md` → the Project line followed by the three role lines, then a blank line and `## Repository layout`.
Run: `git diff --numstat origin/main -- CLAUDE.md` → `3	0	CLAUDE.md` (three added lines, none removed).
Run: `make check` → passes.

- [x] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: name the product roles under ## Linear in CLAUDE.md [TCP-1407]"
```
