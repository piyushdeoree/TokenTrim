import { useEffect, useState } from 'react';
import { AsyncView } from '@/components/states/AsyncView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { MemberTable } from '@/components/team/MemberTable';
import { InviteMemberModal } from '@/components/team/InviteMemberModal';
import { CreateTeamModal } from '@/components/team/CreateTeamModal';
import { DeleteTeamModal } from '@/components/team/DeleteTeamModal';
import { useToast } from '@/components/ui/Toast';
import { useTeam } from '@/hooks/useTeam';
import { load, send } from '@/services/data';
import { useAsync } from '@/hooks/useAsync';
import { toMessage } from '@/services/apiClient';
import type { Role, TeamSummary } from '@/types/team';

const PERMS: [string, string][] = [
  ['Owner', 'Manage team, roles, invitations and projects'],
  ['Admin', 'Manage members and invitations'],
  ['Member', 'Analyze prompts and view projects'],
];

export default function Team() {
  const [teamId, setTeamId] = useState<number | null>(null);
  const [teamRefresh, setTeamRefresh] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [inviteRefresh, setInviteRefresh] = useState(0);
  const toast = useToast();
  const teams = useAsync(() => load<TeamSummary[]>('/teams'), [teamRefresh], 'Unable to load teams. Please try again.');
  const members = useTeam(teamId);
  const invitations = useAsync(async () => teamId
    ? load<{ id: number; email: string; role: string; expires_at: string; accepted_at: string | null; revoked_at: string | null }[]>(`/teams/${teamId}/invitations`)
    : [], [teamId, inviteRefresh]);
  const list = teams.state.status === 'success' ? teams.state.data : [];
  const selected = list.find((team) => team.id === teamId) ?? null;

  useEffect(() => {
    if (teams.state.status !== 'success') return;
    setTeamId((current) => list.some((team) => team.id === current) ? current : (list[0]?.id ?? null));
  }, [teams.state, list]);

  const refreshTeams = () => setTeamRefresh((value) => value + 1);
  const act = async (fn: () => Promise<unknown>, success: string) => {
    try { await fn(); toast(success); members.reload(); refreshTeams(); }
    catch (error) { toast(toMessage(error, 'Action not allowed or failed. Please try again.')); }
  };
  const deleteSelected = async () => {
    if (!selected) return;
    await send('delete', `/teams/${selected.id}`);
    setTeamId(null);
    refreshTeams();
    toast('Team removed.');
  };

  return <main className="mx-auto max-w-5xl space-y-4 p-4 lg:p-8">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-xl font-semibold">Team</h1>
      <div className="flex flex-wrap items-end gap-2">
        {list.length > 0 && <label className="text-sm">Team<select aria-label="Team" value={teamId ?? ''} onChange={(event) => setTeamId(Number(event.target.value))} className="ml-2 rounded border p-2 dark:bg-slate-950">{list.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>}
        <Button onClick={() => setCreateOpen(true)}>Create team</Button>
        {selected?.my_role === 'owner' && <Button variant="ghost" onClick={() => setDeleteOpen(true)}>Remove team</Button>}
        {selected && <Button onClick={() => setInviteOpen(true)}>Invite member</Button>}
      </div>
    </div>

    <AsyncView state={teams.state} reload={teams.reload} isEmpty={(data) => !data.length} empty={{ title: 'No teams yet', body: 'Create a team to invite collaborators and share projects.' }}>
      {() => selected && <>
        <Card title="Team details"><dl className="grid gap-2 text-sm sm:grid-cols-3"><div><dt className="opacity-70">Name</dt><dd className="font-semibold">{selected.name}</dd></div><div><dt className="opacity-70">Your role</dt><dd className="font-semibold capitalize">{selected.my_role}</dd></div><div><dt className="opacity-70">Owner ID</dt><dd className="font-semibold">{selected.owner_id}</dd></div></dl></Card>
        <AsyncView state={members.state} reload={members.reload} isEmpty={(data) => !data.length} empty={{ title: 'No members', body: 'Invite teammates to share projects.' }}>
          {(data) => <MemberTable members={data}
            onRemove={(id) => window.confirm('Remove this member?') && act(() => send('delete', `/teams/${selected.id}/members/${id}`), 'Member removed.')}
            onRole={(id: string, role: Role) => act(() => send('patch', `/teams/${selected.id}/members/${id}`, { role }), 'Role updated.')} />}
        </AsyncView>
      </>}
    </AsyncView>

    <Card title="Role permissions"><dl className="space-y-1 text-sm">{PERMS.map(([role, description]) => <div key={role} className="flex gap-2"><dt className="w-20 font-medium">{role}</dt><dd>{description}</dd></div>)}</dl></Card>
    <Card title="Invitation response"><div className="flex flex-wrap items-end gap-2"><label className="text-sm">Invitation token<input value={inviteToken} onChange={(event) => setInviteToken(event.target.value)} className="mt-1 block rounded border p-2 dark:bg-slate-950" /></label>
      <Button disabled={!inviteToken.trim()} onClick={() => act(async () => { await send('post', '/teams/invitations/accept', { token: inviteToken.trim() }); setInviteToken(''); }, 'Invitation accepted.')}>Accept</Button>
      <Button variant="ghost" disabled={!inviteToken.trim()} onClick={() => act(async () => { await send('post', '/teams/invitations/reject', { token: inviteToken.trim() }); setInviteToken(''); }, 'Invitation rejected.')}>Reject</Button></div></Card>
    {selected && <Card title="Invitations"><AsyncView state={invitations.state} reload={invitations.reload} isEmpty={(rows) => !rows.length} empty={{ title: 'No invitations', body: 'Invitations you create appear here.' }}>
      {(rows) => <ul className="space-y-2 text-sm">{rows.map((invitation) => { const status = invitation.accepted_at ? 'Accepted' : invitation.revoked_at ? 'Revoked' : new Date(invitation.expires_at) <= new Date() ? 'Expired' : 'Pending'; return <li key={invitation.id} className="flex items-center justify-between gap-3"><span>{invitation.email} · {invitation.role} · {status}</span>{status === 'Pending' && <Button variant="ghost" onClick={() => act(() => send('delete', `/teams/${selected.id}/invitations/${invitation.id}`), 'Invitation revoked.')}>Revoke</Button>}</li>; })}</ul>}
    </AsyncView></Card>}
    {createOpen && <CreateTeamModal onClose={() => setCreateOpen(false)} onCreated={(team) => { setTeamId(team.id); refreshTeams(); toast('Team created.'); }} />}
    {deleteOpen && selected && <DeleteTeamModal teamName={selected.name} onClose={() => setDeleteOpen(false)} onDeleted={deleteSelected} />}
    {inviteOpen && selected && <InviteMemberModal teamId={selected.id} onClose={() => setInviteOpen(false)} onDone={() => { members.reload(); setInviteRefresh((value) => value + 1); }} />}
  </main>;
}
