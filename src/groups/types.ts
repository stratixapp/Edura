import type {Author} from '../feed/types'
export type Role = 'owner' | 'admin' | 'member'
export type Group = {id: string; name: string; description: string; category: string; member_count: number; created_by: string | null; created_at: string; role?: Role | null}
export type Member = {user_id: string; role: Role; joined_at: string; profile: Author}
