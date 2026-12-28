import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/linear', () => ({ getClient: vi.fn() }));

import { getClient } from '../../src/linear';
import { getIssueDetail } from '../../src/commands/detail';

function makeMockIssue(overrides: Record<string, unknown> = {}) {
  return {
    identifier: 'KIN-1',
    title: 'Fix auth bug',
    url: 'https://linear.app/kindred/issue/KIN-1',
    description: 'JWT token expires too quickly in the middleware.',
    updatedAt: new Date('2026-05-20'),
    createdAt: new Date('2026-05-10'),
    state: Promise.resolve({ name: 'In Progress' }),
    assignee: Promise.resolve({ displayName: 'Adam Horner' }),
    team: Promise.resolve({ name: 'Kindred', key: 'KIN' }),
    project: Promise.resolve({ name: 'Auth Revamp', url: 'https://linear.app/kindred/project/auth-revamp-abc123' }),
    attachments: vi.fn().mockResolvedValue({ nodes: [] }),
    children: vi.fn().mockResolvedValue({ nodes: [] }),
    labels: vi.fn().mockResolvedValue({ nodes: [] }),
    creator: Promise.resolve({ displayName: 'Adam Horner' }),
    creatorId: 'u-adam',
    history: vi.fn().mockResolvedValue({ nodes: [], pageInfo: { hasNextPage: false } }),
    comments: vi.fn().mockResolvedValue({ nodes: [], pageInfo: { hasNextPage: false } }),
    ...overrides,
  };
}

beforeEach(() => { vi.clearAllMocks(); });

describe('getIssueDetail', () => {
  it('includes identifier and title in heading', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('# KIN-1');
    expect(md).toContain('Fix auth bug');
  });

  it('includes status, assignee, and team', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('In Progress');
    expect(md).toContain('Adam Horner');
    expect(md).toContain('Kindred');
  });

  it.each([
    ['shows the delegate after the assignee', { delegate: Promise.resolve({ name: 'Autofix', displayName: 'autofix' }) }, 'Adam Horner — Autofix'],
    [
      'shows the delegate on an unassigned issue',
      { assignee: undefined, delegate: Promise.resolve({ name: 'Autofix', displayName: 'autofix' }) },
      'Unassigned — Autofix',
    ],
    ['shows only the assignee when there is no delegate', {}, 'Adam Horner'],
  ])('%s', async (_name, overrides, expected) => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue(overrides)] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md.split('\n')).toContain(`* **Assignee:** ${expected}`);
  });

  it('still renders when the delegate lookup fails', async () => {
    const issue = makeMockIssue({ delegate: Promise.reject(new Error('nope')) });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md.split('\n')).toContain('* **Assignee:** Adam Horner');
  });

  it('includes description body', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('JWT token expires');
  });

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
    // Lazy getter: the rejection is only created when the code reads `project`, so it is handled at once.
    const issue = makeMockIssue();
    Object.defineProperty(issue, 'project', { get: () => Promise.reject(new Error('boom')) });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Project:** (None)');
    expect(md).toContain('* **Status:** In Progress');
  });

  it('shows placeholder when description is absent', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue({ description: null })] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('No description');
  });

  it('lists sub-issues when present', async () => {
    const issue = makeMockIssue({
      children: vi.fn().mockResolvedValue({
        nodes: [
          { identifier: 'KIN-2', title: 'Sub task one', url: 'https://linear.app/kindred/issue/KIN-2' },
          { identifier: 'KIN-3', title: 'Sub task two', url: 'https://linear.app/kindred/issue/KIN-3' },
        ],
      }),
    });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('Sub-issues');
    expect(md).toContain('[KIN-2]');
    expect(md).toContain('Sub task one');
    expect(md).toContain('[KIN-3]');
    expect(md).toContain('Sub task two');
  });

  it('omits sub-issues section when empty', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).not.toContain('Sub-issues');
  });

  it('lists attachments when present', async () => {
    const issue = makeMockIssue({
      attachments: vi.fn().mockResolvedValue({
        nodes: [{ title: 'Design doc', url: 'https://example.com/doc' }],
      }),
    });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('Attachments');
    expect(md).toContain('[Design doc](https://example.com/doc)');
  });

  it('omits attachments section when empty', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).not.toContain('Attachments');
  });

  it('lists labels as a nested bullet list, alphabetically, with group prefix', async () => {
    const issue = makeMockIssue({
      labels: vi.fn().mockResolvedValue({
        nodes: [
          { name: 'Frontend', parent: undefined },
          { name: 'Bug', parent: Promise.resolve({ name: 'Type' }) },
          { name: 'Backend', parent: undefined },
        ],
      }),
    });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Labels:**\n    * Backend\n    * Frontend\n    * Type: Bug\n');
  });

  it('falls back to the bare label name when the group lookup fails', async () => {
    const issue = makeMockIssue({
      labels: vi.fn().mockResolvedValue({
        nodes: [
          { name: 'Bug', parent: Promise.reject(new Error('rate limited')) },
          { name: 'Frontend', parent: undefined },
        ],
      }),
    });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Labels:**\n    * Bug\n    * Frontend\n');
  });

  it('places labels directly after assignee', async () => {
    const issue = makeMockIssue({
      labels: vi.fn().mockResolvedValue({ nodes: [{ name: 'Bug', parent: undefined }] }),
      children: vi.fn().mockResolvedValue({
        nodes: [{ identifier: 'KIN-2', title: 'Sub task', url: 'https://linear.app/kindred/issue/KIN-2' }],
      }),
    });
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [issue] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('* **Assignee:** Adam Horner\n* **Labels:**\n    * Bug\n* **Sub-issues:**');
  });

  it('omits labels line when empty', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).not.toContain('Labels');
  });

  it('appends the Activity section after the description', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({ nodes: [makeMockIssue()] }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md.indexOf('## Activity')).toBeGreaterThan(md.indexOf('JWT token expires'));
  });

  it('shows Activity unavailable when history fails, keeping the rest of the view', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({
        nodes: [makeMockIssue({ history: vi.fn().mockRejectedValue(new Error('boom')) })],
      }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('JWT token expires');
    expect(md.endsWith('## Activity\n_Activity unavailable_')).toBe(true);
  });

  it('shows Activity unavailable when comments fail', async () => {
    vi.mocked(getClient).mockResolvedValue({
      issues: vi.fn().mockResolvedValue({
        nodes: [makeMockIssue({ comments: vi.fn().mockRejectedValue(new Error('boom')) })],
      }),
    } as any);
    const md = await getIssueDetail('KIN-1');
    expect(md).toContain('JWT token expires');
    expect(md.endsWith('## Activity\n_Activity unavailable_')).toBe(true);
  });
});
