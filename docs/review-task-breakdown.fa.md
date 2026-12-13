# بازبینی سند «Agent Task Breakdown»

| | |
| --- | --- |
| تاریخ | ۲۰۲۶-۱۲-۱۳ |
| سند بررسی‌شده | The Last Signal — Agent Task Breakdown (فایل جدا، بدون شماره نسخه) |
| سند مرجع | The Last Signal — Game Concept, Design & Development Plan (v2) |
| دامنه | ۳۲ تسک در ۹ فاز + Definition of Done |
| روش | تطبیق تسک‌به‌تسک با سند طراحی + راستی‌آزمایی نسخه‌ها و الزامات پلتفرم |

---

## ۰. جمع‌بندی

سند از حد متوسط بهتر است: تفکیک engine خالص TypeScript از UI، اجبار تست، فاز
Technical Validation قبل از سرمایه‌گذاری، و گیت playtest در T3.6 تصمیم‌های درستی
هستند. اما در وضعیت فعلی **آمادهٔ تحویل به agent نیست**:

1. **پنج نقطهٔ مسدودکننده** وجود دارد که اگر حل نشوند، agent یا متوقف می‌شود یا
   چیزی می‌سازد که بعداً باید دور ریخته شود (§۲).
2. **سه مکانیک** که سند طراحی وعده داده (limited-move، multi-stage، multiple routes)
   در مدل داده و در تسک‌ها وجود ندارند.
3. **دو وابستگی چرخشی** بین تسک‌ها هست (validator ↔ solver، و صفحهٔ بازی ↔ save).
4. **محتوا کاملاً تولیدی است** ولی متن سند می‌گوید «۱۰۰ لول handcrafted»، و هیچ تسکی
   برای ابزار ساخت لول دستی وجود ندارد.

اگر فقط سه کار انجام شود، بیش‌ترین اثر را دارد: روشن‌کردن قواعد Source/Target
(P0-1)، تکمیل الزامات T0.2 (P0-3)، و تعیین تکلیف مکانیک‌های چپتر ۴ و ۵ (P0-2).

---

## ۱. نقاط قوت

- **تفکیک درست:** `src/engine` خالص و تست‌پذیر، `tools/` روی همان کد، UI فقط مصرف‌کننده.
  این تصمیم کل پروژه را از «prototype جاوااسکریپتی» جدا می‌کند.
- **ریسک‌محور بودن فاز ۰:** تبلیغات و لرزش/صدا قبل از نوشتن بازی تست می‌شوند. درست است،
  چون هر دویشان به دستگاه واقعی و build نیتیو نیاز دارند.
- **حل مسئلهٔ «چطور optimalMoves را حساب کنیم»:** تولید از حالت حل‌شده + solver،
  به‌جای شمارش دستی. درست و استاندارد.
- **گیت انسانی در T3.6:** توقف قبل از تولید ۱۰۰ لول، دقیقاً همان جایی است که باید باشد.
- **قاعدهٔ دائمی «وقتی مطمئن نیستی ساده‌ترین انتخاب را بکن و در DECISIONS.md بنویس»** —
  این تنها چیزی است که مانع می‌شود agent در سکوت تصمیم بگیرد.

---

## ۲. ایرادهای مسدودکننده (P0)

### P0-1 — قواعد اتصال Source و Target تعریف نشده

**مسئله.** T1.1 هشت `TileType` اعلام می‌کند (`empty`, `obstacle`, `source`, `target` هم
جزو آن‌ها هستند) اما فقط برای `straight`, `corner`, `tee`, `cross` جهت پایه می‌دهد.
یعنی `getConnections()` برای Source و Target هیچ تعریفی ندارد. هم‌زمان T2.1 در schema
می‌نویسد `source (position, direction)` و `targets[] (position, direction)` بدون این‌که
بگوید `direction` یعنی چه:

