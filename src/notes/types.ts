import type {Author} from '../feed/types'
export type Note = {
  id: string; author_id: string; title: string; description: string; category: string; subject: string | null; tags: string[]
  file_path: string; file_name: string; file_type: 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'image'; file_size: number
  visibility: 'everyone' | 'group'; group_id: string | null; download_count: number; save_count: number; rating_sum: number; rating_count: number; created_at: string
  author: Author; saved: boolean; my_rating: number | null
}
export type NotePage = {notes: Note[]; next: string | null}
export type NoteFilter = {category?: string; q?: string; groupId?: string; mine?: boolean; saved?: boolean}
