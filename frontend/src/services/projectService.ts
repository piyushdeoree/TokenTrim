import { load } from './data';
import type { Project } from '@/types/project';

function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const project = value as Record<string, unknown>;
  return Number.isInteger(project.id)
    && typeof project.name === 'string'
    && (project.description === null || typeof project.description === 'string')
    && Number.isInteger(project.owner_id)
    && (project.team_id === null || Number.isInteger(project.team_id))
    && typeof project.created_at === 'string'
    && typeof project.updated_at === 'string';
}

export function parseProjectsResponse(payload: unknown): Project[] {
  if (!Array.isArray(payload) || !payload.every(isProject)) {
    throw new Error('Invalid response from GET /projects: expected an array of project records.');
  }
  return payload;
}

export async function listProjects(): Promise<Project[]> {
  return parseProjectsResponse(await load<unknown>('/projects'));
}
