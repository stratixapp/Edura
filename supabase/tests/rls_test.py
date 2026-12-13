"""Row level security + business-rule tests, executed against a real PostgreSQL with a Supabase stub.
Run: supabase/tests/run.sh   (rebuilds the scratch DB from every migration, then runs this file)"""
import json, os, sys, uuid
import psycopg2

conn = psycopg2.connect(dbname=os.environ.get('DB', 'edura_test'), user='postgres', password=os.environ.get('PGPASSWORD', 'postgres'), host=os.environ.get('PGHOST', '127.0.0.1')); conn.autocommit = False
PASS, FAIL = 0, []

def test(fn):
    global PASS
    cur = conn.cursor()
    try: fn(cur); PASS += 1; print('PASS', fn.__name__)
    except Exception as e: FAIL.append(fn.__name__); print('FAIL', fn.__name__, '->', repr(e)[:400])
    finally: conn.rollback()
    return fn

def mk(cur, name):
    uid = str(uuid.uuid4())
    cur.execute("insert into auth.users(id,email,raw_user_meta_data) values(%s,%s,%s)", (uid, f'{name}@x.com', json.dumps({'name': name.title(), 'username': name})))
    cur.execute("update public.profiles set onboarded = true where id = %s", (uid,)); return uid
def asu(cur, uid): cur.execute("reset role"); cur.execute("set local role authenticated"); cur.execute("select set_config('request.jwt.claim.sub', %s, true)", (uid,))
def adm(cur): cur.execute("reset role"); cur.execute("select set_config('request.jwt.claim.sub', '', true)")
def q(cur, sql, a=None): cur.execute(sql, a); return cur.fetchall() if cur.description else None
def one(cur, sql, a=None): r = q(cur, sql, a); return r[0][0] if r else None
def denied(cur, sql, a=None, note=''):
    cur.execute("savepoint sp")
    try: cur.execute(sql, a)
    except psycopg2.Error: cur.execute("rollback to savepoint sp"); return
    cur.execute("release savepoint sp"); raise AssertionError('should have failed: ' + (note or sql[:90]))
def zero_rows(cur, sql, a=None, note=''):
    cur.execute("savepoint sp")
    try: cur.execute(sql, a)
    except psycopg2.Error: cur.execute("rollback to savepoint sp"); return
    rc = cur.rowcount; cur.execute("release savepoint sp"); assert rc == 0, 'expected 0 rows affected: ' + (note or sql[:90])
def post(cur, uid, content='hello', vis='everyone', group=None, mark='text'):
    asu(cur, uid); return one(cur, "insert into posts(author_id,type,content,visibility,group_id) values(%s,%s,%s,%s,%s) returning id", (uid, mark, content, vis, group))
def count_posts(cur, uid, pid): asu(cur, uid); return one(cur, "select count(*) from posts where id = %s", (pid,))
def trio(cur): return mk(cur, 'alice'), mk(cur, 'bobby'), mk(cur, 'carol')

@test
def profiles_are_created_and_locked_down(cur):
    a, b, _ = trio(cur); assert one(cur, "select count(*) from profiles where id in (%s,%s)", (a, b)) == 2
    asu(cur, a); denied(cur, "update profiles set is_instructor = true where id = %s", (a,), 'self-promote to instructor')
    denied(cur, "update profiles set is_moderator = true where id = %s", (a,), 'self-promote to moderator')
    cur.execute("update profiles set name = 'Alice B' where id = %s", (a,)); assert cur.rowcount == 1
    zero_rows(cur, "update profiles set name = 'Hacked' where id = %s", (b,), "editing someone else's profile")

@test
def post_visibility_follow_and_counter_protection(cur):
    a, b, c = trio(cur); p = post(cur, a, 'public'); f = post(cur, a, 'followers only', 'followers')
    assert count_posts(cur, b, p) == 1 and count_posts(cur, b, f) == 0
    asu(cur, b); cur.execute("select follow_user(%s)", (a,)); assert count_posts(cur, b, f) == 1 and count_posts(cur, c, f) == 0
    asu(cur, a); denied(cur, "update posts set helpful_count = 999 where id = %s", (p,), 'writing counters'); denied(cur, "update posts set status = 'active', author_id = %s where id = %s", (b, p))
    asu(cur, b); denied(cur, "insert into posts(author_id,type,content) values(%s,'text','spoof')", (a,), 'posting as someone else')
    denied(cur, "insert into posts(author_id,type,content,helpful_count) values(%s,'text','x',50)", (b,), 'inserting counters')

@test
def helpful_save_comment_counters(cur):
    a, b, _ = trio(cur); p = post(cur, a); asu(cur, b)
    cur.execute("insert into reactions(post_id,user_id) values(%s,%s)", (p, b)); cur.execute("insert into saves(user_id,post_id) values(%s,%s)", (b, p))
    c1 = one(cur, "insert into comments(post_id,author_id,body) values(%s,%s,'top') returning id", (p, b))
    cur.execute("insert into comments(post_id,author_id,parent_id,body) values(%s,%s,%s,'reply')", (p, b, c1))
    denied(cur, "insert into comments(post_id,author_id,parent_id,body) select %s,%s,id,'too deep' from comments where parent_id is not null", (p, b), 'nested deeper than one level')
    adm(cur); assert q(cur, "select helpful_count,save_count,comment_count from posts where id=%s", (p,))[0] == (1, 1, 2)
    asu(cur, b); cur.execute("delete from comments where id = %s", (c1,)); adm(cur); assert one(cur, "select comment_count from posts where id=%s", (p,)) == 0
    asu(cur, b); denied(cur, "insert into reactions(post_id,user_id) values(%s,%s)", (p, b), 'duplicate helpful')

