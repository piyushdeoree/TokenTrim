export type Role = 'owner' | 'admin' | 'member';
export interface TeamSummary { id: number; name: string; owner_id: number; my_role: Role; created_at: string }
export interface Member { id?: number; user_id: number; full_name: string; email: string; role: Role; joined_at: string }
