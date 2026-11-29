import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateTeamModal } from '@/components/team/CreateTeamModal';
import { DeleteTeamModal } from '@/components/team/DeleteTeamModal';
import { send } from '@/services/data';

jest.mock('@/services/data', () => ({ send: jest.fn() }));
const mockSend = send as jest.MockedFunction<typeof send>;

describe('team management modals', () => {
  beforeEach(() => mockSend.mockReset());

  it('validates a team name and creates through the backend API', async () => {
    const user = userEvent.setup();
    const onCreated = jest.fn();
    const onClose = jest.fn();
    mockSend.mockResolvedValue({ id: 9, name: 'Platform', owner_id: 1, my_role: 'owner', created_at: '2026-01-01T00:00:00Z' });
    render(<CreateTeamModal onClose={onClose} onCreated={onCreated} />);
    const dialog = screen.getByRole('dialog', { name: 'Create team' });
    await user.click(within(dialog).getByRole('button', { name: 'Create team' }));
    expect(within(dialog).getByText('Enter a team name.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Team name'), ' Platform ');
    await user.click(within(dialog).getByRole('button', { name: 'Create team' }));
    expect(mockSend).toHaveBeenCalledWith('post', '/teams', { name: 'Platform' });
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: 9, my_role: 'owner' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the confirmation dialog open when team deletion fails', async () => {
    const user = userEvent.setup();
    const onDeleted = jest.fn().mockRejectedValue(new Error('Network unavailable'));
    render(<DeleteTeamModal teamName="Platform" onClose={jest.fn()} onDeleted={onDeleted} />);
    const dialog = screen.getByRole('dialog', { name: 'Remove team' });
    expect(within(dialog).getByText('Platform')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remove team' }));
    expect(onDeleted).toHaveBeenCalled();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Unable to remove team. Please try again.');
  });

  it('requires confirmation before completing a team deletion', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onDeleted = jest.fn().mockResolvedValue(undefined);
    render(<DeleteTeamModal teamName="Platform" onClose={onClose} onDeleted={onDeleted} />);
    expect(onDeleted).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Remove team' }));
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