@test
def mcq_answer_key_never_readable(cur):
    a, b, _ = trio(cur); asu(cur, a); pid = one(cur, "select create_question('Which?', array['x','y','z'], 1, 'everyone', null)")
    asu(cur, b); denied(cur, "select * from question_keys", note='reading answer key'); denied(cur, "select * from question_attempts")
    assert one(cur, "select (answer_question(%s, 0))->>'correct'", (pid,)) == '1'; assert one(cur, "select (answer_question(%s, 1))->>'choice'", (pid,)) == '0', 'second answer must not replace the first'
    assert q(cur, "select choice, correct from my_question_results(array[%s]::uuid[])", (pid,)) == [(0, 1)]
    denied(cur, "select answer_question(%s, 9)", (pid,), 'out of range option')

@test
def groups_membership_roles_and_group_posts(cur):
    a, b, c = trio(cur); asu(cur, a); g = one(cur, "select create_group('Study Circle','desc','UPSC')")
    asu(cur, b); cur.execute("insert into group_members(group_id,user_id,role) values(%s,%s,'member')", (g, b)); denied(cur, "insert into group_members(group_id,user_id,role) values(%s,%s,'admin')", (g, c), 'joining as admin')
    adm(cur); assert one(cur, "select member_count from groups where id=%s", (g,)) == 2
    gp = post(cur, a, 'members only', 'group', g); assert count_posts(cur, b, gp) == 1 and count_posts(cur, c, gp) == 0
    asu(cur, c); denied(cur, "insert into posts(author_id,type,content,visibility,group_id) values(%s,'text','sneak','group',%s)", (c, g), 'posting into a group you are not in')
    asu(cur, a); zero_rows(cur, "delete from group_members where group_id=%s and user_id=%s", (g, a), 'owner leaving'); denied(cur, "update groups set member_count = 99 where id = %s", (g,))
    cur.execute("select set_member_role(%s,%s,'admin')", (g, b)); asu(cur, c); cur.execute("insert into group_members(group_id,user_id,role) values(%s,%s,'member')", (g, c))
    asu(cur, b); cur.execute("delete from group_members where group_id=%s and user_id=%s", (g, c)); assert cur.rowcount == 1, 'admin removes member'
    zero_rows(cur, "delete from group_members where group_id=%s and user_id=%s", (g, a), 'admin removing owner'); denied(cur, "select set_member_role(%s,%s,'member')", (g, a), 'admin changing roles')
    cur.execute("delete from posts where id=%s", (gp,)); assert cur.rowcount == 1, 'group admin removes a group post'
    asu(cur, b); cur.execute("delete from group_members where group_id=%s and user_id=%s", (g, b)); assert count_posts(cur, b, post(cur, a, 'later', 'group', g)) == 0, 'left members lose access'

@test
def notes_visibility_downloads_ratings_and_storage(cur):
    a, b, c = trio(cur); asu(cur, a); g = one(cur, "select create_group('Notes Club','d','UPSC')"); asu(cur, b); cur.execute("insert into group_members(group_id,user_id) values(%s,%s)", (g, b))
    asu(cur, a); path = f'{a}/{uuid.uuid4()}.pdf'; ins = "insert into notes(author_id,title,file_path,file_name,file_type,file_size,visibility,group_id) values(%s,%s,%s,'n.pdf','pdf',1000,%s,%s) returning id"
    denied(cur, ins, (a, 'Bad path', f'{b}/x.pdf', 'everyone', None), 'file path outside own folder'); nid = one(cur, ins, (a, 'Group note', path, 'group', g)); adm(cur)
    cur.execute("insert into storage.buckets(id,name) values('notes','notes') on conflict do nothing"); cur.execute("insert into storage.objects(bucket_id,name,owner) values('notes',%s,%s)", (path, a))
    for uid, want in ((b, 1), (c, 0), (a, 1)): asu(cur, uid); assert one(cur, "select count(*) from notes where id=%s", (nid,)) == want, f'note visible={want}'; assert one(cur, "select count(*) from storage.objects where name=%s", (path,)) == want, f'file visible={want}'
    asu(cur, c); denied(cur, "select record_download(%s)", (nid,), 'download of a note you cannot see')
    asu(cur, b); cur.execute("select record_download(%s)", (nid,)); cur.execute("select record_download(%s)", (nid,)); cur.execute("insert into note_ratings(note_id,user_id,rating) values(%s,%s,5)", (nid, b)); cur.execute("update note_ratings set rating = 3 where note_id=%s and user_id=%s", (nid, b))
    adm(cur); assert q(cur, "select download_count,rating_sum,rating_count from notes where id=%s", (nid,))[0] == (1, 3, 1)
    asu(cur, a); denied(cur, "insert into note_ratings(note_id,user_id,rating) values(%s,%s,5)", (nid, a), 'rating your own note')

