# TCP-1382: show the project in the detail view, and link the team and project

**Spec:** Linear ticket TCP-1382 (https://linear.app/synovatech/issue/TCP-1382). Summary of its requirements:

- Add `* **Project:** [<name>](<project url>)` directly after the Team bullet.
- No project → `* **Project:** (None)`. A failed project lookup also → `(None)`, without failing the view.
- Link the team: `* **Team:** [<name>](<team url>)`. The SDK's `Team` has no `url`, so build it as
  `<workspace>/team/<KEY>/active`, where `<workspace>` is `issue.url` up to (not including) `/issue/`.

## Global Constraints

- Only `src/commands/detail.ts` and `tests/commands/detail.test.ts` change (plus CLAUDE.md, see Task 1 step 5).
- No new API calls beyond reading `issue.project` (a lazy Promise property, like `issue.team`).
- Tests mock the SDK; no network. `make check` must pass.
- American English in code and comments.

## Task 1: Project line and linked team/project in the detail header

**Files:** `src/commands/detail.ts`, `tests/commands/detail.test.ts`, `CLAUDE.md`

### Step 1: Update the mock

In `makeMockIssue()` in `tests/commands/detail.test.ts`, replace the `team` line with:

```ts
    team: Promise.resolve({ name: 'Kindred', key: 'KIN' }),
    project: Promise.resolve({ name: 'Auth Revamp', url: 'https://linear.app/kindred/project/auth-revamp-abc123' }),
```

### Step 2: Write failing tests

Add inside the `describe('getIssueDetail', …)` block:

```ts
  it('links the team to its Linear page', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Team:** [Kindred](https://linear.app/kindred/team/KIN/active)');
  });

  it('shows the linked project directly after the team', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const lines = (await getIssueDetail('KIN-1')).split('\n');
    const teamIdx = lines.findIndex((l) => l.startsWith('* **Team:**'));
    expect(lines[teamIdx + 1]).toBe(
      '* **Project:** [Auth Revamp](https://linear.app/kindred/project/auth-revamp-abc123)',
    );
  });

  it('shows (None) when the issue has no project', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue({ project: Promise.resolve(undefined) })] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Project:** (None)');
  });

  it('shows (None) when the project lookup fails, and still renders the rest', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({
        nodes: [makeMockIssue({ project: Promise.reject(new Error('boom')) })],
      }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Project:** (None)');
    expect(md).toContain('* **Status:** In Progress');
  });
```

Run `npm test -- tests/commands/detail.test.ts`; the four new tests fail.

### Step 3: Implement

In `src/commands/detail.ts`:

1. Add `project` to the `Promise.all` destructuring, reading `issue.project?.catch(() => undefined)` (place it right after `issue.team`).
2. Before building `lines`, compute the team URL from the issue URL:

```ts
  // Team has no `url` in the SDK; derive it from the issue URL's workspace prefix.
  const workspaceUrl = issue.url.slice(0, issue.url.indexOf('/issue/'));
  const teamText = team ? `[${team.name}](${workspaceUrl}/team/${team.key}/active)` : 'Unknown';
  const projectText = project ? `[${project.name}](${project.url})` : '(None)';
```

3. Replace the Team line and add the Project line after it:

```ts
    `* **Team:** ${teamText}`,
    `* **Project:** ${projectText}`,
```

### Step 4: Verify

Run `make check`; everything passes, including the pre-existing tests.

### Step 5: Docs

In `CLAUDE.md`, the Testing conventions sentence about `makeMockIssue()` lists what the mock needs; add that it also needs `project` and a `team` with `key`. Keep the edit to that sentence.

### Step 6: Commit

One commit: `feat: show the linked project and link the team in the detail view [TCP-1382]`.
