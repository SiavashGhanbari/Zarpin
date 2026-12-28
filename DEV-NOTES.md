# زرپین: یادداشت‌های فنی

> مکمل `HANDOFF.md`. قاعده‌های طراحی و فلوها آن‌جاست؛ این فایل فقط جزئیات فنی است.

## ۱. مخزن، شاخه‌ها، پیش‌نمایش

- **مخزن:** `github.com/SiavashGhanbari/Zarpin`، کلون محلی `/home/claude/siavashghanbari/zarpin`.
  - remote هنوز آدرس قدیمی `.../zarpin` (حروف کوچک) است و push با همین کار می‌کند. عوض کردن remote را سیستم اجازه نداد؛ دوباره امتحان نکن.
- **شاخه‌ها:** `design-system` شاخه‌ی کار است. GitHub Pages از `main` ساخته می‌شود. هر دو هم‌سطح‌اند.
- **پیش‌نمایش خصوصی claude.ai:** `https://claude.ai/artifact/Ewmx28zbrmRAZazrJZX6rX`
  - slug: `70ecaaae-a75c-4042-8cb5-9240b4a9fcfc`، آخرین نسخه: `1796736688-2c8a`
  - انتشار با `publish_files` و `as: index.html`
- **Storybook:** `cd storybook && pnpm run build-storybook`، بعد `storybook-static` را در `ds/` کپی کن. مسیرها نسبی‌اند.

## ۲. روند کاری بعد از هر تغییر

1. markup در `index.html`، استایل در `app.css`، منطق در `app.js`.
   - اگر `app.css` یا `app.js` عوض شد: **`python3 tools/bump.py`** (نسخه‌ی کش `?v=`).
2. اسکرین‌شات Playwright و شمارش خطاهای JS. **بعد از هر patch، `git diff --stat`.**
3. commit با پیام انگلیسی و خط‌های Co-Authored-By.
4. push (به‌روز کردن `main` تأیید شده):
   ```
   git fetch origin && git merge-base --is-ancestor origin/main design-system
   git -c push.negotiate=true push origin design-system
   git -c push.negotiate=true push origin design-system:main
   ```
5. پیش‌نمایش claude.ai را با `base_version` آخر دوباره منتشر کن (فایل‌های عوض‌شده + هر فایل جدید `assets/...`).
6. اگر `HANDOFF.md` عوض شد، نسخه‌ی پروژه (`claude/HANDOFF.md`) را هم سینک کن.

## ۳. فایل‌ها

| فایل | نقش |
|---|---|
| `index.html` | markup صفحه‌ها و مودال‌ها، اسکریپت قفل تم (inline در `<head>`)، `<base href="./">`، لینک `app.css` و `app.js` |
| `app.css` | استایل‌ها و توکن‌ها |
| `app.js` | کل منطق اپ؛ یک IIFE |
| `assets/` | تصویرها و فونت با hash محتوا در اسم. **تصویر جدید فایل جدا، نه base64.** |
| `tools/bump.py` | تازه کردن `?v=` |
| `404.html` | مسیریابی SPA برای GitHub Pages |
| `ds/` / `storybook/` | Storybook ساخته‌شده / سورس (`src/ds/components.css`، `components.js`، `icons/`، `src/components`، `src/patterns`) |
| `flow.html` | فلوچارت Mermaid |
| `illustrations/` | تصویرسازی‌های سه‌بعدی Three.js: `engine.js` مشترک، یک فایل برای هر تصویرسازی، `list.js` و گالری. هنوز به اپ وصل نیستند. |
| `zarpin-api-docs.html` | مستندات API، لینک از «مدیریت API» |
| `راهنما.txt` / `README.md` | راهنمای تست. کد تأیید همه‌جا `123456`. |

## ۴. ساختار کد

جاها را با grep پیدا کن؛ شماره‌ی خط‌ها عوض می‌شود.

- کل اپ داخل `#device`. هر صفحه `<section class="screen" id="screenXxx">`. برگه‌ها و دیالوگ‌ها `.modal`.
- state داخل IIFE است و از بیرون در دسترس نیست. صفحه‌ها در `screens` ثبت می‌شوند.
- **کمکی‌ها:** `$`، `$$`، `go`، `stGo`، `stBack` · `openModal`، `closeModal`، `showToast` · `toFa`، `T_`، `g3`، `fmtNum` · `jFmt`، `jAddDays`، `J_TODAY` · `irow(k, v, cls)` · `registerInput`، `openKb`، `closeKb`
- **الگوها در کد:**

