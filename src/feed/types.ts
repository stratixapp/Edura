export type MediaItem = {kind: 'image' | 'pdf' | 'audio' | 'video'; path: string; name: string; size: number}
export type PostItem = {kind: MediaItem['kind']; file: File; ext: string; mime: string}
export type Author = {id: string; username: string; name: string; avatar_url: string | null}
export type Post = {
  id: string; author_id: string; type: 'text' | 'image' | 'question'; content: string; media_path: string | null; media: MediaItem[]; options: string[] | null
  visibility: 'everyone' | 'followers' | 'group'; group_id: string | null; status: 'active' | 'hidden' | 'removed'; helpful_count: number; comment_count: number; save_count: number; created_at: string; edited_at: string | null
  proof?: {minutes: number; subject: string} | null
  sos?: {subject: string; until: string; helper?: string} | null; teach?: {topic: string} | null
  author: Author; group?: {id: string; name: string}; helped: boolean; saved: boolean; answer?: {choice: number; correct: number}
}
export type Comment = {id: string; post_id: string; author_id: string; parent_id: string | null; body: string; created_at: string; author: Author}
export type Page = {posts: Post[]; next: string | null}
export type Source = {tab: 'for-you'} | {tab: 'following'} | {tab: 'user'; userId: string} | {tab: 'saved'} | {tab: 'group'; groupId: string} | {tab: 'groups'}