- آیا Source از یک سمت انرژی می‌فرستد یا از هر سمت بازش؟
- آیا Target باید حتماً از سمت مشخص‌شده تغذیه شود، یا از هر سمت؟
- اگر مسیر از پشت Target برسد، لول حل شده است یا نه؟

**چرا مسدودکننده است.** T1.3 (سیگنال)، T2.1 (validator)، T2.2 (solver)، T2.3
(generator) و T7 (چپترها) همه به این وابسته‌اند. اگر agent این را حدس بزند، در بهترین
حالت باید چهار ماژول را دوباره بنویسد و در بدترین حالت لول‌هایی تولید می‌شوند که در
بازی «حل» نمی‌شوند ولی solver آن‌ها را حل‌شده می‌داند.

**اصلاح پیشنهادی — متن دقیق برای T1.1:**

```ts
// direction = سمتی که انرژی از آن خارج می‌شود (source)
//             یا سمتی که انرژی باید از آن وارد شود (target)
source: rotation ثابت، فقط یک سمت باز، برابر direction. غیرقابل چرخش.
target: rotation ثابت، فقط یک سمت باز، برابر direction. غیرقابل چرخش.
empty/obstacle: هیچ سمت بازی ندارند.
```

و در acceptance همان تسک اضافه شود:

- منبعی که `direction` آن به دیوار اشاره کند باید در validator رد شود.
- هدفی که هیچ همسایهٔ سازگاری ندارد باید در validator رد شود.
- **تنها معیار برد در همه‌جا `allTargetsPowered` است** — نه «رسیدن به اولین target».
  اگر این در engine و solver و UI یکسان نباشد، لول‌های چندهدفی چپتر ۴ زودتر تمام می‌شوند.

---

### P0-2 — سه مکانیک وعده‌داده‌شده وجود ندارند

سند طراحی می‌گوید:

| چپتر | وعده در سند طراحی | وضعیت در سند تسک |
| --- | --- | --- |
| ۲ | «multiple possible routes» | شبکهٔ تولیدی مسیر جایگزین ندارد؛ فقط یک شبکهٔ اجباری است |
| ۴ | «limited-move challenges» | فقط `recommendedMoves` و ستاره وجود دارد؛ هیچ حالت شکستی نیست |
| ۵ | «multi-stage puzzles» | نه در schema، نه در engine، نه در UI |

**چرا مسدودکننده است.** T7.1 و T7.2 در چپتر ۴ و ۵ به این‌ها می‌رسند. اگر مکانیک وجود
نداشته باشد، agent یا آن را حذف می‌کند (و سند طراحی نقض می‌شود) یا نصفه پیاده می‌کند.
«limited-move» به‌طور خاص گران است: به `failed` state در engine، overlay شکست، retry،
و تست نیاز دارد.

**اصلاح پیشنهادی.** یکی از دو مسیر را انتخاب کن و در `DECISIONS.md` ثبت کن:

- **حذف:** متن چپترها اصلاح شود. «limited-move» به «ستارهٔ ۲ با آستانهٔ تنگ‌تر» تبدیل
  شود و «multi-stage» حذف شود. ارزان و بدون اثر روی موتور.
- **نگه‌داشتن:** تسک جدید `T1.5 — Failure state` (شامل `movesRemaining`، `failed`،
  و قواعد retry) و تسک `T2.6 — Multi-stage level schema` اضافه شود. گران‌تر، ولی
  تنوع لول را واقعاً بالا می‌برد.

---

### P0-3 — T0.2 ناقص است و «Expo Go» را برای همیشه می‌کشد