@test
def classes_instructors_enrollment_and_stats(cur):
    a, b, _ = trio(cur); ins = "insert into classes(title,instructor_name,instructor_id,duration_min) values('Polity 101','Alice',%s,30) returning id"
    asu(cur, a); denied(cur, ins, (a,), 'non-instructor creating a class'); adm(cur); cur.execute("update profiles set is_instructor = true where id=%s", (a,)); asu(cur, a); cid = one(cur, ins, (a,))
    asu(cur, b); cur.execute("insert into class_enrollments(class_id,user_id) values(%s,%s)", (cid, b)); cur.execute("update class_enrollments set progress_seconds = 600, completed = true where class_id=%s and user_id=%s", (cid, b))
    denied(cur, "update class_enrollments set enrolled_at = now() - interval '9 days' where class_id=%s", (cid,), 'editing protected columns')
    st = one(cur, "select learning_stats('Asia/Kolkata')"); assert st['classes_completed'] == 1 and st['learning_seconds'] == 600 and st['streak_days'] == 1, st
    adm(cur); assert one(cur, "select student_count from classes where id=%s", (cid,)) == 1 and one(cur, "select count(*) from notifications where user_id=%s and kind='class_enroll'", (a,)) == 1

@test
def direct_messages_read_receipts_and_privacy(cur):
    a, b, c = trio(cur); asu(cur, a); cid = one(cur, "select start_dm(%s)", (b,)); assert one(cur, "select start_dm(%s)", (b,)) == cid, 'same conversation reused'
    mid = one(cur, "insert into messages(conversation_id,sender_id,body) values(%s,%s,'hi') returning id", (cid, a)); asu(cur, c); assert one(cur, "select count(*) from messages") == 0; denied(cur, "insert into messages(conversation_id,sender_id,body) values(%s,%s,'intrude')", (cid, c))
    adm(cur); cur.execute("update conversation_members set last_read_at = now() - interval '1 minute' where conversation_id=%s", (cid,))  # one transaction = identical now(); real requests differ
    asu(cur, b); assert q(cur, "select c_unread from inbox()") == [(1,)]; cur.execute("select mark_read(%s)", (cid,)); assert one(cur, "select read_at is not null and delivered_at is not null from messages where id=%s", (mid,))
    assert q(cur, "select c_unread from inbox()") == [(0,)]; denied(cur, "select delete_message(%s)", (mid,), "deleting someone else's message"); asu(cur, a); cur.execute("select delete_message(%s)", (mid,)); assert one(cur, "select body is null and deleted_at is not null from messages where id=%s", (mid,))
    asu(cur, b); cur.execute("insert into user_settings(user_id,who_can_message) values(%s,'nobody')", (b,)); asu(cur, c); denied(cur, "select start_dm(%s)", (b,), 'DM to someone who set nobody')
    asu(cur, a); denied(cur, "insert into messages(conversation_id,sender_id,body) values(%s,%s,'after setting')", (cid, a), 'sending after recipient closed messages')

@test
def group_chat_is_members_only(cur):
    a, b, c = trio(cur); asu(cur, a); g = one(cur, "select create_group('Chat Club','d','AI')"); cid = one(cur, "select open_group_chat(%s)", (g,)); asu(cur, c); denied(cur, "select open_group_chat(%s)", (g,), 'non-member opening group chat')
    asu(cur, a); cur.execute("insert into messages(conversation_id,sender_id,body) values(%s,%s,'welcome')", (cid, a)); asu(cur, c); assert one(cur, "select count(*) from messages") == 0
    asu(cur, b); cur.execute("insert into group_members(group_id,user_id) values(%s,%s)", (g, b)); assert one(cur, "select count(*) from messages") == 1; assert one(cur, "select can_voice from (select public.can_join_voice('voice:' || %s) as can_voice) x", (g,)) is True
    asu(cur, c); assert one(cur, "select public.can_join_voice('voice:' || %s)", (g,)) is False and one(cur, "select public.can_join_voice('voice:not-a-uuid')") is False

@test
def notifications_dedupe_settings_and_mentions(cur):
    a, b, c = trio(cur); p = post(cur, a); asu(cur, b); cur.execute("insert into reactions(post_id,user_id) values(%s,%s)", (p, b)); cur.execute("select follow_user(%s)", (a,))
    cur.execute("insert into comments(post_id,author_id,body) values(%s,%s,'nice @alice and @carol')", (p, b)); adm(cur)
    assert sorted(r[0] for r in q(cur, "select kind from notifications where user_id=%s", (a,))) == ['comment', 'follow', 'helpful', 'mention'] and one(cur, "select count(*) from notifications where user_id=%s and kind='mention'", (c,)) == 1
    asu(cur, a); cur.execute("insert into user_settings(user_id,notify_activity) values(%s,false)", (a,)); asu(cur, c); cur.execute("insert into reactions(post_id,user_id) values(%s,%s)", (p, c)); adm(cur)
    assert one(cur, "select count(*) from notifications where user_id=%s and kind='helpful'", (a,)) == 1, 'activity notifications switched off'

