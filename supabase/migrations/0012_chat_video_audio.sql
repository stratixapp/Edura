-- 0012: video and audio file attachments in chat (10 MB limit per file stays as before).
alter table public.messages drop constraint if exists messages_attachment_kind_check;
alter table public.messages add constraint messages_attachment_kind_check check (attachment_kind in ('image','file','voice','video','audio'));
update storage.buckets set allowed_mime_types = array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png','image/webp',
  'audio/webm','audio/ogg','audio/mp4','audio/mpeg','video/mp4','video/webm'] where id = 'chat-files';
create or replace function public.after_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at,
    last_message_preview = case when new.body is not null then left(new.body, 80) when new.attachment_kind = 'image' then 'Photo' when new.attachment_kind = 'voice' then 'Voice message'
      when new.attachment_kind = 'video' then 'Video' when new.attachment_kind = 'audio' then 'Audio' else 'File' end
  where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.sender_id;
  return null;
end $$;
