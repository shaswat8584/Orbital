import { issueTeamId } from './IssueContext.jsx';

const DEFAULT_COLUMNS = [
  { name: 'Backlog', category: 'backlog', color: '#6E7681' },
  { name: 'Todo', category: 'unstarted', color: '#E3B341' },
  { name: 'In Progress', category: 'started', color: '#F0883E' },
  { name: 'Done', category: 'completed', color: '#3FB950' },
  { name: 'Canceled', category: 'canceled', color: '#8B949E' },
];

const statuses = (team) => team?.statuses?.length ? team.statuses : DEFAULT_COLUMNS;

export function issueWorkflow(teams, selected, filtered, issues) {
  const workflows = filtered ? [selected] : [selected, ...teams.filter((team) => team.id !== selected?.id)];
  const groups = new Map();
  for (const team of workflows) {
    for (const status of statuses(team)) {
      const key = status.name.toLowerCase();
      if (!groups.has(key)) groups.set(key, { ...status, teamId: team?.id, issues: [] });
    }
  }

  const teamFor = (issue) => teams.find((team) => team.id === issueTeamId(issue)) || selected;
  const statusesFor = (issue) => statuses(teamFor(issue));
  for (const issue of issues) {
    const workflow = statusesFor(issue);
    const status = workflow.find((s) => s.name.toLowerCase() === issue.status?.toLowerCase())
      || workflow.find((s) => s.category === issue.statusCategory)
      || workflow.find((s) => s.category === 'unstarted') || workflow[0];
    groups.get(status.name.toLowerCase())?.issues.push(issue);
  }
  return { groups: [...groups.values()], statusesFor };
}
