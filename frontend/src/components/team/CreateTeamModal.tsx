import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { send } from '@/services/data';
import { toMessage } from '@/services/apiClient';
import type { TeamSummary } from '@/types/team';

export function CreateTeamModal({ onClose, onCreated }: { onClose: () => void; onCreated: (team: TeamSummary) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Enter a team name.'); return; }
    setSaving(true); setError('');
    try {
      const team = await send<TeamSummary>('post', '/teams', { name: trimmed });
      onCreated(team);
      onClose();
    } catch (requestError) {
      setError(toMessage(requestError, 'Unable to create team. Please try again.'));
    } finally { setSaving(false); }
  };
  return <Modal title="Create team" onClose={onClose}>
    <Field label="Team name" value={name} onChange={(event) => setName(event.target.value)} error={error} />
    <div className="mt-4 flex gap-2"><Button loading={saving} onClick={create}>Create team</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>
  </Modal>;
}