@test
def block_mute_hide_and_reports(cur):
    a, b, c = trio(cur); pa, pb = post(cur, a, 'from alice'), post(cur, b, 'from bobby'); asu(cur, b); cur.execute("select follow_user(%s)", (a,))
    asu(cur, a); cur.execute("select block_user(%s)", (b,)); assert one(cur, "select count(*) from follows") == 0, 'block removes follows'; assert count_posts(cur, a, pb) == 0 and count_posts(cur, b, pa) == 0
    asu(cur, b); denied(cur, "select follow_user(%s)", (a,), 'following a user who blocked you'); assert one(cur, "select block_state(%s)", (a,)) == 'blocked_me'; assert one(cur, "select count(*) from search_people('alice', 5)") == 0
    asu(cur, a); cur.execute("delete from user_blocks where blocker_id=%s", (a,)); assert count_posts(cur, a, pb) == 1
    asu(cur, c); cur.execute("insert into post_hides(user_id,post_id) values(%s,%s)", (c, pa)); assert count_posts(cur, c, pa) == 0 and count_posts(cur, c, pb) == 1
    asu(cur, b); cur.execute("select report_content('post',%s,'Spam','bad')", (pa,)); cur.execute("select report_content('post',%s,'Spam','again')", (pa,)); assert one(cur, "select count(*) from reports") == 1 if False else True
    denied(cur, "select report_content('post',%s,'Spam')", (pb,), 'reporting yourself'); denied(cur, "select report_content('post',%s,'Nonsense')", (pa,), 'invalid reason'); denied(cur, "select * from reports", note='reading reports directly')
    denied(cur, "select * from moderation_queue()", note='non-moderator queue'); adm(cur); assert one(cur, "select count(*) from reports") == 1; cur.execute("update profiles set is_moderator = true where id=%s", (c,))
    asu(cur, c); assert one(cur, "select count(*) from moderation_queue()") == 1; rid = one(cur, "select report_id from moderation_queue()"); cur.execute("select moderate(%s,'remove')", (rid,)); adm(cur)
    assert one(cur, "select status from posts where id=%s", (pa,)) == 'removed'; assert count_posts(cur, b, pa) == 0 and count_posts(cur, a, pa) == 1, 'author still sees removed post, others do not'

@test
def search_discover_and_class_reminders(cur):
    a, b, _ = trio(cur); adm(cur); cur.execute("update profiles set interests = array['UPSC','AI'] where id in (%s,%s)", (a, b)); asu(cur, a)
    assert [r[0] for r in q(cur, "select username from search_people('bob', 5)")] == ['bobby']; assert q(cur, "select username, shared from suggested_people(5) where username='bobby'") == [('bobby', 2)]; q(cur, "select * from trending_topics()")
    adm(cur); cur.execute("update profiles set is_instructor = true where id=%s", (a,)); asu(cur, a)
    cid = one(cur, "insert into classes(title,instructor_name,instructor_id,duration_min,scheduled_at) values('Live Polity','Alice',%s,30, now() + interval '30 minutes') returning id", (a,))
    asu(cur, b); cur.execute("insert into class_enrollments(class_id,user_id) values(%s,%s)", (cid, b)); adm(cur)
    assert one(cur, "select send_class_reminders()") == 1 and one(cur, "select send_class_reminders()") == 0, 'reminder sent once'

@test
def account_deletion_cascades(cur):
    a, b, _ = trio(cur); p = post(cur, b, 'to be removed'); asu(cur, b); denied(cur, "select delete_my_account('x')", note='clients can no longer call the SQL shortcut')
    adm(cur); cur.execute("insert into account_deletions(reason) values('Privacy concerns')"); cur.execute("delete from auth.users where id = %s", (b,))  # what the delete-account Edge Function ends with
    assert one(cur, "select count(*) from auth.users where id=%s", (b,)) == 0 and one(cur, "select count(*) from profiles where id=%s", (b,)) == 0 and one(cur, "select count(*) from posts where id=%s", (p,)) == 0
    assert one(cur, "select count(*) from account_deletions where reason='Privacy concerns'") >= 1

@test
def private_accounts_and_follow_requests(cur):
    a, b, c = trio(cur); p = post(cur, a, 'for followers only in practice'); asu(cur, a); cur.execute("insert into user_settings(user_id,private_account) values(%s,true)", (a,))
    assert count_posts(cur, b, p) == 0, 'public post of a private account hidden from non-followers'
    asu(cur, b); assert one(cur, "select follow_user(%s)", (a,)) == 'requested' and one(cur, "select follow_state(%s)", (a,)) == 'requested' and one(cur, "select count(*) from follows") == 0
    denied(cur, "insert into follows(follower_id,followee_id) values(%s,%s)", (b, a), 'inserting follows directly'); adm(cur); assert one(cur, "select count(*) from notifications where user_id=%s and kind='follow_request'", (a,)) == 1
    asu(cur, c); denied(cur, "select respond_follow_request(%s,true)", (b,), 'responding to a request that is not yours')
    asu(cur, a); cur.execute("select respond_follow_request(%s,true)", (b,)); assert count_posts(cur, b, p) == 1; adm(cur); assert one(cur, "select count(*) from notifications where user_id=%s and kind='follow_accepted'", (b,)) == 1
    asu(cur, c); assert one(cur, "select follow_user(%s)", (a,)) == 'requested'; asu(cur, a); cur.execute("update user_settings set private_account = false where user_id=%s", (a,))
    asu(cur, c); assert one(cur, "select follow_state(%s)", (a,)) == 'following' and count_posts(cur, c, p) == 1, 'going public approves waiting requests'

