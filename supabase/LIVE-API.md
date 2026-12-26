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
- `abwab_board`: id, room_id, door_id, level (1..4), points, seat (صاحب الخانة والسؤال), holder_seat (عمود قديم غير مستخدم منطقيًا)، passes (عمود قديم غير مستخدم، افتراضيًا 0), question_id, state ('idle'|'open'|'revealed'|'scored'), awarded, opened_at, deadline, revealed_at
- `abwab_votes`: جدول قديم غير مستخدم (بقي في المخطط فقط)

**لا يوجد أي INSERT/UPDATE/DELETE من العميل** — كل الكتابة عبر RPC أدناه (security definer). لذلك لا يمكن لأي لاعب تغيير دوره أو دور غيره، ولا التلاعب بالنقاط أو اللوحة.

## Realtime
مفعّل على جداول الغرفة (`abwab_rooms`، `abwab_players`، `abwab_board`)؛ جدول `abwab_votes` قديم غير مستخدم. بعد `supabase.channel('room:<id>')` اشترك في `postgres_changes` لكل الجداول بفلتر `room_id=eq.<roomId>` (وللـ abwab_rooms الفلتر `id=eq.<roomId>`). أي تغيير يظهر لكل الأعضاء تلقائيًا.

## الدوال (RPC) — `supabase.rpc(name, params)`
| الدالة | المعاملات | ترجع | ملاحظات |
| --- | --- | --- | --- |
| `abwab_create_room` | `p_name` (نص)، `p_door_ids` (مصفوفة نصوص، اختياري) | `{room, player}` | ينشئ الغرفة + اللاعب الأول بمقعد 1 وهو المضيف |
| `abwab_join_room` | `p_code`، `p_name` | `{room, player}` | أول مقعد فارغ؛ إن كان المستخدم عضوًا أصلًا يعيده (استئناف بعد التحديث) |
| `abwab_start_game` | `p_room` (uuid)، `p_board` (مصفوفة) | `{room}` | المضيف فقط؛ `doors` = عدد `door_id` المختلفة في اللوحة بشرط `2 <= doors <= 8`، و`p_board` = N×doors×4 عنصرًا `{door_id, level, points, seat, question_id}`؛ يحدّث `abwab_rooms.door_ids` بقائمة الأبواب المختلفة المستخرجة من اللوحة ثم يصفّر النقاط ويوزّع الخانات |
| `abwab_open_slot` | `p_slot` | `{slot, server_now}` | صاحب الخانة (`seat`) في دوره فقط؛ يضبط `holder_seat = seat` و`passes = 0` وdeadline = now()+20s |
| `abwab_reveal_slot` | `p_slot` | `{slot, server_now}` | صاحب الخانة (`seat`) فقط، وبعد `deadline` وإلا `TOO_EARLY` |
| `abwab_skip_timer` | `p_slot` | `{slot, server_now}` | صاحب الخانة (`seat`) فقط أثناء `state='open'`؛ يضبط `deadline = now()` فيظهر زر «عرض الإجابة» فورًا؛ الأخطاء: `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_OPEN` |
| `abwab_judge` | `p_slot` (uuid)، `p_correct` (bool) | `{decided:true, awarded, room}` | حكم صاحب السؤال (`seat`) وحده بعد كشف الإجابة (`state='revealed'`)؛ إن كان `p_correct=true` تُضاف النقاط لصاحب الخانة وتُحسم `scored` و`awarded=true`، وإلا `scored` و`awarded=false`. ثم يتقدم `current_seat` للاعب التالي صاحب خانة `idle` أو يصبح `status='finished'`. الأخطاء: `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_REVEALED` |
| `abwab_close_room` | `p_room` | `{room}` أو `{deleted:true}` | المضيف فقط؛ في اللوبي يحذف الغرفة |

أخطاء RPC تصل كرسالة `error.message` بأحد الرموز: `AUTH_REQUIRED`, `NAME_REQUIRED`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_STARTED`, `ALREADY_STARTED`, `NEED_TWO_PLAYERS`, `BAD_BOARD` (لوحة غير صالحة أو عدد أبواب خارج 2..8 أو عدد خانات لا يساوي `اللاعبين × الأبواب × 4`)، `HOST_ONLY`, `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_YOUR_TURN`, `SLOT_NOT_IDLE`, `ANOTHER_OPEN`, `NOT_OPEN`, `TOO_EARLY`, `NOT_REVEALED`, `ALREADY_SCORED`.

## قواعد اللعبة (وضع الغرف)
- 2 إلى 4 لاعبين، فردي (لكل لاعب مجموع نقاطه).
- المضيف يختار من 2 إلى 8 أبواب (الافتراضي 8) ثم يبدأ؛ اللوحة = لكل لاعب في كل باب مختار 4 خانات (100/200/300/400) = `عدد الأبواب × 4` خانات لكل لاعب (32 خانة لكل لاعب عند اختيار 8 أبواب).
- الدور يتناوب حسب المقعد ابتداءً من 1. صاحب الدور يختار من خاناته غير الملعوبة فقط.
- عند فتح الخانة: يظهر السؤال للجميع مع عداد تنازلي 20 ثانية. صاحب السؤال (`seat`) وحده يرى زر «تخطي الوقت» أثناء العدّاد (`abwab_skip_timer`)؛ وعند انتهاء الوقت أو تخطيه يظهر له زر «عرض الإجابة» (`abwab_reveal_slot`).
- **حكم صاحب السؤال (`abwab_judge`):** بعد كشف الإجابة يرى صاحب السؤال وحده زرّي «أجبت صحيحًا ✓» و«أخطأت ✗»؛ لا توجد أصوات ولا انتقال للسؤال ولا محاولات متعددة. «أجبت صحيحًا» يضيف نقاط الخانة لصاحبها ويحسمها (`scored`, `awarded=true`)، و«أخطأت» يحسمها بلا نقاط (`scored`, `awarded=false`)، ثم ينتقل الدور للاعب التالي صاحب خانة `idle` أو تنتهي الغرفة. باقي اللاعبين يرون «بانتظار قرار {الاسم}…».
- لا يستطيع أحد (ولا المضيف) تبديل دور أو مقعد أي لاعب.
