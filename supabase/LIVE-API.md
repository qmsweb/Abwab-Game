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
- `abwab_board`: id, room_id, door_id, level (1..4), points, seat, holder_seat (صاحب السؤال الحالي), passes (عدد مرات انتقال السؤال، افتراضيًا 0), question_id, state ('idle'|'open'|'revealed'|'scored'), awarded, opened_at, deadline, revealed_at
- `abwab_votes`: id, room_id, slot_id, voter_user, voter_seat, verdict

**لا يوجد أي INSERT/UPDATE/DELETE من العميل** — كل الكتابة عبر RPC أدناه (security definer). لذلك لا يمكن لأي لاعب تغيير دوره أو دور غيره، ولا التلاعب بالنقاط أو اللوحة.

## Realtime
مفعّل على الجداول الأربعة. بعد `supabase.channel('room:<id>')` اشترك في `postgres_changes` لكل الجداول بفلتر `room_id=eq.<roomId>` (وللـ abwab_rooms الفلتر `id=eq.<roomId>`). أي تغيير يظهر لكل الأعضاء تلقائيًا.

## الدوال (RPC) — `supabase.rpc(name, params)`
| الدالة | المعاملات | ترجع | ملاحظات |
| --- | --- | --- | --- |
| `abwab_create_room` | `p_name` (نص)، `p_door_ids` (مصفوفة نصوص، اختياري) | `{room, player}` | ينشئ الغرفة + اللاعب الأول بمقعد 1 وهو المضيف |
| `abwab_join_room` | `p_code`، `p_name` | `{room, player}` | أول مقعد فارغ؛ إن كان المستخدم عضوًا أصلًا يعيده (استئناف بعد التحديث) |
| `abwab_start_game` | `p_room` (uuid)، `p_board` (مصفوفة) | `{room}` | المضيف فقط؛ `p_board` = N×8×4 = N×32 عنصرًا `{door_id, level, points, seat, question_id}`؛ يصفّر النقاط ويضبط `holder_seat = seat` |
| `abwab_open_slot` | `p_slot` | `{slot, server_now}` | صاحب الخانة في دوره فقط؛ يضبط `holder_seat = seat` و`passes = 0` وdeadline = now()+20s |
| `abwab_reveal_slot` | `p_slot` | `{slot, server_now}` | صاحب `coalesce(holder_seat, seat)` فقط، وبعد `deadline` وإلا `TOO_EARLY` |
| `abwab_skip_timer` | `p_slot` | `{slot, server_now}` | صاحب `coalesce(holder_seat, seat)` فقط أثناء `state='open'`؛ يضبط `deadline = now()` فيظهر زر «عرض الإجابة» فورًا؛ الأخطاء: `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_OPEN` |
| `abwab_cast_vote` | `p_slot`، `p_verdict` (bool) | `{decided, voted, needed, yes, no, awarded, room}` أو عند الانتقال `{decided:true, awarded:false, passed:true, holder_seat, room}` | كل من عدا صاحب السؤال الحالي (`holder_seat`) يصوّت؛ `needed = players - 1`. عند اكتمال الأصوات: إن كانت الأغلبية صحيحة (`yes*2 > needed`) تُضاف النقاط لصاحب `holder_seat` وتُحسم الخانة (`scored`, `awarded=true`) ثم يتقدم `current_seat` كالمعتاد (أو `finished`). إن كانت الأغلبية خاطئة وكان `passes < players - 1` تُحذف أصوات الخانة وينتقل السؤال للاعب التالي دوريًا (`holder_seat = ((holder - 1 + 1) % players) + 1`، `passes = passes + 1`، `state='open'`، `deadline = now()+20s`، `revealed_at=null`، `awarded=null`) دون تغيير `current_seat`. عند استنفاد محاولات الجميع تُحسم الخانة `scored` و`awarded=false` ويتقدم الدور كالمعتاد |
| `abwab_close_room` | `p_room` | `{room}` أو `{deleted:true}` | المضيف فقط؛ في اللوبي يحذف الغرفة |

أخطاء RPC تصل كرسالة `error.message` بأحد الرموز: `AUTH_REQUIRED`, `NAME_REQUIRED`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_STARTED`, `ALREADY_STARTED`, `NEED_TWO_PLAYERS`, `BAD_BOARD`, `HOST_ONLY`, `NOT_MEMBER`, `NOT_YOUR_SLOT`, `NOT_YOUR_TURN`, `SLOT_NOT_IDLE`, `ANOTHER_OPEN`, `NOT_OPEN`, `TOO_EARLY`, `NOT_REVEALED`, `OWNER_CANNOT_VOTE`, `ALREADY_SCORED`.

## قواعد اللعبة (وضع الغرف)
- 2 إلى 4 لاعبين، فردي (لكل لاعب مجموع نقاطه).
- المضيف يختار 8 أبواب ثم يبدأ؛ اللوحة = لكل لاعب في كل باب 4 خانات (100/200/300/400) = 32 خانة لكل لاعب.
- الدور يتناوب حسب المقعد ابتداءً من 1. صاحب الدور يختار من خاناته غير الملعوبة فقط.
- عند فتح الخانة: يظهر السؤال للجميع مع عداد تنازلي 20 ثانية. صاحب السؤال الحالي وحده يرى زر «تخطي الوقت» أثناء العدّاد (`abwab_skip_timer`)؛ وعند انتهاء الوقت أو تخطيه يظهر له زر «عرض الإجابة» (`abwab_reveal_slot`).
- بعد كشف الإجابة: يصوّت كل من عدا صاحب السؤال الحالي «صحيح» أو «خطأ». الأغلبية (أكثر من نصف المصوّتين، أي `yes*2 > needed`) تمنح النقاط لصاحب المحاولة الحالية (`holder_seat`)، والتعادل يُعامل كأغلبية خاطئة.
- **انتقال السؤال عند الخطأ:** إذا كانت أغلبية المصوّتين ترى أن الإجابة خاطئة، ينتقل السؤال إلى اللاعب التالي في ترتيب المقاعد دوريًا مع مهلة جديدة 20 ثانية، وتُحذف أصوات المحاولة السابقة، ثم يصوّت الباقون (بمن فيهم من أجاب سابقًا). لكل لاعب محاولة واحدة فقط للسؤال؛ يبقى `current_seat` على مقعد صاحب الخانة الأصلي طوال المحاولات، ويتقدم فقط عند الحسم النهائي (إجابة صحيحة أو استنفاد الجميع). النقاط تُمنح دائمًا لصاحب المحاولة الناجحة.
- لا يستطيع أحد (ولا المضيف) تبديل دور أو مقعد أي لاعب.
