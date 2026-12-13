import {supabase} from '../lib/supabase'
export type Stats = {classes_completed: number; learning_seconds: number; notes_saved: number; notes_read: number; questions_answered: number; streak_days: number}
export async function getStats(): Promise<Stats> {
  const {data, error} = await supabase.rpc('learning_stats', {p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}); if (error) throw error
  return data as Stats
}