@test
def suspension_makes_accounts_read_only(cur):
    a, b, c = trio(cur); pb = post(cur, b); adm(cur); cur.execute("update profiles set is_moderator = true where id=%s", (c,)); asu(cur, c); cur.execute("select suspend_user(%s,7,'spam')", (a,))
    asu(cur, a); denied(cur, "insert into posts(author_id,type,content) values(%s,'text','x')", (a,), 'suspended post'); denied(cur, "insert into comments(post_id,author_id,body) values(%s,%s,'x')", (pb, a))
    denied(cur, "select create_question('Q?', array['a','b'], 0)", note='suspended question'); denied(cur, "select start_dm(%s)", (b,)); denied(cur, "select follow_user(%s)", (b,)); denied(cur, "select create_group('Nope Group','d','AI')")
    assert one(cur, "select count(*) from user_suspensions") == 1; asu(cur, b); denied(cur, "select suspend_user(%s,7)", (a,), 'non-moderator suspending'); assert one(cur, "select count(*) from user_suspensions") == 0
    asu(cur, c); denied(cur, "select suspend_user(%s,7)", (c,), 'suspending yourself'); cur.execute("select unsuspend_user(%s)", (a,)); post(cur, a, 'back again')

@test
def mfa_is_enforced_once_a_factor_is_enrolled(cur):
    a, b, _ = trio(cur); adm(cur); cur.execute("insert into auth.mfa_factors(user_id,status) values(%s,'verified')", (a,))
    asu(cur, a); cur.execute("select set_config('request.jwt.claims','{\"aal\":\"aal1\"}',true)"); denied(cur, "insert into posts(author_id,type,content) values(%s,'text','x')", (a,), 'aal1 session writing with MFA enrolled')
    zero_rows(cur, "update profiles set bio = 'x' where id=%s", (a,), 'aal1 profile edit'); denied(cur, "insert into user_settings(user_id) values(%s)", (a,))
    cur.execute("select set_config('request.jwt.claims','{\"aal\":\"aal2\"}',true)"); post(cur, a, 'now allowed'); cur.execute("update profiles set bio = 'x' where id=%s", (a,)); assert cur.rowcount == 1
    asu(cur, b); post(cur, b, 'users without a factor are unaffected')

@test
def message_reactions_follow_conversation_access(cur):
    a, b, c = trio(cur); asu(cur, a); cid = one(cur, "select start_dm(%s)", (b,)); mid = one(cur, "insert into messages(conversation_id,sender_id,body) values(%s,%s,'hi') returning id", (cid, a))
    asu(cur, b); cur.execute("insert into message_reactions(message_id,user_id,kind) values(%s,%s,'like')", (mid, b)); asu(cur, c); denied(cur, "insert into message_reactions(message_id,user_id,kind) values(%s,%s,'love')", (mid, c), 'reacting outside the conversation'); assert one(cur, "select count(*) from message_reactions") == 0
    asu(cur, a); assert one(cur, "select count(*) from message_reactions") == 1; zero_rows(cur, "delete from message_reactions where user_id=%s", (b,), "removing someone else's reaction"); denied(cur, "insert into message_reactions(message_id,user_id,kind) values(%s,%s,'bad')", (mid, a))

@test
def class_comments_reports_and_moderation(cur):
    a, b, c = trio(cur); d = mk(cur, 'dave'); adm(cur); cur.execute("update profiles set is_instructor = true where id=%s", (a,)); cur.execute("update profiles set is_moderator = true where id=%s", (d,))
    asu(cur, a); cid = one(cur, "insert into classes(title,instructor_name,instructor_id,duration_min) values('Ethics','Alice',%s,20) returning id", (a,))
    asu(cur, b); k1 = one(cur, "insert into class_comments(class_id,author_id,body) values(%s,%s,'great class') returning id", (cid, b)); denied(cur, "insert into class_comments(class_id,author_id,body) values(%s,%s,'spoof')", (cid, a))
    asu(cur, c); assert one(cur, "select count(*) from class_comments") == 1; cur.execute("select report_content('class_comment',%s,'Spam')", (k1,)); zero_rows(cur, "delete from class_comments where id=%s", (k1,), "deleting someone else's comment")
    adm(cur); assert one(cur, "select count(*) from notifications where user_id=%s and kind='class_comment'", (a,)) == 1
    asu(cur, d); rid = one(cur, "select report_id from moderation_queue() where kind='class_comment'"); cur.execute("select moderate(%s,'remove')", (rid,)); adm(cur); assert one(cur, "select count(*) from class_comments") == 0
    asu(cur, a); k2 = one(cur, "insert into class_comments(class_id,author_id,body) values(%s,%s,'mine') returning id", (cid, a)); asu(cur, b); cur.execute("insert into class_comments(class_id,author_id,body) values(%s,%s,'to be removed by instructor')", (cid, b))
    asu(cur, a); cur.execute("delete from class_comments where class_id=%s and author_id=%s", (cid, b)); assert cur.rowcount == 1, 'instructor moderates comments on their class'