**مسئله ۱ — workflow.** `react-native-google-mobile-ads` کد نیتیو دارد؛
[مستندات خودش](https://react-native-google-mobile-ads.dev/installation/expo) صریح می‌گوید
Expo Go نمی‌تواند آن را اجرا کند. یعنی:

> از T0.2 به بعد، قاعدهٔ Global «از Expo Go برای همه‌چیز جز تبلیغات استفاده کن» **قابل
> اجرا نیست**. همه‌چیز به development build نیاز دارد.

این تناقض باید در Global Rules اصلاح شود، وگرنه agent در T0.3 با خطا متوقف می‌شود.

**مسئله ۲ — الزامات فنی گم‌شده.** T0.2 فقط می‌گوید «لایبرری را نصب کن و config plugin را
تنظیم کن». الزامات واقعی نسخهٔ فعلی (v17.6.0):

| الزام | مقدار | در سند تسک |
| --- | --- | --- |
| React Native | ≥ 0.86 | ذکر نشده |
| New Architecture | روشن | ذکر نشده |
| `minSdkVersion` | 24 | ذکر نشده |
| compile/target API | 36 | ذکر نشده |
| `expo-dev-client` | لازم | **ذکر نشده** |
| `expo-build-properties` | لازم برای تنظیم minSdk | **ذکر نشده** |

و از سمت Google Play: از **۳۱ اوت ۲۰۲۶** اپ‌های جدید و آپدیت‌ها باید
[API 36 را هدف بگیرند](https://support.google.com/googleplay/android-developer/answer/11926878).
این تاریخ گذشته است، پس T8.2 بدون `targetSdkVersion: 36` رد می‌شود — و اگر این در T0.2
معلوم نشود، آخرین فاز پروژه شکست می‌خورد.

**اصلاح پیشنهادی — T0.2 بازنویسی‌شده:**

```bash
npx expo install react-native-google-mobile-ads expo-dev-client expo-build-properties
```

```json
// app.json
["expo-build-properties", {
  "android": { "minSdkVersion": 24, "targetSdkVersion": 36, "compileSdkVersion": 36 }
}]
```

و در acceptance اضافه شود: «`npx expo config --type public` مقدار `targetSdkVersion` را ۳۶
نشان می‌دهد» — تا این موضوع به T8.2 موکول نشود.

نکتهٔ عملی: هر ماژول نیتیو که **بعداً** اضافه شود، یک rebuild کامل و یک درگیری جدید با
config plugin دارد. پس مجموعهٔ کامل وابستگی‌های نیتیو را همین‌جا قطعی کن — از جمله
تصمیم دربارهٔ Firebase/Crashlytics (T8.1) — وگرنه باید در آخرین فاز پروژه یک build
نیتیو جدید بگیری.

---

### P0-4 — وابستگی چرخشی: T2.1 به T2.2 نیاز دارد

T2.1 می‌گوید validator باید «solvable» و «move counts consistent with the solver» را چک
کند، اما solver در T2.2 ساخته می‌شود — یعنی **بعد از** T2.1.

**اصلاح:** سه‌تکه کن:

| تسک | محتوا | وابستگی |
| --- | --- | --- |
| T2.1a | `levelSchema.ts` + validation ساختاری (نوع فیلد، محدوده، یک source، ≥۱ target، rotation معتبر، مختصات در محدوده) | هیچ |
| T2.2 | solver | T1.3 |
| T2.1b | validation معنایی (solvable، تطابق `optimalMoves`، سازگاری `recommendedMoves`) | T2.2 |

---

### P0-5 — گیت‌های انسانی داخل قاعدهٔ «شروع نکن تا قبلی پاس شود»

T0.2، T0.3، T3.6، T7.3 و T8.2 همه به **گوشی واقعی و انسان** نیاز دارند. قاعدهٔ
«Do not start a task until the previous one's acceptance criteria pass» با این وضعیت
یعنی agent متوقف می‌شود یا بدتر، خودش تأیید می‌کند که پاس شده.

**اصلاح:** در سند دو نوع acceptance جدا شود:

- `AGENT-VERIFIABLE` — تست، typecheck، lint، اجرای CLI.
- `HUMAN-GATE` — تبلیغ روی گوشی، حس لمس، fun بودن، AAB روی دستگاه دوم.

و یک پروتکل اضافه شود:

> اگر تسک HUMAN-GATE دارد: کار agent را کامل کن، نتیجه را در `DECISIONS.md` زیر
> «در انتظار تأیید انسانی» ثبت کن، و به تسک بعدیِ AGENT-VERIFIABLE برو. هرگز
> HUMAN-GATE را خودت پاس‌شده اعلام نکن.

---

## ۳. ایرادهای مهم (P1)

| # | تسک | مشکل | اصلاح |
| --- | --- | --- | --- |
| P1-1 | T3.4 / T3.5 | footer («chapter progress, stars») و «Next level» به progress store نیاز دارند که در T4.1 ساخته می‌شود | T4.1 (save) قبل از T3.4 اجرا شود |
| P1-2 | T2.1 | هیچ‌جا نگفته لول‌ها چه ID دارند و app چطور فهرستشان می‌کند؛ T4.2 «first unfinished level» لازم دارد | `src/levels/index.ts` + ID عددی پایدار ۱..۱۰۰، تعریف در T2.1 |
| P1-3 | T3.3 | «rapid tapping → end state درست» با روش سادهٔ `+= 90` دقیقاً همان باگ queue/wrong-state را می‌سازد. همچنین چرخش ۲۷۰°→۰° باید **صعودی** (۳۶۰°) باشد نه برگشتی | زاویه از state منطقی store مشتق شود: `rotation.value = withTiming(target * 90)` تا با هر tap دوباره هدف بگیرد؛ زاویهٔ unwrapped نگه داشته شود |
| P1-4 | T2.2 | `(r - initial) mod states` در JS برای `r < initial` منفی می‌شود (`%` در JS علامت dividend را نگه می‌دارد) | `((r - i) % n + n) % n`؛ و «زیر ۱ ثانیه» با بودجهٔ زمانی + fallback تضمین شود |
| P1-5 | T2.2 | DFS با branch-and-bound روی هدف «کم‌ترین مجموع tap» تعریف دقیق ندارد؛ بدترین حالت می‌تواند منفجر شود | DFS به ترتیب کشف از Source، انتخاب orientation سازگار با همسایهٔ والد، هرس با `cost + lowerBound ≥ best`، memo روی (cell, mask) |
| P1-6 | T1.4 | ستاره‌ها: با `recommended = optimal + 2` تقریباً هر بازیکنی ۲★ می‌گیرد و ۲★ بی‌معنا می‌شود | حاشیهٔ نسبی (`ceil(optimal * 1.35)`) و در validator چک شود `recommended ≥ optimal > 0` |
| P1-7 | T3.4 | «همه بخش‌ها بدون اسکرول» روی ۳۶۰×۶۴۰ جواب نمی‌دهد: board به عرض صفحه (۳۶۰) + هدر ۵۶ + objective ۴۰ + کنترل ۷۲ + footer ۴۰ ≈ ۵۶۸dp، با safe area از ارتفاع مفید بیشتر می‌شود | board = `min(width, availableHeight * 0.55)` با `useWindowDimensions` |
| P1-8 | T5.3 / T8.3 | `PRIVACY.md` فقط «template» است؛ هیچ تسکی برای **میزبانی** Privacy Policy URL وجود ندارد، در حالی که T8.3 آن URL را الزام می‌کند | T5.3 شامل یک URL واقعیِ منتشرشده باشد |
| P1-9 | T8.2 | `eas submit`، Play service account، `versionCode`/`autoIncrement` و Play App Signing ذکر نشده | به T8.2 اضافه شود؛ `appVersionSource: "remote"` + `autoIncrement` |
| P1-10 | T8.1 | Analytics در آخرین فاز است، یعنی از playtest های T3.6 و T7.3 هیچ دادهٔ رفتاری نمی‌گیری | از T3.6 یک لاگ محلی JSON (complete/fail/hint/ad) اضافه شود؛ Firebase بعداً |
| P1-11 | T3.6 | با «Chapter 1 settings» یعنی فقط straight+corner — ضعیف‌ترین محتوای بازی تست می‌شود و جواب «خسته‌کننده» است | نمونهٔ playtest از چپتر ۳/۴ هم باشد (قفل، tee، چند target) |
| P1-12 | T7 | «۱۰۰ لول handcrafted» ولی روش کاملاً تولیدی است و ویرایشگر لول تسک ندارد (فقط nice-to-have) | یک صفحهٔ dev-only در app که JSON را در clipboard می‌دهد؛ و ۱۰–۲۰ لول امضایی دستی نگه داشته شود |
| P1-13 | T7.1 | پارامترهای چپتر فقط «counts» و «difficulty parameters» است؛ `size` و محدودهٔ سختی غایب‌اند | `size` و `targetOptimalRange` به config اضافه شود تا شیب سختی واقعی باشد |
| P1-14 | T2.3 | پذیرش فقط «حل‌نشده در شروع» را چک می‌کند | محدودهٔ `optimalMoves` هم چک شود، وگرنه لول ۱ و ۲۰ هم‌سختی می‌شوند |
| P1-15 | T1.4 | نمی‌گوید `reset` تاریخچهٔ undo را پاک می‌کند یا نه | در acceptance صریح شود |
| P1-16 | T4.4 | «Hints همیشه با وضعیت فعلی سازگار» فقط **موضعی** درست است: راه‌حل ذخیره‌شده ممکن است ۳ tap بخواهد جایی که ۱ tap راه دیگری هست | یا چند راه‌حل کمینه ذخیره شود، یا hint هنگام نمایش `(target - current) mod states` را مبنا بگیرد و ادعای «کم‌ترین» حذف شود |
| P1-17 | T5.1 | «هرگز بازی را بلاک نکن» فقط برای load گفته شده؛ init آفلاین می‌تواند hang کند | init با timeout و بدون await در مسیر بازی |
| P1-18 | T5.3 | ترتیب consent → init → load صریح نشده | ترتیب در acceptance نوشته شود؛ ادغام تبلیغ قبل از resolve شدن consent = نقض سیاست |
| P1-19 | T2.1 | اگر JSON لول در **زمان اجرا** خراب باشد چه؟ هیچ تسکی نیست | validate در load + پیام «level unavailable» به‌جای crash |
| P1-20 | T3.5 | «progress is saved» گفته شده ولی ترتیبش با انیمیشن معلوم نیست | save قبل از انیمیشن |

---

## ۴. ریزه‌کاری‌ها (P2)

- **قاعدهٔ purity را با lint اجرا کن، نه با ایمان.** `no-restricted-imports` برای
  `src/engine` و `tools` (react / react-native / expo-* / @expo/* / react-native-* /
  zustand) و `no-restricted-properties` برای `Math.random` و `Date.now`.
  → در همین اسکلت پیاده شد (`eslint.config.js`، D-03).
- `noUncheckedIndexedAccess` در tsconfig → پیاده شد (D-08).
- **یک test runner را در T0.1 قطعی کن.** «Vitest or Jest» باز گذاشتن یعنی دوباره‌کاری.
  پیشنهاد: Vitest برای `src/engine` + `tools`، و Jest + jest-expo فقط اگر تست UI
  لازم شد (هرگز با هم مخلوط نشوند). → پیاده شد (D-04).
- `Set<string>` با کلید `"x,y"` → `Set<number>` با `y * width + x`.
- امضای `computeSignal` باید edges را هم برگرداند؛ الان در امضا نیست ولی در
  deliverables هست.
- پیشوند کامیت: سند می‌گوید `Txx` ولی شناسه‌ها `T0.1` هستند. `T0.1: ...` بنویس.
- انتخاب zod یا validator دستی را در T0.1 ثبت کن.
- `Remove Ads` (IAP) در سند طراحی هست (تغییرات v1، §۱۰، جدول ریسک) ولی **هیچ تسکی
  ندارد**. یا `T5.4` شود یا صریحاً Out of scope.
- «reduced effects» در T6.1 باید تنظیم Reduce Motion سیستم را هم احترام بگذارد.
- تفکیک powered/inactive فقط بر اساس رنگ نباشد (روشنایی/glow هم اضافه شود) — برای
  کوررنگی و نور آفتاب.
- T4.1 «total time» را ذخیره می‌کند ولی هیچ تسکی زمان لول را اندازه نمی‌گیرد → تایمر در T3.2.
- تایل tee با شاخهٔ مرده **دو حالت معتبر** دارد (سمت بسته آزاد است). یعنی لول‌های
  تولیدی «راه‌حل ارزان‌تر» دارند — این خوب است، ولی شاخهٔ مردهٔ تزئینی معمای واقعی اضافه
  نمی‌کند. شاخه‌های مرده را حذف کن یا از آن‌ها obstacle بساز.
- T6.3 (tutorial) در فاز ۶ است ولی playtest در T3.6 قبل از آن انجام می‌شود → یا تسترها
  توضیح انسانی می‌گیرند (ثبت شود) یا یک tutorial حداقلی جلوتر بیاید.

---

## ۵. ترتیب اصلاح‌شده

```text
T0.1  scaffold                    ✔ انجام شد (این ریپو)
T0.2  dev-client + build-properties (minSdk 24 / target API 36 / New Arch) + ads تستی
T0.3  audio / haptics spike
T1.1  ★ اول قواعد source/target را قطعی کن
T1.2  rotation
T1.3  signal
T1.4  moves / scoring
T1.5  (اختیاری) failure state  ← تصمیم Q-01
T2.1a schema + structural validator
T2.2  solver
T2.1b semantic validator
T2.3  generator
T2.4  levels:build / levels:check
T2.5  (جدید) dev-only level editor  ← تصمیم Q-05
T3.1  board / tile rendering
T3.2  game store + interaction
T3.3  rotation animation
T4.1  save                        ← جابه‌جا شد (P1-1)
T3.4  gameplay screen
T3.5  completion flow
T3.6  ★ HUMAN-GATE: playtest با محتوای چپتر ۳/۴
T4.2 → T4.4، T5.x، T6.x، T7.x، T8.x  (بدون تغییر در ترتیب)
```

---

## ۶. تصمیم‌های باز

این‌ها باید قبل از فاز ۱ جواب بگیرند. در [`DECISIONS.md`](../DECISIONS.md) با شناسه
`Q-01` تا `Q-06` ثبت شده‌اند:

| ID | سؤال | چرا مسدودکننده است |
| --- | --- | --- |
| Q-01 | move limit: شکست سخت یا فقط ستاره؟ | engine حالت `failed` ندارد و هیچ تسکی اضافه نمی‌کند |
| Q-02 | multi-stage در چپتر ۵ داخل محدوده است؟ | schema و engine مرحله را مدل نمی‌کنند |
| Q-03 | «multiple routes» برای چپتر ۲ می‌ماند؟ | شبکهٔ تولیدی اجباری است |
| Q-04 | قواعد اتصال source/target | P0-1 |
| Q-05 | محتوا تولیدی یا تولیدی + دستی؟ | مسیر دستی به ویرایشگر لول نیاز دارد که تسک ندارد |
| Q-06 | Remove Ads داخل محدوده است؟ | سند طراحی وعده داده، سند تسک ندارد |

---

## ۷. حقایق فنی راستی‌آزمایی‌شده

- `react-native-google-mobile-ads` نسخهٔ ۱۷.۶.۰: `peerDependencies` شامل
  `react-native >= 0.86.0`؛ الزامات: New Architecture، `minSdkVersion` 24،
  compile/target API 36 — [prerequisites](https://react-native-google-mobile-ads.dev/prerequisites).
- Expo SDK 58 (`expo@58.1.3`) با `react-native@0.88.2` و `react@19.3.0` می‌آید، پس شرط
  RN ≥ 0.86 برآورده است. (نسخه‌ها از `node_modules/expo/bundledNativeModules.json` و
  تمپلیت رسمی `expo-template-blank-typescript@58.0.39`.)
- Google Play: از ۳۱ اوت ۲۰۲۶ اپ‌های جدید و آپدیت‌ها باید API 36 را هدف بگیرند —
  [Play Console help](https://support.google.com/googleplay/android-developer/answer/11926878).
- Expo Go نمی‌تواند ماژول نیتیو تبلیغات را اجرا کند؛ از T0.2 به بعد
  [development build](https://react-native-google-mobile-ads.dev/installation/expo) لازم است.

---

## ۸. پیوست — بررسی تسک‌به‌تسک

| تسک | وضعیت | نکته |
| --- | --- | --- |
| T0.1 | ✔ اجرا شد | — |
| T0.2 | ✖ ناقص | P0-3: dev-client، build-properties، minSdk، targetSdk، New Arch |
| T0.3 | ✔ | فقط HUMAN-GATE را جدا کن |
| T1.1 | ✖ حفره | P0-1: قواعد source/target غایب |
| T1.2 | ⚠ | جهت source/target و «غیرقابل چرخش» باید صریح شود |
| T1.3 | ⚠ | امضا edges ندارد؛ `Set<string>` → `Set<number>` |
| T1.4 | ⚠ | reset و تاریخچهٔ undo (P1-15)، آستانهٔ ستاره (P1-6) |
| T2.1 | ✖ وابستگی | P0-4 و P1-2 (ID لول) و P1-19 (validation زمان اجرا) |
| T2.2 | ⚠ | P1-4 (modulo منفی) و P1-5 (الگوریتم و بودجه) |
| T2.3 | ⚠ | P1-14 (محدودهٔ optimalMoves) |
| T2.4 | ⚠ | نام فایل و منیفست لول‌ها مشخص نیست |
| T3.1 | ⚠ | SVG یا Skia همین‌جا انتخاب و ثبت شود (هزینهٔ حجم و build) |
| T3.2 | ✔ | — |
| T3.3 | ⚠ | P1-3 (تکنیک retarget و زاویهٔ unwrapped) |
| T3.4 | ✖ ترتیب | P1-1 (وابسته به save) و P1-7 (چیدمان) |
| T3.5 | ⚠ | save قبل از انیمیشن (P1-20) |
| T3.6 | ⚠ | P1-11 (محتوای نمونه) |
| T4.1 | ✔ | نسخه‌بندی save و پایداری ID لول مهم است |
| T4.2 | ✔ | — |
| T4.3 | ✔ | — |
| T4.4 | ⚠ | P1-16 (ادعای «همیشه سازگار») |
| T5.1 | ⚠ | P1-17 (init آفلاین) |
| T5.2 | ✔ | منطق خالص و تست‌پذیر — خوب تعریف شده |
| T5.3 | ⚠ | P1-8 و P1-18 |
| T6.1 | ⚠ | Skia یک وابستگی نیتیو دیرهنگام است؛ تصمیمش را جلو بیاور |
| T6.2 | ✔ | — |
| T6.3 | ⚠ | دیرتر از playtest |
| T7.1 | ⚠ | P1-13 (size و محدودهٔ سختی) |
| T7.2 | ⚠ | P1-12 (کوریشن بدون ویرایشگر) |
| T7.3 | ⚠ | تعویض لول با seed جدید = باطل شدن ستاره‌های قبلی در save (قبل از انتشار مشکلی نیست) |
| T8.1 | ⚠ | P1-10 (دیر) |
| T8.2 | ✖ ناقص | P1-9 و الزام targetSdk 36 |
| T8.3 | ⚠ | P1-8 (Privacy URL) و اعلام «app contains ads» در Play Console |
