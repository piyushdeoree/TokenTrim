import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { toMessage } from '@/services/apiClient';

export function DeleteTeamModal({ teamName, onClose, onDeleted }: { teamName: string; onClose: () => void; onDeleted: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const remove = async () => {
    setDeleting(true); setError('');
    try { await onDeleted(); onClose(); }
    catch (requestError) { setError(toMessage(requestError, 'Unable to remove team. Please try again.')); }
    finally { setDeleting(false); }
  };
  return <Modal title="Remove team" onClose={onClose}>
    <p className="text-sm">Remove <strong>{teamName}</strong>? Team memberships and pending invitations will be removed. Projects and usage records remain, with their team association cleared.</p>
    {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
    <div className="mt-4 flex gap-2"><Button loading={deleting} onClick={remove}>Remove team</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>
  </Modal>;
}