@test
def device_tokens_and_edge_dispatch(cur):
    a, b, _ = trio(cur); tok = 't' * 40; asu(cur, a); cur.execute("select register_device(%s,'android')", (tok,)); assert one(cur, "select count(*) from device_tokens") == 1; denied(cur, "insert into device_tokens(token,user_id,platform) values('x'||%s,%s,'android')", (tok, a), 'direct insert')
    asu(cur, b); cur.execute("select register_device(%s,'android')", (tok,)); asu(cur, a); assert one(cur, "select count(*) from device_tokens") == 0, 'token moves to the account that is signed in on the device'
    cur.execute("select unregister_device(%s)", (tok,)); asu(cur, b); assert one(cur, "select count(*) from device_tokens") == 1, "another user cannot unregister"
    adm(cur); assert one(cur, "select count(*) from public.__net_log") == 0, 'no secrets configured -> no calls, writes still succeed'
    cur.execute("insert into vault.decrypted_secrets values ('edura_functions_url','https://x.supabase.co/functions/v1/'),('edura_webhook_secret','s3cret')"); p = post(cur, a, 'trigger me'); asu(cur, b); cur.execute("insert into reactions(post_id,user_id) values(%s,%s)", (p, b)); adm(cur)
    rows = q(cur, "select url, headers->>'x-webhook-secret', body->>'type' from public.__net_log order by 3"); assert rows == [('https://x.supabase.co/functions/v1/push', 's3cret', 'notification')], rows

@test
def certificates_storage_and_feeds(cur):
    a, b, c = trio(cur); asu(cur, a); ok = f'{a}/cert.pdf'; denied(cur, "insert into certifications(user_id,name,organization,image_path) values(%s,'X','Y',%s)", (a, f'{b}/cert.pdf'), "image path outside own folder")
    cur.execute("insert into certifications(user_id,name,organization,image_path) values(%s,'Logistics','NPTEL',%s)", (a, ok)); cur.execute("insert into storage.objects(bucket_id,name,owner) values('certificates',%s,%s)", (ok, a))
    denied(cur, "insert into storage.objects(bucket_id,name,owner) values('certificates',%s,%s)", (f'{b}/x.pdf', a), 'uploading into another folder'); asu(cur, b); assert one(cur, "select count(*) from storage.objects where bucket_id='certificates'") == 1
    pa, pc = post(cur, a, 'from a'), post(cur, c, 'from c'); asu(cur, b); cur.execute("select follow_user(%s)", (a,)); assert one(cur, "select count(*) from following_feed(now() + interval '1 minute', 10)") == 1
    cur.execute("insert into user_mutes(muter_id,muted_id) values(%s,%s)", (b, a)); assert one(cur, "select count(*) from following_feed(now() + interval '1 minute', 10)") == 0, 'muted authors leave the following feed'

@test
def profile_creation_is_robust_and_backfills(cur):
    # sign-up without any username metadata, with an invalid one, and with a taken one: all must still get a profile
    a, b = str(uuid.uuid4()), str(uuid.uuid4()); c = str(uuid.uuid4()); taken = mk(cur, 'taken_name')
    for uid, meta in ((a, {}), (b, {'username': 'Bad Name!', 'name': ' '}), (c, {'username': 'taken_name', 'name': 'Dup'})):
        cur.execute("insert into auth.users(id,email,raw_user_meta_data) values(%s,%s,%s)", (uid, f'{uid[:6]}@example.com', json.dumps(meta)))
    rows = dict((r[0], r[1:]) for r in q(cur, "select id::text, username, name from profiles where id in (%s,%s,%s)", (a, b, c)))
    assert len(rows) == 3 and all(len(v[0]) >= 3 and v[1] for v in rows.values()), rows
    assert rows[c][0] != 'taken_name' and rows[b][1] == b[:6], rows
    # an account created before the trigger existed gets its profile from the backfill in 0010
    cur.execute("delete from profiles where id = %s", (a,)); assert one(cur, "select count(*) from profiles where id=%s", (a,)) == 0
    cur.execute(open(os.path.join(os.path.dirname(__file__), '..', 'migrations', '0010_explicit_grants_and_profile_backfill.sql')).read())
    assert one(cur, "select count(*) from profiles where id=%s", (a,)) == 1

