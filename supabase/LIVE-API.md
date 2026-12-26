# أبواب — واجهة وضع الغرف (Supabase)

المشروع: `https://veydmfljebzqwrolvuhe.supabase.co`
المفتاح العام (publishable): `sb_publishable_oXDBwGE8QOVhj1sNsjK_rQ_hBva9IPm`
مكتبة العميل: `vendor/supabase.js` (UMD: `window.supabase.createClient(url, key)`)، بلا CDN.

## المصادقة
- يُستدعى `supabase.auth.signInAnonymously()` مرة لكل جهاز (الجلسة تُحفظ تلقائيًا في localStorage). كل لاعب جهاز واحد بهوية `auth.uid()`.
- لا تسجيل ولا بريد. `signInAnonymously` مفعّل في المشروع.

## الجداول (قراءة فقط للعميل عبر RLS: أعضاء الغرفة فقط)
- `abwab_rooms`: id, code, host_player, door_ids, status ('lobby'|'playing'|'finished'), current_seat, round_no, created_at, started_at, finished_at
- `abwab_players`: id, room_id, user_id, name, seat (1..4), score, joined_at
- `abwab_board`: id, room_id, door_id, level (1..4), points, seat, question_id, state ('idle'|'open'|'revealed'|'scored'), awarded, opened_at, deadline, revealed_at
- `abwab_votes`: id, room_id, slot_id, voter_user, voter_seat, verdict

**لا يوجد أي INSERT/UPDATE/DELETE من العميل** — كل الكتابة عبر RPC أدناه (security definer). لذلك لا يمكن لأي لاعب تغيير دوره أو دور غيره، ولا التلاعب بالنقاط أو اللوحة.

## Realtime
مفعّل على الجداول الأربعة. بعد `supabase.channel('room:<id>')` اشترك في `postgres_changes` لكل الجداول بفلتر `room_id=eq.<roomId>` (وللـ abwab_rooms الفلتر `id=eq.<roomId>`). أي تغيير يظهر لكل الأعضاء تلقائيًا.

## الدوال (RPC) — `supabase.rpc(name, params)`
| الدالة | المعاملات | ترجع | ملاحظات |
| --- | --- | --- | --- |
| `abwab_create_room` | `p_name` (نص)، `p_door_ids` (مصفوفة نصوص، اختياري) | `{room, player}` | ينشئ الغرفة + اللاعب الأول بمقعد 1 وهو المضيف |
| `abwab_join_room` | `p_code`، `p_name` | `{room, player}` | أول مقعد فارغ؛ إن كان المستخدم عضوًا أصلًا يعيده (استئناف بعد التحديث) |
| `abwab_start_game` | `p_room` (uuid)، `p_board` (مصفوفة) | `{room}` | المضيف فقط؛ `p_board` = N×8×4 = N×32 عنصرًا `{door_id, level, points, seat, question_id}`؛ يصفّر النقاط |
| `abwab_open_slot` | `p_slot` | `{slot, server_now}` | صاحب الخانة في دوره فقط؛ يضبط deadline = now()+30s |
| `abwab_reveal_slot` | `p_slot` | `{slot, server_now}` | صاحب الخانة فقط، وبعد `deadline` وإلا `TOO_EARLY` |
| `abwab_cast_vote` | `p_slot`، `p_verdict` (bool) | `{decided, voted, needed, yes, no, awarded, room}` | بقية اللاعبين فقط؛ عند اكتمال كل الأصوات: الأغلبية تمنح النقطة وتنتقل `current_seat`، وإن لم تبقَ خانات يصبح status='finished' |
| `abwab_close_room` | `p_room` | `{room}` أو `{deleted:true}` | المضيف فقط؛ في اللوبي يحذف الغرفة |

أخطاء RPC تصل كرسالة `error.message` بأحد الرموز: `AUTH_REQUIRED`, `NAME_REQUIRED`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_STARTED`, `ALREADY_STARTED`, `NEED_TWO_PLAYERS`, `BAD_BOARD`, `HOST_ONLY`, `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_YOUR_TURN`, `SLOT_NOT_IDLE`, `ANOTHER_OPEN`, `NOT_OPEN`, `TOO_EARLY`, `NOT_REVEALED`, `OWNER_CANNOT_VOTE`, `ALREADY_SCORED`.

## قواعد اللعبة (وضع الغرف)
- 2 إلى 4 لاعبين، فردي (لكل لاعب مجموع نقاطه).
- المضيف يختار 8 أبواب ثم يبدأ؛ اللوحة = لكل لاعب في كل باب 4 خانات (100/200/300/400) = 32 خانة لكل لاعب.
- الدور يتناوب حسب المقعد ابتداءً من 1. صاحب الدور يختار من خاناته غير الملعوبة فقط.
- عند فتح الخانة: يظهر السؤال للجميع مع عداد تنازلي 30 ثانية. ينتهي العداد → يظهر زر «عرض الإجابة» لصاحب السؤال وحده.
- بعد كشف الإجابة: يصوّت بقية اللاعبين «صحيح» أو «خطأ». الأغلبية (أكثر من نصف المصوّتين، أي `yes*2 > needed`) تمنح صاحب السؤال النقاط، والتعادل = لا نقاط.
- لا يستطيع أحد (ولا المضيف) تبديل دور أو مقعد أي لاعب.
