import { getClient } from '../linear';
import { renderActivity } from '../activity';

export async function getIssueDetail(identifier: string): Promise<string> {
  const client = await getClient();
  const lastDash = identifier.lastIndexOf('-');
  const teamKey = identifier.slice(0, lastDash);
  const number = parseInt(identifier.slice(lastDash + 1), 10);
  const results = await client.issues({
    filter: { number: { eq: number }, team: { key: { eq: teamKey } } },
  });
  const issue = results.nodes[0];
  if (!issue) throw new Error(`Issue ${identifier} not found`);

  // Kick off the Activity fetches now so they overlap the other lookups; it never rejects.
  const activity = renderActivity(issue);

  const [state, assignee, delegate, team, project, attachmentsConn, childrenConn, labelsConn] = await Promise.all([
    issue.state,
    issue.assignee,
    issue.delegate?.catch(() => undefined),
    issue.team,
    issue.project?.catch(() => undefined),
    issue.attachments(),
    issue.children(),
    issue.labels(),
  ]);

  const attachments = attachmentsConn?.nodes ?? [];
  const children = childrenConn?.nodes ?? [];
  // Grouped labels render as "Group: Name"; `parent` is a lazy fetch, so resolve them in parallel.
  // A failed group lookup falls back to the bare name rather than losing the whole detail view.
  const labelNames = (
    await Promise.all(
      (labelsConn?.nodes ?? []).map(async (label) => {
        const parent = await label.parent?.catch(() => undefined);
        return parent ? `${parent.name}: ${label.name}` : label.name;
      }),
    )
  ).sort((a, b) => a.localeCompare(b));

  // Team has no `url` in the SDK; derive it from the issue URL's workspace prefix.
  const workspaceUrl = issue.url.slice(0, issue.url.indexOf('/issue/'));
  const teamText = team ? `[${team.name}](${workspaceUrl}/team/${team.key}/active)` : 'Unknown';
  const projectText = project ? `[${project.name}](${project.url})` : '(None)';

  // The delegate is an agent, whose `displayName` is a lowercase handle ("autofix"), so use `name`.
  const assigneeText =
    (assignee?.displayName ?? 'Unassigned') + (delegate ? ` — ${delegate.name}` : '');

  const lines: string[] = [
    `# ${issue.identifier}`,
    `# ${issue.title}`,
    '',
    `* **Team:** ${teamText}`,
    `* **Project:** ${projectText}`,
    `* **Updated:** ${issue.updatedAt.toLocaleDateString('en-GB')}`,
    `* **Status:** ${state?.name ?? 'Unknown'}`,
    `* **Assignee:** ${assigneeText}`,
  ];

  if (labelNames.length > 0) {
    lines.push('* **Labels:**');
    for (const name of labelNames) {
      lines.push(`    * ${name}`);
    }
  }

  if (children.length > 0) {
    lines.push('* **Sub-issues:**');
    for (const child of children) {
      lines.push(`    * [${child.identifier}](${child.url}): ${child.title}`);
    }
  }

  if (attachments.length > 0) {
    lines.push('* **Attachments:**');
    for (const att of attachments) {
      lines.push(`    * [${att.title}](${att.url})`);
    }
  }

  lines.push('', issue.description?.trim() || '_No description_');
  lines.push('', ...(await activity));

  return lines.join('\n');
}