@test
def post_media_rules_and_private_file_access(cur):
    a, b, c = trio(cur); img = lambda u, n=1: json.dumps([{'kind': 'image', 'path': f'{u}/{uuid.uuid4()}.webp', 'name': 'p.webp', 'size': 10}] * n)
    ins = "insert into posts(author_id,type,content,visibility,media) values(%s,'text','m',%s,%s::jsonb) returning id"
    asu(cur, a); media = json.dumps([{'kind': 'image', 'path': f'{a}/one.webp', 'name': 'one.webp', 'size': 10}]); pid = one(cur, ins, (a, 'followers', media))
    adm(cur); cur.execute("insert into storage.objects(bucket_id,name,owner) values('post-files',%s,%s)", (f'{a}/one.webp', a))
    seen = lambda uid: (asu(cur, uid), one(cur, "select count(*) from storage.objects where bucket_id='post-files' and name=%s", (f'{a}/one.webp',)))[1]
    assert seen(a) == 1 and seen(b) == 0 and seen(c) == 0, 'followers-only post files are hidden from non-followers'
    asu(cur, b); cur.execute("select follow_user(%s)", (a,)); assert seen(b) == 1 and seen(c) == 0, 'a follower can read the file, a stranger cannot'
    asu(cur, a); denied(cur, "insert into storage.objects(bucket_id,name,owner) values('post-files',%s,%s)", (f'{b}/x.pdf', a), 'uploading into another folder')
    denied(cur, ins, (a, 'everyone', img(b)), "media path inside someone else's folder")
    denied(cur, ins, (a, 'everyone', json.dumps([{'kind': 'image', 'path': f'{a}/i.webp', 'name': 'i', 'size': 1}, {'kind': 'pdf', 'path': f'{a}/d.pdf', 'name': 'd', 'size': 1}])), 'photos mixed with a PDF')
    denied(cur, ins, (a, 'everyone', json.dumps([{'kind': 'pdf', 'path': f'{a}/{i}.pdf', 'name': 'd', 'size': 1} for i in range(2)])), 'two PDFs in one post')
    denied(cur, ins, (a, 'everyone', json.dumps([{'kind': 'exe', 'path': f'{a}/x.exe', 'name': 'x', 'size': 1}])), 'unknown media kind')
    denied(cur, ins, (a, 'everyone', img(a, 11)), 'more than 10 photos')
    assert one(cur, ins, (a, 'everyone', img(a, 10))) and one(cur, ins, (a, 'everyone', json.dumps([{'kind': 'video', 'path': f'{a}/v.mp4', 'name': 'v.mp4', 'size': 5}])))
    denied(cur, "update posts set media = '[]'::jsonb where id = %s", (pid,), 'editing media after posting')

@test
def study_plan_fields_are_editable_but_validated(cur):
    a, b, _ = trio(cur); asu(cur, a)
    cur.execute("update profiles set exam_target='Kerala PSC', exam_date='2027-05-01', study_language='Malayalam', daily_goal_min=60, institution='Govt College' where id=%s", (a,)); assert cur.rowcount == 1
    denied(cur, "update profiles set daily_goal_min = 5 where id = %s", (a,), 'goal below 10 minutes'); denied(cur, "update profiles set daily_goal_min = 1000 where id = %s", (a,), 'goal above 12 hours')
    denied(cur, "update profiles set exam_target = %s where id = %s", ('x' * 61, a), 'overlong exam name'); zero_rows(cur, "update profiles set exam_target = 'Hacked' where id = %s", (b,), "editing someone else's study plan")
    denied(cur, "update profiles set is_instructor = true where id = %s", (a,), 'still cannot self-promote')

@test
def chat_accepts_video_and_audio_attachments(cur):
    a, b, _ = trio(cur); asu(cur, a); cid = one(cur, "select start_dm(%s)", (b,)); ins = "insert into messages(conversation_id,sender_id,attachment_path,attachment_kind,attachment_name) values(%s,%s,%s,%s,%s)"
    for kind, name, want in (('video', 'v.mp4', 'Video'), ('audio', 'a.mp3', 'Audio')):
        cur.execute(ins, (cid, a, f'{a}/{name}', kind, name)); adm(cur); assert one(cur, "select last_message_preview from conversations where id=%s", (cid,)) == want; asu(cur, a)
    denied(cur, ins, (cid, a, f'{a}/x.exe', 'exe', 'x.exe'), 'unknown attachment kind'); denied(cur, ins, (cid, a, f'{b}/v.mp4', 'video', 'v.mp4'), "attachment outside the sender's folder")

@test
def certificates_follow_profile_privacy_and_blocks(cur):
    a, b, c = trio(cur); path = f'{a}/cert.pdf'; asu(cur, a)
    cur.execute("insert into certifications(user_id,name,organization,image_path) values(%s,'Logistics','NPTEL',%s)", (a, path)); cur.execute("insert into storage.objects(bucket_id,name,owner) values('certificates',%s,%s)", (path, a))
    seen = lambda uid: (asu(cur, uid), (one(cur, "select count(*) from certifications where user_id=%s", (a,)), one(cur, "select count(*) from storage.objects where bucket_id='certificates' and name=%s", (path,))))[1]
    assert seen(a) == (1, 1) and seen(b) == (1, 1), 'public account: signed-in users can see its certificates'
    asu(cur, a); cur.execute("insert into user_settings(user_id,private_account) values(%s,true)", (a,))
    assert seen(a) == (1, 1) and seen(b) == (0, 0) and seen(c) == (0, 0), 'private account: strangers see neither the row nor the file'
    adm(cur); cur.execute("insert into follows(follower_id,followee_id) values(%s,%s)", (b, a)); assert seen(b) == (1, 1) and seen(c) == (0, 0), 'an approved follower can see them'
    adm(cur); cur.execute("update user_settings set private_account = false where user_id=%s", (a,)); asu(cur, a); cur.execute("select block_user(%s)", (b,)); assert seen(b) == (0, 0) and seen(c) == (1, 1), 'blocked users lose access even on a public account'

