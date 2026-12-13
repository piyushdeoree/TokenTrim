import { parseProjectsResponse } from '@/services/projectService';

const project = { id: 2, name: 'Support', description: null, owner_id: 1, team_id: null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };

describe('project response contract', () => {
  it('accepts the backend array response', () => {
    expect(parseProjectsResponse([project])).toEqual([project]);
    expect(parseProjectsResponse([])).toEqual([]);
  });

  it.each([{ projects: [project] }, [project, { ...project, id: 'bad' }], null])(
    'rejects malformed payloads without converting them to an empty state', (payload) => {
      expect(() => parseProjectsResponse(payload)).toThrow('Invalid response from GET /projects');
    }
  );
});
