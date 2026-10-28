import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProjectListView } from './ProjectListView.jsx';

describe('ProjectListView component', () => {
  const sampleProjects = [
    {
      id: 'proj-1',
      name: 'Mobile App Redesign',
      description: 'Revamping mobile navigation and performance',
      status: 'in_progress',
      teamId: { id: 'team-1', key: 'MOB', name: 'Mobile Team' },
      ownerId: { id: 'user-1', name: 'Sarah Connor' },
      stats: {
        totalIssues: 10,
        completedIssues: 4,
        progressPercentage: 40,
      },
    },
    {
      id: 'proj-2',
      name: 'API V2 Migration',
      description: 'Migrating legacy endpoints to v2',
      status: 'planned',
      teamId: { id: 'team-2', key: 'BE', name: 'Backend Team' },
      stats: {
        totalIssues: 0,
        completedIssues: 0,
        progressPercentage: 0,
      },
    },
  ];

  it('renders project cards with name, description, and progress percentage', () => {
    render(
      <ProjectListView
        projects={sampleProjects}
        teams={[{ id: 'team-1', key: 'MOB', name: 'Mobile Team' }]}
        onOpenProject={vi.fn()}
        onNewProject={vi.fn()}
      />
    );

    expect(screen.getByText('Mobile App Redesign')).toBeInTheDocument();
    expect(screen.getByText('Revamping mobile navigation and performance')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('4 of 10 issues')).toBeInTheDocument();
    expect(screen.getByText('MOB')).toBeInTheDocument();

    expect(screen.getByText('API V2 Migration')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('triggers onOpenProject with project id when clicking card', () => {
    const handleOpen = vi.fn();
    render(
      <ProjectListView
        projects={sampleProjects}
        onOpenProject={handleOpen}
        onNewProject={vi.fn()}
      />
    );

    const projectCard = screen.getByText('Mobile App Redesign');
    fireEvent.click(projectCard);

    expect(handleOpen).toHaveBeenCalledWith('proj-1');
  });

  it('triggers onNewProject when clicking New Project button', () => {
    const handleNew = vi.fn();
    render(
      <ProjectListView
        projects={sampleProjects}
        onOpenProject={vi.fn()}
        onNewProject={handleNew}
      />
    );

    const newBtn = screen.getByRole('button', { name: /New Project/i });
    fireEvent.click(newBtn);

    expect(handleNew).toHaveBeenCalled();
  });

  it('renders empty state when projects array is empty', () => {
    render(
      <ProjectListView
        projects={[]}
        onOpenProject={vi.fn()}
        onNewProject={vi.fn()}
      />
    );

    expect(screen.getByText('No projects found')).toBeInTheDocument();
  });
});