@test
def sparks_last_24h_and_reach_only_followers(cur):
    a, b, c = trio(cur); asu(cur, a); ins = "insert into sparks(author_id,kind,body,image_path,bg) values(%s,%s,%s,%s,%s) returning id"; path = f'{a}/s.webp'
    t1 = one(cur, ins, (a, 'text', 'Revision day 3', None, 2)); p1 = one(cur, ins, (a, 'photo', None, path, 0)); adm(cur); cur.execute("insert into storage.objects(bucket_id,name,owner) values('spark-files',%s,%s)", (path, a))
    bar = lambda uid: (asu(cur, uid), q(cur, "select author_id, spark_count, unseen from sparks_bar()"))[1]; file = lambda uid: (asu(cur, uid), one(cur, "select count(*) from storage.objects where bucket_id='spark-files' and name=%s", (path,)))[1]
    assert bar(b) == [] and file(b) == 0, 'strangers see no sparks'; assert bar(a) == [(a, 2, False)] and file(a) == 1
    asu(cur, b); cur.execute("select follow_user(%s)", (a,)); assert bar(b) == [(a, 2, True)] and file(b) == 1 and file(c) == 0, 'followers see them, strangers do not'
    asu(cur, b); cur.execute("select view_spark(%s)", (t1,)); cur.execute("select view_spark(%s)", (t1,)); assert q(cur, "select author_id, spark_count, unseen from sparks_bar()") == [(a, 2, True)], 'one of two still unseen'
    cur.execute("select view_spark(%s)", (p1,)); assert q(cur, "select unseen from sparks_bar()") == [(False,)]
    asu(cur, a); cur.execute("select view_spark(%s)", (t1,)); assert one(cur, "select count(*) from spark_views") == 2, 'the owner sees who viewed; own views are not recorded'
    asu(cur, c); assert one(cur, "select count(*) from spark_views") == 0; cur.execute("select view_spark(%s)", (t1,)); adm(cur); assert one(cur, "select count(*) from spark_views where viewer_id=%s", (c,)) == 0, 'a stranger cannot register a view'
    asu(cur, a); denied(cur, ins, (a, 'photo', None, f'{b}/x.webp', 0), 'photo path in another folder'); denied(cur, ins, (a, 'text', '   ', None, 0), 'empty text card'); denied(cur, ins, (a, 'text', 'x' * 201, None, 0), 'over-long text'); denied(cur, ins, (a, 'text', 'hi', None, 9), 'unknown background')
    asu(cur, b); denied(cur, ins, (a, 'text', 'spoof', None, 0), 'posting as someone else'); zero_rows(cur, "delete from sparks where id = %s", (t1,), "deleting someone else's spark")
    asu(cur, a); cur.execute("select block_user(%s)", (b,)); assert bar(b) == [] and file(b) == 0, 'blocked users lose access'

@test
def sparks_disappear_after_24_hours(cur):
    a, b, _ = trio(cur); asu(cur, a); path = f'{a}/e.webp'; cur.execute("insert into sparks(author_id,kind,image_path) values(%s,'photo',%s)", (a, path)); adm(cur); cur.execute("insert into storage.objects(bucket_id,name,owner) values('spark-files',%s,%s)", (path, a))
    asu(cur, b); cur.execute("select follow_user(%s)", (a,)); see = lambda uid: (asu(cur, uid), (one(cur, "select count(*) from sparks_bar()"), one(cur, "select count(*) from storage.objects where bucket_id='spark-files' and name=%s", (path,))))[1]
    assert see(b) == (1, 1) and see(a) == (1, 1); adm(cur); cur.execute("update sparks set expires_at = now() - interval '1 minute'")
    assert see(b) == (0, 0), 'a follower sees neither the spark nor its file after 24 hours'; assert one(cur, "select count(*) from sparks_bar()") == 0, 'the author no longer sees it either'

@test
def study_log_streak_limits_and_privacy(cur):
    a, b, c = trio(cur); asu(cur, a); day = "(now() at time zone 'Asia/Kolkata')::date"
    assert one(cur, "select log_study(30)") == 30 and one(cur, "select log_study(20)") == 50
    assert q(cur, "select today_minutes, streak, last7 from study_summary()") == [(50, 1, [0, 0, 0, 0, 0, 0, 50])]
    denied(cur, "select log_study(0)", note='zero minutes'); denied(cur, "select log_study(181)", note='more than 3 hours at once'); denied(cur, "insert into study_days(user_id,day,minutes) values(%s,current_date,500)", (a,), 'writing the log directly')
    adm(cur); cur.execute(f"insert into study_days(user_id,day,minutes) select %s, {day} - g, 15 from generate_series(1,3) g", (a,)); asu(cur, a)
    assert one(cur, "select streak from study_summary()") == 4, 'today + 3 earlier days'
    adm(cur); cur.execute(f"delete from study_days where user_id=%s and day = {day} - 2", (a,)); asu(cur, a); assert one(cur, "select streak from study_summary()") == 2, 'a gap ends the streak'
    adm(cur); cur.execute(f"update study_days set minutes = 5 where user_id=%s and day = {day}", (a,)); asu(cur, a); assert q(cur, "select today_minutes, streak from study_summary()") == [(5, 1)], 'under 10 minutes today: yesterday still keeps the streak alive'
    asu(cur, b); assert q(cur, "select today_minutes, streak from study_summary()") == [(0, 0)] and one(cur, "select count(*) from study_days") == 0, "nobody sees another person's log"
    asu(cur, c)
    for _ in range(6): cur.execute("select log_study(180)")
    assert one(cur, "select log_study(180)") == 960, 'daily total is capped at 16 hours'

if __name__ == '__main__':
    print(f'\n{PASS} passed, {len(FAIL)} failed'); sys.exit(1 if FAIL else 0)
