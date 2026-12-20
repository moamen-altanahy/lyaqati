# Case study: Lyaqati, a workout planner that computes instead of decorating

**Live.** https://moamen-altanahy.github.io/lyaqati/ · **API.** https://lyaqati.vercel.app/api/meta ·
**Code.** https://github.com/moamen-altanahy/lyaqati

Numbers below come from `status.json` (19 December 2026).

## The problem

Fitness landing pages sell a plan they do not have: a form collects a goal and an email, and the plan is a fixed table that ignores
the equipment the person owns and the days they can train. The person finds out in week one that the plan needs a gym.

## What was built

A planner that builds the week from the inputs: goal (strength, muscle, fat loss, general fitness), level, two to six days, the
equipment owned, exercises per session and body weight. The split follows the day count (two days is full body twice, three is
push/pull/legs, and so on), each session is filled from real exercises that match the muscles, equipment and level, sets and reps and
rest follow the goal, the session length is computed as `5 min warm-up + sum over sets of (reps x seconds per rep + rest)`, and
calories use the MET formula. A plan that cannot be filled with the equipment is refused instead of padded, and a saved plan reopens
from a six-character code.

## How it is put together

The planner rules are pure functions in `lib/`, the API is a set of Node 22 serverless functions with Postgres for saved plans, the
page is static on GitHub Pages, and one hardening layer handles the request id, headers, budgets, logs and the error sink. Detail in
`docs/ARCHITECTURE.md`; the reasoning in `docs/DECISIONS.md`.

## The hard parts, and what was done about them

**Refusing is a feature.** When the equipment cannot fill the split, the planner says so. Padding with exercises the user cannot
perform produces a plan that is abandoned and teaches nothing.

**Numbers a user can check.** Session length is a formula, not a vibe, and the weekly total is the sum of the sessions. That makes the
plan arguable, which is better than impressive.

**No identical back-to-back sessions.** The planner avoids repeats inside a week, so a six-day plan is not the same three sessions
twice.

**Plans that travel.** A six-character code (`?code=2B75F3`) stores the inputs and the generated plan, so a link opens the same week
on another device.

## Numbers, measured

| Measure | Number | Where it came from |
| --- | --- | --- |
| Tests | 37 (21 unit, 16 end-to-end), 0 failed | `status.json`, 19 December 2026 |
| Coverage | 74.06% statements, 68.92% branches, 72.72% functions | the coverage summary of that run |
| Response time | p95 41.7 ms over 200 requests, 0 errors | the load test in that run |

## What is deliberately not there

No accounts and no training history: a plan is a code, not a profile. No medical advice, and the page says so. Coverage is honestly
74.1% on statements because the rendering code is not covered. No restore drill recorded, and no staging deployment with its own
database.

---

# دراسة حالة: لياقتي — مخطط تمرين بيحسب مش بيزخرف

**النسخة الشغالة.** https://moamen-altanahy.github.io/lyaqati/ · **الـAPI.** https://lyaqati.vercel.app/api/meta ·
**الكود.** https://github.com/moamen-altanahy/lyaqati

الأرقام تحت من `status.json` (19 ديسمبر 2026).

## المشكلة

صفحات اللياقة بتبيع خطة مش موجودة: فورم بياخد هدف وإيميل، و"الخطة" جدول ثابت بيتجاهل الأدوات اللي الشخص عنده والأيام اللي يقدر
يتمرن فيها. والشخص بيكتشف في أول أسبوع إن الخطة محتاجة جيم.

## إيه اللي اتبنى

مخطط بيبني الأسبوع من المدخلات: الهدف (قوة، عضل، حرق دهون، لياقة عامة)، المستوى، من يومين لستة، الأدوات المتاحة، عدد التمارين في
الجلسة، ووزن الجسم. والتقسيم بيتبع عدد الأيام (يومين = جسم كامل مرتين، تلاتة = دفع/سحب/أرجل، وهكذا)، وكل جلسة بتتملي بتمارين حقيقية
مناسبة للعضلات والأدوات والمستوى، والمجموعات والتكرارات والراحة حسب الهدف، وطول الجلسة محسوب
`5 دقايق تسخين + مجموع (تكرارات × ثانية لكل تكرار + راحة)`، والسعرات بمعادلة MET. والخطة اللي مش ممكن تتملي بالأدوات المتاحة بتترفض
بدل ما تتملي حشو، والخطة المحفوظة بتتفتح بكود ستة أحرف.

## إزاي مبني

قواعد المخطط دوال نقية في `lib/`، والـAPI دوال Node 22 serverless مع Postgres للخطط المحفوظة، والصفحة ثابتة على GitHub Pages، وطبقة
hardening واحدة للـrequest id والهيدرز والحدود واللوجات ومستقبل الأخطاء. التفاصيل في `docs/ARCHITECTURE.md` والقرارات في
`docs/DECISIONS.md`.

## أصعب الحاجات، وإيه اللي اتعمل فيها

**الرفض ميزة.** لما الأدوات مش قادرة تتملي التقسيم، المخطط بيقول كده. الحشو بتمارين الشخص مش قادر يعملها بيطلع خطة بتتساب ومبتعلمش
حاجة.

**أرقام الشخص يقدر يتأكد منها.** طول الجلسة معادلة مش إحساس، والإجمالي الأسبوعي مجموع الجلسات. وده بيخلي الخطة قابلة للنقاش، وده
أحسن من إنها تبان مبهرة.

**مفيش جلستين متطابقتين ورا بعض.** المخطط بيتجنب التكرار جوه الأسبوع، فخطة ستة أيام مش نفس التلات جلسات مرتين.

**خطط بتسافر.** كود ستة أحرف (`?code=2B75F3`) بيحفظ المدخلات والخطة، فلينك بيفتح نفس الأسبوع على جهاز تاني.

## الأرقام، مقاسة

| المقياس | الرقم | مصدره |
| --- | --- | --- |
| الاختبارات | 37 (21 unit و16 end-to-end)، صفر فاشل | `status.json`، 19 ديسمبر 2026 |
| التغطية | 74.06% statements، 68.92% branches، 72.72% functions | ملخص التغطية لنفس التشغيل |
| زمن الاستجابة | p95 = 41.7 مللي على 200 طلب، صفر أخطاء | اختبار الضغط في نفس التشغيل |

## اللي مش موجود بالقصد

مفيش حسابات ولا تاريخ تمرين: الخطة كود مش بروفايل. مفيش نصيحة طبية، والصفحة بتقول كده. والتغطية بأمانة 74.1% على statements لأن كود
العرض مش متغطي. مفيش اختبار استعادة مسجل، ومفيش بيئة staging بقاعدة بيانات خاصة.
