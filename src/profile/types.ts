export type Profile = {
  id: string; username: string; name: string; avatar_url: string | null; bio: string | null
  location: string | null; education: string | null; interests: string[]; skills: string[]
  learning_goal: string | null; exam_target: string | null; exam_date: string | null; study_language: string | null; daily_goal_min: number | null; institution: string | null; onboarded: boolean; is_instructor: boolean; is_moderator: boolean; created_at: string
}
export type Cert = {id: string; user_id: string; name: string; organization: string; issued_on: string | null; credential_id: string | null; image_path: string | null}
