import {supabase} from '../lib/supabase'
export type Summary = {today_minutes: number; streak: number; last7: number[]}
export async function studySummary(): Promise<Summary> { const {data, error} = await supabase.rpc('study_summary'); if (error) throw error; const r = (data as Summary[])[0]; return r ?? {today_minutes: 0, streak: 0, last7: [0, 0, 0, 0, 0, 0, 0]} }
export async function logStudy(minutes: number): Promise<number> { const {data, error} = await supabase.rpc('log_study', {p_minutes: minutes}); if (error) throw error; return data as number }