| الگو | پیاده‌سازی |
|---|---|
| دیالوگ | `.modal-sheet.dlg` → `.dlg-x` + `.dlg-body` (`img.dlg-ill`، `h3`، `p`) + `.dlg-btns`؛ مخرب `btn btn-outline danger`. مرجع `#stCancelModal` |
| باتم‌شیت محتوایی | `.modal-sheet` → `.sheet-header.with-close` + `.st-sheet-body` + `.sheet-footer.st-sheet-btns` |
| امپتی استیت فیچر | `FEATURE_INTROS.<key>` + `renderIntro(el, key)` داخل `.dp-emptyst`، دکمه‌ی `.dp-empty-btn` |
| امپتی استیت لیست | `.ad-empty` |
| FAQ | `FAQS.<key>` + `openFaq(key)` (`#faqModal`) |
| صفحه‌ی موفقیت | `showOk({title, txt, rows, a, b})`، `okHome`، `goHist(tab)` |
| کد تأیید | `openOtpSheet({title, cta, what, onVerify})` |
| تول‌تیپ | `<span class="tip-k" data-tip="…">عنوان${INFO_I}</span>` |
| انتخاب دارایی | `#metalModal`، `openMetal()`، `metalPick` |
| فیلد عددی | `.api-field.ltr.adf` + `toFa` |
| ویرایش بخش | `button.icon-btn.dl-edit` |
| شماره کارت | `maskCard` + `<bdi dir="ltr">` |
| موشن | `MOTION RULES` در `:root`؛ `morphHeight`، `fadeIn`، `fadeOut` |
| `hidden` | claude.ai قانون `[hidden]{display:none !important}` دارد؛ هر جزء flex/grid با `hidden` باید `X[hidden]{display:none}` داشته باشد |

- **پنل تست:** state `test`، `setTest`، `syncTp`، `applyTest` · پرش‌ها `JUMPS` و `#tpJump` · بخش‌ها `<details class="tp-sec" data-sec>`، `select[data-t]`، `.tp-sw`، `.tp-jumpx`، `SEC_OF`.

### کد هر فیچر
- **تحویل:** `DSTAT`، `test.dlv`، `test.dlvShip`، `renderTrack`، `renderShipTrack`، `dlCodeBox`، `dlFoot`، `openDetails(inv)`، `dlCalc`، `renderInv`، `resetDlv`، `shipMock`، `SHIP_BASE`، `INS_PER_M`، `insOf`، `#screenDlOrders`، `#screenDlRcp`، `#rcOkModal`، `DL_DRONE`، `dlvEvents()`؛ خطاهای ثبت: `DLV_FAIL`، `dlFail(k)`، `dlRequest()`، `startDlvOnly()`، `BQ.dlv` در `runFlow`/`setWork`، `test.dlvRes`، `#brDlActs`، پرش‌های `dlvFail*`
- **وام:** `LN_FEES`، `PROVIDERS`، `test.loan`، `test.bank`، `test.loanPx`، `test.loanHealth`
- **خرید قسطی:** بخش `10b) خرید قسطی`، پیشوند `ci`
- **دعوت دوست:** بخش `R) دعوت دوست`، پیشوند `rf`: `test.rf` (none / pend / both)، کمپین `CAMPAIGNS.invite` و `rfCamp()`، `RF_SOT` (۳) و `RF_CAMP_SOT` (۱)، `rfEvents()`، `RF`، `resetRf`، `renderRf`، `renderRfHist`، `openRf`، `openShare`، `RF_CARDS`، `#screenInvite`، `#screenInviteHist`، `#rfShareModal`، ورودی‌ها با `data-rf`، مسیرها `Invite` و `Invite/History`. `RF_READY` چون `setCampaign` قبل از این بخش اجرا می‌شود.

## ۵. ابزار تست

اسکریپت `/tmp/dl.py` با session از بین می‌رود؛ دوباره بسازش.

```python
J = """v => { const s=[...document.querySelectorAll('select.tp-jumpx')].find(x=>[...x.options].some(o=>o.value===v));
             s.value=v; s.dispatchEvent(new Event('change',{bubbles:true})); }"""
await pg.goto('file:///home/claude/siavashghanbari/zarpin/index.html'); await pg.wait_for_timeout(1500)
await pg.evaluate(J, 'dlvShipInv'); await pg.wait_for_timeout(2300)
await pg.screenshot(path=..., clip={'x':462,'y':20,'width':376,'height':812})   # قاب گوشی در viewport 1300×950
```
- پر کردن فیلد: مقدار `input` + dispatch `new Event('input')`. کیبورد اپ: `#device .keyboard [data-k="5"]`.
- مسیرهای تودرتو را با `route` روی دامنه‌ی جعلی `https://t.local/Zarpin/` تست کن؛ `file://` مشکل base را نشان نمی‌دهد.

## ۶. فیگما (فنی)

- فایل `DIFrEqQfFrJY6SGK7bN8XX`. قبل از `use_figma` اسکیل `/figma-use` را بخوان.
- **صفحه‌ها:** Withdraw `25922:7404`، Staking `26076:2745`، Physical Delivery `26086:3581` (A `26089:131`، B `26091:352`، C `26092:1073`)، Illustrations `3326:6465`.
- **کامپوننت‌های بورد:** Flow Step (props `Number#25875:0`، `Title#25875:1`، `Note#25875:2`)، Flow Arrow، status bar. از یک instance موجود با `getMainComponentAsync()` بگیر (مثلاً `25926:741`، `25926:748`، `25926:649`).
- **کلیدهای کتابخانه:** Button set `66ed9ddb…`، Header `34c58e8a…` (`Label#6325:1`، `Left Items#6661:0`، `Back Button#6325:0`؛ برای یک آیکن «؟» `_.Left Buttons` → `{'Left Items':'1'}`)، Tag set `e4090182…`، Text Input `3e7d22d0…` (`Title#2266:0`، `Label#2266:1`)، Icon Button set `492743db…` (آیکن بستن: `'⤷ Leading Icon Swap#1296:7':'7165:10160'`).
- دکمه: `Label#1296:5` و `Leading Icon#1296:8` / `Trailing Icon#1296:9` را false کن، وگرنه آیکن برگ دیده می‌شود.
- **متن:** استایل‌ها را با `importStyleByKeyAsync` بیاور (گرفتن از نود متنی خطا می‌دهد).
- **تصویر:** آپلود از محیط بسته است (proxy 403)؛ `imageHash` را از نودهای صفحه‌ی Illustrations بردار.
- فونت متن‌های Flow Step از «Yekan Bakh VF» به «Yekan Bakh» عوض شد (VF در دسترس نبود).
- اسکریپت‌های کمکی ساخت بورد (`pre.js`، `dcommon.js`) فقط در کانتینر بودند و با session از بین می‌روند.

## ۷. مشکل‌های فنی گذشته

| مشکل | علت | راه‌حل |
|---|---|---|
| تصویرها روی مسیرهای تودرتو لود نمی‌شدند | روتر با `replaceState` آدرس را عوض می‌کند | `<base href="./">` |
| patch فوتر را پاک کرد | regex غیرحریص تا بلوک بعدی رفت | `git checkout` و لنگر دقیق‌تر؛ `git diff --stat` بعد از هر patch |
| امپتی استیت روی لیست هم دیده می‌شد | `display:flex` روی `[hidden]` | `X[hidden]{display:none}` |
| فیلدهای فرم مونواسپیس شدند | استایل `.api-field.ltr` مال صفحه‌ی API | override با `.adf` |
| replace روی متن دکمه پیدا نمی‌شد | متن واقعی با حدس فرق داشت | regex روی `id` |
| `RC is not defined` در Playwright | state داخل IIFE | dispatch رویداد `input` |
| اسکرین‌شات صفحه‌ی قبلی را نشان می‌داد | انیمیشن پرش | حدود ۲٫۵ ثانیه صبر |
| `goHome` دوبار تعریف شد | اسم تکراری | `okHome` |
| دکمه داخل دکمه | HTML نامعتبر | `div role=radio` |
| `scrollIntoView` کل صفحه را تکان می‌داد | اسکرول والد بیرونی | اسکرول دستی کانتینر |
| شماره کارت برعکس | bidi | `<bdi dir="ltr">` |
| فیگما: کامپوننت اندازه‌ی محتوا را نمی‌گرفت | `resize()` sizing را reset می‌کند | `counterAxisSizingMode='AUTO'` بعد از لود فونت |
| فیگما: `findAll` دوبار match | match تودرتو | فیلتر روی `parent.name` |
| فیگما: تغییر variant تودرتو، idها را از بین برد | instance دوباره ساخته می‌شود | هدرها را اول تنظیم کن؛ try/catch |
| Mermaid در `flow.html` کوچک رندر می‌شد | رندر قبل از لود فونت | `mermaid.run` بعد از `document.fonts.ready`، اندازه‌ی طبیعی |
| **محیط:** سرور http محلی، عوض کردن remote | سیستم رد کرد | اصرار نکن |
| **محیط:** API قیمت zarpin.com، jsdelivr | از محیط Claude وصل نمی‌شود | قیمت نمونه؛ mermaid از npm محلی برای تست |

## ۸. کارهای فنی باز

- **اسکریپت سینک دیزاین سیستم خراب است:** `storybook/scripts/design-system.mjs` (`pnpm sync:app` و `pnpm check`) هنوز بلوک دیزاین سیستم را داخل `index.html` می‌گردد، ولی استایل‌ها به `app.css` منتقل شده‌اند. باید به `app.css` اشاره کند.
- **قیمت واقعی:** باید از مرورگر کاربر صدا زده شود. از بک‌اند لازم است: endpoint عمومی قیمت و فرمتش، CORS برای `https://siavashghanbari.github.io`، محدودیت درخواست، کلید فقط‌خواندنی اگر لازم است. پیاده‌سازی: `fetchPrices()` با fallback به قیمت نمونه + سوئیچ «زنده / نمونه» در پنل تست.
- **جدا کردن فایل‌ها:** مرحله‌ی ۱ و ۲ انجام شد. `loading="lazy"` عمداً اضافه نشد. Vite فقط وقتی پروتوتایپ به کد محصول نزدیک شود.
- **کد مرده:** `SHIP_CITIES`، `shipFee`، `rcpLine`، هندلر `#adCopy`.
- فروش در نسخه‌ی «فعلی» فقط toast نشان می‌دهد. دکمه‌ی شناور پشتیبانی روی بعضی گوشی‌ها روی کاشی‌ها می‌افتد.
