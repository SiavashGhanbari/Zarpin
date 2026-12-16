(() => {
  const $  = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();   // design-token value (SVG attrs can't take var())
  /* ---------- MOTION helpers (see MOTION RULES in :root) ---------- */
  const reduceMotion = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const msOf = n => parseFloat(tok(n)) || 240;
  // size change: measure, apply the change, animate the old height to the new one (siblings follow smoothly)
  function morphHeight(el, change, dur = '--dur'){
    const h0 = el.getBoundingClientRect().height; change(); const h1 = el.getBoundingClientRect().height;
    if (reduceMotion() || Math.abs(h0 - h1) < 1) return Promise.resolve();
    const ov = el.style.overflow; el.style.overflow = 'hidden';
    const a = el.animate([{ height:h0 + 'px' }, { height:h1 + 'px' }], { duration:msOf(dur), easing:tok('--ease-ios') });
    return a.finished.catch(() => {}).then(() => { el.style.overflow = ov; });
  }
  function fadeIn(els, stagger = 30){
    if (reduceMotion()) return;
    els.forEach((e, i) => e.animate([{ opacity:0, transform:'translateY(-4px) scale(.96)' }, { opacity:1, transform:'none' }],
      { duration:msOf('--dur-base'), delay:i * stagger, easing:tok('--ease-out'), fill:'backwards' }));
  }
  function fadeOut(els){
    if (reduceMotion() || !els.length) return Promise.resolve();
    return Promise.all(els.map(e => e.animate([{ opacity:1, transform:'none' }, { opacity:0, transform:'scale(.96)' }],
      { duration:msOf('--dur-fast'), easing:tok('--ease-out'), fill:'forwards' }).finished.catch(() => {}))).then(() => els.forEach(e => e.getAnimations().forEach(a => a.cancel())));
  }
  const device = $('#device'), wrap = $('#deviceWrap');

  /* ---------- fit the phone frame into the viewport ---------- */
  let fitScale = 1;
  const isFull = () => matchMedia('(max-width:500px)').matches;
  function fit(){
    if (isFull()){ wrap.style.width = wrap.style.height = ''; device.style.removeProperty('--fit'); fitScale = 1; return; }
    const h = device.classList.contains('se') ? 667 : 812;
    fitScale = Math.min(1, (innerHeight - 110) / h, (innerWidth - 32) / 375);   // test panel sits below; page scrolls
    document.documentElement.style.setProperty('--tp-h', Math.round(h * fitScale) + 'px');
    device.style.setProperty('--fit', fitScale);
    wrap.style.width  = (375 * fitScale) + 'px';
    wrap.style.height = (h * fitScale) + 'px';
  }
  addEventListener('resize', fit); fit();
  // never let focus / scrollIntoView shift the clipped containers
  $$('#device, .screen, .pager').forEach(el =>
    el.addEventListener('scroll', () => { el.scrollLeft = 0; el.scrollTop = 0; }));

  /* ---------- helpers ---------- */
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const toFa = s => String(s).replace(/\d/g, d => FA[d]);
  const toEn = s => String(s).replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const pad2 = n => String(n).padStart(2, '0');
  const fmtPhone = d => toFa([d.slice(0,4), d.slice(4,7), d.slice(7,11)].filter(Boolean).join(' '));
  const caretEnd = el => { const n = el.value.length; try { el.setSelectionRange(n, n); } catch(e){} };
  const setLoading = (btn, on) => { btn.classList.toggle('loading', on); btn.disabled = on; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function shake(el){ el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function fieldError(field, errSpan, msg){ errSpan.textContent = msg; field.classList.add('error'); shake(field); }
  // auth: the error replaces the helper line, so the form never grows under the keyboard
  function helperError(helper, field, msg){
    helper.querySelector('.err-text').textContent = msg; helper.classList.add('is-error'); field.classList.add('error'); shake(field);
    const inp = field.querySelector('input');          // the button tap closed the keyboard → bring it back to fix the field
    if (inp){ inp.focus({ preventScroll:true }); openKb(inp); }
  }
  function helperClear(helper, field){ helper.classList.remove('is-error'); field.classList.remove('error'); }
  const OK_ICON = '<svg class="ico c-ok" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM16.78 9.7L11.11 15.37C10.97 15.51 10.78 15.59 10.58 15.59C10.38 15.59 10.19 15.51 10.05 15.37L7.22 12.54C6.93 12.25 6.93 11.77 7.22 11.48C7.51 11.19 7.99 11.19 8.28 11.48L10.58 13.78L15.72 8.64C16.01 8.35 16.49 8.35 16.78 8.64C17.07 8.93 17.07 9.4 16.78 9.7Z" fill="currentColor"/></svg>';

  const OTP_LEN = 6, OTP_SECONDS = 120;
  const state = {
    screen:'home', step:'phone', busy:false, loggedIn:false,
    persona:null,                  // active test scenario (see SCENARIOS)
    phone:'', code:'', demo:'', left:0,
    referral:'', nid:'', dob:null, agree:false,
  };

  /* ---------- caption (desktop only) ---------- */
  const capHint = $('#capHint');
  function caption(){
    const s = state.screen;
    capHint.innerHTML =
        s === 'auth' && state.step === 'phone' ? 'ورود — یک شماره ۱۱ رقمی که با ۰۹ شروع می‌شود وارد کن'
      : s === 'auth'     ? 'کد تأیید — کد تست: <span class="code">' + toFa(state.demo) + '</span> (یا روی پیامک بالای صفحه بزن)'
      : s === 'referral' ? 'کد معرف — هر کد ۵ تا ۱۰ کاراکتری (حروف انگلیسی و عدد) قبول است، یا «رد شدن» را بزن'
      : s === 'kyc'      ? 'احراز هویت — هر کد ملی ۱۰ رقمی که با ۰ شروع شود قبول است'
      : s === 'success'  ? 'احراز هویت موفق'
      : s === 'price'    ? 'صفحه قیمت — روی نمودار بکش تا قیمت هر لحظه را ببینی'
      : s === 'wallet'   ? 'کیف پول — روی کارت طلا بزن تا موجودی در دسترس و مسدودشده را ببینی'
      : s === 'history'  ? 'تاریخچه — تب‌ها، فیلتر تاریخ و «جزئیات» هر سفارش'
      : s === 'stake'    ? 'درآمد طلایی — مقدار و مدت را انتخاب کن؛ ۲۰ گرم را امتحان کن تا کمبود موجودی را ببینی'
      : s === 'stConfirm'? 'تأیید سپرده — تمدید را انتخاب کن و قرارداد را بپذیر'
      : s === 'deposits' ? 'سپرده‌های من'
      : s === 'deposit'  ? 'جزئیات سپرده — «شبیه‌سازی سررسید» برای تست'
      : s === 'trade'    ? 'خرید و فروش — مبلغ را وارد کن؛ قفل = قیمت مشخص، ⓘ = توضیح، ؟ = شرایط'
      : s === 'loan'     ? 'وام — مبلغ و مدت را انتخاب کن؛ ۵۰ میلیون را امتحان کن تا کسری وثیقه را ببینی'
      : s === 'loanDet'  ? 'جزئیات وام — «قفل وثیقه»؛ اگر احراز نشده باشی، شیت احراز هویت باز می‌شود'
      : s === 'loanView' ? 'جزئیات وام — دکمه‌های «تست:» وضعیت را جلو می‌برند (پاسخ بانک از پنل تست)'
      : s === 'vancy'    ? 'ونسی — شبیه‌سازی؛ «تکمیل مراحل» درخواست را به بررسی بانک می‌برد'
      : state.loggedIn    ? 'صفحه اصلی — واردشده (خروج از دکمه پروفایل)'
      :                    'صفحه اصلی — مهمان؛ برای ورود «ورود / ثبت‌نام» یا هر دکمه شخصی را بزن';
  }
  /* ---------- campaigns: one registry; each campaign switches on its own pieces of the app ----------
     The device gets data-campaign="<id>" + class camp-<id> (and no-campaign when none), so a campaign's
     pages, banners and rules hang off that. Only ONE campaign runs at a time (test panel: «کمپین» on/off + which one). Add a campaign = add an entry here + an <option> in the test panel. */
  const CAMPAIGNS = {
    none: { name:'بدون کمپین' },
    goal: { name:'کمپین هدف', zeroFee:true, chances:true, hero:{ h:'بدون کارمزد طلا بخر!', p:'به رسم سر ماه پس‌انداز کن.' } },
    invite: { name:'کمپین دو سوت، دو دوست', hero:{ h:'دو سوت، دو دوست!', p:'با کد دعوت دوستت ثبت‌نام کن و احراز هویت را تمام کن تا هر دو طلا بگیرید.', img:'assets/rf-camp-login-cee252.webp' } },   // invite page hero + steps, referral-step note, campaign rewards in the invite history
    silver: { name:'کمپین نقره', hero:{ h:'نقره به زرپین اضافه شد!', p:'طلا و نقره را با قیمت لحظه‌ای بخرید.', img:'assets/img-89c336.webp' } },                               // «جدید» tags, the gold dot on the metal picker, banner, first-visit sheet     // chance tag, goal banner, campaign hero, 0 % fee, lottery chances per buy
  };
  const camp = () => CAMPAIGNS[device.dataset.campaign] || CAMPAIGNS.none;
  function setCampaign(id){
    Object.keys(CAMPAIGNS).forEach(k => device.classList.toggle('camp-' + k, k === id));
    device.dataset.campaign = id; device.classList.toggle('no-campaign', id !== 'goal');
    device.classList.toggle('plain-login', !CAMPAIGNS[id].hero);           // every campaign has its own login hero (image + headline); none → plain login
    const hero = CAMPAIGNS[id].hero; if (hero){ const im = $('#heroImg'); if (!im.dataset.def) im.dataset.def = im.src; im.src = hero.img || im.dataset.def; $('#heroH').textContent = hero.h; $('#heroP').textContent = hero.p; }   // no-campaign = the goal campaign's pieces are off
    if (id !== 'none') $('#tpCamp').value = id;
    $('#tpCampPick').hidden = id === 'none';
    CAMP_SILVER = id === 'silver'; if (CAMP_SILVER) svSeen = false;
    if (typeof syncSw === 'function' && $('#tpSvRef')) syncSw();
    if (typeof h1Dots === 'function'){ $('#carousel1').scrollLeft = 0; requestAnimationFrame(h1Dots); }
    if (typeof cf !== 'undefined' && cf && $('#confirmModal').classList.contains('open')) renderConfirm();
    if (typeof renderTrade === 'function') renderTrade();
    if (RF_READY && (state.screen === 'invite' || state.screen === 'inviteHist')){ renderRf(); renderRfHist(); }
  }
  $('#tpCamp').addEventListener('change', e => setCampaign(e.target.value));
  $$('.scenario button[data-d]').forEach(b => b.addEventListener('click', () => {
    device.classList.toggle('se', b.dataset.d === 'se');
    $$('.scenario button[data-d]').forEach(x => x.classList.toggle('on', x === b));
    fit(); requestAnimationFrame(syncHeight);
  }));

  /* ---------- screen navigation (RTL push) ---------- */
  const screens = { auth:$('#screenAuth'), referral:$('#screenReferral'), kyc:$('#screenKyc'), success:$('#screenSuccess'), home:$('#screenHome'), trade:$('#screenTrade'), price:$('#screenPrice') };
  const HOMES = { new:$('#screenHome2'), old:$('#screenHome') };
  screens.home = HOMES.new;
  function setPos(name, pos, animate = true){
    const el = screens[name];
    if (!animate){ el.classList.add('no-anim'); el.dataset.pos = pos; void el.offsetWidth; el.classList.remove('no-anim'); }
    else el.dataset.pos = pos;
    el.inert = pos !== 'current';
  }
  function go(name, back = false){
    closeKb(); if (typeof hideTip === 'function') hideTip();
    const from = state.screen;
    // staking screens cross-fade among themselves (header never moves); entering/leaving them slides as usual
    const fl = screens[from] && screens[name] && screens[from].classList.contains('stflow') && screens[name].classList.contains('stflow');
    $$('.stflow').forEach(el => el.classList.toggle('flow', fl && (el === screens[from] || el === screens[name])));
    setPos(from, back === 'down' ? 'down' : back ? 'next' : (name === 'auth' || (name === 'kyc' && kycSheet) ? 'under' : 'prev'));   // login = bottom sheet over home
    setPos(name, 'current');
    state.screen = name; caption(); syncUrl();
    // home is the root: once it's showing, park every other screen off to the left
    if (name === 'home' || name === 'trade') setTimeout(() => {
      if (state.screen === name) Object.keys(screens).forEach(n => n !== name && setPos(n, 'next', false));
    }, 460);
  }

  /* ---------- press feedback — one micro-interaction for every tappable thing ----------
     scale down on press (bigger targets move less), spring back on release. Uses the individual `scale` property,
     so it never fights an element's own transform. Keyboard keys and the test panel keep their own feedback. */
  const PRESS_SEL = 'button, [role=button], .tile, .qa-tile, .dl-loc, .dp-card, .hs-card.tap, .mk2';
  let pressEl = null, pressAnim = null;
  device.addEventListener('pointerdown', e => {
    const el = e.target.closest(PRESS_SEL);
    if (!el || el.disabled || el.closest('.keyboard, .otp, .qt')) return;
    const w = el.offsetWidth, k = w > 240 ? .985 : w > 120 ? .97 : .94;
    pressEl = el; pressAnim = el.animate([{ scale:'1' }, { scale:String(k) }], { duration:120, easing:'cubic-bezier(.22,1,.36,1)', fill:'forwards' });
  }, { passive:true });
  function pressRelease(){
    if (!pressEl) return; const el = pressEl, a = pressAnim; pressEl = null;
    const from = getComputedStyle(el).scale; a.cancel();
    el.animate([{ scale:from === 'none' ? '1' : from }, { scale:'1' }], { duration:280, easing:'cubic-bezier(.32,.72,0,1)' });
  }
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => device.addEventListener(t, pressRelease, { passive:true }));

  /* ---------- keyboards ---------- */
  const inputs = new Map();          // input -> { type:'num'|'alpha', onKey }
  let kbTarget = null;
  function registerInput(el, type, onKey){
    inputs.set(el, { type, onKey });
    el.addEventListener('focus', () => openKb(el));
    el.addEventListener('pointerdown', () => openKb(el));
  }
  function openKb(el){
    const cfg = inputs.get(el); if (!cfg || el.disabled) return;
    kbTarget = el; device.dataset.kb = cfg.type; device.classList.add('kb-open'); renderQT();
    device.classList.toggle('kb-decimal', !!(cfg.decimal && cfg.decimal()));
    if (cfg.type === 'alpha'){ const base = cfg.lang === 'fa' ? 'fa' : 'abc', start = cfg.start || base; if (base !== alphaBase || alphaMode !== start){ alphaBase = base; alphaMode = start; renderAlpha(); } }
  }
  function closeKb(){
    const wasPrice = kbTarget && (kbTarget.id === 'priceInput' || kbTarget.id === 't2Price');
    device.classList.remove('kb-open'); kbTarget = null;
    if (wasPrice) setTimeout(() => typeof revertEmptyPrice === 'function' && revertEmptyPrice(), 0);
    const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur();
  }
  function revealIn(scroller, target){
    const s = scroller.getBoundingClientRect(), t = target.getBoundingClientRect();
    const k = fitScale || 1;
    if (t.bottom > s.bottom - 8) scroller.scrollBy({ top:(t.bottom - s.bottom) / k + 16, behavior:'smooth' });
    else if (t.top < s.top) scroller.scrollBy({ top:(t.top - s.top) / k - 16, behavior:'smooth' });
  }
  // tapping outside the field / keyboard closes the keyboard
  device.addEventListener('pointerdown', e => {
    if (!device.classList.contains('kb-open')) return;
    // any tap that isn't on a text field or the keyboard itself closes it (layouts are static, nothing jumps)
    if (e.target.closest('input, label[for], .keyboard, .sms, .otp')) return;
    // the trade CTA sits inline while typing: closing the keyboard on pointerdown would move it away before the click lands
    if (e.target.closest('#tradeBtn:not(:disabled), .price-val, #t2Btn:not(:disabled), .t2-keep, #t2Card, .st-keep, #stCard, #stBtn:not(:disabled), #soBtn:not(:disabled), .tu-keep, #tuCard, #tuBtn, .wd-keep, #wdCard, #wdBtn, #dlSearch, #dlTa, .adf, .adf-keep, #afIpAdd, #afIp, #afName')) return;
    closeKb();
  });

  let repeatT = null, repeatI = null;
  function pressKey(k){
    if (k === 'mode'){ alphaMode = alphaMode === '123' ? alphaBase : '123'; renderAlpha(); return; }
    if (k === 'shift' || k === 'sym' || !kbTarget || state.busy) return;
    inputs.get(kbTarget).onKey(k);
  }
  function bindKeys(root){
    root.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();                                  // keep focus in the field
        if (kbTarget) kbTarget.focus({ preventScroll:true });
        b.classList.add('pressed'); pressKey(k);
        if (k === 'del') repeatT = setTimeout(() => { repeatI = setInterval(() => pressKey('del'), 80); }, 420);
      });
      const up = () => { b.classList.remove('pressed'); clearTimeout(repeatT); clearInterval(repeatI); };
      b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    });
  }
  bindKeys($('#kbNum'));

  // English keyboard
  let alphaMode = 'abc', alphaBase = 'abc';          // alphaBase: 'abc' or 'fa' (Persian fields)
  const DEL_SVG = '<svg width="23" height="17" viewBox="0 0 24 19" fill="none"><path d="M8.2 1h12.3A2.5 2.5 0 0 1 23 3.5v12a2.5 2.5 0 0 1-2.5 2.5H8.2a2.5 2.5 0 0 1-1.86-.83L1.2 11.15a2.5 2.5 0 0 1 0-3.3L6.34 1.83A2.5 2.5 0 0 1 8.2 1Z" stroke="#000" stroke-width="1.6"/><path d="m11.2 5.9 7.2 7.2m0-7.2-7.2 7.2" stroke="#000" stroke-width="1.7" stroke-linecap="round"/></svg>';
  const SHIFT_SVG = '<svg width="18" height="17" viewBox="0 0 18 17"><path d="M9 1 1.5 9H5.5v6.5h7V9h4L9 1Z" fill="#000"/></svg>';
  const LAYOUT = {
    abc: [['Q','W','E','R','T','Y','U','I','O','P'], ['A','S','D','F','G','H','J','K','L'], ['Z','X','C','V','B','N','M']],
    fa: [['ض','ص','ق','ف','غ','ع','ه','خ','ح','ج','چ'], ['ش','س','ی','ب','ل','ا','ت','ن','م','ک','گ'], ['ظ','ط','ز','ر','ذ','د','پ','و','ث']],
    '123': [['1','2','3','4','5','6','7','8','9','0'], ['-','/',':',';','(',')','$','&','@','"'], ['.',',','?','!',"'"]],
  };
  function renderAlpha(){
    const L = LAYOUT[alphaMode], abc = alphaMode === 'abc', fa = alphaMode === 'fa';
    $('#kbAlpha').classList.toggle('fa', fa);
    if (fa){
      const key = (k, cls = '', label = k) => `<button type="button" class="akey ${cls}" data-k="${k}">${label}</button>`;
      $('#kbAlphaRows').innerHTML = L.slice(0, 2).map(r => `<div class="kb-row">${r.map(k => key(k)).join('')}</div>`).join('')
        + `<div class="kb-row">${L[2].map(k => key(k)).join('')}${key('del','fn',DEL_SVG)}</div>`
        + `<div class="kb-row">${key('mode','fn wide','۱۲۳')}${key(' ','space','فاصله')}${key('done','wide done','برو')}</div>`;
      return bindKeys($('#kbAlphaRows'));
    }
    const key = (k, cls = '', label = k) => `<button type="button" class="akey ${cls}" data-k="${k.replace(/"/g,'&quot;')}">${label}</button>`;
    $('#kbAlphaRows').innerHTML =
      `<div class="kb-row">${L[0].map(k => key(k)).join('')}</div>` +
      `<div class="kb-row">${L[1].map(k => key(k)).join('')}</div>` +
      `<div class="kb-row split">${abc ? key('shift','fn',SHIFT_SVG) : key('sym','fn','#+=')}` +
        `<div class="kb-group">${L[2].map(k => key(k, abc ? '' : 'w2')).join('')}</div>${key('del','fn',DEL_SVG)}</div>` +
      `<div class="kb-row">${key('mode','fn wide', abc ? '123' : alphaBase === 'fa' ? 'فا' : 'ABC')}${key(' ','space','space')}${key('done','wide done','done')}</div>`;
    bindKeys($('#kbAlphaRows'));
  }
  renderAlpha();

  /* =====================================================================
     1) PHONE
     ===================================================================== */
  const pager = $('#pager'), panes = { phone:$('#panePhone'), otp:$('#paneOtp') };
  const activePane = () => panes[state.step];
  function syncHeight(){ pager.style.height = activePane().offsetHeight + 'px'; }
  const ro = new ResizeObserver(syncHeight); ro.observe(panes.phone); ro.observe(panes.otp);
  function showPane(name){
    const other = name === 'otp' ? 'phone' : 'otp';
    state.step = name;
    panes[name].dataset.pos = 'current';  panes[name].inert = false;
    panes[other].dataset.pos = name === 'otp' ? 'prev' : 'next'; panes[other].inert = true;
    syncHeight(); caption();
  }

  const phoneInput = $('#phone'), phoneField = $('#phoneField'), phoneHelper = $('#phoneHelper'), phoneBtn = $('#phoneBtn');
  function normPhone(raw){
    let d = toEn(raw).replace(/\D/g, '');
    if (d.startsWith('0098')) d = '0' + d.slice(4);
    else if (d.startsWith('98') && d.length > 10) d = '0' + d.slice(2);
    if (d.startsWith('9')) d = '0' + d;
    return d.slice(0, 11);
  }
  function setPhone(d){ state.phone = d; phoneInput.value = fmtPhone(d); caretEnd(phoneInput); helperClear(phoneHelper, phoneField); }
  phoneInput.addEventListener('input', () => setPhone(normPhone(phoneInput.value)));
  registerInput(phoneInput, 'num', k => {
    if (k === 'del') setPhone(state.phone.slice(0, -1));
    else if (/\d/.test(k) && state.phone.length < 11) setPhone(normPhone(state.phone + k));
  });
  async function submitPhone(){
    if (state.busy) return;
    if (!state.phone) return helperError(phoneHelper, phoneField, 'لطفاً شماره موبایل خود را وارد کنید.');
    if (!/^09\d{9}$/.test(state.phone)) return helperError(phoneHelper, phoneField, 'شماره باید ۱۱ رقم باشد و با ۰۹ شروع شود.');
    state.busy = true; setLoading(phoneBtn, true);
    await wait(900);
    state.busy = false; setLoading(phoneBtn, false);
    goOtp();
  }
  phoneBtn.addEventListener('click', submitPhone);
  phoneInput.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); submitPhone(); } });

  /* =====================================================================
     2) OTP
     ===================================================================== */
  const otpInput = $('#otp'), otpWrap = $('#otpWrap'), otpHelper = $('#otpHelper'), otpBtn = $('#otpBtn');
  const boxes = $$('.otp-box');
  const timerText = $('#timerText'), timerVal = $('#timerVal'), resendBtn = $('#resendBtn');
  let timerId = null;

  function renderOtp(){
    const n = state.code.length, active = Math.min(n, OTP_LEN - 1);
    boxes.forEach((b, i) => {
      b.querySelector('.v').textContent = state.code[i] ? toFa(state.code[i]) : '';
      b.classList.toggle('filled', i < n);
      b.classList.toggle('active', i === active);
    });
  }
  function setCode(c){
    state.code = c; otpInput.value = c; caretEnd(otpInput);
    helperClear(otpHelper, otpWrap); otpWrap.classList.remove('success');
    renderOtp(); renderQT();
    if (c.length === OTP_LEN) setTimeout(verify, 120);   // auto-submit
  }
  otpInput.addEventListener('input', () => setCode(toEn(otpInput.value).replace(/\D/g, '').slice(0, OTP_LEN)));
  otpInput.addEventListener('focus', () => otpWrap.classList.add('focused'));
  otpInput.addEventListener('blur',  () => otpWrap.classList.remove('focused'));
  registerInput(otpInput, 'num', k => {
    if (k === 'del') setCode(state.code.slice(0, -1));
    else if (/\d/.test(k) && state.code.length < OTP_LEN) setCode(state.code + k);
  });

  function renderTimer(){
    const done = state.left <= 0;
    timerText.hidden = done; resendBtn.hidden = !done;
    timerVal.textContent = toFa(pad2(Math.floor(state.left / 60)) + ':' + pad2(state.left % 60));
  }
  function startTimer(){
    clearInterval(timerId); state.left = OTP_SECONDS; renderTimer();
    timerId = setInterval(() => { state.left--; renderTimer(); if (state.left <= 0) clearInterval(timerId); }, 1000);
  }
  const stopTimer = () => clearInterval(timerId);

  /* demo SMS — a random code arrives like a real message */
  const sms = $('#sms'); let smsT = null, smsDelay = null;
  function sendCode(delay){
    state.demo = '123456';                                   // prototype: every code is 123456
    state.smsArrived = false; renderQT();
    caption();
    clearTimeout(smsDelay);
    smsDelay = setTimeout(() => {
      $('#smsCode').textContent = toFa(state.demo);
      sms.classList.add('show'); state.smsArrived = true; renderQT();
      clearTimeout(smsT); smsT = setTimeout(hideSms, 6000);
    }, delay);
  }
  // iOS QuickType bar: offers the SMS code above the number pad (like "From Messages")
  function renderQT(){
    const qt = $('#qtNum');
    if (kbTarget === otpInput && state.smsArrived && state.code !== state.demo)
      qt.innerHTML = '<button type="button" class="qt-sug" id="qtSug"><small>From Messages</small><b>' + state.demo + '</b></button>';
    else qt.innerHTML = '';
    const s = $('#qtSug');
    if (s){ s.addEventListener('pointerdown', e => e.preventDefault()); s.addEventListener('click', () => { hideSms(); setCode(state.demo); }); }
  }
  function hideSms(){ clearTimeout(smsDelay); clearTimeout(smsT); sms.classList.remove('show'); }
  sms.addEventListener('click', () => {
    hideSms();
    if (state.screen === 'auth' && state.step === 'otp' && !state.busy){ otpInput.focus({ preventScroll:true }); setCode(state.demo); }
  });

  /* ---------- SMS (demo): every text the app sends → an iOS banner + a log in the test panel ----------
     sendSms(text, { delay, onTap }) — queued, one banner at a time, 5 s each; tap = onTap (e.g. fill a code). Copy: SMS_TEXT. */
  const smsNote = $('#smsNote'), SMS_LOG = []; let smsQ = [], smsOn = false, smsHideT = null, smsTap = null;
  function sendSms(text, { delay = 1200, onTap = null } = {}){
    setTimeout(() => { SMS_LOG.unshift({ text, at:nowHM() }); renderSmsLog(); smsQ.push({ text, onTap }); if (!smsOn) nextSms(); }, delay);
  }
  function nextSms(){
    const m = smsQ.shift(); if (!m){ smsOn = false; return; }
    smsOn = true; smsTap = m.onTap; $('#smsNoteText').innerHTML = m.text.replace(/\n/g, '<br>');
    smsNote.classList.add('show'); clearTimeout(smsHideT); smsHideT = setTimeout(hideNote, 5000);
  }
  function hideNote(){ clearTimeout(smsHideT); if (!smsNote.classList.contains('show')) return; smsNote.classList.remove('show'); setTimeout(nextSms, 650); }
  smsNote.addEventListener('click', () => { const f = smsTap; smsTap = null; hideNote(); if (f) f(); });
  function renderSmsLog(){ return;
    $('#tpSmsLog').innerHTML = SMS_LOG.length ? SMS_LOG.map(m => `<div class="tp-sms"><small>${m.at}</small><p>${m.text.replace(/\n/g, '<br>')}</p></div>`).join('') : '<p class="tp-empty">هنوز پیامکی ارسال نشده.</p>';
  }
  const otpSms = (what, code) => `کد تأیید ${what}: ${toFa(code)}\nاین کد را در اختیار دیگران قرار ندهید.`;
  const SMS_TEXT = {
    buy:         q => `خرید ${g3(q.grams)} ${q.asset === 'silver' ? 'نقره' : 'طلای ۱۸ عیار'} انجام شد.\nمبلغ کل: ${T_fmt(q.toman)}`,
    sell:        q => `فروش ${g3(q.grams)} ${q.asset === 'silver' ? 'نقره' : 'طلا'} انجام شد و ${T_fmt(q.toman)} به کیف پول شما واریز شد.`,
    limit:       q => `سفارش ${q.buy ? 'خرید' : 'فروش'} ${g3(q.grams)} ${q.asset === 'silver' ? 'نقره' : 'طلا'} با قیمت مشخص ${T_fmt(q.p)} برای هر گرم ثبت شد.\nبا رسیدن قیمت به این مقدار، سفارش انجام می‌شود.`,
    topup:       (v, bal) => `${T_fmt(v)} به کیف پول شما واریز شد.\nموجودی کیف پول: ${T_fmt(bal)}`,
    stake:       d => `سپرده ${g3(d.amount)} طلا برای ${toFa(d.months)} ماه ثبت شد.\nدرآمد دوره: ${pctFa(d.rate)}\nتاریخ سررسید: ${jFmtT(d.end, d.time)}`,
    stakeOtp:    code => otpSms('لغو سپرده', code),
    stakeCancel: d => `سپرده ${g3(d.amount)} طلای شما لغو شد و اصل طلا به کیف پول شما برگشت.`,
    stakeMature: (g, total) => `سپرده ${g3(g)} طلای شما سررسید شد و ${g3(total)} (اصل و درآمد) به کیف پول شما اضافه شد.`,
    stakeRenew:  (g, profit, m) => `سپرده ${g3(g)} طلای شما سررسید شد. درآمد ${g3(profit)} به کیف پول شما اضافه شد و اصل سپرده برای ${toFa(m)} ماه دیگر تمدید شد.`,
    dlvPlaced:   (n, g, br, date) => `سفارش تحویل ${toFa(n)} شمش طلا (${g3(g)}) ثبت شد و طلای آن در کیف پول شما مسدود شد.\nمحل تحویل: ${br}\nآماده تحویل تا ${date}\nکد تحویل وقتی سفارش آماده شد برایتان پیامک می‌شود.`,
    dlvDelay:    (br, date) => `آماده‌سازی سفارش تحویل شما در «${br}» با تأخیر همراه است.\nزمان جدید تحویل: ${date}`,
    dlvReady:    (n, br, codes) => `سفارش تحویل شما در «${br}» آماده است.\nبرای دریافت ${toFa(n)} شمش، با کارت ملی به شعبه مراجعه کنید.${codes ? '\nکدهای تحویل: ' + codes.map(toFa).join('، ') : ''}`,
    dlvDone:     (n, br) => `${toFa(n)} شمش طلای سفارش شما در «${br}» تحویل داده شد.`,
    dlvCxUser:   g => `سفارش تحویل شما لغو شد و ${g3(g)} طلا به کیف پول شما برگشت.`,
    apiCreated:  t => `کلید API با عنوان «${t}» در حساب زرپین شما ساخته شد.\nاگر این کار را شما انجام نداده‌اید، فوراً با پشتیبانی تماس بگیرید.`,
    apiDeleted:  t => `کلید API با عنوان «${t}» از حساب زرپین شما حذف شد.`,
    dlvCxBranch: (br, g) => `شعبه «${br}» امکان آماده‌سازی سفارش شما را نداشت. سفارش لغو شد و ${g3(g)} طلا به کیف پول شما برگشت.`,
  };

  function goOtp(){
    $('#otpPhone').textContent = fmtPhone(state.phone);
    setCode(''); showPane('otp');
    otpInput.focus({ preventScroll:true }); openKb(otpInput);
    startTimer(); sendCode(1300);
  }
  function backToPhone(){
    stopTimer(); hideSms(); setCode('');
    showPane('phone');
    phoneInput.focus({ preventScroll:true }); caretEnd(phoneInput); openKb(phoneInput);
  }
  $('#editPhone').addEventListener('click', backToPhone);
  resendBtn.addEventListener('click', () => {
    setCode(''); startTimer(); sendCode(900);
    showToast(OK_ICON + '<span>کد جدید به <bdi dir="ltr">' + fmtPhone(state.phone) + '</bdi> ارسال شد</span>');
  });

  async function verify(){
    if (state.busy || state.screen !== 'auth' || state.step !== 'otp') return;
    if (state.code.length < OTP_LEN) return helperError(otpHelper, otpWrap, 'کد ۶ رقمی را کامل کنید');
    state.busy = true; setLoading(otpBtn, true);
    await wait(900);
    state.busy = false; setLoading(otpBtn, false);
    if (state.code !== state.demo) return helperError(otpHelper, otpWrap, 'کد اشتباه است');
    otpWrap.classList.add('success');
    stopTimer(); hideSms();
    await wait(380);
    // where a successful login leads depends on who the user is (test scenario)
    const p = state.persona;
    if (!p.registered) go('referral');                     // new number → full onboarding
    else if (!p.kyc){ kycFromLogin = true; go('kyc'); }    // registered, KYC unfinished → straight to KYC
    else goHome();
  }
  otpBtn.addEventListener('click', verify);
  otpInput.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); verify(); } });

  /* =====================================================================
     3) REFERRAL (optional)
     ===================================================================== */
  const refInput = $('#refCode'), refField = $('#refField'), refErr = $('#refErr'), refBtn = $('#refBtn');
  const normRef = s => toEn(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  function setRef(v){ state.referral = v; refInput.value = v; caretEnd(refInput); refField.classList.remove('error'); }
  refInput.addEventListener('input', () => setRef(normRef(refInput.value)));
  refInput.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); submitReferral(); } });
  registerInput(refInput, 'alpha', k => {
    if (k === 'del') setRef(state.referral.slice(0, -1));
    else if (k === 'done') submitReferral();
    else setRef(normRef(state.referral + k));
  });
  async function submitReferral(){
    if (state.busy) return;
    if (!state.referral) return fieldError(refField, refErr, 'کد را وارد کنید یا «رد شدن» را بزنید');
    if (state.referral.length < 5) return fieldError(refField, refErr, 'کد معرف معتبر نیست');
    closeKb();
    state.busy = true; setLoading(refBtn, true);
    await wait(800);
    state.busy = false; setLoading(refBtn, false);
    showToast(OK_ICON + '<span>کد معرف <bdi dir="ltr">' + state.referral + '</bdi> ثبت شد</span>');
    go('kyc');
  }
  refBtn.addEventListener('click', submitReferral);
  $('#refSkip').addEventListener('click', () => { setRef(''); go('kyc'); });

  /* =====================================================================
     4) KYC
     ===================================================================== */
  const nidInput = $('#nid'), nidField = $('#nidField'), nidErr = $('#nidErr');
  const dobBtn = $('#dobBtn'), dobVal = $('#dobVal'), dobErr = $('#dobErr');
  const agreeEl = $('#agree'), kycBtn = $('#kycBtn');

  function validNid(d){
    return /^0\d{9}$/.test(d);   // prototype: 10 digits starting with 0 (no checksum)
  }
  function setNid(d){ state.nid = d; nidInput.value = toFa(d); caretEnd(nidInput); nidField.classList.remove('error'); }
  nidInput.addEventListener('input', () => setNid(toEn(nidInput.value).replace(/\D/g, '').slice(0, 10)));
  nidInput.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); submitKyc(); } });
  registerInput(nidInput, 'num', k => {
    if (k === 'del') setNid(state.nid.slice(0, -1));
    else if (/\d/.test(k) && state.nid.length < 10) setNid(state.nid + k);
  });

  function setAgree(on){
    state.agree = on; agreeEl.classList.toggle('on', on); agreeEl.setAttribute('aria-checked', on);
    agreeEl.classList.remove('error');
  }
  agreeEl.addEventListener('click', e => { if (!e.target.closest('.terms-link')) setAgree(!state.agree); });
  agreeEl.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); setAgree(!state.agree); } });
  $('#termsLink').addEventListener('click', e => { e.stopPropagation(); openModal(termsModal); });
  $('#legalTerms').addEventListener('click', () => openModal(termsModal));

  async function submitKyc(){
    if (state.busy) return;
    closeKb();
    let ok = true;
    if (!state.nid){ fieldError(nidField, nidErr, 'کد ملی را وارد کنید'); ok = false; }
    else if (!validNid(state.nid)){ fieldError(nidField, nidErr, 'باید ۱۰ رقم و با ۰ شروع شود'); ok = false; }
    if (!state.dob){ fieldError(dobBtn, dobErr, 'تاریخ تولد را انتخاب کنید'); ok = false; }
    if (!state.agree){ agreeEl.classList.add('error'); shake(agreeEl); ok = false; }
    if (!ok) return;
    state.busy = true; setLoading(kycBtn, true);
    await wait(1300);
    state.busy = false; setLoading(kycBtn, false);
    if (kycSheet){                                                   // mid-flow: close the sheet and carry on
      test.kyc = '1'; if (state.persona) state.persona = { ...state.persona, kyc:true }; syncTp();
      closeModal($('#kycModal')); setTimeout(kycRestore, 400); showToast(OK_ICON + '<span>احراز هویت شما انجام شد</span>');
      const f = kycAfter; kycAfter = null; if (f) setTimeout(f, 380); return;
    }
    go('success');
  }
  kycBtn.addEventListener('click', submitKyc);
  let kycFromLogin = false;      // registered users skip referral, so KYC has no "back"
  var kycSheet = false;          // KYC opened from a loan request (slides up like the login sheet; done → back to the loan)
  let kycAfter = null;           // what the blocked action does once KYC is done
  // mid-flow KYC: the same form, moved into a bottom sheet (no steps bar); done → the blocked action continues
  const kycForm = $('#screenKyc .form'), kycHome = kycForm.parentElement, kycNext = kycForm.nextSibling;
  function kycRestore(){ if (kycForm.parentElement !== kycHome) kycHome.insertBefore(kycForm, kycNext); kycSheet = false; }
  function openKycSheet(after){ kycSheet = true; kycAfter = after || null; closeKb(); setNid(''); setAgree(false); state.dob = null; dobVal.textContent = 'xxxx/xx/xx'; dobVal.className = 'ph';
    $$('#screenKyc .error, #screenKyc .is-error').forEach(el => el.classList.remove('error', 'is-error')); $('#kycSlot').appendChild(kycForm); openModal($('#kycModal')); }
  $$('#kycModal [data-close]').forEach(el => el.addEventListener('click', () => { kycAfter = null; setTimeout(kycRestore, 400); }));
  // every action that needs an account: guest → login sheet · logged in but not verified → KYC sheet
  function gate(after){ if (!state.loggedIn){ openLogin(); return true; } if (test.kyc !== '1'){ openKycSheet(after); return true; } return false; }
  $('#kycSkip').addEventListener('click', () => goHome(true));
  $('#homeKyc').addEventListener('click', () => openKycSheet());   // onboarding: verify later — the app opens, actions ask for KYC again
  $('#kycBack').addEventListener('click', () => { if (kycFromLogin){ resetAuth(); go(loginReturn, 'down'); } else go('referral', true); });

  /* ---------- bottom-sheet modals ---------- */
  const dateModal = $('#dateModal'), termsModal = $('#termsModal');
  let modalZ = 90;
  function openModal(m){ closeKb(); m.style.zIndex = ++modalZ; m.classList.add('open'); m.setAttribute('aria-hidden', 'false'); }   // a sheet opened from a sheet sits on top of it
  function closeModal(m){ m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); }
  $$('.modal [data-close]').forEach(el => el.addEventListener('click', () => closeModal(el.closest('.modal'))));

  /* ---------- Jalali wheel date picker ---------- */
  const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const isLeap = y => [1, 5, 9, 13, 17, 22, 26, 30].includes(((y % 33) + 33) % 33);
  const daysIn = (y, m) => m <= 6 ? 31 : m <= 11 ? 30 : (isLeap(y) ? 30 : 29);
  const THIS_YEAR = (() => {
    try { return +new Intl.DateTimeFormat('en-US-u-ca-persian', { year:'numeric' }).formatToParts(new Date()).find(p => p.type === 'year').value.replace(/\D/g, '') || 1405; }
    catch(e){ return 1405; }
  })();
  const YEARS = []; for (let y = THIS_YEAR; y >= 1300; y--) YEARS.push(y);   // newest on top, like the reference
  const ITEM = 34;

  function Wheel(col, onSettle){
    let items = [], settleT = null, raf = 0, drag = null;
    const idx = () => Math.max(0, Math.min(items.length - 1, Math.round(col.scrollTop / ITEM)));
    function paint(){
      const pos = col.scrollTop / ITEM;
      items.forEach((el, i) => { const d = Math.abs(i - pos); el.className = 'wheel-item' + (d < .5 ? ' sel' : d < 1.5 ? ' n1' : ''); });
    }
    function setItems(labels, i){
      col.innerHTML = labels.map((t, n) => `<div class="wheel-item" data-i="${n}">${t}</div>`).join('');
      items = [...col.children]; set(Math.min(i, labels.length - 1));
    }
    function set(i){ col.scrollTop = i * ITEM; paint(); }
    col.addEventListener('scroll', () => {
      cancelAnimationFrame(raf); raf = requestAnimationFrame(paint);
      clearTimeout(settleT); settleT = setTimeout(() => onSettle && onSettle(idx()), 120);
    });
    // mouse: drag to spin, click an item to jump to it (touch & wheel scroll natively)
    col.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      drag = { y:e.clientY, top:col.scrollTop, moved:false };
      col.setPointerCapture(e.pointerId); col.classList.add('dragging');
    });
    col.addEventListener('pointermove', e => {
      if (!drag) return;
      const dy = (e.clientY - drag.y) / (fitScale || 1);
      if (Math.abs(dy) > 3) drag.moved = true;
      col.scrollTop = drag.top - dy;
    });
    const end = e => {
      if (!drag) return;
      const d = drag; drag = null; col.classList.remove('dragging');
      let i = idx();
      if (!d.moved){ const it = document.elementFromPoint(e.clientX, e.clientY); const w = it && it.closest('.wheel-item'); if (w && col.contains(w)) i = +w.dataset.i; }
      col.scrollTo({ top:i * ITEM, behavior:'smooth' });
    };
    col.addEventListener('pointerup', end); col.addEventListener('pointercancel', end);
    return { setItems, set, get index(){ return idx(); }, get count(){ return items.length; } };
  }
  const range = n => Array.from({ length:n }, (_, i) => i + 1);
  const wDay   = Wheel($('#wDay'));
  const wMonth = Wheel($('#wMonth'), refreshDays);
  const wYear  = Wheel($('#wYear'),  refreshDays);
  function refreshDays(){
    const n = daysIn(YEARS[wYear.index], wMonth.index + 1);
    if (wDay.count !== n) wDay.setItems(range(n).map(toFa), Math.min(wDay.index, n - 1));
  }
  wYear.setItems(YEARS.map(toFa), YEARS.indexOf(1375));
  wMonth.setItems(MONTHS, 0);
  wDay.setItems(range(31).map(toFa), 0);

  let datePick = null;            // another screen (history) borrowing the wheel: callback for «تایید»
  function pickDate(title, [y, m, d], cb){
    datePick = cb; $('#dateTitle').textContent = title; openModal(dateModal);
    wYear.set(YEARS.indexOf(y)); wMonth.set(m - 1); wDay.setItems(range(daysIn(y, m)).map(toFa), d - 1);
  }
  dobBtn.addEventListener('click', () => {
    datePick = null; $('#dateTitle').textContent = 'تاریخ تولد';
    const d = state.dob || { y:1375, m:1, d:1 };
    openModal(dateModal);
    wYear.set(YEARS.indexOf(d.y)); wMonth.set(d.m - 1);
    wDay.setItems(range(daysIn(d.y, d.m)).map(toFa), d.d - 1);
  });
  $('#dateOk').addEventListener('click', () => {
    const y = YEARS[wYear.index], m = wMonth.index + 1, d = Math.min(wDay.index + 1, daysIn(y, m));
    if (datePick){ const f = datePick; datePick = null; closeModal(dateModal); return f([y, m, d]); }
    state.dob = { y, m, d };
    dobVal.textContent = toFa(`${y}/${pad2(m)}/${pad2(d)}`);
    dobVal.className = 'val';
    dobBtn.classList.remove('error');
    closeModal(dateModal);
  });

  /* =====================================================================
     5) SUCCESS → HOME
     ===================================================================== */
  $('#successBtn').addEventListener('click', goHome);
  function goHome(skipKyc){
    stopTimer(); hideSms();
    state.loggedIn = true; device.classList.add('logged-in');
    if (skipKyc === true){ test.kyc = '0'; if (state.persona) state.persona = { ...state.persona, registered:true, kyc:false }; }
    else { test.kyc = '1'; if (state.persona) state.persona = { ...state.persona, registered:true, kyc:true }; }
    if (typeof syncTp === 'function') syncTp();
   // finished onboarding sticks for this session
    $('#homePhone').textContent = fmtPhone(state.phone);
    go(loginReturn, 'down');                   // close the login sheet (from any step) back to where it was opened
    if (loginReturn === 'trade') renderTrade();  // the form keeps its values; now checked against the real wallet
    markTabs();
  }
  // open the login flow from home (guest)
  let loginReturn = 'home';     // login can be opened from home or from the trade tab
  function openLogin(){
    if (state.screen !== 'home' && state.screen !== 'trade') return;
    loginReturn = state.screen;
    resetAuth();
    go('auth');
    setTimeout(() => { phoneInput.focus({ preventScroll:true }); openKb(phoneInput); }, 450);
  }
  function resetAuth(){
    stopTimer(); hideSms();
    setPhone(''); setCode(''); setRef(''); setNid(''); setAgree(false);
    state.dob = null; dobVal.textContent = 'xxxx/xx/xx'; dobVal.className = 'ph';
    $$('.error').forEach(el => el.classList.remove('error'));
    $$('.is-error').forEach(el => el.classList.remove('is-error'));
    if (state.step !== 'phone') showPane('phone');
  }
  $('#authClose').addEventListener('click', () => { resetAuth(); go(loginReturn, true); });
  /* =====================================================================
     6) HOME
     ===================================================================== */
  const accountModal = $('#accountModal');
  // guests: anything personal opens login; logged-in: placeholder toast for screens not designed yet
  $$('.need-login').forEach(b => b.addEventListener('click', openLogin));
  $$('.soon').forEach(b => b.addEventListener('click', () =>
    state.loggedIn ? showToast('<span>این بخش در قدم‌های بعدی طراحی می‌شود</span>') : openLogin()));

  const fmtNum = (n, dec = 0) => toFa(n.toLocaleString('en-US', { minimumFractionDigits:dec, maximumFractionDigits:dec })).replace(/,/g, '٬').replace(/\./g, '٫');   // Persian separators: ٬ thousands, ٫ decimal
  // total assets: hide / show
  const eyeBtns = $$('#eyeBtn, .eye-btn'); let hidden = false;
  const totalOf = () => state.persona && test.balance === '1' ? Math.round(STK.toman + orderToman() + STK.goldTotal * MARKET.gold.v + (STK.silver || 0) * MARKET.silver.v) : 0;   // toman + all gold (free + staked)
  var WAL_READY = false;
  function renderTotals(){
    if (WAL_READY) renderWallet();
    if (GW_READY) $$('.gw[data-gw="home1"], .gw[data-gw="home2"]').forEach(el => gwRender(el, 'home'));
    eyeBtns.forEach(b => b.classList.toggle('showing', hidden));
    $$('#totalVal, .total-val').forEach(t => { const v = hidden ? '••••••••' : fmtNum(totalOf()); if (hidden || maskBusy || t.dataset.rv === '••••••••') { t.textContent = v; t.dataset.rv = v; } else rollTo(t, v); });
  }
  // like the reference: slashed eye while the amount is visible (tap = hide)
  const MASK_SEL = '#totalVal, .total-val, #walToman, #walGoldG, #walGoldT, #walSilverG, #walSilverT, #walToday, #walAll, #gsG, #gsT, #gsFree, #gsFreeT, #gsFrz, #gsFrzT, #gsSubIn .gs-num b, #gsSubIn .gs-num small, #gsToday, #gsAll';
  var maskBusy = false;
  eyeBtns.forEach(b => b.addEventListener('click', () => {
    if (maskBusy) return;
    const els = $$(MASK_SEL).filter(el => el.offsetParent);
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !els.length){ hidden = !hidden; return renderTotals(); }
    maskBusy = true;
    const out = { duration:200, easing:'cubic-bezier(.22,1,.36,1)', fill:'forwards' };
    els.forEach(el => el.animate([{ filter:'blur(0)', opacity:1 }, { filter:'blur(7px)', opacity:.25 }], out));
    setTimeout(() => {
      hidden = !hidden; renderTotals();
      const now = $$(MASK_SEL).filter(el => el.offsetParent);
      now.forEach(el => { el.getAnimations().forEach(a => a.cancel());
        el.animate([{ filter:'blur(7px)', opacity:.25, transform:'scale(.92)' }, { filter:'blur(0)', opacity:1, transform:'scale(1)' }], { duration:300, easing:'cubic-bezier(.32,.72,0,1)' }); });
      setTimeout(() => { maskBusy = false; }, 300);
    }, 200);
  }));

  // live prices (demo: small random moves around the reference values)
  const MARKET = {
    gold:  { v:26214000,  open:26214000 / 1.0064, dec:0, step:1000 },
    silver:{ v:485000,    open:485000 / 0.9979,   dec:0, step:100 },
    xau:   { v:4136.41,   open:4136.41 / 0.9974,  dec:2, step:0.01 },
    xag:   { v:57.83,     open:57.83 / 1.0113,    dec:2, step:0.01 },
    mzn:   { v:113553805, open:113553805 / 1.0064, dec:0, step:1 },
  };
  /* ---------- rolling digits: a changed number rolls in from below (up) or above (down) ---------- */
  const numOf = t => +toEn(String(t)).replace(/[^\d.\-]/g, '') || 0;
  var ROLL_READY = false; setTimeout(() => { ROLL_READY = true; }, 1500);   // no rolling while the app opens: numbers simply appear
  function rollTo(el, text, dir){
    const old = el.dataset.rv !== undefined ? el.dataset.rv : el.textContent;
    if (old === text) return;
    el.dataset.rv = text;
    if (!dir) dir = numOf(text) > numOf(old) ? 'up' : 'down';
    if (!ROLL_READY || !old || old.length !== text.length || matchMedia('(prefers-reduced-motion:reduce)').matches || !el.offsetParent){ el.textContent = text; return; }
    el.innerHTML = '<bdi class="rl" dir="ltr">' + [...text].map((ch, i) => ch === old[i] || !/[۰-۹0-9]/.test(ch) ? ch
      : `<span class="roll ${dir}"><span class="rd">${dir === 'up' ? old[i] : ch}</span><span class="rd">${dir === 'up' ? ch : old[i]}</span></span>`).join('') + '</bdi>';   // isolated LTR: the digits keep their order
    clearTimeout(el._rollT); el._rollT = setTimeout(() => { if (el.dataset.rv === text) el.textContent = text; }, 460);   // at rest: plain text again (no gaps)
  }
  function tick(scale = 1){
    for (const [k, m] of Object.entries(MARKET)){
      if (Math.random() < .45 && scale === 1) continue;
      const nv = Math.max(m.step, Math.round(m.v * (1 + (Math.random() - .5) * .0016 * scale) / m.step) * m.step);
      const dir = nv > m.v ? 'up' : nv < m.v ? 'down' : null; m.v = nv;
      const pct = (m.v / m.open - 1) * 100;
      $$(`[data-price="${k}"]`).forEach(el => {
        rollTo(el, fmtNum(m.v, m.dec), dir);
        if (dir){ el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add('flash-' + dir); setTimeout(() => el.classList.remove('flash-' + dir), 900); }
      });
      $$(`[data-chg="${k}"]`).forEach(el => {
        rollTo(el, fmtNum(Math.abs(pct), 2) + '٪');
        if (el.classList.contains('chg')){ el.classList.toggle('up', pct >= 0); el.classList.toggle('down', pct < 0); }
      });
      $$(`[data-tri="${k}"]`).forEach(el => { el.classList.toggle('up', pct >= 0); el.classList.toggle('down', pct < 0); });
      $$(`.pct[data-chg="${k}"]`).forEach(el => { el.classList.toggle('up', pct >= 0); el.classList.toggle('down', pct < 0); });
    }
  }
  setInterval(() => { if (state.screen === 'home') tick(); else if (state.screen === 'trade'){ tick(); renderTrade(); } else if (state.screen === 'wallet'){ tick(); renderWallet(); } else if (state.screen === 'price'){ tick(); $('#pdPrice').textContent = fmtNum(MARKET[pdKey].v, MARKET[pdKey].dec); } }, 3500);
  /* ---------- pull to refresh (reusable: attachPTR(scroller, indicator, onRefresh)) ---------- */
  function attachPTR(sc, ind, onRefresh){
    const MAX = 110, TRIGGER = 72, arc = ind.querySelector('.ptr-arc');
    let startY = null, pull = 0, busy = false, pid = null;
    const resist = d => MAX * (1 - Math.exp(-d / (MAX * 1.4)));         // rubber-band
    function paint(){
      sc.style.transform = pull ? `translateY(${pull}px)` : '';
      const p = Math.min(1, pull / TRIGGER);
      ind.style.opacity = busy ? 1 : p;
      ind.style.transform = `translateY(${busy ? 0 : Math.min(0, pull - TRIGGER) * .3}px) scale(${.6 + .4 * p}) rotate(${pull * 2.2}deg)`;
      arc.setAttribute('stroke-dasharray', busy ? '28 100' : `${Math.round(p * 82)} 100`);
    }
    function settle(to){
      sc.classList.add('settling'); ind.classList.add('settling');
      pull = to; paint();
      setTimeout(() => { sc.classList.remove('settling'); ind.classList.remove('settling'); }, 360);
    }
    function begin(y){ if (busy || sc.scrollTop > 0) return; startY = y; pull = 0; }
    function move(y, e){
      if (startY === null) return;
      const d = (y - startY) / (fitScale || 1);
      if (d <= 0){ if (pull){ pull = 0; paint(); } return; }
      if (e && e.cancelable) e.preventDefault();
      pull = resist(d); paint();
    }
    async function end(){
      if (startY === null) return;
      startY = null;
      if (pull >= TRIGGER * .92){
        busy = true; ind.classList.add('refreshing'); settle(56);
        await onRefresh(); await wait(250);
        busy = false; ind.classList.remove('refreshing'); settle(0);
      } else settle(0);
    }
    // touch (phones / PWA)
    sc.addEventListener('touchstart', e => begin(e.touches[0].clientY), { passive:true });
    sc.addEventListener('touchmove',  e => move(e.touches[0].clientY, e), { passive:false });
    sc.addEventListener('touchend', end); sc.addEventListener('touchcancel', end);
    // mouse drag (desktop preview)
    sc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0){ pid = e.pointerId; begin(e.clientY); } });
    addEventListener('pointermove', e => { if (e.pointerId === pid) move(e.clientY, null); });
    addEventListener('pointerup', e => { if (e.pointerId === pid){ pid = null; end(); } });
  }
  attachPTR($('#homeScroll'), $('#homePtr'), async () => { await wait(900); tick(2); });
  $$('.tab:not(.soon)').forEach(t => t.addEventListener('click', () => $('#homeScroll').scrollTo({ top:0, behavior:'smooth' })));

  $('#logoutBtn').addEventListener('click', () => {
    closeModal(accountModal);
    // logged out → stay on home as a guest
    resetAuth();
    state.loggedIn = false; device.classList.remove('logged-in');
    $$('.home-scroll').forEach(s => s.scrollTo({ top:0 }));
    caption(); renderTrade();
    showToast('<span>از حساب خارج شدید</span>');
  });



  /* =====================================================================
     7) TABS + BOTTOM NAV v2 (home ⇄ buy/sell ⇄ wallet ⇄ profile)
     ===================================================================== */
  const ICONS = {           // Iconsax: outline when idle, bold when active
    home:   ['<svg class="ico ic-l" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 10.85C21.25 9.84194 20.7867 8.89935 19.9971 8.28068L13.999 3.61173C12.83 2.70323 11.1796 2.70291 10.0107 3.61173L4.01074 8.28165L4.00977 8.28263C3.21242 8.90098 2.75002 9.84256 2.75 10.85V18.0004C2.75017 19.796 4.20432 21.2504 6 21.2504H18C19.7957 21.2504 21.2498 19.796 21.25 18.0004V10.85ZM22.75 18.0004C22.7498 20.6245 20.6241 22.7504 18 22.7504H6C3.37589 22.7504 1.25017 20.6245 1.25 18.0004V10.85C1.25002 9.37806 1.92702 7.99969 3.08887 7.09806L9.08887 2.42814C10.7461 1.13926 13.0596 1.09877 14.7578 2.30704L14.9209 2.42814L20.9209 7.09806L20.9229 7.10001C22.073 8.00131 22.75 9.37829 22.75 10.85V18.0004Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15 16.25C15.4142 16.25 15.75 16.5858 15.75 17C15.75 17.4142 15.4142 17.75 15 17.75H9C8.58579 17.75 8.25 17.4142 8.25 17C8.25 16.5858 8.58579 16.25 9 16.25H15Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', '<svg class="ico ic-b" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.46 7.68969L14.46 3.01969C13.02 1.89969 10.99 1.89969 9.55 3.01969L3.55 7.68969C2.57 8.44969 2 9.60969 2 10.8497V17.9997C2 20.2097 3.79 21.9997 6 21.9997H18C20.21 21.9997 22 20.2097 22 17.9997V10.8497C22 9.60969 21.43 8.44969 20.46 7.68969ZM15 17.7497H9C8.59 17.7497 8.25 17.4097 8.25 16.9997C8.25 16.5897 8.59 16.2497 9 16.2497H15C15.41 16.2497 15.75 16.5897 15.75 16.9997C15.75 17.4097 15.41 17.7497 15 17.7497Z" fill="currentColor"/></svg>'],
    trade:  ['<svg class="ico ic-l" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.9694 14.4597C20.262 14.1669 20.7369 14.1663 21.03 14.4587C21.3232 14.7513 21.3236 15.227 21.031 15.5202L16.0212 20.5397C15.7286 20.8329 15.2529 20.8333 14.9597 20.5407C14.6668 20.2482 14.6664 19.7733 14.9587 19.4802L19.9694 14.4597Z" fill="currentColor"/> <path d="M20.4999 14.2399C20.9142 14.2399 21.2499 14.5757 21.2499 14.9899C21.2499 15.4041 20.9142 15.7399 20.4999 15.7399H3.49994C3.08573 15.7399 2.74994 15.4041 2.74994 14.9899C2.74994 14.5757 3.08573 14.2399 3.49994 14.2399H20.4999Z" fill="currentColor"/> <path d="M7.97944 3.45966C8.27205 3.16691 8.74693 3.1663 9.03998 3.45868C9.33317 3.75129 9.33356 4.22702 9.04096 4.52021L4.03119 9.53974C3.73859 9.83292 3.26286 9.83332 2.96967 9.54072C2.67683 9.24816 2.6764 8.77328 2.96869 8.48017L7.97944 3.45966Z" fill="currentColor"/> <path d="M20.4999 8.25993C20.9142 8.25993 21.2499 8.59572 21.2499 9.00993C21.2499 9.42415 20.9142 9.75993 20.4999 9.75993H3.49994C3.08573 9.75993 2.74994 9.42415 2.74994 9.00993C2.74994 8.59572 3.08573 8.25993 3.49994 8.25993H20.4999Z" fill="currentColor"/></svg>', '<svg class="ico ic-b" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.9694 14.4597C20.262 14.1669 20.7369 14.1663 21.03 14.4587C21.3232 14.7513 21.3236 15.227 21.031 15.5202L16.0212 20.5397C15.7286 20.8329 15.2529 20.8333 14.9597 20.5407C14.6668 20.2482 14.6664 19.7733 14.9587 19.4802L19.9694 14.4597Z" fill="currentColor"/> <path d="M20.4999 14.2399C20.9142 14.2399 21.2499 14.5757 21.2499 14.9899C21.2499 15.4041 20.9142 15.7399 20.4999 15.7399H3.49994C3.08573 15.7399 2.74994 15.4041 2.74994 14.9899C2.74994 14.5757 3.08573 14.2399 3.49994 14.2399H20.4999Z" fill="currentColor"/> <path d="M7.97944 3.45966C8.27205 3.16691 8.74693 3.1663 9.03998 3.45868C9.33317 3.75129 9.33356 4.22702 9.04096 4.52021L4.03119 9.53974C3.73859 9.83292 3.26286 9.83332 2.96967 9.54072C2.67683 9.24816 2.6764 8.77328 2.96869 8.48017L7.97944 3.45966Z" fill="currentColor"/> <path d="M20.4999 8.25993C20.9142 8.25993 21.2499 8.59572 21.2499 9.00993C21.2499 9.42415 20.9142 9.75993 20.4999 9.75993H3.49994C3.08573 9.75993 2.74994 9.42415 2.74994 9.00993C2.74994 8.59572 3.08573 8.25993 3.49994 8.25993H20.4999Z" fill="currentColor"/></svg>'],
    wallet: ['<svg class="ico ic-l" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.75 11.5098C20.7499 9.8542 19.3958 8.50016 17.7402 8.50003H6.25977C4.60417 8.50016 3.25013 9.8542 3.25 11.5098V18.2403C3.25013 19.8959 4.60417 21.2499 6.25977 21.25H17.7402C19.3958 21.2499 20.7499 19.8959 20.75 18.2403V17.7998H19.5996C18.1888 17.7996 16.8195 16.7671 16.6924 15.2422C16.6182 14.4329 16.9042 13.6727 17.4111 13.1211L17.5156 13.0137C18.0267 12.4958 18.7259 12.2002 19.4805 12.2002H20.75V11.5098ZM22.25 12.9502C22.2499 13.3644 21.9142 13.7002 21.5 13.7002H19.4805C19.1214 13.7002 18.805 13.8393 18.5771 14.0733C18.5728 14.0778 18.568 14.0826 18.5635 14.0869C18.2977 14.3465 18.1493 14.7161 18.1865 15.1084L18.1875 15.1182C18.2407 15.7529 18.8509 16.2996 19.5996 16.2998H21.5C21.9142 16.2998 22.2499 16.6357 22.25 17.0498V18.2403C22.2499 20.7243 20.2243 22.7499 17.7402 22.75H6.25977C3.77574 22.7499 1.75013 20.7243 1.75 18.2403V11.5098C1.75013 9.02578 3.77574 7.00016 6.25977 7.00003H17.7402C20.2243 7.00016 22.2499 9.02578 22.25 11.5098V12.9502Z" fill="currentColor"/> <path d="M14.0996 7.74973V3.94992C14.0995 3.14248 13.293 2.58863 12.5459 2.8718L4.60547 5.8718C3.78854 6.18093 3.25 6.96089 3.25 7.84055V12.4099C3.25 12.8241 2.91421 13.1599 2.5 13.1599C2.08579 13.1599 1.75 12.8241 1.75 12.4099V7.84055C1.75 6.34033 2.67134 4.99943 4.07422 4.46848L12.0146 1.46848L12.1768 1.41281C13.8609 0.892722 15.5995 2.15535 15.5996 3.94992V7.74973C15.5996 8.16394 15.2638 8.49973 14.8496 8.49973C14.4356 8.49952 14.0996 8.16381 14.0996 7.74973Z" fill="currentColor"/> <path d="M21.8086 13.9698C21.8084 13.8511 21.7246 13.7375 21.5918 13.7071L21.5322 13.7002H19.4785C19.1196 13.7003 18.8049 13.8394 18.5771 14.0733C18.5728 14.0778 18.568 14.0826 18.5635 14.0869C18.3308 14.3142 18.1868 14.6256 18.1797 14.9629L18.1855 15.1094L18.1875 15.1182C18.2407 15.7529 18.8509 16.2996 19.5996 16.2998H21.54C21.7025 16.2901 21.8086 16.1638 21.8086 16.0303V13.9698ZM23.3086 16.0303C23.3086 16.9944 22.5387 17.7656 21.5859 17.7998H19.5996C18.1888 17.7996 16.8195 16.7671 16.6924 15.2422C16.6182 14.4329 16.9042 13.6727 17.4111 13.1211L17.5156 13.0137C18.0266 12.496 18.7242 12.2003 19.4785 12.2002H21.5859C22.5386 12.2344 23.3084 13.0058 23.3086 13.9698V16.0303Z" fill="currentColor"/> <path d="M14 11.25C14.4142 11.25 14.75 11.5858 14.75 12C14.75 12.4142 14.4142 12.75 14 12.75H7C6.58579 12.75 6.25 12.4142 6.25 12C6.25 11.5858 6.58579 11.25 7 11.25H14Z" fill="currentColor"/></svg>', '<svg class="ico ic-b" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.85 3.9498V7.7498H13.35V3.9498C13.35 3.6798 13.11 3.5498 12.95 3.5498C12.9 3.5498 12.85 3.5598 12.8 3.5798L4.87 6.56981C4.34 6.7698 4 7.2698 4 7.8398V8.5098C3.09 9.1898 2.5 10.2798 2.5 11.5098V7.8398C2.5 6.6498 3.23 5.5898 4.34 5.1698L12.28 2.1698C12.5 2.0898 12.73 2.0498 12.95 2.0498C13.95 2.0498 14.85 2.8598 14.85 3.9498Z" fill="currentColor"/> <path d="M21.5002 14.5V15.5C21.5002 15.77 21.2902 15.99 21.0102 16H19.5502C19.0202 16 18.5402 15.61 18.5002 15.09C18.4702 14.78 18.5902 14.49 18.7902 14.29C18.9702 14.1 19.2202 14 19.4902 14H21.0002C21.2902 14.01 21.5002 14.23 21.5002 14.5Z" fill="currentColor"/> <path d="M19.48 12.95H20.5C21.05 12.95 21.5 12.5 21.5 11.95V11.51C21.5 9.44 19.81 7.75 17.74 7.75H6.26C5.41 7.75 4.63 8.0298 4 8.5098C3.09 9.1898 2.5 10.2798 2.5 11.5098V18.24C2.5 20.31 4.19 22 6.26 22H17.74C19.81 22 21.5 20.31 21.5 18.24V18.05C21.5 17.5 21.05 17.05 20.5 17.05H19.63C18.67 17.05 17.75 16.46 17.5 15.53C17.29 14.77 17.54 14.04 18.04 13.55C18.41 13.17 18.92 12.95 19.48 12.95ZM14 12.75H7C6.59 12.75 6.25 12.41 6.25 12C6.25 11.59 6.59 11.25 7 11.25H14C14.41 11.25 14.75 11.59 14.75 12C14.75 12.41 14.41 12.75 14 12.75Z" fill="currentColor"/></svg>'],
  };
  const TAB_LIST = [['home','صفحه اصلی'],['trade','خرید و فروش'],['wallet','کیف پول']];   // settings moved to the profile menu (home header)
  const TICK_ITEMS = [['gold','طلای ۱۸ عیار','تومان',0],['silver','نقره','تومان',0]];   // ticker: gold & silver only
  function navHTML(withTicker, withSupport){
    const items = TICK_ITEMS.map(([k, n, u]) => `<button type="button" class="tk" data-asset="${k}" aria-label="قیمت ${n}"><span class="tri" data-tri="${k}"></span><span class="tk-name">${n}</span><b data-price="${k}"></b><span class="tk-unit">${u}</span></button>`).join('').repeat(3);   // repeated so the loop never shows a gap
    const tabs = TAB_LIST.map(([k, n]) => `<button type="button" class="tab2" data-tab="${k}">${ICONS[k][0]}${ICONS[k][1]}<span>${n}</span></button>`).join('');
    return `<div class="pblur" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      ${withTicker ? `<div class="ticker" aria-label="قیمت‌های زرپین"><div class="ticker-track">${items}${items}</div></div>` : ''}
      ${withSupport ? '<button type="button" class="fab-support soon" aria-label="پشتیبانی"><svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.57996 18.1699H4.25C2.73 18.1699 1.5 16.9399 1.5 15.4199V12.9199C1.5 11.3999 2.73 10.1699 4.25 10.1699H4.57996C6.09996 10.1699 7.32996 11.3999 7.32996 12.9199V15.4199C7.32996 16.9299 6.09996 18.1699 4.57996 18.1699ZM4.25 11.6699C3.56 11.6699 3 12.2299 3 12.9199V15.4199C3 16.1099 3.56 16.6699 4.25 16.6699H4.57996C5.26996 16.6699 5.82996 16.1099 5.82996 15.4199V12.9199C5.82996 12.2299 5.26996 11.6699 4.57996 11.6699H4.25Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M19.5798 11.6698C19.1698 11.6698 18.8298 11.3298 18.8298 10.9198V9.83977C18.8298 6.06977 15.7699 3.00977 11.9999 3.00977C8.22988 3.00977 5.16992 6.06977 5.16992 9.83977V10.9198C5.16992 11.3298 4.82992 11.6698 4.41992 11.6698C4.00992 11.6698 3.66992 11.3298 3.66992 10.9198V9.83977C3.66992 5.24977 7.40988 1.50977 11.9999 1.50977C16.5899 1.50977 20.3298 5.24977 20.3298 9.83977V10.9198C20.3298 11.3298 19.9998 11.6698 19.5798 11.6698Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.1602 22.4997H13.0801C12.6701 22.4997 12.3301 22.1597 12.3301 21.7497C12.3301 21.3397 12.6701 20.9997 13.0801 20.9997H14.1602C16.3702 20.9997 18.3001 19.4297 18.7301 17.2597C18.8101 16.8497 19.2101 16.5897 19.6101 16.6697C20.0101 16.7497 20.2801 17.1497 20.2001 17.5497C19.6301 20.4197 17.0902 22.4997 14.1602 22.4997Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M19.7499 18.1699H19.4199C17.8999 18.1699 16.6699 16.9399 16.6699 15.4199V12.9199C16.6699 11.3999 17.8999 10.1699 19.4199 10.1699H19.7499C21.2699 10.1699 22.4999 11.3999 22.4999 12.9199V15.4199C22.4999 16.9299 21.2699 18.1699 19.7499 18.1699ZM19.4199 11.6699C18.7299 11.6699 18.1699 12.2299 18.1699 12.9199V15.4199C18.1699 16.1099 18.7299 16.6699 19.4199 16.6699H19.7499C20.4399 16.6699 20.9999 16.1099 20.9999 15.4199V12.9199C20.9999 12.2299 20.4399 11.6699 19.7499 11.6699H19.4199Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button>' : ''}
      <nav class="tabbar2" aria-label="منوی اصلی"><span class="glass"></span>${tabs}</nav>`;
  }
  $$('.nav2').forEach(n => { n.innerHTML = navHTML(!!n.closest('#screenHome2'), !!n.closest('.home')); n.classList.toggle('has-ticker', !!n.closest('#screenHome2')); });   // support FAB: home only   // price ticker = a home widget, not part of the tab bar
  // tapping a price in the ticker opens that asset's price page
  $$('.nav2 .ticker').forEach(t => t.addEventListener('click', e => { const b = e.target.closest('.tk'); if (b) openPrice(b.dataset.asset); }));
  function fillPrices(){
    for (const [k, m] of Object.entries(MARKET)){
      const pct = (m.v / m.open - 1) * 100;
      $$(`[data-price="${k}"]`).forEach(el => { if (!el.textContent){ el.textContent = fmtNum(m.v, m.dec); el.dataset.rv = el.textContent; } });
      $$(`[data-tri="${k}"]`).forEach(el => { el.classList.toggle('up', pct >= 0); el.classList.toggle('down', pct < 0); });
    }
  }

  // glass pill: springs from the previous tab to the new one, stretching mid-way
  let lastTab = 'home';
  function placeGlass(nav, key, fromKey){
    const glass = nav.querySelector('.glass'), to = nav.querySelector(`[data-tab="${key}"]`);
    if (!glass || !to) return;
    const x1 = to.offsetLeft, w = to.offsetWidth;
    glass.style.width = w + 'px';
    const from = fromKey && nav.querySelector(`[data-tab="${fromKey}"]`);
    if (!from || from === to || matchMedia('(prefers-reduced-motion:reduce)').matches){ glass.style.transform = `translateX(${x1}px)`; return; }
    const x0 = from.offsetLeft, mid = (x0 + x1) / 2;
    glass.animate([
      { transform:`translateX(${x0}px) scale(1,1)` },
      { transform:`translateX(${mid}px) scale(1.22,.9)`, offset:.45 },
      { transform:`translateX(${x1}px) scale(.97,1.03)`, offset:.8 },
      { transform:`translateX(${x1}px) scale(1,1)` },
    ], { duration:560, easing:'cubic-bezier(.25,.9,.3,1)' });
    glass.style.transform = `translateX(${x1}px)`;
  }
  function markTabs(){
    const cur = ['home','trade','wallet'].includes(state.screen) ? state.screen : lastTab;
    $$('.tabbar .tab, .tabbar2 .tab2').forEach(t => {
      const on = t.dataset.tab === cur; t.classList.toggle('on', on);
      on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
    });
    $$('.tabbar2').forEach(nav => placeGlass(nav, cur, cur !== lastTab ? lastTab : null));
    lastTab = cur;
  }
  const scrollerOf = name => screens[name] && screens[name].querySelector('.home-scroll, .trade-body');
  function switchTab(name){
    if (state.screen === name){ const s = scrollerOf(name); s && s.scrollTo({ top:0, behavior:'smooth' }); return; }
    closeKb();
    setPos(state.screen, 'next', false); setPos(name, 'current', false);
    state.screen = name; markTabs(); caption(); syncUrl();
    if (name === 'trade') renderTrade();
  }
  function onTab(e){
    const t = e.target.closest('.tab, .tab2'); if (!t) return;
    const k = t.dataset.tab;
    if (k === 'home' || k === 'trade') return switchTab(k);     // guests can browse buy/sell too
    if (!state.loggedIn) return openLogin();
    if (k === 'wallet'){ renderWallet(); }
    switchTab(k);
  }
  $$('.tabbar, .tabbar2').forEach(nav => nav.addEventListener('click', onTab));
  $$('#homeCta, .home-cta').forEach(b => b.addEventListener('click', () => switchTab('trade')));

  /* ---------- home v2 ---------- */
  // header gets its divider once content scrolls under it
  $('#home2Scroll').addEventListener('scroll', e => $('#home2Header').classList.toggle('scrolled', e.target.scrollTop > 4), { passive:true });
  // live-price cards with sparklines → tap opens that asset's price page
  const NEW_TAG = '<em class="new-tag">جدید</em>';
  const ASSETS = {
    gold:  { name:'طلای ۱۸ عیار', unit:'تومان', cta:'خرید طلا' },
    silver:{ name:'نقره',          unit:'تومان', cta:'خرید نقره', isNew:true },
    xau:   { name:'انس طلا',       unit:'دلار' },
    xag:   { name:'انس نقره',      unit:'دلار' },
    mzn:   { name:'مظنه',          unit:'تومان' },
  };
  function seeded(seed){ let s = 0; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function series(key, range, n = 48){
    const m = MARKET[key], rnd = seeded(key + range), vol = { d:.004, w:.01, m:.025, y:.08 }[range];
    const pts = [m.open]; for (let i = 1; i < n; i++) pts.push(pts[i - 1] * (1 + (rnd() - .5) * vol));
    const k = m.v / pts[n - 1]; return pts.map(p => p * k);          // end exactly at the live price
  }
  function sparkSVG(key){
    const pts = series(key, 'd', 16), lo = Math.min(...pts), hi = Math.max(...pts), up = MARKET[key].v >= MARKET[key].open;
    const xy = pts.map((p, i) => [i / (pts.length - 1) * 62, 40 - (p - lo) / ((hi - lo) || 1) * 34]);
    const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const c = up ? tok('--green-600') : tok('--red-500'), id = 'sg' + key;
    return `<svg viewBox="0 0 62 44" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L62 44 L0 44 Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function renderMarketCards(){
    const html = Object.entries(ASSETS).map(([k, a]) => {
      const m = MARKET[k], pct = (m.v / m.open - 1) * 100;
      return `<button type="button" class="mk2" data-asset="${k}"><span class="n">${a.name}${a.isNew ? NEW_TAG : ''}</span><span class="pct ${pct >= 0 ? 'up' : 'down'}" data-chg="${k}">${fmtNum(Math.abs(pct), 2)}٪</span>
        <span class="v"><b data-price="${k}">${fmtNum(m.v, m.dec)}</b><span>${a.unit}</span></span>${sparkSVG(k)}</button>`;
    }).join('');
    $$('.mk-row').forEach(r => { r.innerHTML = html; });
  }
  renderMarketCards();
  // ---------- old home (current app): metal cards, market cards, one banner carousel ----------
  function renderH1(){
    ['gold', 'silver'].forEach(k => { const m = MARKET[k], pct = (m.v / m.open - 1) * 100;
      $$(`.h1-metal [data-price="${k}"]`).forEach(el => el.textContent = fmtNum(m.v, m.dec));
      $$(`.h1-metal [data-chg="${k}"]`).forEach(el => { el.textContent = fmtNum(Math.abs(pct), 2) + '٪'; el.classList.toggle('up', pct >= 0); el.classList.toggle('down', pct < 0); }); });
    $('#h1Mk').innerHTML = ['xau', 'xag', 'mzn'].map(k => { const a = ASSETS[k], m = MARKET[k], pct = (m.v / m.open - 1) * 100;
      return `<button type="button" class="h1-mkc" data-asset="${k}"><span class="n">${a.name}</span><b data-price="${k}">${fmtNum(m.v, m.dec)}</b><span class="u">${a.unit}</span><span class="pct ${pct >= 0 ? 'up' : 'down'}" data-chg="${k}">${fmtNum(Math.abs(pct), 2)}٪</span></button>`; }).join('');
  }
  renderH1();
  $$('.h1-metal').forEach(b => b.addEventListener('click', () => openPrice(b.dataset.asset)));
  $('#h1Mk').addEventListener('click', e => { const c = e.target.closest('.h1-mkc'); if (c) openPrice(c.dataset.asset); });
  const car1 = $('#carousel1');
  const car1Slides = () => [...car1.children].filter(el => el.offsetParent !== null);
  function h1Dots(){ const n = car1Slides().length, i = car1Idx(); $('#cDots1').innerHTML = Array.from({ length:n }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join(''); }
  const car1Idx = () => { const sl = car1Slides(); if (!sl.length) return 0; return Math.min(sl.length - 1, Math.round(Math.abs(car1.scrollLeft) / (sl[0].offsetWidth + 10))); };
  car1.addEventListener('scroll', () => { const i = car1Idx(); $$('#cDots1 i').forEach((d, n) => d.classList.toggle('on', n === i)); }, { passive:true });
  setInterval(() => {
    if (state.screen !== 'home' || screens.home !== $('#screenHome')) return;
    const sl = car1Slides(); if (sl.length < 2) return;
    const el = sl[(car1Idx() + 1) % sl.length];
    car1.scrollTo({ left: el.offsetLeft - (car1.clientWidth - el.offsetWidth) / 2, behavior:'smooth' });
  }, 5000);
  requestAnimationFrame(h1Dots);
  $$('.mk-row').forEach(r => r.addEventListener('click', e => { const c = e.target.closest('.mk2'); if (c) openPrice(c.dataset.asset); }));
  $('#campBanner').addEventListener('click', () => { setSide('buy'); switchTab('trade'); });
  $$('[data-qa="buy"]').forEach(b => b.addEventListener('click', () => { setSide('buy'); switchTab('trade'); }));
  // carousel: dots follow the scroll, auto-advances every 5 s
  const car = $('#carousel'), dots = $$('#cDots i');
  const carIdx = () => Math.round(Math.abs(car.scrollLeft) / (car.firstElementChild.offsetWidth + 10));
  car.addEventListener('scroll', () => { const i = carIdx(); dots.forEach((d, n) => d.classList.toggle('on', n === i)); }, { passive:true });
  setInterval(() => {
    if (state.screen !== 'home' || screens.home !== $('#screenHome2')) return;
    const i = (carIdx() + 1) % car.children.length, el = car.children[i];
    car.scrollTo({ left: el.offsetLeft - (car.clientWidth - el.offsetWidth) / 2, behavior:'smooth' });
  }, 5000);
  attachPTR($('#home2Scroll'), $('#home2Ptr'), async () => { await wait(900); tick(2); renderMarketCards(); });


  /* ---------- service tiles (old home): any count; rows of 3, or rows of 2 when that fits better ---------- */
  const TILE_ICONS = {
    credit:  '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.25" y="5.25" width="17.5" height="15.5" rx="3"/><path d="M3.25 9.75h17.5M8 3.25v3.5M16 3.25v3.5"/><path d="M9 15.5 11 13.5h3l1.5 2H9Z"/></svg>',
    loan:    '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.75" y="6.75" width="18.5" height="11" rx="2.5"/><circle cx="12" cy="12.25" r="2.25"/><path d="M6 9.75v5M18 9.75v5"/><path d="M5.5 20.5h13"/></svg>',
    invite:  '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.00024 1.25C11.8643 1.25023 14.1897 3.57636 14.1897 6.44043V6.44336C14.1779 9.24364 11.9705 11.5255 9.18481 11.6191C9.15157 11.6202 9.11831 11.6195 9.08521 11.6162C9.03698 11.6114 8.9649 11.6111 8.89771 11.6172C8.86687 11.62 8.83588 11.6202 8.80493 11.6191C6.01987 11.5255 3.81004 9.24361 3.80981 6.44043C3.80981 3.57732 6.12493 1.25 9.00024 1.25ZM5.30981 6.44043C5.31004 8.43248 6.8735 10.0461 8.84204 10.1191C8.94145 10.1133 9.04451 10.1134 9.1438 10.1191C11.1125 10.0481 12.6795 8.43529 12.6897 6.44043L12.6848 6.25C12.5857 4.30243 10.9721 2.75023 9.00024 2.75C6.95556 2.75 5.30981 4.40354 5.30981 6.44043Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M19.1597 7.5C19.1597 5.98282 17.9341 4.75 16.4097 4.75C15.9955 4.74994 15.6597 4.41417 15.6597 4C15.6597 3.58583 15.9955 3.25006 16.4097 3.25C18.7653 3.25 20.6597 5.15718 20.6597 7.5C20.6597 9.79544 18.8387 11.664 16.5679 11.749C16.5275 11.7505 16.4869 11.7492 16.4468 11.7441C16.4318 11.7423 16.4013 11.7409 16.3628 11.7451C15.9512 11.7909 15.5805 11.4946 15.5347 11.083C15.489 10.6714 15.7852 10.3007 16.1968 10.2549C16.3046 10.2429 16.4172 10.242 16.5288 10.249C17.99 10.1853 19.1597 8.97878 19.1597 7.5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M9.17188 12.4375C11.0993 12.4375 13.0647 12.9215 14.584 13.9355C15.9505 14.8447 16.7344 16.1194 16.7344 17.4912C16.7344 18.7769 16.047 19.9795 14.8359 20.8779L14.5869 21.0537C13.0628 22.0735 11.094 22.5595 9.16504 22.5596C7.23596 22.5596 5.2664 22.0736 3.74219 21.0537C2.37709 20.1447 1.59483 18.87 1.59473 17.499C1.59473 16.1277 2.37692 14.8505 3.74219 13.9365L3.74512 13.9346C5.27345 12.9212 7.24357 12.4376 9.17188 12.4375ZM9.17188 13.9375C7.47044 13.9376 5.8057 14.369 4.57422 15.1855C3.52171 15.8912 3.09473 16.7435 3.09473 17.499C3.09482 18.2074 3.46992 18.9993 4.38477 19.6729L4.5752 19.8057L4.57715 19.8066C5.80291 20.6267 7.46423 21.0596 9.16504 21.0596C10.8658 21.0595 12.5272 20.6268 13.7529 19.8066C14.8073 19.1007 15.2344 18.2473 15.2344 17.4912C15.2344 16.7355 14.8073 15.8854 13.7539 15.1846L13.7529 15.1836C12.5325 14.3686 10.8736 13.9375 9.17188 13.9375Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M17.6385 13.8349C17.7296 13.431 18.131 13.1775 18.535 13.2685C19.3229 13.4461 20.0961 13.7629 20.7488 14.2597C21.6915 14.9667 22.2195 15.9531 22.2195 16.9951C22.2195 18.037 21.6925 19.0234 20.7498 19.7304L20.7488 19.7295C20.0882 20.2348 19.3037 20.5654 18.493 20.7343C18.0876 20.8188 17.6899 20.5586 17.6053 20.1533C17.5208 19.7479 17.781 19.3502 18.1863 19.2656C18.8125 19.1351 19.3847 18.8866 19.8426 18.5351L19.8494 18.5302C20.4667 18.0673 20.7195 17.5031 20.7195 16.9951C20.7195 16.487 20.4667 15.9229 19.8494 15.4599L19.8445 15.456C19.3986 15.1155 18.8344 14.8733 18.2049 14.7314C17.8008 14.6403 17.5474 14.239 17.6385 13.8349Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>',
    profit:  '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 6.75C11.59 6.75 11.25 6.41 11.25 6V5C11.25 4.59 11.59 4.25 12 4.25C12.41 4.25 12.75 4.59 12.75 5V6C12.75 6.41 12.41 6.75 12 6.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12 13.75C11.59 13.75 11.25 13.41 11.25 13V12C11.25 11.59 11.59 11.25 12 11.25C12.41 11.25 12.75 11.59 12.75 12V13C12.75 13.41 12.41 13.75 12 13.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.5902 12.7498H11.5002C10.7302 12.7498 10.0302 12.3498 9.62023 11.6698C9.41023 11.3198 9.52023 10.8498 9.87023 10.6398C10.2202 10.4298 10.6902 10.5398 10.9002 10.8898C10.9602 10.9998 11.1502 11.2498 11.4902 11.2498H12.5802C12.9402 11.2498 13.2302 10.9598 13.2302 10.5998C13.2302 10.2998 13.0302 10.0398 12.7402 9.96977L10.8602 9.49977C9.90023 9.24977 9.24023 8.39977 9.24023 7.40977C9.24023 6.21977 10.2102 5.25977 11.3902 5.25977H12.4802C13.2402 5.25977 13.9402 5.65977 14.3502 6.32977C14.5702 6.67977 14.4602 7.13977 14.1102 7.35977C13.7602 7.57977 13.3002 7.46977 13.0802 7.11977C13.0102 7.00977 12.8202 6.76977 12.4802 6.76977H11.3902C11.0302 6.76977 10.7402 7.05977 10.7402 7.41977C10.7402 7.71977 10.9402 7.97977 11.2302 8.04977L13.1002 8.51977C14.0602 8.74977 14.7302 9.60977 14.7302 10.6098C14.7302 11.7998 13.7602 12.7598 12.5802 12.7598L12.5902 12.7498Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12 16.75C10.4 16.75 8.88 16.27 7.58 15.36C5.58 13.97 4.33 11.69 4.26 9.27C4.26 9.23 4.25 9.11 4.25 9C4.25 4.73 7.73 1.25 12 1.25C16.27 1.25 19.75 4.73 19.75 9C19.75 9.11 19.75 9.23 19.73 9.34C19.66 11.7 18.42 13.97 16.41 15.37C15.12 16.27 13.59 16.75 11.99 16.75H12ZM12 2.75C8.55 2.75 5.75 5.55 5.75 9C5.75 9.05 5.75 9.1 5.75 9.15C5.82 11.17 6.82 13.01 8.43 14.13C10.52 15.59 13.47 15.59 15.55 14.13C17.17 13.01 18.17 11.17 18.23 9.22C18.24 9.1 18.23 9.04 18.23 8.99C18.23 5.54 15.43 2.74 11.98 2.74L12 2.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.9999 22.7499C13.8299 22.7499 12.7099 22.4999 11.6699 21.9999C11.4099 21.8699 11.2399 21.6099 11.2499 21.3199C11.2599 21.0299 11.4199 20.7699 11.6799 20.6499C13.8799 19.6099 15.2499 17.4499 15.2499 15.0099C15.2499 14.9599 15.2499 14.8999 15.2499 14.8499C15.2199 14.5699 15.3399 14.2999 15.5699 14.1399C17.1899 13.0199 18.1899 11.1799 18.2499 9.2299C18.2499 8.9599 18.4199 8.7099 18.6599 8.5799C18.9099 8.4599 19.1999 8.4799 19.4199 8.6299C21.5099 10.0699 22.7499 12.4499 22.7499 14.9999C22.7499 19.2699 19.2699 22.7499 14.9999 22.7499ZM13.7499 21.1299C14.1599 21.2099 14.5699 21.2499 14.9999 21.2499C18.4499 21.2499 21.2499 18.4499 21.2499 14.9999C21.2499 13.3899 20.6299 11.8699 19.5499 10.7199C19.1599 12.4499 18.1699 14.0199 16.7399 15.1199C16.6999 17.5299 15.5899 19.6999 13.7399 21.1199L13.7499 21.1299Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M9 22.7505C4.73 22.7505 1.25 19.2704 1.25 15.0004C1.25 12.4604 2.5 10.0804 4.58 8.63045C4.81 8.47045 5.1 8.45045 5.34 8.58045C5.59 8.70045 5.74 8.95045 5.75 9.23045C5.81 11.1804 6.81 13.0204 8.43 14.1404C10.52 15.6004 13.47 15.6004 15.55 14.1404C15.77 13.9904 16.04 13.9604 16.29 14.0704C16.53 14.1804 16.7 14.4004 16.73 14.6604C16.74 14.7704 16.75 14.8904 16.75 15.0004C16.75 18.0304 15.05 20.7104 12.32 22.0005C11.29 22.5005 10.17 22.7505 9 22.7505ZM4.45 10.7204C3.37 11.8704 2.75 13.3904 2.75 15.0004C2.75 18.4504 5.55 21.2505 9 21.2505C9.94 21.2505 10.84 21.0504 11.67 20.6404C13.55 19.7505 14.82 18.0604 15.16 16.0804C12.75 17.1604 9.77 16.9 7.58 15.36C5.98 14.25 4.87 12.5804 4.45 10.7104V10.7204Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>',
    delivery:'<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.2503 12V2.75H6.00026C4.78298 2.75 3.71817 3.42324 3.1653 4.41504C2.96364 4.77685 2.5066 4.90674 2.14479 4.70508C1.78305 4.50339 1.65311 4.04635 1.85475 3.68457C2.66193 2.23652 4.21766 1.25 6.00026 1.25H15.0003C15.4144 1.25013 15.7503 1.58587 15.7503 2V12C15.7503 13.5141 14.5144 14.7499 13.0003 14.75H12.0003C11.586 14.75 11.2503 14.4142 11.2503 14C11.2503 13.5858 11.586 13.25 12.0003 13.25H13.0003C13.6859 13.2499 14.2503 12.6857 14.2503 12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M1.25 17C1.25 16.5858 1.58579 16.25 2 16.25C2.41421 16.25 2.75 16.5858 2.75 17C2.75 18.2458 3.75421 19.25 5 19.25H5.35645C5.68459 18.0984 6.7458 17.25 8 17.25C9.2542 17.25 10.3154 18.0984 10.6436 19.25H13.3564C13.6846 18.0984 14.7458 17.25 16 17.25C17.2542 17.25 18.3154 18.0984 18.6436 19.25H19C20.2458 19.25 21.25 18.2458 21.25 17V14.75H19C18.0358 14.75 17.25 13.9642 17.25 13V10C17.25 9.03709 18.0337 8.25212 18.9961 8.25L17.9287 6.38281C17.699 5.99103 17.2842 5.75 16.8398 5.75H15.75L15.7503 12C15.7503 13.5141 14.5144 14.7499 13.0003 14.75H12.0003C11.586 14.75 11.2503 14.4142 11.2503 14C11.2503 13.5858 11.586 13.25 12.0003 13.25H13.0003C13.6859 13.2499 14.2503 12.6857 14.2503 12L14.25 5C14.25 4.58579 14.5858 4.25 15 4.25H16.8398C17.7716 4.25 18.6244 4.72282 19.1318 5.47852L19.2285 5.63379L19.2314 5.6377L20.9414 8.62793C21.0739 8.85993 21.0725 9.14482 20.9385 9.37598C20.8043 9.60726 20.5574 9.74998 20.29 9.75H19C18.8642 9.75 18.75 9.86421 18.75 10V13C18.75 13.1358 18.8642 13.25 19 13.25H22C22.4142 13.25 22.75 13.5858 22.75 14V17C22.75 19.0742 21.0742 20.75 19 20.75H18C17.5858 20.75 17.25 20.4142 17.25 20C17.25 19.3142 16.6858 18.75 16 18.75C15.3142 18.75 14.75 19.3142 14.75 20C14.75 20.4142 14.4142 20.75 14 20.75H10C9.58579 20.75 9.25 20.4142 9.25 20C9.25 19.3142 8.68579 18.75 8 18.75C7.31421 18.75 6.75 19.3142 6.75 20C6.75 20.4142 6.41421 20.75 6 20.75H5C2.92579 20.75 1.25 19.0742 1.25 17Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M9.25 20C9.25 19.3096 8.69036 18.75 8 18.75C7.30964 18.75 6.75 19.3096 6.75 20C6.75 20.6904 7.30964 21.25 8 21.25C8.69036 21.25 9.25 20.6904 9.25 20ZM10.75 20C10.75 21.5188 9.51878 22.75 8 22.75C6.48122 22.75 5.25 21.5188 5.25 20C5.25 18.4812 6.48122 17.25 8 17.25C9.51878 17.25 10.75 18.4812 10.75 20Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M17.25 20C17.25 19.3096 16.6904 18.75 16 18.75C15.3096 18.75 14.75 19.3096 14.75 20C14.75 20.6904 15.3096 21.25 16 21.25C16.6904 21.25 17.25 20.6904 17.25 20ZM18.75 20C18.75 21.5188 17.5188 22.75 16 22.75C14.4812 22.75 13.25 21.5188 13.25 20C13.25 18.4812 14.4812 17.25 16 17.25C17.5188 17.25 18.75 18.4812 18.75 20Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.29 8.25L20.3896 8.25684C20.6197 8.28765 20.8246 8.42306 20.9414 8.62793L22.6514 11.6289C22.7158 11.742 22.75 11.8698 22.75 12V14C22.75 14.4142 22.4142 14.75 22 14.75H19C18.0358 14.75 17.25 13.9642 17.25 13V10C17.25 9.03579 18.0358 8.25 19 8.25H20.29ZM18.75 13C18.75 13.1358 18.8642 13.25 19 13.25H21.25V12.1973L19.8545 9.75H19C18.8642 9.75 18.75 9.86421 18.75 10V13Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8 7.25C8.41421 7.25 8.75 7.58579 8.75 8C8.75 8.41421 8.41421 8.75 8 8.75H2C1.58579 8.75 1.25 8.41421 1.25 8C1.25 7.58579 1.58579 7.25 2 7.25H8Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M6 10.25C6.41421 10.25 6.75 10.5858 6.75 11C6.75 11.4142 6.41421 11.75 6 11.75H2C1.58579 11.75 1.25 11.4142 1.25 11C1.25 10.5858 1.58579 10.25 2 10.25H6Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M4 13.25C4.41421 13.25 4.75 13.5858 4.75 14C4.75 14.4142 4.41421 14.75 4 14.75H2C1.58579 14.75 1.25 14.4142 1.25 14C1.25 13.5858 1.58579 13.25 2 13.25H4Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>',
    piggy:   '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 9C21.25 6.57397 20.7603 5.0708 19.8447 4.15527C18.9292 3.23974 17.426 2.75 15 2.75H9C6.57397 2.75 5.0708 3.23974 4.15527 4.15527C3.23974 5.0708 2.75 6.57397 2.75 9V15C2.75 17.426 3.23974 18.9292 4.15527 19.8447C5.0708 20.7603 6.57397 21.25 9 21.25H15C17.426 21.25 18.9292 20.7603 19.8447 19.8447C20.7603 18.9292 21.25 17.426 21.25 15V9ZM22.75 15C22.75 17.574 22.2397 19.5708 20.9053 20.9053C19.5708 22.2397 17.574 22.75 15 22.75H9C6.42603 22.75 4.4292 22.2397 3.09473 20.9053C1.76026 19.5708 1.25 17.574 1.25 15V9C1.25 6.42603 1.76026 4.4292 3.09473 3.09473C4.4292 1.76026 6.42603 1.25 9 1.25H15C17.574 1.25 19.5708 1.76026 20.9053 3.09473C22.2397 4.4292 22.75 6.42603 22.75 9V15Z" fill="currentColor"/> <path d="M18.25 8C18.25 7.11561 18.0295 6.59001 17.7197 6.28027C17.41 5.97053 16.8844 5.75 16 5.75H8C7.11561 5.75 6.59001 5.97053 6.28027 6.28027C5.97053 6.59001 5.75 7.11561 5.75 8V16C5.75 16.8844 5.97053 17.41 6.28027 17.7197C6.59001 18.0295 7.11561 18.25 8 18.25H16C16.8844 18.25 17.41 18.0295 17.7197 17.7197C18.0295 17.41 18.25 16.8844 18.25 16V8ZM19.75 16C19.75 17.1156 19.4705 18.09 18.7803 18.7803C18.09 19.4705 17.1156 19.75 16 19.75H8C6.88439 19.75 5.90999 19.4705 5.21973 18.7803C4.52947 18.09 4.25 17.1156 4.25 16V8C4.25 6.88439 4.52947 5.90999 5.21973 5.21973C5.90999 4.52947 6.88439 4.25 8 4.25H16C17.1156 4.25 18.09 4.52947 18.7803 5.21973C19.4705 5.90999 19.75 6.88439 19.75 8V16Z" fill="currentColor"/> <path d="M9.23047 12C9.23047 11.0344 8.44604 10.2503 7.48047 10.25H5C4.58579 10.25 4.25 9.91421 4.25 9.5C4.25 9.08579 4.58579 8.75 5 8.75H7.48047C9.27447 8.75026 10.7305 10.2059 10.7305 12C10.7305 13.7941 9.27447 15.2497 7.48047 15.25H5C4.58579 15.25 4.25 14.9142 4.25 14.5C4.25 14.0858 4.58579 13.75 5 13.75H7.48047C8.44604 13.7497 9.23047 12.9656 9.23047 12Z" fill="currentColor"/> <path d="M19 9.23999C19.4142 9.23999 19.75 9.57578 19.75 9.98999C19.75 10.4042 19.4142 10.74 19 10.74H16C15.5858 10.74 15.25 10.4042 15.25 9.98999C15.25 9.57578 15.5858 9.23999 16 9.23999H19Z" fill="currentColor"/> <path d="M19 13.25C19.4142 13.25 19.75 13.5858 19.75 14C19.75 14.4142 19.4142 14.75 19 14.75H16C15.5858 14.75 15.25 14.4142 15.25 14C15.25 13.5858 15.5858 13.25 16 13.25H19Z" fill="currentColor"/> <path d="M7.2998 11C7.85209 11 8.2998 11.4477 8.2998 12C8.2998 12.5523 7.85209 13 7.2998 13H7.2002C6.64791 13 6.2002 12.5523 6.2002 12C6.2002 11.4477 6.64791 11 7.2002 11H7.2998Z" fill="currentColor"/></svg>',
    gift:    '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M17.2799 22.2496H6.71985C5.13985 22.2496 3.85986 20.9696 3.85986 19.3896V13.0596C3.85986 12.6496 4.19986 12.3096 4.60986 12.3096H19.3899C19.7999 12.3096 20.1399 12.6496 20.1399 13.0596V19.3896C20.1399 20.9696 18.8599 22.2496 17.2799 22.2496ZM5.35986 13.8096V19.3896C5.35986 20.1396 5.96985 20.7496 6.71985 20.7496H17.2799C18.0299 20.7496 18.6399 20.1396 18.6399 19.3896V13.8096H5.35986Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M19.39 13.8103H4.60999C3.02999 13.8103 1.75 12.6803 1.75 11.3003V9.54027C1.75 8.16027 3.02999 7.03027 4.60999 7.03027H19.39C20.97 7.03027 22.25 8.16027 22.25 9.54027V11.3003C22.25 12.6803 20.97 13.8103 19.39 13.8103ZM4.60999 8.53027C3.86999 8.53027 3.25 8.99027 3.25 9.54027V11.3003C3.25 11.8503 3.86986 12.3096 4.60986 12.3096H19.3899C20.1299 12.3096 20.75 11.8503 20.75 11.3003V9.54027C20.75 8.99027 20.13 8.53027 19.39 8.53027H4.60999Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M10.7301 8.52957C10.3201 8.52957 9.90006 8.46957 9.49006 8.38957C7.88006 8.07957 6.57009 6.97957 6.15009 5.58957C5.82009 4.48957 6.09009 3.40957 6.90009 2.60957C7.70009 1.81957 8.77005 1.56956 9.85005 1.89956C11.22 2.32956 12.3101 3.64957 12.6101 5.27957C12.7901 6.25957 12.8901 7.35958 12.2301 8.01958C11.8401 8.39958 11.3001 8.52957 10.7301 8.52957ZM8.93006 3.24957C8.62006 3.24957 8.28008 3.34957 7.95008 3.66957C7.43008 4.17957 7.47009 4.74956 7.58009 5.14956C7.84009 6.01957 8.70009 6.70957 9.77009 6.91957C10.9501 7.14957 11.15 6.96958 11.16 6.95958C11.17 6.94958 11.3501 6.74957 11.1301 5.55957C10.9301 4.47957 10.2401 3.59957 9.39008 3.33957C9.26008 3.27957 9.10006 3.24957 8.93006 3.24957Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M13.27 8.53004C12.7 8.53004 12.16 8.40005 11.77 8.02005C11.1 7.35005 11.2 6.26004 11.39 5.28004C11.69 3.66004 12.78 2.33004 14.15 1.90004C15.23 1.56004 16.2999 1.82004 17.0999 2.61004C17.9099 3.41004 18.1799 4.49004 17.8499 5.59004C17.4299 6.98004 16.12 8.08004 14.51 8.39004C14.1 8.46004 13.67 8.53004 13.27 8.53004ZM15.07 3.25004C14.9 3.25004 14.7399 3.28005 14.5999 3.33005C13.7499 3.60005 13.07 4.47005 12.86 5.55005C12.63 6.74005 12.82 6.95004 12.83 6.95004C12.84 6.95004 13.0399 7.14005 14.2199 6.91005C15.2899 6.70005 16.1499 6.01004 16.4099 5.14004C16.5299 4.75004 16.56 4.17005 16.04 3.66005C15.72 3.35005 15.38 3.25004 15.07 3.25004Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>',
    convert: '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.9694 14.4597C20.262 14.1669 20.7369 14.1663 21.03 14.4587C21.3232 14.7513 21.3236 15.227 21.031 15.5202L16.0212 20.5397C15.7286 20.8329 15.2529 20.8333 14.9597 20.5407C14.6668 20.2482 14.6664 19.7733 14.9587 19.4802L19.9694 14.4597Z" fill="currentColor"/> <path d="M20.4999 14.2399C20.9142 14.2399 21.2499 14.5757 21.2499 14.9899C21.2499 15.4041 20.9142 15.7399 20.4999 15.7399H3.49994C3.08573 15.7399 2.74994 15.4041 2.74994 14.9899C2.74994 14.5757 3.08573 14.2399 3.49994 14.2399H20.4999Z" fill="currentColor"/> <path d="M7.97944 3.45966C8.27205 3.16691 8.74693 3.1663 9.03998 3.45868C9.33317 3.75129 9.33356 4.22702 9.04096 4.52021L4.03119 9.53974C3.73859 9.83292 3.26286 9.83332 2.96967 9.54072C2.67683 9.24816 2.6764 8.77328 2.96869 8.48017L7.97944 3.45966Z" fill="currentColor"/> <path d="M20.4999 8.25993C20.9142 8.25993 21.2499 8.59572 21.2499 9.00993C21.2499 9.42415 20.9142 9.75993 20.4999 9.75993H3.49994C3.08573 9.75993 2.74994 9.42415 2.74994 9.00993C2.74994 8.59572 3.08573 8.25993 3.49994 8.25993H20.4999Z" fill="currentColor"/></svg>',
  };
  const TILES = [['invite','دعوت دوست'],['profit','درآمد طلایی','جدید'],['delivery','تحویل فیزیکی'],['loan','وام','جدید'],['credit','خرید قسطی','جدید'],['piggy','قلک'],['gift','هدیه'],['convert','تبدیل']];
  function tileRows(n){            // 4 → 2+2, 5 → 3+2, 7 → 3+2+2 … never a lone tile on a row
    if (n <= 3) return [n];
    const rows = []; let left = n;
    while (left > 0){ if (left === 4 || left === 2){ rows.push(2); left -= 2; } else { rows.push(3); left -= 3; } }
    return rows;
  }
  function renderTiles(n){
    let i = 0;
    const html = tileRows(n).map(c => `<div class="tile-row" style="grid-template-columns:repeat(${c},1fr)">` +
      TILES.slice(i, i += c).map(([k, label, badge]) => `<button type="button" class="tile${['invite', 'profit', 'delivery', 'loan', 'credit'].includes(k) ? '' : ' soon'}" data-k="${k}">${badge ? `<em class="badge ${badge === 'جدید' ? 'green' : 'orange'}">${badge}</em>` : ''}<span class="tile-ic">${TILE_ICONS[k]}</span><span class="tile-l">${label}</span></button>`).join('') + '</div>').join('');
    $$('.tiles').forEach(t => { t.innerHTML = html; });
  }
  $$('.tiles').forEach(t => t.addEventListener('click', e => { const tl = e.target.closest('.tile'); if (!tl) return; if (tl.dataset.k === 'invite') return openRf(); if (tl.dataset.k === 'profit') return openStake(); if (tl.dataset.k === 'delivery') return openDlOrders(); if (tl.dataset.k === 'loan') return openLoan(); if (tl.dataset.k === 'credit') return openCi(); showToast('<span>این بخش در قدم‌های بعدی طراحی می‌شود</span>'); }));

  /* ---------- GOAL (savings goal feature — not the «کمپین هدف» campaign) ----------
     states: none («با هدف پس‌انداز کن!») · set (no balance: dot) · set · near (≥ 95 %, gold frame) · reached (full gold bar)
             · masked (balance hidden) · in a flow: «بعد از این خرید/فروش» with the added/removed slice · «هدف تکمیل می‌شود»
             · home/wallet after reaching it: «هدف شما تکمیل شده است.»   progress = ALL gold (free + staked + locked). */
  var GW_READY = false;                                       // renderTotals runs before this section exists
  const GOAL_NEAR = .95;
  // a goal = a set of physical bars; target = their weight + minting fees. Test presets are fixed bar sets (state depends on the 15.7 g demo wallet).
  var GL = { bars:null, made:0, seen:false, below:false, pend:false, ov:null, mode:'new', pick:null, opts:[], mix:{}, direct:false };
  const GB = [['b05', .5, .065], ['b1', 1, .075], ['b25', 2.5, .125], ['b5', 5, .2], ['b10', 10, .28], ['b20', 20, .45]].map(([id, w, fee]) => ({ id, w, fee }));
  const GOAL_PRESETS = { done:{ b10:1, b5:1 }, near:{ b10:1, b5:1, b05:1 }, mid:{ b20:1 }, far:{ b20:2, b10:1 } };
  const glBars = () => test.goal === 'none' ? null : test.goal === 'custom' ? GL.bars : GOAL_PRESETS[test.goal] || null;
  const glSum = q => +GB.reduce((t, b) => t + (q[b.id] || 0) * (b.w + b.fee), 0).toFixed(3);
  const glFeeOf = q => +GB.reduce((t, b) => t + (q[b.id] || 0) * b.fee, 0).toFixed(3);
  const glW = q => +GB.reduce((t, b) => t + (q[b.id] || 0) * b.w, 0).toFixed(3);
  const glN = q => GB.reduce((t, b) => t + (q[b.id] || 0), 0);
  const goalTarget = () => { const q = glBars(); return q ? glSum(q) : 0; };
  const goalHave = () => GL.ov != null ? GL.ov : state.loggedIn && test.balance === '1' ? STK.goldTotal : 0;   // ALL gold (free + staked + locked)
  const gFmt = v => toFa(String(+(Math.max(0, v)).toFixed(3))).replace('.', '٫') + ' گرم';
  const GW_TPL = $('#gwTpl').content;
  function gwBuild(el){
    if (el.dataset.built) return;
    el.dataset.built = '1';
    el.innerHTML = '<span class="gw-t"></span><span class="gw-track"><i class="now"></i><i class="add"></i><i class="cut"></i><i class="dot"></i></span>';
    el.appendChild(GW_TPL.querySelector('[data-k="ic"]').cloneNode(true));
    const ch = GW_TPL.querySelector('[data-k="chev"]').cloneNode(true); delete ch.dataset.k; ch.className = 'gw-chev'; el.appendChild(ch);
  }
  // ctx: 'home' | 'wallet' | 'flow' ; delta: grams this order adds (+) or removes (−); side: 'buy' | 'sell'
  function gwRender(el, ctx, delta = 0, side = 'buy'){
    gwBuild(el);
    const tgt = goalTarget(), have = goalHave(), after = Math.max(0, have + delta), flow = ctx === 'flow';
    const pc = x => tgt ? Math.min(100, x / tgt * 100) : 0;
    let st, html, gold = false;
    if (!tgt) { st = 'none'; html = 'با هدف پس‌انداز کن!'; }
    else if (!flow && have >= tgt){ st = 'done'; html = 'هدف شما تکمیل شده است.'; gold = true; }
    else if (delta){
      const word = side === 'buy' ? 'خرید' : 'فروش';
      if (after >= tgt && have < tgt){ st = 'flow'; html = `<small>بعد از این ${word}</small><span class="strong">هدف تکمیل می‌شود</span>`; gold = true; }
      else if (after >= tgt){ st = 'full'; html = '<span class="strong">به هدف خود رسیدید!</span>'; gold = true; }
      else { st = 'flow'; html = `<small>بعد از این ${word}</small><span>فاصله تا هدف <b>${gFmt(tgt - after)}</b></span>`; }
    }
    else if (have >= tgt){ st = 'full'; html = '<span class="strong">به هدف خود رسیدید!</span>'; gold = true; }
    else if (have / tgt >= GOAL_NEAR){ st = 'near'; html = `<span>فقط <b>${gFmt(tgt - have)}</b> تا هدف</span>`; gold = true; }
    else { st = have ? 'set' : 'zero'; html = `<span>فاصله تا هدف <b>${gFmt(tgt - have)}</b></span>`; }
    el.hidden = false;                                            // no goal → «با هدف پس‌انداز کن!» (tappable) on the buy/sell page too
    try { const im = el.querySelector('.gw-ic'); const q = glBars(); if (im && q){ const big = [...GB].reverse().find(b => q[b.id]); const src = barOf(big.id).img; if (im.src !== src) im.src = src; } } catch (e) {}
    el.className = el.className.replace(/\b(none|done|flow|full|near|set|zero|gold|masked|tap)\b/g, '').replace(/\s+/g, ' ').trim() + ' ' + st + (gold ? ' gold' : '') + (st === 'full' ? ' full' : '')
      + (!flow && hidden && tgt ? ' masked' : '') + (!flow || st === 'none' ? ' tap' : '');
    el.setAttribute('role', flow && st !== 'none' ? 'status' : 'button');
    if (!flow || st === 'none') el.tabIndex = 0;
    const t = el.querySelector('.gw-t');
    if (t.dataset.html !== html){ t.dataset.html = html; t.innerHTML = html; t.classList.remove('gw-swap'); void t.offsetWidth; t.classList.add('gw-swap'); }
    // bar: dark = what stays · gold slice = this buy adds · grey slice = this sale removes
    const lo = Math.min(have, after), hi = Math.max(have, after), [now, add, cutI] = ['now', 'add', 'cut'].map(c => el.querySelector('.gw-track .' + c));
    now.style.width = pc(st === 'full' ? tgt : lo) + '%';
    const sl = delta > 0 ? add : cutI, other = delta > 0 ? cutI : add;
    sl.style.right = pc(lo) + '%'; sl.style.width = (delta ? pc(hi) - pc(lo) : 0) + '%';
    other.style.right = pc(lo) + '%'; other.style.width = '0%';
  }
  function renderGoals(){
    $$('.gw[data-gw="home1"], .gw[data-gw="home2"]').forEach(el => gwRender(el, 'home'));
    $$('.gw[data-gw="wallet"]').forEach(el => gwRender(el, 'wallet'));
  }
  const gFa = v => toFa(String(+(+v).toFixed(3))).replace('.', '٫');
  const glImg = id => barOf(id).img;
  const glBigImg = q => glImg([...GB].reverse().find(b => q[b.id]).id);
  const glName = q => { const ks = GB.filter(b => q[b.id]); return ks.length === 1 && q[ks[0].id] === 1 ? `شمش طلای ${gFa(ks[0].w)} گرمی` : `${gFa(glW(q))} گرم شمش طلا`; };
  function glMeter(el, tgt){
    const have = goalHave(), pc = tgt ? Math.min(100, have / tgt * 100) : 0;
    el.innerHTML = `<div class="gl-mt"><span>موجودی <b>${gFmt(have)}</b></span><span>${tgt ? (have >= tgt ? '<b>هدف تکمیل است</b>' : `فاصله تا هدف <b>${gFmt(tgt - have)}</b>`) : 'هدف را انتخاب کنید.'}</span></div><div class="gw-track gl-track"><i class="now" style="width:0%"></i></div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const n = el.querySelector('.now'); if (n) n.style.width = pc + '%'; }));
  }
  const glModals = ['#glPickModal', '#glMixModal', '#goalModal', '#glDoneModal', '#glMadeModal', '#glDelModal'];
  const glCloseAll = () => glModals.forEach(m => { if ($(m).classList.contains('open')) closeModal($(m)); });
  function glBuyGold(){ glCloseAll(); setTimeout(() => { if (state.screen !== 'trade') stStack = []; setAsset('gold'); setSide('buy'); switchTab('trade'); }, 200); }
  function glPop(){ $$('.gw').forEach(g => { if (g.offsetParent){ g.classList.remove('gw-pop'); void g.offsetWidth; g.classList.add('gw-pop'); } }); }

  // 1) pick: the next 1–2 bars above the wallet + «ترکیب دلخواه»; none above → straight to the custom mix
  function openGoalPick(){
    if (gate()) return;
    GL.mode = 'new';
    const have = goalHave(), c = GB.filter(b => b.w + b.fee > have);
    if (!c.length) return openGoalMix(true);
    GL.opts = c.slice(0, 2); GL.pick = GL.opts[0].id;
    $('#glOpts').innerHTML = [0, 1, 2].map(() => '<div class="gl-opt skel"><div class="gl-ot"><i style="width:60%"></i><i style="width:85%"></i></div></div>').join('');
    glMeter($('#glPMeter'), 0); $('#glPickGo').disabled = true;
    openModal($('#glPickModal'));
    setTimeout(renderGoalPick, 650);                               // the options load (skeleton first)
  }
  function renderGoalPick(){
    $('#glOpts').innerHTML = GL.opts.map(b => `<button type="button" class="gl-opt" role="radio" data-b="${b.id}" aria-checked="${b.id === GL.pick}"><img src="${glImg(b.id)}" alt="" width="28" height="46"><span class="gl-ot"><b>شمش طلای ${gFa(b.w)} گرمی</b><small>نیازمند ${gFa(b.w)} گرم طلا + ${gFa(b.fee)} کارمزد ضرب</small></span><i class="gl-radio" aria-hidden="true"></i></button>`).join('')
      + `<button type="button" class="gl-opt mix" id="glToMix"><img src="${DL_STACK}" alt="" width="28" height="46"><span class="gl-ot"><b>ترکیب دلخواه</b><small>ترکیب موردنظر خود را از میان شمش‌های قابل تحویل انتخاب کنید.</small></span><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 6.5 9 12l5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    glPickSync();
  }
  function glPickSync(){
    $$('#glOpts .gl-opt[data-b]').forEach(o => o.setAttribute('aria-checked', o.dataset.b === GL.pick));
    const b = GB.find(x => x.id === GL.pick); glMeter($('#glPMeter'), b ? b.w + b.fee : 0); $('#glPickGo').disabled = !b;
  }
  $('#glOpts').addEventListener('click', e => {
    const o = e.target.closest('.gl-opt'); if (!o) return;
    if (o.id === 'glToMix') return openGoalMix(false);
    GL.pick = o.dataset.b; glPickSync();
  });
  $('#glPickGo').addEventListener('click', () => saveGoal({ [GL.pick]:1 }, $('#glPickGo')));

  // 2) custom mix (also «تغییر هدف»): steppers per bar; the total must be more than the gold you have
  function glNearest(have){ const q = {}; let rem = have; const top = GB[GB.length - 1]; while (rem >= top.w + top.fee){ q[top.id] = (q[top.id] || 0) + 1; rem -= top.w + top.fee; }
    const b = GB.find(x => x.w + x.fee > rem) || top; q[b.id] = (q[b.id] || 0) + 1; return q; }
  function openGoalMix(direct, edit){
    if (!edit && gate()) return;
    GL.mode = edit ? 'edit' : 'new'; GL.direct = direct;
    GL.mix = edit ? { ...glBars() } : direct ? glNearest(goalHave()) : {};
    $('#glMixT').textContent = edit ? 'تغییر هدف' : 'ترکیب دلخواه';
    $('#glMixLead').textContent = edit ? 'هدف جدید خود را انتخاب کنید. پیشرفت بر اساس موجودی فعلی طلای شما محاسبه می‌شود.' : 'تعداد شمش‌های موردنظر را انتخاب کنید. مجموع آن‌ها باید بیشتر از موجودی فعلی طلای شما باشد.';
    $('#glMix').innerHTML = GB.map(b => `<div class="gl-mrow" data-b="${b.id}"><img src="${glImg(b.id)}" alt="" width="24" height="40"><span class="gl-ot"><b>شمش ${gFa(b.w)} گرمی</b><small>کارمزد ضرب ${gFa(b.fee)} گرم</small></span><div class="dl-step"><button type="button" class="dl-pm" data-d="1" aria-label="افزودن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M11.25 18V6C11.25 5.58579 11.5858 5.25 12 5.25C12.4142 5.25 12.75 5.58579 12.75 6V18C12.75 18.4142 12.4142 18.75 12 18.75C11.5858 18.75 11.25 18.4142 11.25 18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button><b></b><button type="button" class="dl-pm" data-d="-1" aria-label="کم کردن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button></div></div>`).join('');
    $('#glMixModal .gl-body').scrollTop = 0;
    renderGoalMix(); openModal($('#glMixModal'));
  }
  function renderGoalMix(bump){
    const q = GL.mix, n = glN(q), tot = glSum(q), have = goalHave(), edit = GL.mode === 'edit';
    $$('#glMix .gl-mrow').forEach(r => { const v = q[r.dataset.b] || 0, b = r.querySelector('.dl-step b'); b.textContent = toFa(v); r.querySelector('[data-d="-1"]').disabled = !v;
      if (bump === r.dataset.b){ b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 160); } });
    $('#glMixTot').innerHTML = edit ? `<div><span>هدف فعلی</span><b>${gFmt(goalTarget())}</b></div><div><span>هدف جدید</span><b>${gFmt(tot)}</b></div>` : `<div><span>مجموع انتخاب‌شده</span><b>${gFmt(tot)}</b></div>`;
    glMeter($('#glMMeter'), n ? tot : 0);
    const low = n && tot <= have, same = edit && GB.every(b => (q[b.id] || 0) === (glBars()[b.id] || 0));
    $('#glMixErr').textContent = low ? 'مقدار انتخاب‌شده باید از موجودی طلای شما بیشتر باشد.' : '';
    const go = $('#glMixGo'); go.disabled = !n || low || same;
    go.querySelector('.label').textContent = !n ? (GL.direct ? 'ترکیب دلخواه را انتخاب کنید' : 'حداقل یک شمش انتخاب کنید') : 'ثبت هدف';
  }
  $('#glMix').addEventListener('click', e => { const p = e.target.closest('.dl-pm'); if (!p || p.disabled) return; const id = p.closest('.gl-mrow').dataset.b;
    GL.mix[id] = Math.max(0, (GL.mix[id] || 0) + +p.dataset.d); if (!GL.mix[id]) delete GL.mix[id]; renderGoalMix(id); });
  $('#glMixGo').addEventListener('click', () => saveGoal({ ...GL.mix }, $('#glMixGo')));

  async function saveGoal(q, btn){
    setLoading(btn, true); await wait(700); setLoading(btn, false);
    const edit = GL.mode === 'edit';
    test.goal = 'custom'; GL.bars = q; GL.seen = false; GL.pend = false; GL.below = goalHave() < glSum(q); syncTp();
    glCloseAll(); renderGoals(); if (typeof renderTrade === 'function') renderTrade();
    setTimeout(glPop, 250);
    if (edit) return showToast(OK_ICON + '<span>هدف شما تغییر کرد.</span>');
    if (!GL.made){ GL.made = 1; setTimeout(() => openModal($('#glMadeModal')), 420); }   // first goal ever → explain where to follow it
    else showToast(OK_ICON + '<span>هدف جدید با موفقیت ثبت شد.</span>');
  }
  $('#glMadeBuy').addEventListener('click', glBuyGold);

  // 3) details: what the goal is made of + edit / delete
  function openGoal(){
    const tgt = goalTarget();
    if (!tgt) return openGoalPick();
    if (goalHave() >= tgt) return openGoalDone();
    const q = glBars(), ks = GB.filter(b => q[b.id]), one = ks.length === 1 && q[ks[0].id] === 1;
    $('#glDImg').src = ks.length > 1 || !one ? (ks.length > 1 ? DL_STACK : glImg(ks[0].id)) : glImg(ks[0].id);
    $('#glDName').textContent = glName(q);
    $('#glDRows').innerHTML = one ? `<div><span>طلای موردنیاز برای تحویل</span><b>${gFmt(tgt)}</b></div><div><span>کارمزد ضرب</span><b>${gFmt(ks[0].fee)}</b></div>`
      : ks.map(b => `<div><span>شمش ${gFa(b.w)} گرمی × ${toFa(q[b.id])}</span><b>${gFmt(q[b.id] * (b.w + b.fee))}</b></div>`).join('') + `<div><span>مجموع کارمزد ضرب</span><b>${gFmt(glFeeOf(q))}</b></div><div class="tot"><span>طلای موردنیاز برای تحویل</span><b>${gFmt(tgt)}</b></div>`;
    glMeter($('#glDMeter'), tgt);
    openModal($('#goalModal'));
  }
  $('#glDBuy').addEventListener('click', glBuyGold);
  $('#glEdit').addEventListener('click', () => openGoalMix(false, true));
  $('#glDel').addEventListener('click', () => openModal($('#glDelModal')));
  $('#glDelGo').addEventListener('click', async () => {
    setLoading($('#glDelGo'), true); await wait(600); setLoading($('#glDelGo'), false);
    test.goal = 'none'; GL.bars = null; GL.pend = false; syncTp(); glCloseAll();
    renderGoals(); if (typeof renderTrade === 'function') renderTrade();
    showToast(OK_ICON + '<span>هدف حذف شد.</span>');
  });

  // 4) reached: shows by itself once (home / wallet), then from the widget; «تحویل فیزیکی» opens delivery with the goal's bars
  function openGoalDone(){
    const q = glBars(); if (!q) return;
    $('#glDoneImg').src = glBigImg(q);
    const nm = glName(q);
    $('#glDoneP').textContent = `طلای موردنیاز برای دریافت ${nm}، همراه با کارمزدهای مربوط، تکمیل شده است. اکنون می‌توانید سفارش تحویل فیزیکی خود را ثبت کنید.`;
    const img = $('#glDoneImg'); img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    openModal($('#glDoneModal'));
  }
  $('#glDoneDlv').addEventListener('click', () => { const q = glBars(); glCloseAll(); setTimeout(() => { DL.qty = { ...q }; openDlv(); }, 200); });
  $('#glDoneNext').addEventListener('click', () => { closeModal($('#glDoneModal')); setTimeout(openGoalPick, 320); });
  function glWatch(){                                              // crossing the target (e.g. after a buy) → the reached sheet once, on home / wallet
    const tgt = goalTarget(), have = goalHave();
    if (!tgt || !state.loggedIn){ GL.below = false; return; }
    if (have >= tgt && GL.below && !GL.seen) GL.pend = true;
    GL.below = have < tgt;
    if (GL.pend && ['home', 'wallet'].includes(state.screen) && !document.querySelector('.modal.open')){ GL.pend = false; GL.seen = true; openGoalDone(); }
  }
  setInterval(glWatch, 800);
  GW_READY = true;
  document.addEventListener('click', e => { const g = e.target.closest('.gw.tap'); if (g) openGoal(); });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.gw.tap')){ e.preventDefault(); openGoal(); } });

  /* ---------- asset price page ---------- */
  let pdKey = 'gold', pdRange = 'd', pdPts = [];
  let pdFrom = 'home';
  function openPrice(key){ if (state.screen === 'price') return; pdFrom = state.screen; closeKb(); pdKey = key; pdRange = 'd'; $$('#pdRange button').forEach(b => b.classList.toggle('on', b.dataset.r === 'd')); renderPrice(); go('price'); syncUrl(); }
  function renderPrice(){
    const a = ASSETS[pdKey], m = MARKET[pdKey];
    $('#pdTitle').innerHTML = 'قیمت ' + a.name + (a.isNew ? NEW_TAG : '');
    rollTo($('#pdPrice'), fmtNum(m.v, m.dec)); $('#pdUnit').textContent = a.unit;
    pdPts = series(pdKey, pdRange, 60);
    const first = pdPts[0], pct = (m.v / first - 1) * 100, up = pct >= 0;
    const chg = $('#pdChg'); chg.className = 'pd-chg ' + (up ? 'up' : 'down'); chg.textContent = (up ? '▲ ' : '▼ ') + fmtNum(Math.abs(pct), 2) + '٪';
    const lo = Math.min(...pdPts), hi = Math.max(...pdPts), W = 343, H = 200, pad = 12;
    const xy = pdPts.map((p, i) => [i / (pdPts.length - 1) * W, pad + (1 - (p - lo) / ((hi - lo) || 1)) * (H - 2 * pad)]);
    const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const c = up ? tok('--green-600') : tok('--red-500');
    $('#pdChart').innerHTML = `<defs><linearGradient id="pdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
      <path d="${d} L${W} ${H} L0 ${H} Z" fill="url(#pdg)"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <line id="pdLine" x1="0" x2="0" y1="0" y2="${H}" stroke="${tok('--content-primary')}" stroke-width="1" stroke-dasharray="3 3" opacity="0" vector-effect="non-scaling-stroke"/><circle id="pdDot" r="4" fill="${tok('--background-page')}" stroke="${c}" stroke-width="2" opacity="0"/>`;
    const avg = pdPts.reduce((s, p) => s + p, 0) / pdPts.length;
    $('#pdStats').innerHTML = [['بیشترین', hi], ['کمترین', lo], ['میانگین', avg]].map(([t, v]) => `<div><span>${t}</span><b>${fmtNum(v, m.dec)}</b></div>`).join('');
    const cta = $('#pdCta');
    cta.hidden = !a.cta; cta.disabled = !!a.soon; cta.querySelector('.label').textContent = a.cta || '';
  }
  $$('#pdRange button').forEach(b => b.addEventListener('click', () => { pdRange = b.dataset.r; $$('#pdRange button').forEach(x => x.classList.toggle('on', x === b)); renderPrice(); }));
  $('#pdBack').addEventListener('click', () => go(pdFrom, true));   // back to whichever tab opened it
  $('#pdCta').addEventListener('click', () => { if (pdKey === 'gold' || pdKey === 'silver') setAsset(pdKey); setSide('buy'); go(pdFrom, true); setTimeout(() => switchTab('trade'), 30); });
  // scrub the chart to read any point
  const pdWrap = $('#pdChartWrap'), pdTip = $('#pdTip');
  function scrub(e){
    if (!pdPts.length) return;
    const r = pdWrap.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const i = Math.round(f * (pdPts.length - 1)), x = i / (pdPts.length - 1) * 343;
    const lo = Math.min(...pdPts), hi = Math.max(...pdPts), y = 12 + (1 - (pdPts[i] - lo) / ((hi - lo) || 1)) * 176;
    $('#pdLine').setAttribute('x1', x); $('#pdLine').setAttribute('x2', x); $('#pdLine').setAttribute('opacity', 1);
    $('#pdDot').setAttribute('cx', x); $('#pdDot').setAttribute('cy', y); $('#pdDot').setAttribute('opacity', 1);
    pdTip.textContent = fmtNum(pdPts[i], MARKET[pdKey].dec); pdTip.style.left = (i / (pdPts.length - 1) * 100) + '%'; pdTip.classList.add('show');
  }
  function unscrub(){ pdTip.classList.remove('show'); ['pdLine', 'pdDot'].forEach(id => { const el = document.getElementById(id); el && el.setAttribute('opacity', 0); }); }
  pdWrap.addEventListener('pointermove', scrub); pdWrap.addEventListener('pointerdown', scrub);
  pdWrap.addEventListener('pointerleave', unscrub); pdWrap.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') unscrub(); });


  /* =====================================================================
     8) BUY / SELL
     ===================================================================== */
  const T = { side:'buy', unit:'toman', raw:'', custom:false, praw:'', asset:'gold' };
  // tradable metals: gold · silver (silver: same rules/fees as gold — assumed)
  const AS = { gold:{ word:'طلا', of:'طلای', full:'طلای ۱۸ عیار' }, silver:{ word:'نقره', of:'نقره', full:'نقره' } };
  const asOf = a => AS[a === 'silver' ? 'silver' : 'gold'];
  const aw = (a = T.asset) => asOf(a).word;
  const held = w => T.asset === 'silver' ? w.silver : w.gold;            // free balance of the metal being traded
  const stk = () => T.asset === 'gold' && stakedGold();                   // only gold can be staked
  const GOAL = 10;
  const wallet = () => test.balance === '1' && STK ? { toman:STK.toman, gold:freeGold(), silver:freeSilver() } : { toman:0, gold:0, silver:0 };   // gold = FREE gold (staked gold can't be sold)
  const tradeEl = $('#screenTrade'), amtRow = $('#amtRow'), amtInput = $('#amtInput'), priceInput = $('#priceInput');
  const amtMain = $('.amt-main'), pvField = $('#pvField'), tradeBtn = $('#tradeBtn');
  const marketPrice = () => MARKET.gold.v;
  const assetPx = () => MARKET[T.asset].v;                              // live price of the metal on the trade page
  const price = () => T.custom ? (+T.praw || 0) : assetPx();
  const fmtG = (g, d = 2) => toFa((Math.floor(g * 10 ** d + 1e-9) / 10 ** d).toFixed(d).replace(/\.?0+$/, '') || '0').replace('.', '٫');
  const fmtRaw = r => { if (!r) return ''; const [i, f] = r.split('.'); return fmtNum(+i || 0) + (f !== undefined ? '٫' + toFa(f) : ''); };

  function amounts(){
    const p = price(), v = parseFloat(T.raw) || 0;
    return T.unit === 'toman' ? { toman:v, grams: p ? v / p : 0 } : { grams:v, toman:v * p };
  }
  function renderTrade(){
    const p = price(), w = wallet(), a = amounts(), buy = T.side === 'buy';
    tradeEl.classList.toggle('custom-price', T.custom); tradeEl.classList.toggle('silver', T.asset === 'silver');
    $('#amtVal').textContent = fmtRaw(T.raw);
    $('#amtUnit').textContent = T.unit === 'toman' ? 'تومان' : 'گرم';
    $('#amtConv').textContent = T.unit === 'toman' ? fmtG(a.grams) + ' گرم' : fmtNum(Math.round(a.toman)) + ' تومان';
    const guest = !state.loggedIn;
    $('#balText').textContent = guest ? 'موجودی بعد از ورود نمایش داده می‌شود' : (buy ? 'موجودی ' + fmtNum(w.toman) + ' تومان' : (stk() ? 'موجودی قابل استفاده ' : 'موجودی ') + fmtG(held(w), 3) + ' گرم');
    $('#priceVal').textContent = T.custom ? fmtRaw(T.praw) : fmtNum(assetPx());
    // validation
    let err = '', ok = false, topup = false;
    const word = buy ? 'خرید' : 'فروش';
    if (T.raw && a.grams < MIN_G_ORDER) err = T.unit === 'toman' && p ? `حداقل مقدار ${word} ${fmtNum(Math.ceil(MIN_G_ORDER * p))} تومان (۱ سوت) است.` : `حداقل مقدار ${word} ۱ سوت (۰٫۰۰۱ گرم) است.`;
    else if (T.raw && buy && a.toman > MAX_BUY_T) err = MAX_BUY_MSG;
    else if (T.raw && a.grams > 2000) err = 'حداکثر مقدار یک سفارش ۲٬۰۰۰ گرم است.';
    else if (T.raw && !guest && !buy && a.grams > held(w) + 1e-9) err = stk() ? 'موجودی قابل استفاده طلای شما کافی نیست.' : `موجودی ${asOf(T.asset).of} شما کافی نیست.`;
    else if (T.raw){ ok = true; if (!guest && buy && a.toman > w.toman) topup = true; }
    const perr = T.custom && T.praw && !(+T.praw) ? 'قیمت هر گرم را وارد کنید.' : '';   // empty = just not ready yet (no red)
    if (T.custom && !(+T.praw)) ok = false;
    // errors take the balance line's place (and the price box turns red) → form height never changes under the keyboard
    $('#balText').textContent = err || $('#balText').textContent;
    $('.bal-row').classList.toggle('bad', !!err); amtRow.classList.toggle('bad', !!err);
    pvField.classList.toggle('bad', !!perr);
    tradeBtn.disabled = !ok; tradeBtn.classList.toggle('topup', topup);
    tradeBtn.querySelector('.label').textContent = topup ? 'افزایش موجودی' : ok ? `ثبت سفارش ${word} ${aw()}` : `${word} ${aw()}`;
    gwRender($('.gw[data-gw="trade"]'), 'flow', ok && !guest && T.asset === 'gold' ? (buy ? a.grams : -a.grams) : 0, T.side); if (T.asset === 'silver') $('.gw[data-gw="trade"]').hidden = true;
    if (T.t2) renderTrade2();
  }
  function setRaw(r){ T.raw = r; amtInput.value = r; renderTrade(); }
  // input limits: toman ≤ 9 digits · gram ≤ 3 digits + 3 decimals · custom price ≤ 9 digits
  const MAX_INT = { toman:9, gram:3, price:9 };
  // limits (Zarpin rules): an order is at least 1 سوت (0.001 g); one purchase is at most ۴۰۰ میلیون تومان (payment-gateway cap)
  const MIN_G_ORDER = 0.001, MAX_BUY_T = 400000000;
  const MAX_BUY_MSG = 'حداکثر مبلغ هر خرید ۴۰۰٬۰۰۰٬۰۰۰ تومان است.';
  function typeInto(cur, k, decimals, maxInt = 9){
    if (k === 'del') return cur.slice(0, -1);
    if (k === '.'){ if (!decimals || cur.includes('.')) return cur; return (cur || '0') + '.'; }
    if (!/\d/.test(k)) return cur;
    if (cur.includes('.') && cur.split('.')[1].length >= 3) return cur;
    if (!cur.includes('.') && cur.replace(/^0+/, '').length >= maxInt && cur !== '0') return cur;
    const n = cur === '0' ? k : cur + k;
    return n;
  }
  registerInput(amtInput, 'num', k => setRaw(typeInto(T.raw, k, T.unit === 'gram', MAX_INT[T.unit])));
  inputs.get(amtInput).decimal = () => T.unit === 'gram';
  registerInput(priceInput, 'num', k => { T.praw = typeInto(T.praw, k, false, MAX_INT.price); priceInput.value = T.praw; renderTrade(); });
  const cleanNum = (s, dec, maxInt) => { let v = toEn(s).replace(dec ? /[^\d.]/g : /\D/g, ''); const i = v.indexOf('.'); let [a, b] = i >= 0 ? [v.slice(0, i), v.slice(i + 1).replace(/\./g, '').slice(0, 3)] : [v, null]; a = a.replace(/^0+(?=\d)/, '').slice(0, maxInt); return b === null ? a : a + '.' + b; };
  amtInput.addEventListener('input', () => setRaw(cleanNum(amtInput.value, T.unit === 'gram', MAX_INT[T.unit])));
  priceInput.addEventListener('input', () => { T.praw = cleanNum(priceInput.value, false, MAX_INT.price); renderTrade(); });
  [[amtInput, amtMain], [priceInput, pvField]].forEach(([i, box]) => {
    i.addEventListener('focus', () => box.classList.add('focused'));
    i.addEventListener('blur',  () => box.classList.remove('focused'));
  });

  // switching buy ⇄ sell keeps the unit (toman/gram) and whatever the user typed
  function setSide(side){
    T.side = side;
    $$('.seg button').forEach(b => b.classList.toggle('on', b.dataset.side === side));
    renderTrade();
  }
  $$('.seg button').forEach(b => b.addEventListener('click', () => setSide(b.dataset.side)));
  $('#swapBtn').addEventListener('click', () => {
    const a = amounts();
    T.unit = T.unit === 'toman' ? 'gram' : 'toman';
    const r = !T.raw ? '' : T.unit === 'gram' ? String(Math.floor(a.grams * 1000) / 1000) : String(Math.round(a.toman));
    device.classList.toggle('kb-decimal', kbTarget === amtInput && T.unit === 'gram');
    setRaw(r === '0' ? '' : r);
  });
  $('#balRow').addEventListener('click', e => { if (state.loggedIn && !e.target.closest('#allBtn')) $('#allBtn').click(); });
  $('#allBtn').addEventListener('click', () => {
    const w = wallet(), p = price(); let r;
    if (T.side === 'buy') r = T.unit === 'toman' ? String(w.toman) : String(p ? Math.floor(w.toman / p * 1000) / 1000 : 0);
    else r = T.unit === 'gram' ? String(held(w)) : String(Math.floor(held(w) * p));
    setRaw(+r ? r : '');
  });
  $('#lockBtn').addEventListener('click', () => {
    if (T.custom){ T.custom = false; closeKb(); renderTrade(); }    // unlock → back to the live market price
    else editPrice();
  });
  // the whole area left of the ⓘ is the hit target: clears the price and opens the keyboard on it
  function editPrice(){
    if (!T.custom){ T.custom = true; T.praw = ''; priceInput.value = ''; renderTrade(); }
    priceInput.focus({ preventScroll:true }); openKb(priceInput);
  }
  $('.price-val').addEventListener('click', e => { if (!e.target.closest('#lockBtn')) editPrice(); });
  // taps on the area keep focus in the field (no blur → no revert flicker)
  $('.price-val').addEventListener('mousedown', e => { if (T.custom && !e.target.closest('input, #lockBtn')) e.preventDefault(); });
  // left empty and dismissed (tap outside / keyboard closed) → back to the live market price
  function revertEmptyPrice(){ if (T.custom && !T.praw){ T.custom = false; renderTrade(); } }
  priceInput.addEventListener('blur', () => setTimeout(() => { if (kbTarget !== priceInput) revertEmptyPrice(); }, 0));
  const rulesModal = $('#rulesModal'), limitModal = $('#limitModal'), metalModal = $('#metalModal');
  $('#tradeHelp').addEventListener('click', () => openModal(rulesModal));
  $('#priceInfo').addEventListener('click', () => openModal(limitModal));
  // metal picker: gold · silver. The gold dot on the chip («there's something new in here») stays on for now.
  const metalImg = a => $(`#metalModal [data-asset="${a}"] img`).src;
  function renderMetal(){
    $$('#metalChip, #t2Metal').forEach(c => { c.querySelector('span').textContent = aw(); c.querySelector('img').src = metalImg(T.asset); });
    $$('#metalModal [data-asset]').forEach(o => o.classList.toggle('on', o.dataset.asset === T.asset));
  }
  function setAsset(a){
    if (a === T.asset) return;
    T.asset = a; T.custom = false; T.praw = '';          // a limit price belongs to the other metal → back to market price
    renderMetal(); renderTrade();
  }
  function openMetal(){ metalPick = null; renderMetal(); openModal(metalModal); }
  $$('#metalChip, #t2Metal').forEach(c => c.addEventListener('click', openMetal));
  $('#metalModal').addEventListener('click', e => { const o = e.target.closest('[data-asset]'); if (o) (metalPick || setAsset)(o.dataset.asset); });
  tradeBtn.addEventListener('click', async () => {
    closeKb();
    if (gate()) return;    // guest with a valid order → login / sign-up, then back here with the form intact
    if (T.side === 'buy' && !T.custom) return openConfirm();          // every buy → the one purchase flow
    setLoading(tradeBtn, true); await wait(700); setLoading(tradeBtn, false); renderTrade();
    showToast(OK_ICON + '<span>سفارش ثبت شد — صفحه تأیید سفارش در قدم بعد</span>');
  });
  // only a test-panel reset clears the form; changing tabs/screens never does
  function resetTrade(){ T.asset = 'gold'; renderMetal(); T.custom = false; T.praw = ''; T.unit = 'toman'; T.raw = ''; amtInput.value = ''; setSide('buy'); $('#tradeScroll').scrollTo({ top:0 }); $('#t2Scroll').scrollTo({ top:0 }); }
  attachPTR($('#tradeScroll'), $('#tradePtr'), async () => { await wait(900); tick(2); renderTrade(); });

  /* =====================================================================
     7b) BUY / SELL — PROPOSED REDESIGN (#screenTrade2)
     Shares the form state T with the current page; adds fee, quick amounts,
     an order summary, explicit limit orders and a 30-second price hold.
     ===================================================================== */
  const t2 = $('#screenTrade2'), t2Input = $('#t2Input'), t2Price = $('#t2Price'), t2Btn = $('#t2Btn');
  const t2Card = $('#t2Card'), t2PField = $('#t2PField'), t2Chips = $('#t2Chips');
  const BASE_FEE = 0.01;                                              // 1 % normally, 0 % during the campaign
  const fee = () => camp().zeroFee ? 0 : BASE_FEE;
  const pct = f => toFa(String(+(f * 100).toFixed(2))).replace('.', '٫') + '٪';
  function calc2(p = (T.custom && !(+T.praw)) ? assetPx() : price()){
    const v = parseFloat(T.raw) || 0, f = fee(), buy = T.side === 'buy';
    let grams, toman;
    if (buy){ if (T.unit === 'toman'){ toman = v; grams = p ? v / (p * (1 + f)) : 0; } else { grams = v; toman = v * p * (1 + f); } }
    else    { if (T.unit === 'gram'){ grams = v; toman = v * p * (1 - f); } else { toman = v; grams = p ? v / (p * (1 - f)) : 0; } }
    return { grams, toman, feeT: grams * p * f, p, f };
  }
  const MIL = n => n >= 1e6 ? toFa(String(n / 1e6)) + ' میلیون' : fmtNum(n);
  function chipSet(){
    const buy = T.side === 'buy', w = wallet();
    if (!buy && state.loggedIn) return [.25, .5, .75, 1].map(q => ({ key:'p' + q, label: q === 1 ? 'همه' : pct(q), raw: (() => {
      const g = held(w) * q, p = price();
      return T.unit === 'gram' ? String(Math.floor(g * 1000) / 1000) : String(Math.floor(g * p * (1 - fee())));
    })() }));
    return T.unit === 'toman'
      ? [1e6, 5e6, 10e6, 50e6].map(n => ({ key:'t' + n, label: MIL(n), raw: String(n) }))
      : [.1, .5, 1, 5].map(g => ({ key:'g' + g, label: fmtG(g, 1) + ' گرم', raw: String(g) }));
  }
  function renderChips(){
    const set = chipSet(), sig = set.map(c => c.key + c.raw).join();
    if (t2Chips.dataset.sig !== sig){
      t2Chips.dataset.sig = sig;
      t2Chips.innerHTML = set.map(c => `<button type="button" data-raw="${c.raw}">${c.label}</button>`).join('');
    }
    [...t2Chips.querySelectorAll('button')].forEach(b => b.classList.toggle('on', !!T.raw && +b.dataset.raw === +T.raw));
  }
  function renderTrade2(){
    const buy = T.side === 'buy', word = buy ? 'خرید' : 'فروش', w = wallet(), guest = !state.loggedIn;
    const c = calc2();
    t2.classList.toggle('custom', T.custom); t2.classList.toggle('sell', !buy); t2.classList.toggle('silver', T.asset === 'silver');
    $$('.seg2 button').forEach(b => b.classList.toggle('on', b.dataset.side === T.side));
    $$('#screenTrade2 .unit-tg button').forEach(b => b.classList.toggle('on', b.dataset.unit === T.unit));
    if (t2Input.value !== T.raw) t2Input.value = T.raw;
    if (t2Price.value !== T.praw) t2Price.value = T.praw;
    $('#t2Val').textContent = fmtRaw(T.raw);
    $('#t2Ph').textContent = T.unit === 'toman' ? 'مبلغ به تومان' : 'مقدار به گرم';
    $('#t2Conv').textContent = T.unit === 'toman' ? '≈ ' + fmtG(c.grams, 3) + ' گرم ' + aw() : '≈ ' + fmtNum(Math.round(c.toman)) + ' تومان';
    $('#t2PVal').textContent = fmtRaw(T.praw);
    renderChips();
    // validation
    let err = '', ok = false, topup = false;
    if (T.raw && c.grams < MIN_G_ORDER) err = T.unit === 'toman' && c.p ? `حداقل مقدار ${word} ${fmtNum(Math.ceil(MIN_G_ORDER * c.p * (buy ? 1 + c.f : 1 - c.f)))} تومان (۱ سوت) است.` : `حداقل مقدار ${word} ۱ سوت (۰٫۰۰۱ گرم) است.`;
    else if (T.raw && buy && c.toman > MAX_BUY_T) err = MAX_BUY_MSG;
    else if (T.raw && c.grams > 2000) err = 'حداکثر مقدار یک سفارش ۲٬۰۰۰ گرم است.';
    else if (T.raw && !guest && !buy && c.grams > held(w) + 1e-9) err = stk() ? 'موجودی قابل استفاده طلای شما کافی نیست.' : `موجودی ${asOf(T.asset).of} شما کافی نیست.`;
    else if (T.raw){ ok = true; if (!guest && buy && c.toman > w.toman) topup = true; }
    const needPrice = T.custom && !(+T.praw);
    const bal = $('#t2Bal');
    bal.textContent = err || (guest ? 'موجودی بعد از ورود نمایش داده می‌شود'
      : buy ? 'موجودی کیف پول: ' + fmtNum(w.toman) + ' تومان' : (stk() ? 'موجودی قابل استفاده طلا: ' : `موجودی ${aw()}: `) + fmtG(held(w), 3) + ' گرم');
    bal.classList.toggle('bad', !!err); t2Card.classList.toggle('bad', !!err);
    // summary
    $('#t2SPrice').textContent = T.custom ? (T.praw ? fmtRaw(T.praw) : '—') : fmtNum(c.p);
    $('#t2SFee').innerHTML = c.f ? pct(c.f) + (ok ? ` <small>(${fmtNum(Math.round(c.feeT))} تومان)</small>` : '')
                                 : `<s class="fee-old">${pct(BASE_FEE)}</s><em class="free">۰٪ کارمزد</em>`;
    const tl = buy ? (T.unit === 'toman' ? `${asOf(T.asset).of} دریافتی` : 'مبلغ قابل پرداخت') : (T.unit === 'gram' ? 'مبلغ دریافتی' : `${asOf(T.asset).of} فروشی`);
    const tv = !ok || needPrice ? '—' : (buy ? T.unit === 'toman' : T.unit === 'toman') ? fmtG(c.grams, 3) + ' گرم' : fmtNum(Math.round(c.toman)) + ' تومان';
    $('#t2STotL').innerHTML = tl + `<em class="fee-mini">کارمزد ${pct(c.f)}</em>`;
    $('#t2STot').textContent = tv;
    const link = $('#t2LimitLink');
    link.classList.toggle('note', T.custom);
    link.firstChild.textContent = T.custom ? `سفارش تا رسیدن قیمت به این عدد در صف می‌ماند ` : 'سفارش با قیمت دلخواه ';
    gwRender($('.gw[data-gw="t2"]'), 'flow', ok && !needPrice && !guest && T.asset === 'gold' ? (buy ? c.grams : -c.grams) : 0, T.side); if (T.asset === 'silver') $('.gw[data-gw="t2"]').hidden = true;
    // CTA
    t2Btn.disabled = !(ok && !needPrice); t2Btn.classList.toggle('topup', topup);
    t2Btn.querySelector('.label').textContent =
        !T.raw     ? (T.unit === 'toman' ? 'مبلغ را وارد کنید' : 'مقدار را وارد کنید')
      : err        ? `${word} ${aw()}`
      : needPrice  ? 'قیمت دلخواه را وارد کنید'
      : topup      ? 'واریز و خرید'
      :              `${word} ${fmtG(c.grams, 3)} گرم ${aw()}`;
  }

  // inputs (same keyboard rules / limits as the current page)
  registerInput(t2Input, 'num', k => setRaw(typeInto(T.raw, k, T.unit === 'gram', MAX_INT[T.unit])));
  inputs.get(t2Input).decimal = () => T.unit === 'gram';
  t2Input.addEventListener('input', () => setRaw(cleanNum(t2Input.value, T.unit === 'gram', MAX_INT[T.unit])));
  registerInput(t2Price, 'num', k => { T.praw = typeInto(T.praw, k, false, MAX_INT.price); renderTrade(); });
  t2Price.addEventListener('input', () => { T.praw = cleanNum(t2Price.value, false, MAX_INT.price); renderTrade(); });
  [[t2Input, t2Card], [t2Input, $('#t2Num')], [t2Price, t2PField], [t2Price, $('#t2PNum')]].forEach(([i, box]) => {
    i.addEventListener('focus', () => box.classList.add('focused'));
    i.addEventListener('blur',  () => box.classList.remove('focused'));
  });
  t2Price.addEventListener('blur', () => setTimeout(() => { if (kbTarget !== t2Price) revertEmptyPrice(); }, 0));
  const focusIn = el => { el.focus({ preventScroll:true }); openKb(el); };
  // taps on the card / chips / toggles keep the field focused (keyboard stays, nothing jumps)
  $$('.t2-keep, #t2Card').forEach(el => el.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); }));
  t2Card.addEventListener('click', e => { if (!e.target.closest('.unit-tg, input')) focusIn(t2Input); });
  t2PField.addEventListener('click', e => { if (!e.target.closest('#t2PCancel, input')) focusIn(t2Price); });
  $$('.seg2 button').forEach(b => b.addEventListener('click', () => setSide(b.dataset.side)));
  $$('#screenTrade2 .unit-tg button').forEach(b => b.addEventListener('click', () => {
    const u = b.dataset.unit; if (u === T.unit) return;
    const c = calc2(); T.unit = u;
    const r = !T.raw ? '' : u === 'gram' ? String(Math.floor(c.grams * 1000) / 1000) : String(Math.round(c.toman));
    device.classList.toggle('kb-decimal', kbTarget === t2Input && u === 'gram');
    setRaw(r === '0' ? '' : r);
  }));
  t2Chips.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setRaw(b.dataset.raw); });
  function editPrice2(){ T.custom = true; T.praw = ''; renderTrade(); focusIn(t2Price); }
  $('#t2LimitLink').addEventListener('click', () => { if (!T.custom) editPrice2(); });
  $('#t2PCancel').addEventListener('click', () => { T.custom = false; T.praw = ''; closeKb(); renderTrade(); });
  $('#t2Help').addEventListener('click', () => openModal(rulesModal));
  attachPTR($('#t2Scroll'), $('#t2Ptr'), async () => { await wait(900); tick(2); renderTrade(); });

  // ---------- confirmation sheet: price held for 30 s, then re-quoted ----------
  Object.assign(screens, { buy:$('#screenBuy') });
  const confirmModal = $('#confirmModal'), cfBtn = $('#cfBtn'); let cfFrom = 'trade';
  let cf = null;
  function quote(){
    const c = calc2(), buy = T.side === 'buy', w = wallet();
    const topup = buy && c.toman > w.toman;
    return { ...c, buy, topup, custom:T.custom, wallet:w.toman, asset:T.asset };
  }
  const row = (k, v, cls = '') => `<div class="pf-row ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const TICKET = '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 9C21.25 6.99464 20.9812 6.04177 20.4697 5.53027C19.9582 5.01878 19.0054 4.75 17 4.75H7C4.99464 4.75 4.04177 5.01878 3.53027 5.53027C3.03268 6.02787 2.76615 6.9432 2.75195 8.83887C4.18376 9.17849 5.25 10.4647 5.25 12C5.25 13.5352 4.18365 14.8205 2.75195 15.1602C2.76606 17.0565 3.03259 17.972 3.53027 18.4697C4.04177 18.9812 4.99464 19.25 7 19.25H17C19.0054 19.25 19.9582 18.9812 20.4697 18.4697C20.9217 18.0178 21.1823 17.2211 21.2373 15.6582C19.811 15.3147 18.75 14.0314 18.75 12.5C18.75 10.964 19.8172 9.67676 21.25 9.33789V9ZM22.75 10C22.75 10.4142 22.4142 10.75 22 10.75C21.0342 10.75 20.25 11.5342 20.25 12.5C20.25 13.4658 21.0342 14.25 22 14.25C22.4142 14.25 22.75 14.5858 22.75 15C22.75 16.9946 22.5188 18.5418 21.5303 19.5303C20.5418 20.5188 18.9946 20.75 17 20.75H7C5.00536 20.75 3.45823 20.5188 2.46973 19.5303C1.48122 18.5418 1.25 16.9946 1.25 15V14.5C1.25 14.0858 1.58579 13.75 2 13.75C2.96579 13.75 3.75 12.9658 3.75 12C3.75 11.0342 2.96579 10.25 2 10.25C1.58579 10.25 1.25 9.91421 1.25 9.5V9C1.25 7.00536 1.48122 5.45823 2.46973 4.46973C3.45823 3.48122 5.00536 3.25 7 3.25H17C18.9946 3.25 20.5418 3.48122 21.5303 4.46973C22.5188 5.45823 22.75 7.00536 22.75 9V10Z" fill="currentColor"/> <path d="M9.25 20V18C9.25 17.5858 9.58579 17.25 10 17.25C10.4142 17.25 10.75 17.5858 10.75 18V20C10.75 20.4142 10.4142 20.75 10 20.75C9.58579 20.75 9.25 20.4142 9.25 20ZM9.25 14V10C9.25 9.58579 9.58579 9.25 10 9.25C10.4142 9.25 10.75 9.58579 10.75 10V14C10.75 14.4142 10.4142 14.75 10 14.75C9.58579 14.75 9.25 14.4142 9.25 14ZM9.25 6V4C9.25 3.58579 9.58579 3.25 10 3.25C10.4142 3.25 10.75 3.58579 10.75 4V6C10.75 6.41421 10.4142 6.75 10 6.75C9.58579 6.75 9.25 6.41421 9.25 6Z" fill="currentColor"/></svg>';
  const chancesOf = g => Math.max(1, Math.floor(g * 20));          // campaign: 20 chances per gram bought
  // pre-invoice: the same layout as the app's «پیش فاکتور خرید» page, as a sheet
  function renderConfirm(){
    const q = cf, T_ = n => fmtNum(Math.round(n)) + ' تومان';
    $('#confirmModal .pf-hero').hidden = q.kind === 'deposit';
    if (q.kind === 'deposit'){
      $('#cfTitle').textContent = q.title || 'پیش‌فاکتور واریز';
      $('#cfRows').innerHTML = q.ship ? row('هزینه ارسال و بیمه', T_(q.ship)) + row('پرداخت از کیف پول', T_(q.wallet)) + row('مبلغ قابل پرداخت', T_(q.toman), 'total')
        : row('مبلغ واریز', T_(q.toman)) + row('کارمزد', 'رایگان') + row('مبلغ کل', T_(q.toman), 'total');
      cfBtn.querySelector('.label').textContent = `پرداخت ${T_(q.toman)}`;
      $('#cfPay').hidden = false; renderPay(); $('#cfChance').hidden = true;
      return;
    }
    const hero = $('#confirmModal .pf-hero'), hi = hero.querySelector('img'), ag = q.asset === 'silver';   // the bar matches the metal
    if (!hi.dataset.gold) hi.dataset.gold = hi.src;
    hi.src = ag ? $('#walSilver img').src : hi.dataset.gold; hero.classList.toggle('silver', ag);
    const camp_ = !!camp().chances && q.buy && !q.custom && q.asset !== 'silver', ch = chancesOf(q.grams);
    $('#cfTitle').textContent = q.custom ? `ثبت سفارش ${q.buy ? 'خرید' : 'فروش'} با قیمت دلخواه` : `پیش‌فاکتور ${q.buy ? 'خرید' : 'فروش'}`;
    let h = row('مقدار ' + aw(q.asset), (camp_ ? `<em class="pf-chance">${TICKET}+${toFa(ch)} شانس</em>` : '') + fmtG(q.grams, 3) + ' گرم');
    h += row(q.custom ? 'قیمت دلخواه هر گرم' : 'قیمت هر گرم', T_(q.p));
    h += row('کارمزد', q.f ? T_(q.feeT) : `<s class="fee-old">${pct(BASE_FEE)}</s><em class="free">۰٪ کارمزد</em>`);
    const tot = q.toman + (q.ship || 0);
    if (q.ship) h += row('هزینه ارسال و بیمه', T_(q.ship));
    if (q.buy) h += row('پرداخت از کیف پول', T_(Math.min(q.wallet, tot)));
    h += row(q.buy ? 'مبلغ کل' : 'مبلغ دریافتی (به کیف پول)', T_(q.buy ? tot : q.toman), 'total');
    $('#cfRows').innerHTML = h;
    cfBtn.querySelector('.label').textContent = q.custom ? 'ثبت سفارش' : q.buy ? `پرداخت ${T_(q.topup ? tot - q.wallet : tot)}` : 'تأیید و فروش';
    $('#cfPay').hidden = !(q.buy && q.topup && !q.custom); renderPay();
    $('#cfChance').hidden = !camp_; $('#cfChanceTxt').textContent = `با این خرید ${toFa(ch)} شانس قرعه‌کشی دریافت می‌کنید.`;
  }
  const PAY_METHODS = [
    { id:'gateway', title:'درگاه پرداخت', sub:'پرداخت آنلاین با همه کارت‌های عضو شتاب', available:true,
      icon:'<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 7.75488C22.4142 7.75488 22.75 8.09067 22.75 8.50488C22.75 8.9191 22.4142 9.25488 22 9.25488H2C1.58579 9.25488 1.25 8.9191 1.25 8.50488C1.25 8.09067 1.58579 7.75488 2 7.75488H22Z" fill="currentColor"/> <path d="M8 15.7549C8.41421 15.7549 8.75 16.0907 8.75 16.5049C8.75 16.9191 8.41421 17.2549 8 17.2549H6C5.58579 17.2549 5.25 16.9191 5.25 16.5049C5.25 16.0907 5.58579 15.7549 6 15.7549H8Z" fill="currentColor"/> <path d="M14.5 15.7549C14.9142 15.7549 15.25 16.0907 15.25 16.5049C15.25 16.9191 14.9142 17.2549 14.5 17.2549H10.5C10.0858 17.2549 9.75 16.9191 9.75 16.5049C9.75 16.0907 10.0858 15.7549 10.5 15.7549H14.5Z" fill="currentColor"/> <path d="M21.25 16.1045V7.89453C21.25 6.13588 21.0087 5.33715 20.583 4.91699C20.1537 4.49358 19.3357 4.25488 17.5498 4.25488H6.44043C4.65943 4.25488 3.84403 4.49379 3.41602 4.91699C2.99101 5.33725 2.75003 6.13601 2.75 7.89453V16.1152C2.75003 17.8742 2.99163 18.672 3.41602 19.0908C3.84317 19.5123 4.65682 19.7501 6.4375 19.7451H17.5596C19.3405 19.7451 20.1559 19.5062 20.584 19.083C21.009 18.6627 21.25 17.8633 21.25 16.1045ZM22.75 16.1045C22.75 17.8556 22.546 19.2522 21.6387 20.1494C20.7342 21.0437 19.3286 21.2451 17.5596 21.2451H6.44043C4.6726 21.25 3.26737 21.052 2.3623 20.1592C1.45428 19.2631 1.25003 17.8659 1.25 16.1152V7.89453C1.25003 6.14364 1.45411 4.74776 2.36133 3.85059C3.26581 2.95628 4.67143 2.75488 6.44043 2.75488H17.5498C19.3234 2.75488 20.7309 2.95585 21.6367 3.84961C22.5459 4.74686 22.75 6.14359 22.75 7.89453V16.1045Z" fill="currentColor"/></svg>' },
    { id:'direct', title:'واریز مستقیم', sub:'واریز از حساب بانکی به حساب زرپین', available:false,
      icon:'<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 9.41961H2C1.59 9.41961 1.25 9.07961 1.25 8.66961V7.09961C1.25 6.40961 1.66 5.77961 2.29 5.49961L11.29 1.49961C11.74 1.29961 12.26 1.29961 12.71 1.49961L21.71 5.49961C22.34 5.77961 22.75 6.40961 22.75 7.09961V8.66961C22.75 9.07961 22.41 9.41961 22 9.41961ZM2.75 7.91961H21.25V7.09961C21.25 6.99961 21.19 6.90961 21.1 6.86961L12.1 2.86961C12.04 2.83961 11.96 2.83961 11.9 2.86961L2.9 6.86961C2.81 6.90961 2.75 6.99961 2.75 7.09961V7.91961Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M3.66992 18.75C3.25992 18.75 2.91992 18.41 2.91992 18V9C2.91992 8.59 3.25992 8.25 3.66992 8.25C4.07992 8.25 4.41992 8.59 4.41992 9V18C4.41992 18.41 4.07992 18.75 3.66992 18.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.3301 18.75C19.9201 18.75 19.5801 18.41 19.5801 18V9C19.5801 8.59 19.9201 8.25 20.3301 8.25C20.7401 8.25 21.0801 8.59 21.0801 9V18C21.0801 18.41 20.7401 18.75 20.3301 18.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M9.22021 16.6402C8.81021 16.6402 8.47021 16.3002 8.47021 15.8902V11.4502C8.47021 11.0402 8.81021 10.7002 9.22021 10.7002C9.63021 10.7002 9.97021 11.0402 9.97021 11.4502V15.8902C9.97021 16.3002 9.63021 16.6402 9.22021 16.6402Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.7798 16.6402C14.3698 16.6402 14.0298 16.3002 14.0298 15.8902V11.4502C14.0298 11.0402 14.3698 10.7002 14.7798 10.7002C15.1898 10.7002 15.5298 11.0402 15.5298 11.4502V15.8902C15.5298 16.3002 15.1898 16.6402 14.7798 16.6402Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M22 22.7499H2C1.59 22.7499 1.25 22.4099 1.25 21.9999V18.6699C1.25 18.2599 1.59 17.9199 2 17.9199H22C22.41 17.9199 22.75 18.2599 22.75 18.6699V21.9999C22.75 22.4099 22.41 22.7499 22 22.7499ZM2.75 21.2499H21.25V19.4199H2.75V21.2499Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>' },
    { id:'digipay', title:'دیجی‌پی', sub:'پرداخت با کیف پول یا اعتبار دیجی‌پی', available:false,
      icon:'<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.75 11.5098C20.7499 9.8542 19.3958 8.50016 17.7402 8.50003H6.25977C4.60417 8.50016 3.25013 9.8542 3.25 11.5098V18.2403C3.25013 19.8959 4.60417 21.2499 6.25977 21.25H17.7402C19.3958 21.2499 20.7499 19.8959 20.75 18.2403V17.7998H19.5996C18.1888 17.7996 16.8195 16.7671 16.6924 15.2422C16.6182 14.4329 16.9042 13.6727 17.4111 13.1211L17.5156 13.0137C18.0267 12.4958 18.7259 12.2002 19.4805 12.2002H20.75V11.5098ZM22.25 12.9502C22.2499 13.3644 21.9142 13.7002 21.5 13.7002H19.4805C19.1214 13.7002 18.805 13.8393 18.5771 14.0733C18.5728 14.0778 18.568 14.0826 18.5635 14.0869C18.2977 14.3465 18.1493 14.7161 18.1865 15.1084L18.1875 15.1182C18.2407 15.7529 18.8509 16.2996 19.5996 16.2998H21.5C21.9142 16.2998 22.2499 16.6357 22.25 17.0498V18.2403C22.2499 20.7243 20.2243 22.7499 17.7402 22.75H6.25977C3.77574 22.7499 1.75013 20.7243 1.75 18.2403V11.5098C1.75013 9.02578 3.77574 7.00016 6.25977 7.00003H17.7402C20.2243 7.00016 22.2499 9.02578 22.25 11.5098V12.9502Z" fill="currentColor"/> <path d="M14.0996 7.74973V3.94992C14.0995 3.14248 13.293 2.58863 12.5459 2.8718L4.60547 5.8718C3.78854 6.18093 3.25 6.96089 3.25 7.84055V12.4099C3.25 12.8241 2.91421 13.1599 2.5 13.1599C2.08579 13.1599 1.75 12.8241 1.75 12.4099V7.84055C1.75 6.34033 2.67134 4.99943 4.07422 4.46848L12.0146 1.46848L12.1768 1.41281C13.8609 0.892722 15.5995 2.15535 15.5996 3.94992V7.74973C15.5996 8.16394 15.2638 8.49973 14.8496 8.49973C14.4356 8.49952 14.0996 8.16381 14.0996 7.74973Z" fill="currentColor"/> <path d="M21.8086 13.9698C21.8084 13.8511 21.7246 13.7375 21.5918 13.7071L21.5322 13.7002H19.4785C19.1196 13.7003 18.8049 13.8394 18.5771 14.0733C18.5728 14.0778 18.568 14.0826 18.5635 14.0869C18.3308 14.3142 18.1868 14.6256 18.1797 14.9629L18.1855 15.1094L18.1875 15.1182C18.2407 15.7529 18.8509 16.2996 19.5996 16.2998H21.54C21.7025 16.2901 21.8086 16.1638 21.8086 16.0303V13.9698ZM23.3086 16.0303C23.3086 16.9944 22.5387 17.7656 21.5859 17.7998H19.5996C18.1888 17.7996 16.8195 16.7671 16.6924 15.2422C16.6182 14.4329 16.9042 13.6727 17.4111 13.1211L17.5156 13.0137C18.0266 12.496 18.7242 12.2003 19.4785 12.2002H21.5859C22.5386 12.2344 23.3084 13.0058 23.3086 13.9698V16.0303Z" fill="currentColor"/> <path d="M14 11.25C14.4142 11.25 14.75 11.5858 14.75 12C14.75 12.4142 14.4142 12.75 14 12.75H7C6.58579 12.75 6.25 12.4142 6.25 12C6.25 11.5858 6.58579 11.25 7 11.25H14Z" fill="currentColor"/></svg>' },
  ];
  let payMethod = 'gateway', payOpen = false;
  // payment-method list — one renderer for the pre-invoice sheet and the deposit page
  function renderPayIn(root, open){
    const drop = PAY_METHODS.length > 2, box = $(root + 'List');
    if (!box.children.length) box.innerHTML = PAY_METHODS.map(m => `<div class="pay-w" data-w="${m.id}"><div class="pay-wi"><button type="button" class="pay-opt" role="radio" data-pay="${m.id}"${m.available ? '' : ' disabled'}>
      <span class="pay-ic">${m.icon}</span><span class="pay-t"><b>${m.title}${m.available ? '' : ' <em class="soon-pill">به‌زودی</em>'}</b><small>${m.sub}</small></span><span class="pay-radio" aria-hidden="true"></span></button></div></div>`).join('');
    $(root).classList.toggle('drop', drop); $(root).classList.toggle('open', drop && open);
    $(root + 'Head').disabled = !drop; $(root + 'Head').setAttribute('aria-expanded', drop && open);
    PAY_METHODS.forEach((m, i) => {
      const w = box.querySelector(`[data-w="${m.id}"]`), on = m.id === payMethod, shut = drop && !open && !on;
      w.classList.toggle('col', shut); w.inert = shut; w.style.order = drop && !open && on ? -1 : i;
      const bt = w.querySelector('.pay-opt'); bt.classList.toggle('on', on); bt.setAttribute('aria-checked', on);
    });
  }
  const renderPay = () => renderPayIn('#cfPay', payOpen);
  let tuPayOpen = false; const renderTuPay = () => renderPayIn('#tuPay', tuPayOpen);
  $('#tuPayList').addEventListener('click', e => { const b = e.target.closest('.pay-opt'); if (!b || b.disabled) return; if (PAY_METHODS.length > 2 && !tuPayOpen){ tuPayOpen = true; return renderTuPay(); } payMethod = b.dataset.pay; tuPayOpen = false; renderTuPay(); });
  $('#tuPayHead').addEventListener('click', () => { tuPayOpen = !tuPayOpen; renderTuPay(); });
  $('#cfPayList').addEventListener('click', e => { const b = e.target.closest('.pay-opt'); if (!b || b.disabled) return; if (PAY_METHODS.length > 2 && !payOpen){ payOpen = true; return renderPay(); } payMethod = b.dataset.pay; payOpen = false; renderPay(); });
  $('#cfPayHead').addEventListener('click', () => { payOpen = !payOpen; renderPay(); });
  function openConfirm(make = quote){
    cf = make(); cf.make = make; renderConfirm();
    payOpen = false; renderPay();
    $('#confirmModal .pf-body').scrollTop = 0; openModal(confirmModal);
  }
  t2Btn.addEventListener('click', () => {
    closeKb();
    if (gate()) return;             // guest with a valid order → login, then back here
    openConfirm();
  });
  cfBtn.addEventListener('click', async () => {
    if (cf.kind === 'deposit' || (cf.buy && !cf.custom)){ closeModal(confirmModal); return startBuy(cf); }      // ← the payment / purchase flow
    setLoading(cfBtn, true); await wait(900); setLoading(cfBtn, false); closeModal(confirmModal);
    if (!cf.custom){ cfFrom = state.screen; return sellSucceeded(cf); }
    const g = fmtG(cf.grams, 3) + ' گرم ' + aw(cf.asset);
    recordTrade(cf);
    showToast(OK_ICON + '<span>' + (cf.custom ? 'سفارش با قیمت دلخواه ثبت شد' : `${g} فروختی`) + '</span>');
    T.custom = false; T.praw = ''; setRaw('');
  });

  /* ---------- THE payment / purchase flow (every buy and every deposit uses it) ----------
     pre-invoice sheet → [gateway] → processing page:
       ① «واریز به کیف پول» (gateway only) ✓ — or ✗ payment failed → «تلاش دوباره» / «بازگشت به صفحه اصلی»
       ② «خرید طلا» (buys only), ~3 s → success · or failed: the money stays in the wallet → «تلاش دوباره» → success */
  let BQ = null, brMode = 'work';
  const T_fmt = n => fmtNum(Math.round(n)) + ' تومان';
  const STEP_OK = '<svg class="ico c-ok" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM16.78 9.7L11.11 15.37C10.97 15.51 10.78 15.59 10.58 15.59C10.38 15.59 10.19 15.51 10.05 15.37L7.22 12.54C6.93 12.25 6.93 11.77 7.22 11.48C7.51 11.19 7.99 11.19 8.28 11.48L10.58 13.78L15.72 8.64C16.01 8.35 16.49 8.35 16.78 8.64C17.07 8.93 17.07 9.4 16.78 9.7Z" fill="currentColor"/></svg>';
  const STEP_X = '<svg class="ico c-bad" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM15.36 14.3C15.65 14.59 15.65 15.07 15.36 15.36C15.21 15.51 15.02 15.58 14.83 15.58C14.64 15.58 14.45 15.51 14.3 15.36L12 13.06L9.7 15.36C9.55 15.51 9.36 15.58 9.17 15.58C8.98 15.58 8.79 15.51 8.64 15.36C8.35 15.07 8.35 14.59 8.64 14.3L10.94 12L8.64 9.7C8.35 9.41 8.35 8.93 8.64 8.64C8.93 8.35 9.41 8.35 9.7 8.64L12 10.94L14.3 8.64C14.59 8.35 15.07 8.35 15.36 8.64C15.65 8.93 15.65 9.41 15.36 9.7L13.06 12L15.36 14.3Z" fill="currentColor"/></svg>';
  const isDep = () => BQ.kind === 'deposit';
  const viaGateway = () => isDep() || BQ.topup;
  // phase: 'pay' (checking the payment) · 'payfail' · 'buy' (buying gold) · 'paid' (deposit done)
  function setWork(phase){
    const st = (cls, t, sub) => `<li class="${cls}"><span class="br-dot">${cls === 'done' ? STEP_OK : cls === 'fail' ? STEP_X : '<i></i>'}</span><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></li>`;
    const fail = phase === 'payfail';
    let h = '';
    if (viaGateway()) h += st(phase === 'pay' ? 'now' : fail ? 'fail' : 'done', 'واریز به کیف پول',
      phase === 'pay' ? 'در حال بررسی پرداخت' : fail ? 'پرداخت ناموفق بود' : `${T_fmt(BQ.payAmt)} به کیف پول شما واریز شد.`);
    if (!isDep() && !BQ.noBuy) h += st(phase === 'buy' ? 'now' : phase === 'dlv' ? 'done' : 'wait', 'خرید ' + aw(BQ.asset), `خرید ${g3(BQ.grams)} ${asOf(BQ.asset).full}`);
    if (BQ.dlv) h += st(phase === 'dlv' ? 'now' : 'wait', 'ثبت درخواست تحویل', BQ.dlvShip ? 'ارسال درب منزل' : 'تحویل در شعبه');
    $('#brSteps').innerHTML = h;
    $('#brSpin').hidden = fail; $('#brPayWarn').hidden = !fail; $('#brPayActs').hidden = !fail;
    $('#brWorkTitle').textContent = fail ? 'پرداخت انجام نشد' : BQ.dlv ? 'در حال ثبت درخواست تحویل' : isDep() ? 'در حال واریز' : 'در حال خرید ' + aw(BQ.asset);
    $('#brWorkTxt').textContent = fail ? 'مبلغی به کیف‌پول شما واریز نشد. اگر مبلغی از حساب بانکی شما کم شده باشد، حداکثر تا ۷۲ ساعت به حساب شما برمی‌گردد.'
                                       : 'لطفاً چند لحظه صبر کنید و از این صفحه خارج نشوید.';
  }
  function brShow(mode){
    brMode = mode;
    ['work', 'ok', 'fail'].forEach(m => $('#br' + m[0].toUpperCase() + m.slice(1)).hidden = m !== mode);
  }
  function payToWallet(v){                            // gateway money lands in the wallet first (a «واریز تومان» in history)
    v = Math.round(v); if (v <= 0) return;
    STK.toman += v; if (BQ && BQ.silent){ renderTotals(); renderWallet(); return; }
    BQ.depId = 'g' + Date.now(); HIST.unshift({ id:BQ.depId, tab:'deposit', title:'واریز تومان', asset:'toman', v, src:'درگاه پرداخت', status:'done', date:[...J_TODAY, nowHM()], code:code12() });
    renderTotals(); renderWallet();
  }
  /* ---------- ONE success page for every money action ----------
     واریز: «خرید طلا» · «صفحه اصلی»  —  برداشت / خرید / فروش: «صفحه اصلی» · «تاریخچه»  —  inside another flow: «ادامه» · «کیف پول» */
  const OKH = { a:null, b:null };
  const okHome = () => { stStack = []; go('home', true); markTabs(); T.custom = false; T.praw = ''; setRaw(''); };
  const goHist = tab => () => { HF.tab = tab; HF.openOnly = false; renderHistory(); $('#hsList').scrollTop = 0; stStack = ['home']; go('history'); T.custom = false; T.praw = ''; setRaw(''); };
  const goWallet = () => { stStack = []; renderWallet(); go('wallet', true); markTabs(); };
  const goBuyGold = () => { stStack = []; T.custom = false; T.praw = ''; setRaw(''); setSide('buy'); go('trade', true); markTabs(); renderTrade(); };
  const okCode = h => h ? `زمان تراکنش: ${jFmt(h.date)} - ${h.date[3]} · شماره پیگیری <bdi>${h.code}</bdi>` : '';
  function showOk({ title, txt, rows, a, b, h }){
    $('#brOkTitle').textContent = title; $('#brOkTxt').textContent = txt; $('#brOkRows').innerHTML = rows;
    $('#brOkBtn .label').textContent = a[0]; $('#brOk2 .label').textContent = b[0]; OKH.a = a[1]; OKH.b = b[1];
    $('#brOkCode').innerHTML = okCode(h); brShow('ok');
  }
  const inflowBtns = () => [['ادامه', () => BQ.onDone()], ['کیف پول', goWallet]];
  function buySucceeded(){
    const h = recordTrade(BQ), inflow = BQ.ctx === 'inflow';
    const [a, b] = inflow ? inflowBtns() : [['صفحه اصلی', okHome], ['تاریخچه', goHist('trade')]];
    showOk({ title:'خرید با موفقیت انجام شد', txt:`${g3(BQ.grams)} ${asOf(BQ.asset).full} به کیف پول شما اضافه شد.`,
      rows:srow('مقدار ' + aw(BQ.asset), g3(BQ.grams)) + srow('قیمت هر گرم', T_fmt(BQ.p)) + srow('مبلغ کل', T_fmt(BQ.toman), 'total'), a, b, h:inflow ? null : h });
  }
  function depositSucceeded(){
    const inflow = BQ.ctx === 'inflow', h = HIST.find(x => x.id === BQ.depId);
    const [a, b] = inflow ? inflowBtns() : [['خرید طلا', goBuyGold], ['صفحه اصلی', okHome]];
    showOk({ title:BQ.ship ? 'هزینه ارسال پرداخت شد' : 'واریز با موفقیت انجام شد', txt:`${T_fmt(BQ.payAmt)} به کیف پول شما واریز شد.`,
      rows:srow('مبلغ واریز', T_fmt(BQ.payAmt)) + srow('روش پرداخت', 'درگاه پرداخت') + srow('موجودی کیف پول', T_fmt(STK.toman), 'total'), a, b, h:inflow ? null : h });
    if (!BQ.silent) sendSms(SMS_TEXT.topup(BQ.payAmt, STK.toman));
  }
  function sellSucceeded(q){
    BQ = { ...q, ctx:'trade' }; const h = recordTrade(q);
    showOk({ title:'فروش با موفقیت انجام شد', txt:`${T_fmt(q.toman)} به کیف پول شما اضافه شد.`,
      rows:srow('مقدار ' + aw(q.asset || 'gold'), g3(q.grams)) + srow('قیمت هر گرم', T_fmt(q.p)) + srow('مبلغ دریافتی', T_fmt(q.toman), 'total'),
      a:['صفحه اصلی', okHome], b:['تاریخچه', goHist('trade')], h });
    $('#screenBuy .br-body').scrollTop = 0; go('buy');
  }
  function withdrawSucceeded(h, b){
    BQ = { ctx:'withdraw' };
    showOk({ title:'درخواست برداشت ثبت شد', txt:'مبلغ حداکثر تا ۲۴ ساعت آینده به حساب شما واریز می‌شود.',
      rows:srow('مبلغ برداشت', T_fmt(h.v)) + srow('کارمزد برداشت', T_fmt(h.fee)) + srow('حساب مقصد', `${b.bank} · ${ibanShort(b)}`) + srow('مبلغ واریزی به حساب', T_fmt(h.v - h.fee), 'total'),
      a:['صفحه اصلی', okHome], b:['تاریخچه', goHist('withdraw')], h });
    $('#screenBuy .br-body').scrollTop = 0; go('buy');
  }
  /* ---------- physical delivery: payment → deposit lookup → buy (createOrder) → delivery request (withdraw), one page ----------
     any failure → one failure page: the shared title, the step's message, and a button to that step's history tab */
  const DLV_FAIL = { title:'ثبت درخواست تحویل فیزیکی با مشکل مواجه شد',
    payment:['پرداخت ناموفق بود. اگر مبلغی از حسابتان کسر شده، بخش «واریز» را در تاریخچه بررسی کنید.', 'deposit'],
    depositLookup:['وضعیت پرداخت مشخص نیست. بخش «واریز» را در تاریخچه بررسی کنید.', 'deposit'],
    createOrder:['خرید تأیید نشد. پیش از خرید دوباره، بخش «خرید و فروش» را در تاریخچه بررسی کنید.', 'trade'],
    withdraw:['ثبت درخواست تحویل تأیید نشد. پیش از تلاش مجدد، بخش «تحویل فیزیکی» را در تاریخچه بررسی کنید.', 'delivery'] };
  function failMode(dlv){ $('#brDlActs').hidden = !dlv; $('#brFailActs').hidden = dlv; }
  function dlFail(k){
    BQ.histTab = DLV_FAIL[k][1]; failMode(true);
    $('#brFailTitle').textContent = DLV_FAIL.title; $('#brFailTxt').textContent = DLV_FAIL[k][0];
    brShow('fail');
  }
  async function dlRequest(){                                   // the last step: the delivery request itself
    setWork('dlv'); await wait(1100); if (state.screen !== 'buy') return;
    if (test.dlvRes === 'withdraw') return dlFail('withdraw');
    BQ.onDone();
  }
  function startDlvOnly(onDone){                                // nothing to pay or buy: only the request step
    BQ = { dlv:true, noBuy:true, ctx:'inflow', dlvShip:DL.method === 'ship', onDone }; cfFrom = state.screen;
    setWork('dlv'); brShow('work'); $('#screenBuy .br-body').scrollTop = 0; go('buy');
    dlRequest();
  }
  async function runFlow(){
    const dres = BQ.dlv ? test.dlvRes : 'ok';
    if (viaGateway()){
      setWork('pay'); await wait(900); if (state.screen !== 'buy') return;
      if (dres === 'payment' || dres === 'depositLookup') return dlFail(dres);
      if (!BQ.dlv && test.buyres === 'payfail' && !BQ.payTried){ BQ.payTried = true; return setWork('payfail'); }
      payToWallet(BQ.payAmt);
    }
    if (isDep()){ if (BQ.dlv) return dlRequest(); setWork('paid'); await wait(700); return depositSucceeded(); }
    setWork('buy'); await wait(3000); if (state.screen !== 'buy') return;
    if (dres === 'createOrder') return dlFail('createOrder');
    if (BQ.dlv){ recordTrade(BQ); return dlRequest(); }
    if (test.buyres === 'fail' && !BQ.buyTried){
      BQ.buyTried = true;
      $('#brFailTxt').textContent = BQ.topup
        ? `مبلغ ${T_fmt(BQ.payAmt)} به کیف‌پول شما واریز شد اما خرید ${aw(BQ.asset)} با مشکل مواجه شد.`
        : `خرید ${aw(BQ.asset)} با مشکل مواجه شد و مبلغی از کیف‌پول شما کم نشد.`;
      $('#brFailTitle').textContent = 'خرید طلا انجام نشد'; failMode(false);
      return brShow('fail');
    }
    buySucceeded();
  }
  // where the flow started decides the success CTAs:
  //   trade  → «صفحه اصلی» · deposit → «خرید طلا» · inside another flow (staking, delivery…) → «ادامه»; secondary is always «کیف پول»
  const OK_CTA = { trade:'صفحه اصلی', deposit:'خرید طلا', inflow:'ادامه' };
  /* ---------- bank card (before every gateway payment): saved cards as a carousel + «افزودن کارت جدید» ---------- */
  const BANKS = [['621986', 'بلوبانک', 'بلو', 'linear-gradient(135deg, #3B82F6, #1D4ED8 55%, #6D28D9)'], ['606373', 'مهر ایران', 'مهر', 'linear-gradient(135deg, #22A06B, #0B6B4B)'],
    ['603799', 'ملی', 'ملی', 'linear-gradient(135deg, #1E3A8A, #0F172A)'], ['610433', 'ملت', 'ملت', 'linear-gradient(135deg, #E11D48, #9F1239)'], ['589210', 'سپه', 'سپه', 'linear-gradient(135deg, #2563EB, #1E40AF)'],
    ['627353', 'تجارت', 'تجا', 'linear-gradient(135deg, #0EA5E9, #075985)'], ['585983', 'تجارت', 'تجا', 'linear-gradient(135deg, #0EA5E9, #075985)'], ['603769', 'صادرات', 'صاد', 'linear-gradient(135deg, #1D4ED8, #172554)'],
    ['622106', 'پارسیان', 'پار', 'linear-gradient(135deg, #B91C1C, #7F1D1D)'], ['502229', 'پاسارگاد', 'پاس', 'linear-gradient(135deg, #CA8A04, #1C1917)'], ['627412', 'اقتصاد نوین', 'نوین', 'linear-gradient(135deg, #7C3AED, #4C1D95)'],
    ['621986', 'سامان', 'سام', 'linear-gradient(135deg, #2563EB, #1E3A8A)'], ['589463', 'رفاه', 'رفاه', 'linear-gradient(135deg, #0891B2, #164E63)'], ['603770', 'کشاورزی', 'کشا', 'linear-gradient(135deg, #16A34A, #14532D)'], ['628023', 'مسکن', 'مسکن', 'linear-gradient(135deg, #EA580C, #7C2D12)']];
  const bankOf = n => BANKS.find(b => String(n).startsWith(b[0]));
  const CARDS_DEMO = () => [{ id:'c1', num:'6219861034562330' }, { id:'c2', num:'6063731198405512' }];
  let CARDS = CARDS_DEMO(), cardSel = 'c1', bcNext = null;
  const maskCard = n => `${n.slice(0, 4)} ${n.slice(4, 6)}•• •••• ${n.slice(12)}`;
  const PLUS = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  let lastCard = 'c1';                                                       // the card used last time → pre-selected + «آخرین استفاده»
  const CARD_IC = '<svg class="ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="2.75" y="5.25" width="18.5" height="13.5" rx="2.5"/><path d="M2.75 9.5h18.5M6.5 15h4"/></svg>';
  const cardsEmpty = p => `<div class="ad-empty">${CARD_IC}<b>هنوز کارتی اضافه نکرده‌اید</b><p>${p}</p></div>`;
  function renderCards(){
    if (!CARDS.length){ $('#bcLead').hidden = true; $('#bcTrack').innerHTML = cardsEmpty('برای پرداخت با درگاه، یک کارت بانکی به نام خودتان اضافه کنید.'); cardSel = null; return bcSync(); }
    $('#bcLead').hidden = false;
    if (!CARDS.find(c => c.id === cardSel)) cardSel = CARDS.find(c => c.id === lastCard) ? lastCard : CARDS[0] ? CARDS[0].id : null;
    $('#bcTrack').innerHTML = CARDS.map(c => { const b = bankOf(c.num), on = c.id === cardSel;
      return `<button type="button" class="bcl${on ? ' on' : ''}" data-c="${c.id}" role="radio" aria-checked="${on}"><span class="bcl-mark" style="background:${b[3]}">${b[2]}</span>
        <span class="bcl-t"><b>${b[1]}${c.id === lastCard ? '<em class="bcl-tag">آخرین استفاده</em>' : ''}</b><small><bdi dir="ltr">${maskCard(c.num)}</bdi></small></span><span class="pay-radio" aria-hidden="true"></span></button>`; }).join('')
      + `<button type="button" class="bcl add" data-c="add"><span class="bcl-mark add">+</span><span class="bcl-t"><b>افزودن کارت جدید</b></span>${WD_CHEV}</button>`;
    bcSync();
  }
  function bcSync(){
    $$('#bcTrack .bcl[role="radio"]').forEach(x => { const on = x.dataset.c === cardSel; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    $('#bcPay .label').textContent = cardSel ? `پرداخت ${T_fmt(BQ ? BQ.payAmt : 0)}` : 'افزودن کارت جدید';
  }
  $('#bcTrack').addEventListener('click', e => { const b = e.target.closest('.bcl'); if (!b) return;
    if (b.dataset.c === 'add') return openCardAdd();
    cardSel = b.dataset.c; bcSync(); });
  function openCards(next){
    bcNext = next; cardSel = CARDS.find(c => c.id === lastCard) ? lastCard : CARDS[0] ? CARDS[0].id : null;
    $('#bcLead').innerHTML = `مبلغ <b>${T_fmt(BQ.payAmt)}</b> از کدام کارت پرداخت شود؟`;
    renderCards(); $('#screenCards .bc-body').scrollTop = 0; stGo('cards');
  }
  $('#bcPay').addEventListener('click', async () => {
    if (!cardSel) return openCardAdd();
    lastCard = cardSel; setLoading($('#bcPay'), true); await wait(700); setLoading($('#bcPay'), false);
    stStack.pop(); const f = bcNext; bcNext = null; f();                  // → the gateway (the processing page)
  });
  // add a card: 16 digits, the bank shows as soon as the first 6 are typed
  let caRaw = '';
  function caRender(){
    $('#caInput').value = caRaw.replace(/(\d{4})(?=\d)/g, '$1 ');
    const b = caRaw.length >= 6 && bankOf(caRaw);
    $('#caBank').innerHTML = b ? `<i style="background:${b[3]}">${b[2]}</i>${b[1]}` : '';
    $('#caErr').textContent = caRaw.length >= 6 && !b ? 'این کارت شناخته نشد؛ شماره را بررسی کنید.' : '';
    $('#caField').classList.toggle('bad', !!$('#caErr').textContent);
  }
  let caEdit = null;
  function openCardAdd(editId){
    caEdit = editId || null; const c = caEdit && CARDS.find(x => x.id === caEdit);
    $('#caTitle').textContent = c ? 'ویرایش کارت بانکی' : 'افزودن کارت بانکی'; $$('.ca-go .label').forEach(l => l.textContent = c ? 'ذخیره تغییرات' : 'افزودن کارت');
    caRaw = c ? c.num : ''; caRender(); stGo('cardAdd'); setTimeout(() => { if (state.screen === 'cardAdd'){ $('#caInput').focus({ preventScroll:true }); openKb($('#caInput')); } }, 420); }
  registerInput($('#caInput'), 'num', k => { caRaw = k === 'del' ? caRaw.slice(0, -1) : /\d/.test(k) && caRaw.length < 16 ? caRaw + k : caRaw; caRender(); });
  $('#caInput').addEventListener('input', () => { caRaw = toEn($('#caInput').value).replace(/\D/g, '').slice(0, 16); caRender(); });
  $('#caInput').addEventListener('focus', () => $('#caField').classList.add('focused'));
  $('#caInput').addEventListener('blur', () => $('#caField').classList.remove('focused'));
  $('#caField').addEventListener('click', () => { $('#caInput').focus({ preventScroll:true }); openKb($('#caInput')); });
  $$('.ca-go').forEach(btn => btn.addEventListener('click', async () => {
    const b = bankOf(caRaw);
    if (caRaw.length < 16 || !b){ $('#caErr').textContent = caRaw.length < 16 ? 'شماره کارت ۱۶ رقمی را کامل وارد کنید.' : 'این کارت شناخته نشد؛ شماره را بررسی کنید.'; $('#caField').classList.add('bad'); return shake($('#caField')); }
    if (CARDS.some(c => c.num === caRaw && c.id !== caEdit)){ $('#caErr').textContent = 'این کارت قبلاً اضافه شده است.'; $('#caField').classList.add('bad'); return shake($('#caField')); }
    closeKb(); setLoading(btn, true); await wait(1200); setLoading(btn, false);   // card-owner check (name must match the national ID)
    if (caEdit){ const e = CARDS.find(x => x.id === caEdit); if (e) e.num = caRaw; caEdit = null; renderCards(); renderMyCards(); stBack(); return showToast(OK_ICON + '<span>کارت ویرایش شد</span>'); }
    const c = { id:'c' + Date.now(), num:caRaw }; CARDS.push(c); cardSel = c.id; if (!CARDS.find(x => x.id === lastCard)) lastCard = c.id;
    renderCards(); renderMyCards(); stBack(); showToast(OK_ICON + `<span>کارت ${b[1]} اضافه شد</span>`);
  }));

  /* ---------- کارت‌های بانکی (menu): all cards · edit · delete · add ---------- */
  Object.assign(screens, { myCards:$('#screenMyCards') });
  const ICON_EDIT2 = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>';
  const ICON_DEL2 = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
  function renderMyCards(){
    $('#mcNote').hidden = !CARDS.length;
    $('#mcList').innerHTML = CARDS.length ? CARDS.map(c => { const b = bankOf(c.num);
      return `<div class="bcl" data-c="${c.id}"><span class="bcl-mark" style="background:${b[3]}">${b[2]}</span><span class="bcl-t"><b>${b[1]}${c.id === lastCard ? '<em class="bcl-tag">آخرین استفاده</em>' : ''}</b><small><bdi dir="ltr">${maskCard(c.num)}</bdi></small></span>
        <span class="ad-acts"><button type="button" data-edit="${c.id}" aria-label="ویرایش کارت">${ICON_EDIT2}</button><button type="button" class="danger" data-del="${c.id}" aria-label="حذف کارت">${ICON_DEL2}</button></span></div>`; }).join('')
      : cardsEmpty('کارت‌هایی که اضافه کنید اینجا نمایش داده می‌شوند و هنگام پرداخت آماده‌ی انتخاب‌اند.');
  }
  function openMyCards(){ if (gate()) return; renderMyCards(); stGo('myCards'); }
  let cdDelId = null;
  $('#mcList').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'); if (ed) return openCardAdd(ed.dataset.edit);
    const dl = e.target.closest('[data-del]'); if (!dl) return;
    cdDelId = dl.dataset.del; const c = CARDS.find(x => x.id === cdDelId), b = bankOf(c.num);
    $('#cdDelTxt').innerHTML = `کارت ${b[1]} <bdi dir="ltr">${maskCard(c.num)}</bdi> از کارت‌های شما حذف می‌شود. برای پرداخت با آن باید دوباره اضافه‌اش کنید.`;
    openModal($('#cdDelModal'));
  });
  $('#cdDelGo').addEventListener('click', () => {
    CARDS = CARDS.filter(c => c.id !== cdDelId);
    if (lastCard === cdDelId) lastCard = CARDS[0] ? CARDS[0].id : null;
    if (cardSel === cdDelId) cardSel = null;
    closeModal($('#cdDelModal')); renderMyCards(); renderCards(); showToast(OK_ICON + '<span>کارت حذف شد</span>');
  });
  $('#mcNew').addEventListener('click', () => openCardAdd());

  function startBuy(q, picked){
    if (!picked && (q.kind === 'deposit' || q.topup)){ BQ = { ...q }; BQ.payAmt = q.kind === 'deposit' ? q.toman : q.toman + (q.ship || 0) - q.wallet; return openCards(() => startBuy(q, true)); }   // gateway → pick the card first
    BQ = { ...q }; delete BQ.make;
    BQ.ctx = q.onDone ? 'inflow' : q.kind === 'deposit' ? 'deposit' : 'trade';
    BQ.payAmt = isDep() ? q.toman : (q.topup ? q.toman + (q.ship || 0) - q.wallet : 0);
    cfFrom = state.screen;
    setWork(viaGateway() ? 'pay' : 'buy'); brShow('work');
    $('#screenBuy .br-body').scrollTop = 0; go('buy');
    runFlow();
  }
  $('#brPayRetry').addEventListener('click', async () => {   // payment failed → pay again (the button loads), then the flow carries on
    setLoading($('#brPayRetry'), true); await wait(1200); setLoading($('#brPayRetry'), false);
    runFlow();
  });
  $('#brHome').addEventListener('click', () => { stStack = []; go('home', true); markTabs(); });
  $('#brRetry').addEventListener('click', async () => {      // retry: the button loads, then success
    setLoading($('#brRetry'), true); await wait(1600); setLoading($('#brRetry'), false);
    BQ.wallet = STK.toman; buySucceeded();
  });
  $('#brDlHist').addEventListener('click', () => goHist(BQ.histTab)());
  $('#brDlHome').addEventListener('click', okHome);
  $('#brOkBtn').addEventListener('click', () => OKH.a && OKH.a());
  $('#brOk2').addEventListener('click', () => OKH.b && OKH.b());
  $$('.br-wallet').forEach(b => b.addEventListener('click', () => {
    stStack = []; renderWallet(); go('wallet', true); markTabs();
    T.custom = false; T.praw = ''; setRaw('');
  }));

  /* ---------- واریز تومان (top-up) ---------- */
  Object.assign(screens, { topup:$('#screenTopup') });
  const TU = { raw:'' }, TU_MIN = 100000, TU_MAX = 400000000, tuInput = $('#tuInput');
  let tuFrom = 'home';
  function renderTopup(){
    const v = +TU.raw || 0;
    const err = TU.raw && v < TU_MIN ? 'حداقل مبلغ واریز ۱۰۰٬۰۰۰ تومان است.' : v > TU_MAX ? 'حداکثر مبلغ واریز با درگاه ۴۰۰٬۰۰۰٬۰۰۰ تومان است.' : '';
    const msg = err || TU.req;
    $('#tuBal').textContent = msg || 'موجودی کیف پول: ' + T_fmt(STK.toman); $('#tuBal').classList.toggle('bad', !!msg);
    $('#tuCard').classList.toggle('bad', !!msg);
    $('#tuVal').textContent = TU.raw ? fmtNum(v) : '';
    if (tuInput.value !== TU.raw) tuInput.value = TU.raw;
    $('#tuConv').textContent = v ? '≈ ' + g3(f3(v / MARKET.gold.v)) + ' طلا' : '';
    $$('#tuChips button').forEach(b => b.classList.toggle('on', TU.raw !== '' && +b.dataset.v === v));
    return { v, err };
  }
  function tuSet(r){ TU.raw = r; TU.req = ''; renderTopup(); }
  registerInput(tuInput, 'num', k => tuSet(typeInto(TU.raw, k, false, 9)));
  tuInput.addEventListener('input', () => tuSet(cleanNum(tuInput.value, false, 9)));
  tuInput.addEventListener('focus', () => { $('#tuCard').classList.add('focused'); $('#tuNum').classList.add('focused'); });
  tuInput.addEventListener('blur',  () => { $('#tuCard').classList.remove('focused'); $('#tuNum').classList.remove('focused'); });
  $('#tuCard').addEventListener('click', e => { if (!e.target.closest('input')){ tuInput.focus({ preventScroll:true }); openKb(tuInput); } });
  $$('.tu-keep, #tuCard, #tuBtn').forEach(el => el.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); }));
  $('#tuChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) tuSet(b.dataset.v); });
  $('#tuBtn').addEventListener('click', () => {
    const c = renderTopup();
    if (!TU.raw || c.err){ if (!TU.raw){ TU.req = 'مبلغ واریز را وارد کنید.'; renderTopup(); } shake($('#tuCard')); tuInput.focus({ preventScroll:true }); return openKb(tuInput); }
    closeKb();
    startBuy({ kind:'deposit', toman:c.v, buy:false, custom:false });             // no pre-invoice: amount + method are on this page → card → gateway
  });
  function openTopup(){
    if (gate()) return;
    if (state.screen !== 'topup') tuFrom = state.screen;
    TU.raw = ''; TU.req = ''; tuPayOpen = false; renderTopup(); renderTuPay(); go('topup');
  }
  $('#tuBack').addEventListener('click', () => { go(tuFrom, true); if (['home','trade','wallet'].includes(tuFrom)) markTabs(); });
  $$('[data-topup]').forEach(b => b.addEventListener('click', openTopup));

  /* =====================================================================
     برداشت تومان — WITHDRAW + شفاف‌سازی (support: «پولم کی می‌رسه؟» · PRD: رسید برداشت جیبیت)
     statuses: queued (هنوز به جیبیت نرفته) → waiting (ارسال شد، منتظر سیکل پایا) → done | failed · cancelled_user
     Paya cycles are a prototype assumption: 03:45 · 10:45 · 13:45 · 18:45, none on Fridays; cut-off 30 min before a cycle.
     ===================================================================== */
  Object.assign(screens, { withdraw:$('#screenWd') });
  const WD_CHEV = '<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg>', WD_CLOCK = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M12 7.5V12l3 2"/></svg>';
  const WD_FEE = 2000, WD_MIN = 100000, WD_LIVE = ['queued', 'waiting'];
  const IBANS_DEMO = () => [
    { id:'i1', bank:'بلوبانک',   mark:'بلو', color:'#1F6FEB', iban:'IR980560611828005100440501' },
    { id:'i2', bank:'بانک سامان', mark:'سام', color:'#2B4C9B', iban:'IR360560213780004654363001' },
    { id:'i3', bank:'بانک مهر ایران', mark:'مهر', color:'#22A06B', iban:'IR630600640701007042548001' }];
  let WD_IBANS = IBANS_DEMO();
  const PAYA = [[3, 45], [10, 45], [13, 45], [18, 45]], PAYA_CUT = 30;
  const WD = { raw:'', req:'', iban:null, rcptFail:false, cur:null };
  const isWd = h => h && h.tab === 'withdraw' && h.title === 'برداشت تومان';
  const ibanOf = id => WD_IBANS.find(b => b.id === id) || IBANS_DEMO().find(b => b.id === id) || IBANS_DEMO()[0];
  const ibanFa = s => toFa(s);
  const ibanShort = b => `<bdi dir="ltr">${toFa(b.iban.slice(0, 4))} ••• ${toFa(b.iban.slice(-4))}</bdi>`;
  const hm2m = t => { const [a, b] = toEn(t || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
  const m2hm = m => toFa(String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const WEEK = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const dayFa = j => { const d = jIdx(j) - jIdx(J_TODAY); return d === 0 ? 'امروز' : d === 1 ? 'فردا' : d === -1 ? 'دیروز' : WEEK[jDow(j)] + ' ' + jFmt(j, false); };
  // mock rows can say date:'now-6' (6 min ago) so the demo always shows a live request
  function wdLive(h){
    if (!isWd(h)) return h;
    const rel = v => typeof v === 'string' && v.startsWith('now-') ? Math.max(0, nowMin() - +v.slice(4)) : null;
    const dm = rel(h.date); if (dm !== null) h.date = [...J_TODAY, m2hm(dm)];
    const sm = rel(h.sent); if (sm !== null) h.sent = m2hm(sm);
    return h;
  }
  // the Paya cycle a request lands in
  function payaCycle(j, m){
    let d = j;
    for (let k = 0; k < 10; k++, d = jAddDays(d, 1)){
      if (jDow(d) === 5) continue;                                   // Friday: no Paya
      for (const [hh, mm] of PAYA){ const c = hh * 60 + mm; if (k > 0 || c - PAYA_CUT >= m) return { d, c }; }
    }
    return { d:j, c:PAYA[0][0] * 60 + PAYA[0][1] };
  }
  const wdCycle = h => payaCycle(h.date.slice(0, 3), hm2m(h.date[3]));
  const wdEtaShort = h => { const c = wdCycle(h); return `${dayFa(c.d)} ساعت ${m2hm(c.c)}`; };
  const wdLate = h => { const c = wdCycle(h); const now = jIdx(J_TODAY) * 1440 + nowMin(); return h.status === 'waiting' && now > jIdx(c.d) * 1440 + c.c + 60; };

  /* ---------- W1 form ---------- */
  const wdInput = $('#wdInput');
  let wdFrom = 'wallet';
  function renderWd(){
    const v = +WD.raw || 0, bal = STK.toman;
    const err = !WD.raw ? '' : v > bal ? 'مبلغ واردشده بیشتر از موجودی شماست.' : v < WD_MIN ? 'حداقل مبلغ برداشت ۱۰۰٬۰۰۰ تومان است.' : '';
    const msg = err || WD.req;
    $('#wdBal').textContent = msg || 'موجودی: ' + T_fmt(bal); $('#wdBal').classList.toggle('bad', !!msg); $('#wdBal').style.color = msg ? 'var(--content-danger)' : '';
    $('#wdCard').classList.toggle('bad', !!msg);
    $('#wdVal').textContent = WD.raw ? fmtNum(v) : '';
    if (wdInput.value !== WD.raw) wdInput.value = WD.raw;
    $('#wdFee').textContent = T_fmt(WD_FEE);
    $('#wdNet').textContent = v > WD_FEE && !err ? T_fmt(v - WD_FEE) : '—';
    const b = WD.iban && ibanOf(WD.iban);
    $('#wdIban').innerHTML = b ? `<span class="wd-bk" style="--c:${b.color}">${b.mark}</span><span><b>${b.bank}</b><small>${ibanFa(b.iban)}</small></span>${WD_CHEV}`
      : `<span><em>شبای مقصد را انتخاب کنید</em></span>${WD_CHEV}`;
    $('#wdBtn').classList.toggle('is-off', !(v && !err && b));
    return { v, err, b };
  }
  function wdSet(r){ WD.raw = r; WD.req = ''; $('#wdIban').classList.remove('bad'); renderWd(); }
  registerInput(wdInput, 'num', k => wdSet(typeInto(WD.raw, k, false, 10)));
  wdInput.addEventListener('input', () => wdSet(cleanNum(wdInput.value, false, 10)));
  wdInput.addEventListener('focus', () => { $('#wdCard').classList.add('focused'); $('#wdNum').classList.add('focused'); });
  wdInput.addEventListener('blur',  () => { $('#wdCard').classList.remove('focused'); $('#wdNum').classList.remove('focused'); });
  $('#wdCard').addEventListener('click', e => { if (!e.target.closest('input, #wdAll')){ wdInput.focus({ preventScroll:true }); openKb(wdInput); } });
  $$('.wd-keep, #wdCard, #wdBtn').forEach(el => el.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); }));
  $('#wdAll').addEventListener('click', () => wdSet(String(Math.floor(STK.toman))));
  // IBAN sheet
  function openIbans(){
    $('#wdIbls').innerHTML = !WD_IBANS.length ? `<div class="ad-empty" style="padding:28px 8px 8px"><svg class="ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg><b>هنوز شبایی ثبت نکرده‌اید</b><p>برای برداشت، شماره شبای حسابی به نام خودتان اضافه کنید.</p></div>` : WD_IBANS.map(b => `<button type="button" class="wd-ibl ${b.id === WD.iban ? 'on' : ''}" data-ib="${b.id}"><span class="wd-bk" style="--c:${b.color}">${b.mark}</span><span><b>${b.bank}</b><small>${ibanFa(b.iban)}</small></span><i aria-hidden="true"></i></button>`).join('');
    openModal($('#wdIbanModal'));
  }
  $('#wdIban').addEventListener('click', () => { closeKb(); openIbans(); });
  $('#wdIbls').addEventListener('click', e => { const b = e.target.closest('[data-ib]'); if (!b) return; WD.iban = b.dataset.ib; $('#wdIban').classList.remove('bad'); renderWd(); setTimeout(() => closeModal($('#wdIbanModal')), 120); });
  $('#wdBtn').addEventListener('click', () => {
    const c = renderWd();
    if (!WD.raw || c.err){ if (!WD.raw){ WD.req = 'مبلغ برداشت را وارد کنید.'; renderWd(); } shake($('#wdCard')); wdInput.focus({ preventScroll:true }); return openKb(wdInput); }
    if (!c.b){ closeKb(); $('#wdIban').classList.add('bad'); shake($('#wdIban')); return openIbans(); }
    closeKb();
    openOtpSheet({ title:'کد تأیید را وارد کنید', cta:'تأیید و برداشت', what:'برداشت', onVerify:() => placeWd(c.v, c.b) });
  });
  function placeWd(v, b){
    STK.toman -= v;
    const h = { id:'wd' + Date.now(), tab:'withdraw', title:'برداشت تومان', asset:'toman', v, fee:WD_FEE, iban:b.id, status:'queued', date:[...J_TODAY, nowHM()], code:code12() };
    HIST.unshift(h); WD.cur = h;
    setTimeout(() => { if (h.status !== 'queued') return; h.status = 'waiting'; h.sent = nowHM(); renderHistory();
    }, 20000);
    renderWallet(); renderTotals(); renderHistory();
    withdrawSucceeded(h, b);
    sendSms(`درخواست برداشت ${T_fmt(v)} ثبت شد.\nمبلغ حداکثر تا ۲۴ ساعت آینده به حساب شما واریز می‌شود.`);
  }
  function openWithdraw(){
    if (gate()) return;
    if (state.screen !== 'withdraw') wdFrom = state.screen;
    WD.raw = ''; WD.req = ''; WD.iban = WD_IBANS[0] ? WD_IBANS[0].id : null; $('#wdIban').classList.remove('bad');
    renderWd(); $('#wdScroll').scrollTop = 0; go('withdraw');
  }
  $('#wdBack').addEventListener('click', () => { closeKb(); go(wdFrom, true); if (['home', 'trade', 'wallet'].includes(wdFrom)) markTabs(); });
  $$('[data-wd]').forEach(b => b.addEventListener('click', openWithdraw));
  $('#gsWd').addEventListener('click', e => { if (gsAsset !== 'toman') return; e.stopImmediatePropagation(); closeModal($('#goldModal')); setTimeout(openWithdraw, 200); }, true);

  /* ---------- timeline (done page + tracking page share it) ---------- */
  const TL_OK = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM16.78 9.7L11.11 15.37C10.97 15.51 10.78 15.59 10.58 15.59C10.38 15.59 10.19 15.51 10.05 15.37L7.22 12.54C6.93 12.25 6.93 11.77 7.22 11.48C7.51 11.19 7.99 11.19 8.28 11.48L10.58 13.78L15.72 8.64C16.01 8.35 16.49 8.35 16.78 8.64C17.07 8.93 17.07 9.4 16.78 9.7Z" fill="currentColor"/></svg>';
  const TL_X = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM15.36 14.3C15.65 14.59 15.65 15.07 15.36 15.36C15.21 15.51 15.02 15.58 14.83 15.58C14.64 15.58 14.45 15.51 14.3 15.36L12 13.06L9.7 15.36C9.55 15.51 9.36 15.58 9.17 15.58C8.98 15.58 8.79 15.51 8.64 15.36C8.35 15.07 8.35 14.59 8.64 14.3L10.94 12L8.64 9.7C8.35 9.41 8.35 8.93 8.64 8.64C8.93 8.35 9.41 8.35 9.7 8.64L12 10.94L14.3 8.64C14.59 8.35 15.07 8.35 15.36 8.64C15.65 8.93 15.65 9.41 15.36 9.7L13.06 12L15.36 14.3Z" fill="currentColor"/></svg>';
  const TL_NOW = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M12 7.5V12l3 2"/></svg>';
  const TL_OFF = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/></svg>';
  const tlIc = c => `<span class="tl-ic ${c}">${c === 'done' ? TL_OK : c === 'bad' ? TL_X : c === 'now' ? TL_NOW : TL_OFF}</span>`;
  const tlLi = (c, t, when, d = '') => `<li class="${c}">${tlIc(c)}<div><p class="t"><b>${t}</b>${when ? `<small>${when}</small>` : ''}</p>${d}</div></li>`;
  function wdSteps(h, full){
    const b = ibanOf(h.iban), cyc = wdCycle(h), eta = `${dayFa(cyc.d)}، سیکل پایای ساعت ${m2hm(cyc.c)}`, st = h.status;
    const when0 = full ? `${dayFa(h.date)} ${h.date[3]}` : h.date[3];
    let o = tlLi('done', 'ثبت درخواست', when0);
    if (st === 'cancelled_user'){
      return o + tlLi('bad', 'لغو شد', '', `<p class="d">این درخواست را لغو کرده‌اید و ${T_fmt(h.v)} به کیف پول شما برگشت.</p>`);
    }
    o += st === 'queued' ? tlLi('now', 'ارسال به بانک', 'در صف', '<p class="d">درخواست شما در حال ارسال به بانک است. معمولاً چند دقیقه طول می‌کشد.</p>')
                         : tlLi('done', 'ارسال به بانک', h.sent || '');
    if (st === 'failed'){
      return o + tlLi('bad', 'واریز ناموفق', h.failAt || '', `<p class="d">بانک مقصد واریز را انجام نداد. <b>${T_fmt(h.v)}</b> به کیف پول شما برگشت. اطلاعات شبا را بررسی کنید و دوباره درخواست دهید.</p><button type="button" class="dl-pill soon">تماس با پشتیبانی</button>`);
    }
    if (st === 'done') return o + tlLi('done', 'واریز به حساب', `${dayFa(h.date)} ${h.paid || ''}`, full ? `<p class="d">${T_fmt(h.v - (h.fee || WD_FEE))} به ${b.bank} واریز شد.</p>` : '');
    const late = wdLate(h);
    return o + tlLi(st === 'waiting' ? 'now' : 'off', 'واریز به حساب', 'پیش‌بینی',
      `<p class="d">${eta}<br>معمولاً تا یک ساعت بعد از سیکل در ${b.bank} شما می‌نشیند.</p>` + (late ? '<p class="wdt-late">زمان پیش‌بینی‌شده گذشته است. رسید بانکی را ببینید؛ اگر مبلغ در آن واریزشده است، ممکن است بانک شما با تأخیر اعمال کند.</p>' : ''));
  }
  const wdRows = h => { const b = ibanOf(h.iban), fee = h.fee || WD_FEE;
    const back = ['failed', 'cancelled_user'].includes(h.status);       // nothing reached the bank account → show what came back
    return irow('مبلغ برداشت', T_fmt(h.v)) + (back ? irow('مبلغ برگشتی به کیف پول', T_fmt(h.v), 'strong')
      : irow('کارمزد برداشت', T_fmt(fee)) + irow('مبلغ واریزی به حساب', T_fmt(h.v - fee), 'strong')) + irow('حساب مقصد', `${b.bank} · ${ibanShort(b)}`); };

  // PRD «مشاهده رسید»: not sent to Jibit yet → message · waiting/succeed → fresh link (lives 3 min) and open Jibit · otherwise disabled
  const wdRcptOk = h => ['queued', 'waiting', 'done'].includes(h.status);
  async function openJibit(h, btn){
    if (!h || !wdRcptOk(h)) return;
    if (h.status === 'queued') return showToast('<span>درخواست شما در حال ارسال به بانک است.</span>');
    if (btn){ setLoading(btn, true); await wait(700); setLoading(btn, false); }
    if (WD.rcptFail) return showToast('<span>دریافت رسید با مشکل مواجه شد. لطفاً دوباره تلاش کنید.</span>');
    $('#rdSpin img').src = $('#brSpin img').src; $('#screenRedir h2').textContent = 'در حال انتقال به جیبیت'; stGo('redir');
    setTimeout(() => { $('#screenRedir h2').textContent = 'در حال انتقال به ونسی'; if (state.screen !== 'redir') return;
      showToast('<span>در نسخه واقعی، اینجا رسید بانکی در سایت جیبیت باز می‌شود</span>'); stBack(); }, 1800);
  }

  // a plain market buy of N grams (used by درآمد طلایی when free gold is short): same sheet, same 30 s hold
  function openBuyQuote(g, done){
    if (g * marketPrice() * (1 + fee()) > MAX_BUY_T) return showToast('<span>' + MAX_BUY_MSG + ' مقدار سپرده را کمتر کنید.</span>');
    const make = () => { const p = marketPrice(), f = fee(), toman = g * p * (1 + f), w = wallet();
      return { grams:g, toman, feeT:g * p * f, p, f, buy:true, topup: toman > w.toman, custom:false, wallet:w.toman, onDone: done, stake:true }; };
    openConfirm(make);
  }
  T.t2 = true;                                  // first render happens in applyTest()

  /* =====================================================================
     8) درآمد طلایی — GOLD STAKING (handoff «سپرده‌گذاری طلا», 9 Aban 1405)
     Mock, in memory. Free gold = total gold − active deposits; trade/sell use free gold.
     ===================================================================== */
  Object.assign(screens, { stake:$('#screenStake'), stConfirm:$('#screenStConfirm'), stDone:$('#screenStDone'),
    deposits:$('#screenDeposits') });
  const USER_CAP = 100;
  const PLANS = [
    // cap = the plan's total capacity (all users), used = taken so far → left = cap − used. USER_CAP = one user's active deposits, all plans
    { id:'m1',  months:1,  rate:0.25, min:0.5, cap:500, used:120, capacityFull:false, active:true },
    { id:'m3',  months:3,  rate:1.0,  min:0.5, cap:500, used:260, capacityFull:false, active:true },
    { id:'m6',  months:6,  rate:2.5,  min:0.5, cap:500, used:410, capacityFull:false, active:true },
    { id:'m9',  months:9,  rate:4.5,  min:0.5, cap:500, used:455, capacityFull:false, active:true },
    { id:'m12', months:12, rate:7.0,  min:0.5, cap:500, used:480, capacityFull:false, active:true },
    { id:'m18', months:18, rate:12.0, min:0.5, cap:500, used:500, capacityFull:true,  active:true },
  ];
  const MOCK_DEPOSITS = () => [
    { id:'d1', planId:'m6',  amount:5.000, rate:2.5,  start:[1405,5,10], end:[1405,11,10], renew:'principal', status:'active',    contractAcceptedAt:[1405,5,10,'۱۱:۲۰'] },
    { id:'d2', planId:'m12', amount:7.500, rate:7.0,  start:[1405,2,1],  end:[1406,2,1],   renew:'off',       status:'active',    contractAcceptedAt:[1405,2,1,'۰۹:۰۲'] },
    { id:'d3', planId:'m3',  amount:2.000, rate:1.0,  start:[1405,1,15], end:[1405,4,15],  renew:'off',       status:'matured',   paidProfit:0.020, time:'۱۴:۲۰' },
    { id:'d5', planId:'m1',  amount:1.500, rate:0.25, start:[1405,6,5],  end:[1405,7,5],   renew:'off',       status:'matured',   paidProfit:0.003, time:'۰۹:۳۵' },
    { id:'d6', planId:'m6',  amount:3.000, rate:2.5,  start:[1404,12,1], end:[1405,6,1],   renew:'off',       status:'matured',   paidProfit:0.075, time:'۲۰:۱۰' },
    { id:'d4', planId:'m1',  amount:1.000, rate:0.25, start:[1405,6,1],  end:[1405,7,1],   renew:'off',       status:'cancelled', cancelledAt:[1405,6,20], time:'۰۸:۴۵', cancelledTime:'۱۷:۱۰' },
  ];
  var STK = { goldTotal:0, silver:0, toman:0, deposits:[], seenIntro:false, seq:5 };      // var: wallet() may ask before this module has run
  const planOf = id => PLANS.find(p => p.id === id);
  const f3 = x => Math.floor(x * 1000 + 1e-6) / 1000;
  const g3 = x => fmtG(x, 3) + ' گرم';                                   // ۲ گرم · ۲٫۷۴ گرم (never ۲٫۰۰۰)   // balances & profits: always 3 decimals (۳٫۲۱۰ گرم)
  const gT = x => fmtG(x, 3) + ' گرم';                                   // titles: ۵ گرم · ۶ ماهه
  function activeDeps(){ return STK.deposits.filter(d => d.status === 'active'); }
  function stakedGold(){ return activeDeps().reduce((s, d) => s + d.amount, 0); }
  function freeGold(){ return Math.max(0, Math.floor((STK.goldTotal - stakedGold() - orderGold() - loanGold()) * 1000 + 1e-6) / 1000); }
  function orderGold(a = 'gold'){ return typeof HIST !== 'undefined' && HIST ? HIST.filter(h => h.tab === 'trade' && h.side === 'sell' && h.status === 'open' && (h.asset || 'gold') === a).reduce((s, h) => s + h.grams, 0) : 0; }
  function orderToman(){ return typeof HIST !== 'undefined' && HIST ? HIST.filter(h => h.tab === 'trade' && h.side === 'buy' && h.status === 'open').reduce((s, h) => s + Math.round(h.grams * h.price * (1 + (h.fee || 0))), 0) : 0; }
  function freeSilver(){ return Math.max(0, Math.floor((STK.silver - orderGold('silver')) * 1000 + 1e-6) / 1000); }   // gold held by open limit-sell orders
  // Jalali dates
  const J_TODAY = (() => { try {
    const p = new Intl.DateTimeFormat('en-US-u-ca-persian', { year:'numeric', month:'numeric', day:'numeric' }).formatToParts(new Date());
    const g = t => +(p.find(x => x.type === t).value.replace(/\D/g, ''));
    return [g('year'), g('month'), g('day')];
  } catch { return [1405, 8, 9]; } })();
  const jAdd = ([y, m, d], n) => { let mm = m - 1 + n; const yy = y + Math.floor(mm / 12); mm = mm % 12 + 1; return [yy, mm, Math.min(d, daysIn(yy, mm))]; };
  const jIdx = ([y, m, d]) => { let n = d; for (let yy = 1390; yy < y; yy++) n += isLeap(yy) ? 366 : 365; for (let mm = 1; mm < m; mm++) n += daysIn(y, mm); return n; };
  const jFmt = (j, year = true) => toFa(j[2]) + ' ' + MONTHS[j[1] - 1] + (year ? ' ' + toFa(j[0]) : '');
  const jFmtT = (j, t) => jFmt(j) + (t ? ' - ' + t : '');                // ۱۰ آبان ۱۴۰۵ - ۱۴:۲۰
  const tOf = d => d.time || (d.contractAcceptedAt && d.contractAcceptedAt[3]) || '۱۰:۰۰';
  const daysLeft = d => Math.max(0, jIdx(d.end) - jIdx(J_TODAY));
  const progress = d => Math.min(1, Math.max(0, (jIdx(J_TODAY) - jIdx(d.start)) / (jIdx(d.end) - jIdx(d.start))));
  const profitOf = d => f3(d.amount * d.rate / 100);
  const monthsDone = d => { const p = planOf(d.planId); let n = 0; for (let i = 1; i <= p.months; i++) if (jIdx(jAdd(d.start, i)) <= jIdx(J_TODAY)) n = i; return n; };
  const accrued = d => f3(profitOf(d) * monthsDone(d) / planOf(d.planId).months);
  const pctFa = r => toFa(String(r)).replace('.', '٫') + '٪';
  const STATUS = { active:['فعال', 'act'], matured:['سررسیدشده', 'mat'], cancelled:['لغوشده', 'can'] };
  const renewText = (d, short) => d.renew === 'principal' ? (short ? 'تمدید: فعال' : `خودکار برای ${toFa(planOf(d.planId).months)} ماه دیگر تمدید می‌شود`) : (short ? 'تمدید: غیرفعال' : 'به کیف پول برمی‌گردد');

  // back stack for the staking screens (tabs stay flat)
  let stStack = [];
  function stGo(name){ if (state.screen === name) return; stStack.push(state.screen); go(name); }
  function stBack(){ const prev = stStack.pop() || 'home'; if (prev === 'home') stStack = []; go(prev, true); if (['home', 'trade', 'wallet'].includes(prev)) markTabs(); }
  $$('.st-back').forEach(b => b.addEventListener('click', stBack));
  function openStake(){
    if (gate()) return;
    dpLanding = true; renderDeposits(); stGo('deposits');      // deposits → their list · none → the empty state (it carries the intro)
  }
  $$('[data-stake]').forEach(b => b.addEventListener('click', openStake));

  // ---------- S2 choose plan ----------
  const S = { raw:'', plan:null };
  const stInput = $('#stInput'), stBtn = $('#stBtn');
  function stCalc(){
    const g = parseFloat(S.raw) || 0, p = S.plan && planOf(S.plan), free = freeGold();
    let err = '';
    if (S.raw && g < MIN_G) err = REQ_AMT;   // errors take the balance's place: the layout never changes
    else if (S.raw){
      const roomU = f3(Math.max(0, USER_CAP - activeDeps().reduce((s, d) => s + d.amount, 0)));
      const roomP = p ? f3(Math.max(0, p.cap - p.used)) : Infinity;
      if (g > roomU + 1e-9) err = `سقف سپرده هر کاربر ${toFa(USER_CAP)} گرم است؛ تا ${g3(roomU)} دیگر می‌توانید سپرده بگذارید.`;
      else if (g > roomP + 1e-9) err = `ظرفیت باقی‌مانده طرح ${toFa(p.months)} ماهه ${g3(roomP)} است.`;
    }
    const valid = !!S.raw && !err;
    const short = valid && g > free + 1e-9 ? Math.ceil((g - free) * 1000 - 1e-6) / 1000 : 0;
    return { g, p, free, err, valid, short, profit: p && valid ? f3(g * p.rate / 100) : 0, end: p ? jAdd(J_TODAY, p.months) : null };
  }
  function renderStake(){
    const c = stCalc();
    const msg = c.err || S.req;
    const fr = $('#stFree'); fr.textContent = msg || 'موجودی قابل استفاده: ' + g3(c.free); fr.classList.toggle('bad', !!msg);
    $('#stCard').classList.toggle('bad', !!c.err || S.req === REQ_AMT);
    $('#stGrid').classList.toggle('bad', S.req === REQ_PLAN);
    $('#stVal').textContent = fmtRaw(S.raw);
    if (stInput.value !== S.raw) stInput.value = S.raw;
    $('#stConv').textContent = c.g ? '≈ ' + fmtNum(Math.round(c.g * MARKET.gold.v)) + ' تومان' : '';
    const vis = PLANS.filter(p => p.active);
    $('#stGrid').innerHTML = vis.length ? vis.map(p => `<button type="button" class="st-plan${S.plan === p.id ? ' on' : ''}${p.capacityFull ? ' full' : ''}" data-plan="${p.id}"${p.capacityFull ? ' disabled' : ''}>
        <b>${toFa(p.months)} ماهه</b><span>${p.capacityFull ? 'ظرفیت تکمیل' : pctFa(p.rate) + ' درآمد'}</span></button>`).join('')
      : '<p class="st-note">فعلاً طرح فعالی وجود ندارد.</p>';
    $('#stPrevProfit').textContent = c.valid && c.p ? `+${g3(c.profit)} (${pctFa(c.p.rate)})` : '—';
    $('#stPrevProfit').classList.toggle('on', !!(c.valid && c.p));
    $$('#stChips button').forEach(b => b.classList.toggle('on', S.raw !== '' && +b.dataset.g === +S.raw));
    $('#stPrevEnd').textContent = c.end ? jFmtT(c.end, nowHM()) : '—';
    const ok = c.valid && c.p;
    stBtn.disabled = false;                                    // always tappable: a tap points at what's missing
    stBtn.querySelector('.label').textContent = ok && c.short ? `خرید ${g3(c.short)} طلا` : 'ادامه';
  }
  const MIN_G = Math.min(...PLANS.map(p => p.min)), REQ_AMT = `حداقل مقدار ${fmtG(MIN_G, 3)} گرم است.`, REQ_PLAN = 'مدت سپرده را انتخاب کنید.';
  $('#stPh').textContent = `حداقل ${fmtG(MIN_G, 3)} گرم`;
  function stSetRaw(r){ S.raw = r; if (S.req === REQ_AMT) S.req = ''; renderStake(); }
  registerInput(stInput, 'num', k => stSetRaw(typeInto(S.raw, k, true, 3)));
  inputs.get(stInput).decimal = () => true;
  stInput.addEventListener('input', () => stSetRaw(cleanNum(stInput.value, true, 3)));
  stInput.addEventListener('focus', () => { $('#stCard').classList.add('focused'); $('#stNum').classList.add('focused'); });
  stInput.addEventListener('blur',  () => { $('#stCard').classList.remove('focused'); $('#stNum').classList.remove('focused'); });
  $('#stCard').addEventListener('click', e => { if (!e.target.closest('input, #stAll')) { stInput.focus({ preventScroll:true }); openKb(stInput); } });
  $$('.st-keep, #stCard').forEach(el => el.addEventListener('mousedown', e => { if (!e.target.closest('input')) e.preventDefault(); }));
  $('#stAll').addEventListener('click', () => { const f = freeGold(); stSetRaw(f ? String(f) : ''); });
  $('#stChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) stSetRaw(b.dataset.g); });
  $('#stGrid').addEventListener('click', e => { const b = e.target.closest('.st-plan'); if (!b || b.disabled) return; closeKb(); S.plan = b.dataset.plan; if (S.req === REQ_PLAN) S.req = ''; renderStake(); });
  /* ---------- FAQ: one component for every feature ----------
     openFaq('<key>') opens the same sheet (title + accordion). New feature = a new entry in FAQS. */
  const FAQS = {
    stake: { title:'پرسش‌های متداول', items:[
      { q:'درآمد طلایی چیست؟', a:'در درآمد طلایی بخشی از موجودی طلای کیف پول خود را برای مدت مشخصی سپرده می‌کنید. زرپین طلای شما را نگه می‌دارد و در سررسید، علاوه بر اصل طلا، درآمد را به گرم طلا به کیف پول شما واریز می‌کند.' },
      { q:'درآمد چطور محاسبه و پرداخت می‌شود؟', a:'نرخ درآمد هر طرح پیش از تأیید سپرده نمایش داده می‌شود و درصد آن در لحظه تأیید برای کل دوره ثابت می‌ماند. قیمت طلا ثابت نیست و ارزش تومانی سپرده با بازار تغییر می‌کند. درآمد یک‌جا در تاریخ سررسید، به گرم طلا به کیف پول شما واریز می‌شود.' },
      { q:'حداقل مقدار سپرده چقدر است؟', a:'حداقل مقدار هر سپرده ۰٫۵ گرم طلاست.' },
      { q:'سقف سپرده‌گذاری چقدر است؟', a:'هر کاربر در مجموع تا ۱۰۰ گرم طلا می‌تواند سپرده فعال داشته باشد. هر طرح هم ظرفیت محدودی برای همه کاربران دارد (مثلاً ۵۰۰ گرم). اگر مقداری بیشتر از سقف خودتان یا ظرفیت باقی‌مانده طرح وارد کنید، در همان صفحه پیام خطا می‌بینید. طرحی که ظرفیتش پر شده با «ظرفیت تکمیل» مشخص می‌شود و قابل انتخاب نیست.' },
      { q:'اگر موجودی طلای کافی نداشته باشم چه کنم؟', a:'در همان صفحه سپرده جدید می‌توانید مقدار کسری را بخرید و بدون خروج از صفحه سپرده را ثبت کنید.' },
      { q:'آیا می‌توانم سپرده را پیش از سررسید لغو کنم؟', a:'بله. با لغو سپرده، اصل طلا بدون کسر هیچ هزینه‌ای بلافاصله به کیف پول شما برمی‌گردد، ولی درآمدی به آن سپرده تعلق نمی‌گیرد.' },
      { q:'تمدید خودکار چیست؟', a:'اگر تمدید خودکار فعال باشد، در سررسید اصل طلا با نرخ درآمد همان روز برای دوره‌ای هم‌مدت دوباره سپرده می‌شود و درآمد به کیف پول شما واریز می‌شود. تا لحظه سررسید می‌توانید آن را فعال یا غیرفعال کنید.' },
      { q:'آیا می‌توانم طلای سپرده‌شده را بفروشم؟', a:'خیر. طلای سپرده‌شده تا سررسید مسدود است و در خرید و فروش، انتقال یا تحویل فیزیکی استفاده نمی‌شود. برای استفاده از آن، ابتدا سپرده را لغو کنید.' },
      { q:'آیا درآمد طلایی کارمزد دارد؟', a:'خیر. هیچ هزینه‌ای از اصل طلا یا درآمد شما کم نمی‌شود.' },
      { q:'طلای من در مدت سپرده امن است؟', a:'بله. طلای سپرده‌شده نزد زرپین نگهداری می‌شود و زرپین بازگشت اصل طلا و پرداخت درآمد اعلام‌شده را تضمین می‌کند.' } ] },
  };
  FAQS.delivery = { title:'پرسش‌های متداول', items:[
    { q:'تحویل فیزیکی چیست؟', a:'طلای کیف پول خود را به شمش استاندارد زرپین تبدیل می‌کنید و آن را در شعبه‌ای که انتخاب کرده‌اید، حضوری تحویل می‌گیرید.' },
    { q:'کارمزد ضرب چیست؟', a:'برای ساخت هر شمش، مقدار مشخصی طلا به‌عنوان کارمزد ضرب کسر می‌شود. این مقدار کنار هر شمش به سوت نوشته شده است؛ هر سوت ۰٫۰۰۱ گرم است.' },
    { q:'اگر موجودی طلای کافی نداشته باشم چه کنم؟', a:'در پیش‌فاکتور، مقدار کسری نمایش داده می‌شود و می‌توانید آن را در همان صفحه بخرید. می‌توانید از موجودی تومانی کیف پول هم برای پرداخت استفاده کنید.' },
    { q:'چه زمانی می‌توانم شمش را تحویل بگیرم؟', a:'زمان آماده‌سازی هر شهر کنار نام آن نوشته شده است. وضعیت سفارش را در صفحه پیگیری وضعیت می‌بینید و پس از آماده شدن، به شما اطلاع داده می‌شود.' },
    { q:'برای تحویل چه چیزی لازم است؟', a:'همراه داشتن کارت ملی هنگام تحویل الزامی است. شمش فقط به صاحب حساب تحویل داده می‌شود.' },
    { q:'چرا برای هر شمش یک کد پیگیری جدا دارم؟', a:'هر شمش جداگانه ثبت و پیگیری می‌شود و در تاریخچه تحویل فیزیکی کیف پول، برای هر شمش یک ردیف جدا می‌بینید.' },
    { q:'آیا می‌توانم سفارش را لغو کنم؟', a:'تا پیش از آماده شدن سفارش می‌توانید آن را لغو کنید. با لغو، طلای سفارش به کیف پول شما برمی‌گردد.' } ] };
  const FAQ_CHEV = '<svg class="ico faq-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.31455 9.31175C6.11314 9.51075 6 9.78061 6 10.062C6 10.3434 6.11314 10.6132 6.31455 10.8122L11.2521 15.6893C11.4536 15.8882 11.7268 16 12.0117 16C12.2966 16 12.5698 15.8882 12.7712 15.6893L17.7088 10.8122C17.8998 10.6113 18.0042 10.3449 17.9999 10.0693C17.9955 9.79377 17.8828 9.53068 17.6856 9.33573C17.4884 9.14078 17.2221 9.02927 16.9431 9.0248C16.6641 9.02032 16.3943 9.12323 16.1908 9.31175L12.0117 13.4386L7.83364 9.31069C7.63218 9.11176 7.35897 9 7.07409 9C6.78922 9 6.51601 9.11282 6.31455 9.31175Z" fill="currentColor"/></svg>';
  function openFaq(key){
    const f = FAQS[key]; if (!f) return;
    $('#faqTitle').textContent = f.title;
    $('#faqList').innerHTML = f.items.map(i => `<div class="faq-item"><button type="button" class="faq-q" aria-expanded="false"><span>${i.q}</span>${FAQ_CHEV}</button><div class="faq-a"><p>${i.a}</p></div></div>`).join('');
    $('#faqList').scrollTop = 0; openModal($('#faqModal'));
  }
  $$('.st-faq').forEach(b => b.addEventListener('click', () => openFaq('stake')));
  FAQS.toman = { title:'پرسش‌های متداول واریز و برداشت', items:[
    { q:'واریز با درگاه چقدر طول می‌کشد؟', a:'واریز با درگاه پرداخت آنی است و بلافاصله بعد از پرداخت، مبلغ به کیف پول تومانی شما اضافه می‌شود.' },
    { q:'با چه کارتی می‌توانم واریز کنم؟', a:'فقط با کارت‌های بانکی به نام خودتان (مطابق کد ملی ثبت‌شده در زرپین). کارت را یک بار اضافه می‌کنید و دفعه‌های بعد آماده‌ی انتخاب است.' },
    { q:'حداقل و حداکثر مبلغ واریز چقدر است؟', a:'حداقل ۱۰۰٬۰۰۰ تومان و حداکثر ۴۰۰٬۰۰۰٬۰۰۰ تومان در هر تراکنش با درگاه.' },
    { q:'برداشت چه زمانی به حسابم واریز می‌شود؟', a:'برداشت‌ها از طریق پایا تسویه می‌شوند و مبلغ حداکثر تا ۲۴ ساعت آینده به حساب شما واریز می‌شود. روزهای تعطیل ممکن است بیشتر طول بکشد.' },
    { q:'رسید بانکی برداشت را از کجا ببینم؟', a:'در تاریخچه، تب «برداشت»، زیر هر درخواست دکمه‌ی «مشاهده رسید بانکی» هست. تا وقتی درخواست به بانک ارسال نشده، رسید صادر نمی‌شود.' },
    { q:'کارمزد برداشت چقدر است؟', a:'۲٬۰۰۰ تومان برای هر برداشت که از مبلغ برداشت کم می‌شود؛ مبلغ واریزی به حساب، قبل از ثبت درخواست نمایش داده می‌شود.' }] };
  $$('.tu-faq').forEach(b => b.addEventListener('click', () => { closeKb(); openFaq('toman'); }));

  /* ---------- FEATURE INTRODUCTION (component) ----------
     One layout for every «what is this feature» moment: a title with a gold word, 3 benefits (icon + title + line), a CTA.
     renderIntro(el, key) fills any container (درآمد طلایی's empty state); openIntro(key) shows it in the shared bottom sheet
     (first visit to تحویل فیزیکی). A feature only adds an entry here. Copy for delivery is a placeholder until the team sends theirs. */
  const STAKE_IMG = 'assets/stake-img-ba670c.png';   // empty-state illustration: درآمد طلایی
  const FEATURE_INTROS = {
    stake: { img:STAKE_IMG, title:'درآمدت رو <span>طلایی</span> کن!', sub:'طلایتان را سپرده بگذارید و بدون فروش آن، هر ماه درآمد طلایی بگیرید.', cta:'سپرده جدید', items:[
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.25 5V2C7.25 1.58579 7.58579 1.25 8 1.25C8.41421 1.25 8.75 1.58579 8.75 2V5C8.75 5.41421 8.41421 5.75 8 5.75C7.58579 5.75 7.25 5.41421 7.25 5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.25 5V2C15.25 1.58579 15.5858 1.25 16 1.25C16.4142 1.25 16.75 1.58579 16.75 2V5C16.75 5.41421 16.4142 5.75 16 5.75C15.5858 5.75 15.25 5.41421 15.25 5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.5 8.33984C20.9142 8.33984 21.25 8.67563 21.25 9.08984C21.25 9.50406 20.9142 9.83984 20.5 9.83984H3.5C3.08579 9.83984 2.75 9.50406 2.75 9.08984C2.75 8.67563 3.08579 8.33984 3.5 8.33984H20.5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.25 8.5C20.25 7.11505 19.9034 6.07576 19.2627 5.38574C18.6313 4.70579 17.607 4.25 16 4.25H8C6.39295 4.25 5.36869 4.70579 4.7373 5.38574C4.09664 6.07576 3.75 7.11505 3.75 8.5V17C3.75 18.385 4.09664 19.4242 4.7373 20.1143C5.36869 20.7942 6.39295 21.25 8 21.25H16C17.607 21.25 18.6313 20.7942 19.2627 20.1143C19.9034 19.4242 20.25 18.385 20.25 17V8.5ZM21.75 17C21.75 18.615 21.3466 20.0758 20.3623 21.1357C19.3687 22.2057 17.8929 22.75 16 22.75H8C6.10712 22.75 4.63131 22.2057 3.6377 21.1357C2.65342 20.0758 2.25 18.615 2.25 17V8.5C2.25 6.88503 2.65342 5.42424 3.6377 4.36426C4.63131 3.29429 6.10712 2.75 8 2.75H16C17.8929 2.75 19.3687 3.29429 20.3623 4.36426C21.3466 5.42424 21.75 6.88503 21.75 8.5V17Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.7041 12.7002C16.2562 12.7004 16.7041 13.148 16.7041 13.7002C16.7041 14.2523 16.2562 14.7 15.7041 14.7002H15.6943C15.1422 14.7 14.6943 14.2524 14.6943 13.7002C14.6943 13.148 15.1422 12.7004 15.6943 12.7002H15.7041Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.7041 15.7002C16.2562 15.7004 16.7041 16.148 16.7041 16.7002C16.7041 17.2523 16.2562 17.7 15.7041 17.7002H15.6943C15.1422 17.7 14.6943 17.2524 14.6943 16.7002C14.6943 16.148 15.1422 15.7004 15.6943 15.7002H15.7041Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0049 12.7002C12.557 12.7004 13.0049 13.148 13.0049 13.7002C13.0049 14.2523 12.557 14.7 12.0049 14.7002H11.9951C11.443 14.7 10.9951 14.2524 10.9951 13.7002C10.9951 13.148 11.443 12.7004 11.9951 12.7002H12.0049Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0049 15.7002C12.557 15.7004 13.0049 16.148 13.0049 16.7002C13.0049 17.2523 12.557 17.7 12.0049 17.7002H11.9951C11.443 17.7 10.9951 17.2524 10.9951 16.7002C10.9951 16.148 11.443 15.7004 11.9951 15.7002H12.0049Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8.30371 12.7002C8.8558 12.7004 9.30371 13.148 9.30371 13.7002C9.30371 14.2523 8.8558 14.7 8.30371 14.7002H8.29395C7.74183 14.7 7.29395 14.2524 7.29395 13.7002C7.29395 13.148 7.74183 12.7004 8.29395 12.7002H8.30371Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8.30371 15.7002C8.8558 15.7004 9.30371 16.148 9.30371 16.7002C9.30371 17.2523 8.8558 17.7 8.30371 17.7002H8.29395C7.74183 17.7 7.29395 17.2524 7.29395 16.7002C7.29395 16.148 7.74183 15.7004 8.29395 15.7002H8.30371Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'مدت دلخواه، از ۱ تا ۱۸ ماه', 'هر چه مدت سپرده بیشتر، درآمد بیشتر'],
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 12C21.25 6.89137 17.1086 2.75 12 2.75C6.89137 2.75 2.75 6.89137 2.75 12C2.75 17.1086 6.89137 21.25 12 21.25C17.1086 21.25 21.25 17.1086 21.25 12ZM22.75 12C22.75 17.9371 17.9371 22.75 12 22.75C6.06294 22.75 1.25 17.9371 1.25 12C1.25 6.06294 6.06294 1.25 12 1.25C17.9371 1.25 22.75 6.06294 22.75 12Z" fill="currentColor"/> <path d="M14.4697 8.46973C14.7626 8.17683 15.2374 8.17683 15.5303 8.46973C15.8232 8.76262 15.8232 9.23738 15.5303 9.53027L9.53027 15.5303C9.23738 15.8232 8.76262 15.8232 8.46973 15.5303C8.17683 15.2374 8.17683 14.7626 8.46973 14.4697L14.4697 8.46973Z" fill="currentColor"/> <path d="M14.5039 13.5C15.056 13.5002 15.5039 13.9479 15.5039 14.5C15.5039 15.0521 15.056 15.4998 14.5039 15.5H14.4941C13.942 15.4998 13.4941 15.0522 13.4941 14.5C13.4941 13.9478 13.942 13.5002 14.4941 13.5H14.5039Z" fill="currentColor"/> <path d="M9.50391 8.5C10.056 8.50023 10.5039 8.94785 10.5039 9.5C10.5039 10.0521 10.056 10.4998 9.50391 10.5H9.49414C8.94202 10.4998 8.49414 10.0522 8.49414 9.5C8.49414 8.94784 8.94202 8.5002 9.49414 8.5H9.50391Z" fill="currentColor"/></svg>', 'کارمزد رایگان', 'بدون نیاز به پرداخت هزینه اضافی'],
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.6698 11.4802V8.15988C19.6698 6.91409 18.6656 5.90988 17.4198 5.90988H3.57996C3.16574 5.90988 2.82996 5.57409 2.82996 5.15988C2.82996 4.74567 3.16574 4.40988 3.57996 4.40988H17.4198C19.494 4.40988 21.1698 6.08567 21.1698 8.15988V11.4802C21.1696 11.8943 20.8339 12.2302 20.4198 12.2302C20.0058 12.2301 19.67 11.8942 19.6698 11.4802Z" fill="currentColor"/> <path d="M6.20984 1.46963C6.50274 1.17682 6.97752 1.17676 7.27039 1.46963C7.56318 1.76251 7.56318 2.23731 7.27039 2.53018L4.6405 5.16006L7.27039 7.78995C7.56305 8.08286 7.5632 8.55768 7.27039 8.85049C6.97756 9.14323 6.50272 9.14313 6.20984 8.85049L3.04968 5.69034C2.90907 5.54973 2.83 5.35872 2.82996 5.15988C2.82996 4.96101 2.90909 4.77043 3.04968 4.62979L6.20984 1.46963Z" fill="currentColor"/> <path d="M2.82996 15.8402V12.5199C2.82996 12.1057 3.16574 11.7699 3.57996 11.7699C3.99417 11.7699 4.32996 12.1057 4.32996 12.5199V15.8402C4.33012 17.0859 5.33427 18.0902 6.57996 18.0902H20.4198C20.834 18.0902 21.1698 18.426 21.1698 18.8402C21.1696 19.2543 20.8339 19.5902 20.4198 19.5902H6.57996C4.50584 19.5902 2.83012 17.9143 2.82996 15.8402Z" fill="currentColor"/> <path d="M16.7297 15.1496C17.0226 14.8567 17.4974 14.8567 17.7903 15.1496L20.9504 18.3098C21.091 18.4504 21.1698 18.6414 21.1698 18.8402C21.1698 19.0391 21.091 19.2297 20.9504 19.3703L17.7903 22.5305C17.4974 22.8232 17.0226 22.8232 16.7297 22.5305C16.4369 22.2376 16.437 21.7628 16.7297 21.4699L19.3596 18.8401L16.7297 16.2102C16.4368 15.9173 16.4368 15.4425 16.7297 15.1496Z" fill="currentColor"/></svg>', 'تمدید خودکار', 'امکان فعال‌سازی سپرده‌گذاری پس از اتمام دوره به‌صورت خودکار'] ] },
    api: { title:'<span>API</span> زرپین', sub:'قیمت‌ها را بگیرید و خرید و فروش طلا را مستقیم از نرم‌افزار خودتان انجام دهید.', cta:'ساخت API جدید', items:[
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.66447 12.3292C9.03495 12.144 9.48509 12.2947 9.67033 12.6652C9.85543 13.0356 9.70579 13.4858 9.33537 13.671C8.79501 13.9412 8.34358 14.342 8.00431 14.8458C7.94203 14.9435 7.94232 15.0558 8.00431 15.1535C8.34363 15.6576 8.79477 16.0589 9.33537 16.3292C9.70579 16.5144 9.85543 16.9646 9.67033 17.3351C9.48509 17.7056 9.03495 17.8563 8.66447 17.671C7.88582 17.2817 7.23776 16.7033 6.75724 15.9884L6.75334 15.9816C6.35924 15.3817 6.35924 14.6186 6.75334 14.0187L6.75724 14.0119C7.23776 13.2969 7.88582 12.7186 8.66447 12.3292Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.539 12.665C14.7242 12.2947 15.1745 12.1441 15.5449 12.3291C16.2263 12.6698 16.8081 13.155 17.2646 13.75L17.4521 14.0117L17.457 14.0185C17.8509 14.6183 17.8509 15.3816 17.457 15.9814L17.4521 15.9883C16.9716 16.7032 16.3235 17.2816 15.5449 17.6709C15.1745 17.8558 14.7242 17.7053 14.539 17.3349C14.3541 16.9645 14.5046 16.5143 14.875 16.3291C15.4153 16.0588 15.8658 15.6572 16.2051 15.1533C16.2672 15.0555 16.2675 14.9434 16.2051 14.8457C15.8659 14.3421 15.4151 13.941 14.875 13.6709C14.5046 13.4857 14.3541 13.0354 14.539 12.665Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M21.25 9C21.25 6.57397 20.7603 5.0708 19.8447 4.15527C18.9292 3.23974 17.426 2.75 15 2.75H9C6.57397 2.75 5.0708 3.23974 4.15527 4.15527C3.23974 5.0708 2.75 6.57397 2.75 9V15C2.75 17.426 3.23974 18.9292 4.15527 19.8447C5.0708 20.7603 6.57397 21.25 9 21.25H15C17.426 21.25 18.9292 20.7603 19.8447 19.8447C20.7603 18.9292 21.25 17.426 21.25 15V9ZM22.75 15C22.75 17.574 22.2397 19.5708 20.9053 20.9053C19.5708 22.2397 17.574 22.75 15 22.75H9C6.42603 22.75 4.4292 22.2397 3.09473 20.9053C1.76026 19.5708 1.25 17.574 1.25 15V9C1.25 6.42603 1.76026 4.4292 3.09473 3.09473C4.4292 1.76026 6.42603 1.25 9 1.25H15C17.574 1.25 19.5708 1.76026 20.9053 3.09473C22.2397 4.4292 22.75 6.42603 22.75 9V15Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M21.4497 7.25C21.8639 7.24985 22.1995 7.58583 22.1997 8C22.1997 8.41393 21.8646 8.74962 21.4507 8.75L2.22998 8.75977C1.81606 8.75977 1.48039 8.42466 1.47998 8.01074C1.47977 7.59653 1.81577 7.25998 2.22998 7.25977L21.4497 7.25Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'اتصال ربات و نرم‌افزار', 'قیمت‌ها و دارایی‌ها را بخوانید و سفارش خرید و فروش ثبت کنید'],
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.8604 7.11963C19.8602 6.68711 19.6904 6.18578 19.3799 5.73682C19.0692 5.28764 18.6607 4.95296 18.2578 4.80225L13.2734 2.93408C12.9546 2.81778 12.4946 2.74758 12.0029 2.74756C11.5104 2.74756 11.0583 2.81908 10.7529 2.93311L10.752 2.93213L5.76465 4.81201L5.7627 4.81299C5.35968 4.96376 4.95149 5.29823 4.64062 5.74658C4.32974 6.19499 4.16027 6.6932 4.16016 7.11963V14.5503C4.16021 14.9912 4.31137 15.5571 4.58887 16.1089C4.86633 16.6605 5.23194 17.1223 5.58887 17.3892L9.88867 20.5991L9.89062 20.6001C10.4426 21.0151 11.2087 21.2446 12.0098 21.2446C12.811 21.2446 13.5778 21.0152 14.1299 20.6001L14.1318 20.5991L18.4316 17.3892L18.5654 17.2808C18.8784 17.0061 19.1888 16.5917 19.4316 16.1089C19.7091 15.5571 19.8603 14.9912 19.8604 14.5503V7.11963ZM21.3604 14.5503C21.3603 15.2892 21.1213 16.0883 20.7715 16.7837C20.4216 17.4793 19.9219 18.1472 19.3291 18.5903L15.0293 21.8013L15.0283 21.8003C14.1707 22.4442 13.0728 22.7446 12.0098 22.7446C10.9467 22.7446 9.84878 22.4444 8.99121 21.8003L4.69141 18.5913C4.09855 18.1482 3.59897 17.4793 3.24902 16.7837C2.89922 16.0883 2.66021 15.2892 2.66016 14.5503V7.11963C2.66026 6.32633 2.96084 5.53491 3.40723 4.89111C3.79801 4.32754 4.33454 3.82807 4.96289 3.5249L5.2373 3.40771L10.2256 1.52783H10.2275C10.7522 1.33189 11.3956 1.24756 12.0029 1.24756C12.6111 1.24758 13.2561 1.33223 13.7871 1.52588L13.793 1.52783L18.7832 3.39795L19.0576 3.51514C19.686 3.81841 20.2224 4.31827 20.6133 4.8833C21.06 5.52903 21.3602 6.32244 21.3604 7.11963V14.5503Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.43 8.64981C14.7229 8.35699 15.1977 8.35694 15.4906 8.64981C15.7833 8.94268 15.7833 9.41748 15.4906 9.71035L11.1908 14.0102C10.8979 14.303 10.4231 14.303 10.1302 14.0102L8.51986 12.4008C8.22703 12.108 8.22718 11.6331 8.51986 11.3402C8.81275 11.0473 9.28751 11.0473 9.5804 11.3402L10.6595 12.4193L14.43 8.64981Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'امن با IP مجاز', 'هر کلید فقط از IPهایی که خودتان تعیین می‌کنید کار می‌کند'] ] },
    delivery: { title:'طلای خود را <span>تحویل</span> بگیرید', sub:'طلای کیف پولتان را به شمش فیزیکی تبدیل کنید و در شعبه یا درب منزل تحویل بگیرید.', cta:'شروع', note:'کارمزد ضرب هر شمش جداگانه از موجودی طلای شما کسر می‌شود.', items:[
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18.8945 13.2507C21.5171 13.1921 23.6888 15.2676 23.7499 17.8894L23.747 18.2244C23.7116 18.9911 23.4836 19.7132 23.1152 20.3435C22.8739 20.7778 22.553 21.169 22.1992 21.489L22.2001 21.49C21.3787 22.2518 20.2959 22.7143 19.1025 22.7497H19.0956C17.3688 22.7852 15.8378 21.8988 14.9902 20.5349L14.9892 20.5359C14.5365 19.833 14.2619 18.9863 14.2499 18.0896L14.2509 18.0886C14.2181 16.5944 14.8835 15.2421 15.9501 14.3533L15.9531 14.3513C16.7539 13.6918 17.775 13.2747 18.8945 13.2507ZM18.9257 14.7497C18.1657 14.766 17.466 15.0484 16.9072 15.5085C16.2233 16.0799 15.7832 16.927 15.7509 17.8718L15.7499 18.0622V18.0701C15.757 18.5979 15.9 19.1031 16.1415 19.5408L16.2509 19.7234L16.2587 19.7361C16.8316 20.6637 17.873 21.271 19.0585 21.2488C19.8845 21.2241 20.6213 20.908 21.1796 20.3904L21.1884 20.3826C21.4313 20.164 21.6478 19.8982 21.8046 19.616L21.8144 19.5984C22.1064 19.1035 22.266 18.5314 22.2499 17.9294V17.9265C22.2104 16.1867 20.8143 14.798 19.0947 14.7497H18.9257Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.0191 16.4311C20.317 16.1433 20.7919 16.1509 21.0797 16.4487C21.3675 16.7465 21.3589 17.2214 21.0611 17.5093L18.9713 19.5298C18.6824 19.8089 18.2244 19.8105 17.9332 19.5337L16.9234 18.5737C16.6232 18.2884 16.6108 17.8134 16.8961 17.5132C17.1815 17.213 17.6564 17.2015 17.9566 17.4868L18.4449 17.9516L20.0191 16.4311Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M2.52065 7.06386C2.72815 6.70544 3.18757 6.58297 3.54604 6.79042L11.9992 11.683L20.3937 6.82069C20.7521 6.61308 21.2115 6.73571 21.4191 7.09413C21.6265 7.45252 21.504 7.91097 21.1456 8.11855L12.3761 13.1986C12.1437 13.3333 11.8566 13.3332 11.6242 13.1986L2.79408 8.08925C2.43566 7.88174 2.3132 7.42233 2.52065 7.06386Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M11.25 21.6104V12.54C11.25 12.1258 11.5858 11.79 12 11.79C12.4142 11.79 12.75 12.1258 12.75 12.54V21.6104C12.7498 22.0244 12.4141 22.3604 12 22.3604C11.5859 22.3604 11.2502 22.0244 11.25 21.6104Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.8599 9.16992C20.8598 8.64605 20.6669 8.01184 20.3179 7.41992C19.9688 6.82799 19.5063 6.35039 19.0464 6.0957L13.7065 3.13574L13.7026 3.13379C13.2724 2.89237 12.6574 2.75005 12.0005 2.75C11.3434 2.75 10.7277 2.89226 10.2974 3.13379L10.2935 3.13574L4.95361 6.0957C4.49365 6.35039 4.03116 6.82799 3.68213 7.41992C3.33319 8.01181 3.14016 8.64608 3.14014 9.16992V14.8301C3.14015 15.3539 3.33319 15.9882 3.68213 16.5801C3.98744 17.0979 4.37955 17.5278 4.78076 17.7979L4.95361 17.9043L10.2935 20.8643L10.2974 20.8662C10.7277 21.1077 11.3433 21.25 12.0005 21.25C12.6574 21.2499 13.2724 21.1076 13.7026 20.8662L13.7075 20.8633L14.8237 20.2471C14.4565 19.5762 14.2505 18.8068 14.2505 18C14.2505 16.5056 14.9391 15.1617 16.0337 14.293C16.8495 13.643 17.8824 13.25 19.0005 13.25C19.6627 13.25 20.2901 13.3835 20.8599 13.6279V9.16992ZM22.3599 14.8301C22.3599 14.8763 22.3618 14.9854 22.3354 15.1172C22.283 15.3792 22.0952 15.5934 21.8423 15.6797C21.5892 15.7659 21.3085 15.7108 21.1069 15.5352C20.5398 15.0411 19.814 14.7501 19.0005 14.75C18.239 14.75 17.5314 15.0172 16.9673 15.4668L16.9663 15.4678C16.2212 16.0591 15.7505 16.9746 15.7505 18C15.7505 18.6092 15.9205 19.1831 16.2183 19.666C16.2235 19.6746 16.229 19.6836 16.2339 19.6924C16.2945 19.8001 16.3736 19.9098 16.4692 20.0215C16.6161 20.1928 16.6783 20.4216 16.6382 20.6436C16.598 20.8655 16.4597 21.058 16.2622 21.167L14.4321 22.1768L14.4312 22.1758C13.7225 22.572 12.841 22.7499 12.0005 22.75C11.1577 22.75 10.2727 22.5722 9.56299 22.1738L4.22607 19.2158C3.47652 18.8004 2.83837 18.102 2.39014 17.3418C1.94185 16.5814 1.64015 15.686 1.64014 14.8301V9.16992C1.64016 8.31403 1.94185 7.41859 2.39014 6.6582C2.83846 5.89788 3.47633 5.19954 4.22607 4.78418L9.56689 1.82422C10.2759 1.42728 11.1592 1.25 12.0005 1.25C12.8418 1.25005 13.7241 1.42822 14.4331 1.8252L14.4341 1.82422L19.7739 4.78418C20.5238 5.19952 21.1615 5.89781 21.6099 6.6582C22.0582 7.41861 22.3598 8.31399 22.3599 9.16992V14.8301Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'شمش‌های استاندارد ۰٫۵ تا ۲۰ گرمی', 'از موجودی طلای کیف‌پول، هر تعداد شمش که می‌خواهید سفارش دهید'],
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.3704 10.3101C14.3704 9.00118 13.3091 7.94 12.0002 7.93994C10.6913 7.93994 9.63013 9.00114 9.63013 10.3101C9.63019 11.6189 10.6914 12.6802 12.0002 12.6802C13.3091 12.6801 14.3703 11.6189 14.3704 10.3101ZM15.8704 10.3101C15.8703 12.4473 14.1375 14.1801 12.0002 14.1802C9.86294 14.1802 8.13019 12.4473 8.13013 10.3101C8.13013 8.17272 9.8629 6.43994 12.0002 6.43994C14.1375 6.44 15.8704 8.17276 15.8704 10.3101Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0045 1.25C15.9849 1.25269 20.0403 3.60012 21.1119 8.33399C22.3547 13.8242 18.9278 18.3845 16.1197 21.0811C13.8183 23.3008 10.1797 23.2986 7.87068 21.0811L7.8697 21.0801C5.07195 18.3837 1.64653 13.8137 2.88923 8.32422C3.9663 3.59043 8.02397 1.24734 12.0045 1.25ZM12.0035 2.75C8.58717 2.7477 5.24485 4.72966 4.35114 8.6543L4.35212 8.65528C3.29495 13.3252 6.18778 17.3754 8.90974 19.999C10.6402 21.661 13.361 21.6588 15.0797 20L15.0806 19.999C17.8125 17.3757 20.7059 13.3357 19.649 8.66602C18.7605 4.74016 15.4204 2.75231 12.0035 2.75Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'تحویل در شعبه یا درب منزل', 'از گالری زرپین و شعبه‌های همکار تحویل بگیرید یا با پیک بیمه‌شده درب منزل دریافت کنید'],
      ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 5C21.25 3.75736 20.2426 2.75 19 2.75C17.7574 2.75 16.75 3.75736 16.75 5C16.75 6.24264 17.7574 7.25 19 7.25C20.2426 7.25 21.25 6.24264 21.25 5ZM22.75 5C22.75 7.07107 21.0711 8.75 19 8.75C16.9289 8.75 15.25 7.07107 15.25 5C15.25 2.92893 16.9289 1.25 19 1.25C21.0711 1.25 22.75 2.92893 22.75 5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12 12.25C12.4142 12.25 12.75 12.5858 12.75 13C12.75 13.4142 12.4142 13.75 12 13.75H7C6.58579 13.75 6.25 13.4142 6.25 13C6.25 12.5858 6.58579 12.25 7 12.25H12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M16 16.25C16.4142 16.25 16.75 16.5858 16.75 17C16.75 17.4142 16.4142 17.75 16 17.75H7C6.58579 17.75 6.25 17.4142 6.25 17C6.25 16.5858 6.58579 16.25 7 16.25H16Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M1.25 15V9C1.25 6.42603 1.76026 4.4292 3.09473 3.09473C4.4292 1.76026 6.42603 1.25 9 1.25H14C14.4142 1.25 14.75 1.58579 14.75 2C14.75 2.41421 14.4142 2.75 14 2.75H9C6.57397 2.75 5.0708 3.23974 4.15527 4.15527C3.23974 5.0708 2.75 6.57397 2.75 9V15C2.75 17.426 3.23974 18.9292 4.15527 19.8447C5.0708 20.7603 6.57397 21.25 9 21.25H15C17.426 21.25 18.9292 20.7603 19.8447 19.8447C20.7603 18.9292 21.25 17.426 21.25 15V10C21.25 9.58579 21.5858 9.25 22 9.25C22.4142 9.25 22.75 9.58579 22.75 10V15C22.75 17.574 22.2397 19.5708 20.9053 20.9053C19.5708 22.2397 17.574 22.75 15 22.75H9C6.42603 22.75 4.4292 22.2397 3.09473 20.9053C1.76026 19.5708 1.25 17.574 1.25 15Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>', 'پیگیری تا لحظه تحویل', 'وضعیت آماده‌سازی را در اپ ببینید و برای هر مرحله پیامک دریافت کنید'] ] },
  };
  function renderIntro(el, key, titleId){
    const f = FEATURE_INTROS[key];
    el.innerHTML = (f.img ? `<img class="in-img" src="${f.img}" alt="" width="200" height="200">` : '') + `<h2 class="in-title"${titleId ? ` id="${titleId}"` : ''}>${f.title}</h2>${f.sub ? `<p class="in-sub">${f.sub}</p>` : ''}<ul class="in-list">${f.items.map(([ic, t, d]) =>
      `<li><span class="in-ic">${ic}</span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ul>`;
  }
  let introDone = null;
  function openIntro(key, onCta = null){
    const f = FEATURE_INTROS[key]; renderIntro($('#fiSheet'), key, 'fiSheetTitle');
    $('#fiNote').hidden = !f.note; $('#fiNote').textContent = f.note || '';
    $('#fiCta .label').textContent = f.cta; introDone = onCta; openModal($('#introModal'));
  }
  $('#fiCta').addEventListener('click', () => { closeModal($('#introModal')); if (introDone) introDone(); });
  $$('.fi[data-fi]').forEach(el => renderIntro(el, el.dataset.fi));
  function setFaq(item, on){ item.classList.toggle('on', on); item.querySelector('.faq-q').setAttribute('aria-expanded', on); const a = item.querySelector('.faq-a'); a.style.height = on ? a.scrollHeight + 'px' : '0px'; }
  $('#faqList').addEventListener('click', e => { const q = e.target.closest('.faq-q'); if (q){ const it = q.parentElement; setFaq(it, !it.classList.contains('on')); } });
  stBtn.addEventListener('click', () => {
    const c = stCalc();
    if (!S.raw || c.err){ S.req = S.raw ? '' : REQ_AMT; renderStake(); shake($('#stCard')); stInput.focus({ preventScroll:true }); return openKb(stInput); }
    if (!c.p){ S.req = REQ_PLAN; closeKb(); renderStake(); return shake($('#stGrid')); }
    closeKb();
    if (c.short) return openShort(c);
    C.renew = 'principal'; C.agree = false; renderStConfirm(); stGo('stConfirm');
  });

  // ---------- S3 shortfall → in-place pre-invoice (the trade confirm sheet) ----------
  let ssOnBuy = null;
  // openShort({ g, free, short }, what, verb, onBuy): «برای این <what> … با خرید … می‌توانید <verb>.» — onBuy = that flow's purchase step
  function openShort(c, what = 'سپرده', verb = 'سپرده‌گذاری را شروع کنید', onBuy = null){
    $('#ssText').textContent = `برای این ${what} ${g3(c.g)} طلا لازم است و موجودی قابل استفاده شما ${g3(c.free)} است. با خرید ${g3(c.short)} طلا می‌توانید ${verb}.`;
    $('#ssBuy .label').textContent = `خرید ${g3(c.short)} طلا`;
    $('#ssBuy').dataset.g = c.short; ssOnBuy = onBuy;
    openModal($('#stShortModal'));
  }
  $('#ssBuy').addEventListener('click', () => {
    const g = +$('#ssBuy').dataset.g; closeModal($('#stShortModal'));
    if (ssOnBuy){ const f = ssOnBuy; ssOnBuy = null; return setTimeout(f, 280); }
    setTimeout(() => openBuyQuote(g, () => { renderStake(); renderTotals(); const c = stCalc(); if (c.valid && c.p && !c.short){ C.renew = 'principal'; C.agree = false; renderStConfirm(); stStack.push('stake'); go('stConfirm'); } else go('stake', true); }), 280);   // recordTrade() already added the gold
  });

  // ---------- S4 confirm (pre-invoice): renew = switch in the footer, checkbox above the button ----------
  const C = { renew:'off', agree:false };
  const srow = (k, v, cls = '') => `<div class="sr ${cls}"><span>${k}</span><b>${v}</b></div>`;
  function renderStConfirm(){
    const c = stCalc(), p = c.p; if (!p) return;
    $('#stcAmt').textContent = gT(c.g);
    $('#stcPlan').textContent = `سپرده ${toFa(p.months)} ماهه`;
    $('#stcSum').innerHTML = srow('درآمد دوره', pctFa(p.rate)) + srow('درآمد در سررسید', '+' + g3(c.profit), 'yield') + srow('تاریخ شروع', jFmtT(J_TODAY, nowHM())) + srow('تاریخ سررسید', jFmtT(c.end, nowHM()))
      + '<p class="stc-note">در صورت لغو زودتر از موعد سررسید، درآمد تعلق نمی‌گیرد و اصل طلا به کیف‌پول شما بازگردانده می‌شود.</p>';
    setSwitch($('#stcRenew'), C.renew === 'principal');
    $('#stcAgree').classList.toggle('on', C.agree); $('#stcAgree').setAttribute('aria-checked', C.agree);
    $('#stcBtn').disabled = false; if (C.agree) $('#stcAgree').classList.remove('error');
  }
  function setSwitch(el, on, disabled){ el.classList.toggle('on', on); el.setAttribute('aria-checked', on); if (disabled !== undefined) el.disabled = disabled; }
  $('#stcRenew').addEventListener('click', () => { C.renew = C.renew === 'principal' ? 'off' : 'principal'; renderStConfirm(); });
  $('#stcAgree').addEventListener('click', e => { if (e.target.closest('.terms-link')) return; C.agree = !C.agree; renderStConfirm(); });
  let contractMode = 'accept';
  $('#stcTerms').addEventListener('click', () => { contractMode = 'accept'; $('#scMeta').textContent = 'نسخه ۱ · ' + jFmt(J_TODAY); $('#scOk .label').textContent = 'خواندم و می‌پذیرم'; openModal($('#stContractModal')); });
  $('#scOk').addEventListener('click', () => { closeModal($('#stContractModal')); if (contractMode === 'accept'){ C.agree = true; renderStConfirm(); } });
  let lastDep = null;
  $('#stcBtn').addEventListener('click', async () => {
    const c = stCalc(); if (!c.valid || !c.p || c.short) return;
    if (!C.agree){ $('#stcAgree').classList.add('error'); shake($('#stcAgree')); return showToast('<span>برای ادامه، قرارداد را بپذیرید</span>'); }
    setLoading($('#stcBtn'), true); await wait(900); setLoading($('#stcBtn'), false);
    const d = { id:'d' + (STK.seq++), planId:c.p.id, amount:c.g, rate:c.p.rate, start:J_TODAY, end:c.end, renew:C.renew, status:'active', contractAcceptedAt:[...J_TODAY, nowHM()], contractVersion:1 };
    STK.deposits.unshift(d); lastDep = d;
    sendSms(SMS_TEXT.stake({ amount:d.amount, months:c.p.months, rate:d.rate, end:d.end, time:nowHM() }));
    $('#stdTitle').innerHTML = `${gT(d.amount)} طلا برای ${toFa(c.p.months)} ماه<br>سپرده شد.`;
    $('#stdSum').innerHTML = srow('وضعیت', `<em class="dp-badge act">${STATUS.active[0]}</em>`) + srow('مقدار سپرده', g3(d.amount)) + srow('درآمد دوره', pctFa(d.rate))
      + srow('درآمد در سررسید', '+' + g3(profitOf(d)), 'yield') + srow('تاریخ شروع', jFmtT(d.start, tOf(d))) + srow('تاریخ سررسید', jFmtT(d.end, tOf(d)))
      + srow('تمدید خودکار', d.renew === 'principal' ? 'فعال' : 'غیرفعال');
    S.raw = ''; S.plan = null; renderStake(); renderTotals();
    stStack = ['home']; go('stDone');
  });
  // ---------- S5 ----------
  $('#stdView').addEventListener('click', () => { dpLanding = true; dpFilter = 'active'; renderDeposits(); stStack = ['home']; go('deposits'); });
  $('#stdHome').addEventListener('click', () => { stStack = []; go('home', true); markTabs(); });

  // ---------- S6 deposits (landing when there's a live deposit) ----------
  let dpFilter = 'all';
  function depCard(d){
    const p = planOf(d.planId), [st, cls] = STATUS[d.status];
    const meta = d.status === 'active'
      ? `<div class="dp-prog"><i style="width:${(progress(d) * 100).toFixed(1)}%"></i></div><div class="dp-meta"><span>سررسید ${jFmt(d.end, false)} · ${toFa(daysLeft(d))} روز مانده</span><span>${d.renew === 'principal' ? 'تمدید خودکار' : ''}</span></div>`
      : d.status === 'matured' ? `<div class="dp-meta"><span>سررسید ${jFmt(d.end)} · درآمد ${g3(d.paidProfit ?? profitOf(d))}</span></div>`
      : `<div class="dp-meta"><span>لغو در ${jFmt(d.cancelledAt)}</span></div>`;
    return `<button type="button" class="dp-card" data-id="${d.id}"><div class="dp-top"><b>${gT(d.amount)} · ${toFa(p.months)} ماهه</b><span class="dp-badge ${cls}">${st}</span></div>${meta}</button>`;
  }
  let dpLanding = false;
  const SVG = b => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
  const ICON_CAL = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.25 5V2C7.25 1.58579 7.58579 1.25 8 1.25C8.41421 1.25 8.75 1.58579 8.75 2V5C8.75 5.41421 8.41421 5.75 8 5.75C7.58579 5.75 7.25 5.41421 7.25 5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.25 5V2C15.25 1.58579 15.5858 1.25 16 1.25C16.4142 1.25 16.75 1.58579 16.75 2V5C16.75 5.41421 16.4142 5.75 16 5.75C15.5858 5.75 15.25 5.41421 15.25 5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.5 8.33984C20.9142 8.33984 21.25 8.67563 21.25 9.08984C21.25 9.50406 20.9142 9.83984 20.5 9.83984H3.5C3.08579 9.83984 2.75 9.50406 2.75 9.08984C2.75 8.67563 3.08579 8.33984 3.5 8.33984H20.5Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.25 8.5C20.25 7.11505 19.9034 6.07576 19.2627 5.38574C18.6313 4.70579 17.607 4.25 16 4.25H8C6.39295 4.25 5.36869 4.70579 4.7373 5.38574C4.09664 6.07576 3.75 7.11505 3.75 8.5V17C3.75 18.385 4.09664 19.4242 4.7373 20.1143C5.36869 20.7942 6.39295 21.25 8 21.25H16C17.607 21.25 18.6313 20.7942 19.2627 20.1143C19.9034 19.4242 20.25 18.385 20.25 17V8.5ZM21.75 17C21.75 18.615 21.3466 20.0758 20.3623 21.1357C19.3687 22.2057 17.8929 22.75 16 22.75H8C6.10712 22.75 4.63131 22.2057 3.6377 21.1357C2.65342 20.0758 2.25 18.615 2.25 17V8.5C2.25 6.88503 2.65342 5.42424 3.6377 4.36426C4.63131 3.29429 6.10712 2.75 8 2.75H16C17.8929 2.75 19.3687 3.29429 20.3623 4.36426C21.3466 5.42424 21.75 6.88503 21.75 8.5V17Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.7041 12.7002C16.2562 12.7004 16.7041 13.148 16.7041 13.7002C16.7041 14.2523 16.2562 14.7 15.7041 14.7002H15.6943C15.1422 14.7 14.6943 14.2524 14.6943 13.7002C14.6943 13.148 15.1422 12.7004 15.6943 12.7002H15.7041Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M15.7041 15.7002C16.2562 15.7004 16.7041 16.148 16.7041 16.7002C16.7041 17.2523 16.2562 17.7 15.7041 17.7002H15.6943C15.1422 17.7 14.6943 17.2524 14.6943 16.7002C14.6943 16.148 15.1422 15.7004 15.6943 15.7002H15.7041Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0049 12.7002C12.557 12.7004 13.0049 13.148 13.0049 13.7002C13.0049 14.2523 12.557 14.7 12.0049 14.7002H11.9951C11.443 14.7 10.9951 14.2524 10.9951 13.7002C10.9951 13.148 11.443 12.7004 11.9951 12.7002H12.0049Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0049 15.7002C12.557 15.7004 13.0049 16.148 13.0049 16.7002C13.0049 17.2523 12.557 17.7 12.0049 17.7002H11.9951C11.443 17.7 10.9951 17.2524 10.9951 16.7002C10.9951 16.148 11.443 15.7004 11.9951 15.7002H12.0049Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8.30371 12.7002C8.8558 12.7004 9.30371 13.148 9.30371 13.7002C9.30371 14.2523 8.8558 14.7 8.30371 14.7002H8.29395C7.74183 14.7 7.29395 14.2524 7.29395 13.7002C7.29395 13.148 7.74183 12.7004 8.29395 12.7002H8.30371Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8.30371 15.7002C8.8558 15.7004 9.30371 16.148 9.30371 16.7002C9.30371 17.2523 8.8558 17.7 8.30371 17.7002H8.29395C7.74183 17.7 7.29395 17.2524 7.29395 16.7002C7.29395 16.148 7.74183 15.7004 8.29395 15.7002H8.30371Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>',
        ICON_UNDO = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.6698 11.4802V8.15988C19.6698 6.91409 18.6656 5.90988 17.4198 5.90988H3.57996C3.16574 5.90988 2.82996 5.57409 2.82996 5.15988C2.82996 4.74567 3.16574 4.40988 3.57996 4.40988H17.4198C19.494 4.40988 21.1698 6.08567 21.1698 8.15988V11.4802C21.1696 11.8943 20.8339 12.2302 20.4198 12.2302C20.0058 12.2301 19.67 11.8942 19.6698 11.4802Z" fill="currentColor"/> <path d="M6.20984 1.46963C6.50274 1.17682 6.97752 1.17676 7.27039 1.46963C7.56318 1.76251 7.56318 2.23731 7.27039 2.53018L4.6405 5.16006L7.27039 7.78995C7.56305 8.08286 7.5632 8.55768 7.27039 8.85049C6.97756 9.14323 6.50272 9.14313 6.20984 8.85049L3.04968 5.69034C2.90907 5.54973 2.83 5.35872 2.82996 5.15988C2.82996 4.96101 2.90909 4.77043 3.04968 4.62979L6.20984 1.46963Z" fill="currentColor"/> <path d="M2.82996 15.8402V12.5199C2.82996 12.1057 3.16574 11.7699 3.57996 11.7699C3.99417 11.7699 4.32996 12.1057 4.32996 12.5199V15.8402C4.33012 17.0859 5.33427 18.0902 6.57996 18.0902H20.4198C20.834 18.0902 21.1698 18.426 21.1698 18.8402C21.1696 19.2543 20.8339 19.5902 20.4198 19.5902H6.57996C4.50584 19.5902 2.83012 17.9143 2.82996 15.8402Z" fill="currentColor"/> <path d="M16.7297 15.1496C17.0226 14.8567 17.4974 14.8567 17.7903 15.1496L20.9504 18.3098C21.091 18.4504 21.1698 18.6414 21.1698 18.8402C21.1698 19.0391 21.091 19.2297 20.9504 19.3703L17.7903 22.5305C17.4974 22.8232 17.0226 22.8232 16.7297 22.5305C16.4369 22.2376 16.437 21.7628 16.7297 21.4699L19.3596 18.8401L16.7297 16.2102C16.4368 15.9173 16.4368 15.4425 16.7297 15.1496Z" fill="currentColor"/></svg>',
        ICON_PCT = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 12C21.25 6.89137 17.1086 2.75 12 2.75C6.89137 2.75 2.75 6.89137 2.75 12C2.75 17.1086 6.89137 21.25 12 21.25C17.1086 21.25 21.25 17.1086 21.25 12ZM22.75 12C22.75 17.9371 17.9371 22.75 12 22.75C6.06294 22.75 1.25 17.9371 1.25 12C1.25 6.06294 6.06294 1.25 12 1.25C17.9371 1.25 22.75 6.06294 22.75 12Z" fill="currentColor"/> <path d="M14.4697 8.46973C14.7626 8.17683 15.2374 8.17683 15.5303 8.46973C15.8232 8.76262 15.8232 9.23738 15.5303 9.53027L9.53027 15.5303C9.23738 15.8232 8.76262 15.8232 8.46973 15.5303C8.17683 15.2374 8.17683 14.7626 8.46973 14.4697L14.4697 8.46973Z" fill="currentColor"/> <path d="M14.5039 13.5C15.056 13.5002 15.5039 13.9479 15.5039 14.5C15.5039 15.0521 15.056 15.4998 14.5039 15.5H14.4941C13.942 15.4998 13.4941 15.0522 13.4941 14.5C13.4941 13.9478 13.942 13.5002 14.4941 13.5H14.5039Z" fill="currentColor"/> <path d="M9.50391 8.5C10.056 8.50023 10.5039 8.94785 10.5039 9.5C10.5039 10.0521 10.056 10.4998 9.50391 10.5H9.49414C8.94202 10.4998 8.49414 10.0522 8.49414 9.5C8.49414 8.94784 8.94202 8.5002 9.49414 8.5H9.50391Z" fill="currentColor"/></svg>';
  function renderDeposits(){
    const act = activeDeps();
    $('#dpTitle').textContent = dpLanding ? 'درآمد طلایی' : 'سپرده‌های من';
    const empty = !STK.deposits.length;                     // none → a centred empty state (intro + «سپرده جدید»), nothing else
    $('#dpFull').hidden = empty; $('#dpEmpty').hidden = !empty; $('#dpFoot').hidden = empty;
    $('#screenDeposits .st-list').classList.toggle('is-empty', empty);
    if (empty) $('#dpTitle').textContent = 'درآمد طلایی';
    const paid = STK.deposits.filter(d => d.status === 'matured').reduce((a, d) => a + (d.paidProfit ?? profitOf(d)), 0);
    $('#dpSum').innerHTML = srow('طلای سپرده‌شده', g3(stakedGold())) + srow('درآمد در راه', g3(act.reduce((s, d) => s + profitOf(d), 0)))
      + `<button type="button" class="sr dp-yrow" id="dpYields"><span>درآمد دریافت‌شده</span><b><span class="yield">${paid ? '+' : ''}${g3(paid)}</span><svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg></b></button>`;
    renderYields();
    const list = STK.deposits.filter(d => dpFilter === 'all' || d.status === dpFilter);
    $('#dpList').innerHTML = !STK.deposits.length
      ? `<div class="dp-empty"><img src="${$('#barSrc').src}" alt="" width="40"><b>هنوز سپرده‌ای ندارید</b><p class="st-note">با سپرده‌گذاری طلا، هر ماه درآمد طلایی بگیرید.</p><button type="button" class="pill-btn" id="dpEmptyGo">سپرده‌گذاری</button></div>`
      : list.length ? list.map(depCard).join('') : `<p class="st-note dp-none">سپرده ${({ active:'فعال', matured:'سررسیدشده', cancelled:'لغوشده' })[dpFilter] || ''} ندارید.</p>`;
    $$('#dpFilters button').forEach(b => b.classList.toggle('on', b.dataset.f === dpFilter));
  }
  function renderYields(){
    const ev = STK.deposits.filter(d => d.status === 'matured').map(d => [d.end, `درآمد سپرده ${gT(d.amount)} · ${toFa(planOf(d.planId).months)} ماهه`, d.paidProfit ?? profitOf(d), d.id]);
    ev.sort((a, b) => jIdx(b[0]) - jIdx(a[0]));
    $('#dpHistSum').textContent = ev.length ? '+' + g3(ev.reduce((a, e) => a + e[2], 0)) : '';
    $('#dpHh').hidden = !ev.length; $('#dpHEmpty').hidden = !!ev.length; $('#dpHist').hidden = !ev.length;
    $('#screenYields .yl').classList.toggle('is-empty', !ev.length);
    $('#dpHist').innerHTML = ev.map(([j, t, v, id]) => `<button type="button" class="dp-ev" data-id="${id}"><div><b>${t}</b><small>${jFmtT(j, tOf(STK.deposits.find(d => d.id === id)))}</small></div><span>+${g3(v)}</span></button>`).join('');
  }
  Object.assign(screens, { yields:$('#screenYields') });
  $('#ylNew').addEventListener('click', () => { S.raw = ''; S.plan = null; S.req = ''; renderStake(); stGo('stake'); });
  $('#dpSum').addEventListener('click', e => { if (e.target.closest('#dpYields')){ renderYields(); stGo('yields'); } });
  $('#dpHist').addEventListener('click', e => { const b = e.target.closest('.dp-ev'); if (b) openDep(STK.deposits.find(d => d.id === b.dataset.id)); });
  $('#dpFilters').addEventListener('click', e => { const b = e.target.closest('button'); if (b){ dpFilter = b.dataset.f; renderDeposits(); } });
  $('#dpList').addEventListener('click', e => {
    if (e.target.closest('#dpEmptyGo')) return newFromList();
    const c = e.target.closest('.dp-card'); if (c) openDep(STK.deposits.find(d => d.id === c.dataset.id));
  });
  function newFromList(){ renderStake(); stGo('stake'); }
  $('#dpEmptyNew').addEventListener('click', newFromList);
  $('#dpNew').addEventListener('click', () => { STK.seenIntro = true; if (stStack[stStack.length - 1] === 'stake') return stBack(); newFromList(); });
  $('#screenDeposits .st-back').addEventListener('click', () => { dpLanding = false; });

  // ---------- S7 deposit details: a bottom sheet, the same data for every status ----------
  let cur = null;
  const canChangeRenew = d => d.status === 'active';             // editable until the very moment of maturity
  function renderDep(d){
    cur = d; const p = planOf(d.planId), [st, cls] = STATUS[d.status];
    let h = `<div class="dd-hero"><b>${gT(d.amount)}</b><span>سپرده ${toFa(p.months)} ماهه</span></div>`;
    if (d.status === 'active') h += `<div class="dd-progw"><div class="dp-prog"><i style="width:${(progress(d) * 100).toFixed(1)}%"></i></div><small>${toFa(daysLeft(d))} روز تا سررسید</small></div>`;
    h += '<div class="sec-div"></div><div class="stc-rows">';
    h += srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`);
    h += srow('مقدار سپرده', g3(d.amount)) + srow('درآمد دوره', pctFa(d.rate));
    if (d.status === 'active') h += srow('درآمد تا امروز', g3(accrued(d))) + srow('درآمد در سررسید', '+' + g3(profitOf(d)), 'total yield');
    if (d.status === 'matured') h += srow('درآمد واریزشده', '+' + g3(d.paidProfit ?? profitOf(d)), 'total yield');
    if (d.status === 'cancelled') h += srow('درآمد', 'بدون درآمد (لغو پیش از سررسید)');
    h += srow('تاریخ شروع', jFmtT(d.start, tOf(d))) + srow('تاریخ سررسید', jFmtT(d.end, tOf(d)));
    if (d.status === 'cancelled') h += srow('تاریخ لغو', jFmtT(d.cancelledAt, d.cancelledTime || tOf(d)));
    h += '</div>';
    let f = '';
    if (d.status === 'active'){
      const ok = canChangeRenew(d);
      f = `<button type="button" class="sw-card dd-renew2${d.renew === 'principal' ? ' on' : ''}" id="ddRenew" role="switch" aria-checked="${d.renew === 'principal'}"${ok ? '' : ' disabled'}>
        <span class="sw-t"><b>تمدید خودکار</b><small>در صورت فعال بودن، این سپرده پس از اتمام دوره به‌صورت خودکار فعال می‌شود.</small></span><span class="sw" aria-hidden="true"><i><b></b><b></b><b></b></i></span></button>
        
        <button type="button" class="dd-naked" id="ddCancel">لغو سپرده</button>`;
    }
    $('#ddBody').innerHTML = h; $('#ddBody').scrollTop = 0;
    $('#ddFoot').innerHTML = f; $('#ddFoot').hidden = !f;
    $('#ddContract').hidden = !d.contractAcceptedAt;
  }
  function openDep(d){ renderDep(d); stGo('dep'); }
  $('#ddContract').addEventListener('click', () => { contractMode = 'view'; $('#scMeta').textContent = 'نسخه ' + toFa(cur.contractVersion || 1) + ' · پذیرفته‌شده در ' + jFmt(cur.contractAcceptedAt) + '، ' + cur.contractAcceptedAt[3]; $('#scOk .label').textContent = 'بستن'; openModal($('#stContractModal')); });
  $('#ddFoot').addEventListener('click', e => {
    if (e.target.closest('#ddRenew')) return toggleRenew();
    if (e.target.closest('#ddCancel')) return askCancel();
  });
  $('#ddBody').addEventListener('click', e => {
    if (e.target.closest('#ddRenew')) return toggleRenew();
    if (e.target.closest('#ddCancel')) return askCancel();
  });
  // auto-renew change → confirmation that says what will happen
  function toggleRenew(){
    cur.renew = cur.renew === 'principal' ? 'off' : 'principal'; renderDep(cur); renderDeposits();
    showToast(OK_ICON + `<span>تمدید خودکار ${cur.renew === 'principal' ? 'فعال' : 'غیرفعال'} شد</span>`);
  }
  function askRenew(){
    const on = cur.renew !== 'principal', m = toFa(planOf(cur.planId).months);
    $('#rnTitle').textContent = on ? 'تمدید خودکار روشن شود؟' : 'تمدید خودکار خاموش شود؟';
    $('#rnText').textContent = on ? `در سررسید، اصل طلا با نرخ همان روز برای ${m} ماه دیگر سپرده می‌شود و درآمد این دوره به کیف پول واریز می‌شود. تا لحظه سررسید می‌توانید آن را غیرفعال کنید.`
                                  : 'در سررسید، اصل طلا و درآمد به کیف پول شما واریز می‌شود و سپرده تازه‌ای ساخته نمی‌شود.';
    $('#rnGo .label').textContent = on ? 'روشن شود' : 'خاموش شود';
    openModal($('#renewModal'));
  }
  $('#rnGo').addEventListener('click', () => {
    cur.renew = cur.renew === 'principal' ? 'off' : 'principal'; closeModal($('#renewModal')); renderDep(cur); renderDeposits();
    showToast(OK_ICON + `<span>تمدید خودکار ${cur.renew === 'principal' ? 'فعال' : 'غیرفعال'} شد</span>`);
  });
  // S8 cancel → S8b OTP
  function askCancel(){
    $('#scRows').innerHTML = srow('اصل برگشتی', `<span class="ok">${g3(cur.amount)}</span>`) + srow('درآمد دریافتی پس از لغو', '<span class="loss">۰ گرم</span>') + srow('درآمد در صورت ادامه تا سررسید', g3(profitOf(cur)));
    openModal($('#stCancelModal'));
  }
  /* ---------- OTP SHEET (component) — any mid-flow step the user must confirm with an SMS code ----------
     openOtpSheet({ title, cta, what, onVerify }): sends the code by SMS (tap the banner = autofill), 2-minute resend timer,
     the button loads, the sheet closes, then onVerify(). Used by: لغو سپرده، ثبت سفارش تحویل فیزیکی. */
  const soInput = $('#soInput'), soBoxes = $$('#soWrap .otp-box'); let soCode = '', soT = null, soCfg = null, soSent = '';
  function soRender(){ soBoxes.forEach((b, i) => { b.querySelector('.v').textContent = toFa(soCode[i] || ''); b.classList.toggle('filled', !!soCode[i]); b.classList.toggle('active', i === Math.min(soCode.length, 5)); }); $('#soBtn').disabled = soCode.length < 6; soInput.value = soCode; }
  registerInput(soInput, 'num', k => { soCode = k === 'del' ? soCode.slice(0, -1) : /\d/.test(k) && soCode.length < 6 ? soCode + k : soCode; soRender(); });
  soInput.addEventListener('input', () => { soInput.removeAttribute('aria-invalid'); $('#soError').hidden = true; soCode = toEn(soInput.value).replace(/\D/g, '').slice(0, 6); soRender(); });
  soInput.addEventListener('focus', () => $('#soWrap').classList.add('focused'));
  soInput.addEventListener('blur', () => $('#soWrap').classList.remove('focused'));
  $('#soWrap').addEventListener('click', () => { soInput.focus({ preventScroll:true }); openKb(soInput); });
  function soSend(){
    soSent = '123456';
    sendSms(otpSms(soCfg.what, soSent), { delay:1500, onTap:() => { if ($('#otpModal').classList.contains('open')){ soCode = soSent; soRender(); } } });
    clearInterval(soT); let left = 119;
    const tick = () => { $('#soMeta').innerHTML = left ? `<span>ارسال دوباره تا <bdi>${toFa(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'))}</bdi></span>`
      : '<button type="button" class="link-btn so-resend" id="soResend">ارسال دوباره کد</button>'; };
    tick(); soT = setInterval(() => { if (left > 0){ left--; tick(); } }, 1000);
  }
  $('#soMeta').addEventListener('click', e => { if (e.target.closest('#soResend')) soSend(); });
  function openOtpSheet(cfg){
    soCfg = cfg; $('#soTitle').textContent = cfg.title; $('#soBtn .label').textContent = cfg.cta;
    soCode = ''; soInput.removeAttribute('aria-invalid'); $('#soError').hidden = true; soRender(); openModal($('#otpModal'));
    setTimeout(() => { soInput.focus({ preventScroll:true }); openKb(soInput); }, 380);
    soSend();
  }
  $('#soBtn').addEventListener('click', async () => {
    if (soCode.length < 6 || !$('#otpModal').classList.contains('open')) return;
    if (soCfg.verifyCode && soCode !== soSent){
      soInput.setAttribute('aria-invalid', 'true');
      $('#soError').hidden = false;
      return;
    }
    closeKb(); setLoading($('#soBtn'), true); await wait(800); setLoading($('#soBtn'), false); clearInterval(soT);
    closeModal($('#otpModal')); const f = soCfg.onVerify; setTimeout(f, 200);
  });
  $$('#otpModal [data-close]').forEach(el => el.addEventListener('click', () => clearInterval(soT)));
  // درآمد طلایی: cancelling a deposit
  function openOtp(){
    openOtpSheet({ title:'تأیید لغو سپرده', cta:'تأیید و لغو سپرده', what:'لغو سپرده', onVerify:() => {
      cur.status = 'cancelled'; cur.cancelledAt = J_TODAY; cur.cancelledTime = nowHM();
      renderDeposits(); renderHistory(); renderWallet(); renderTotals(); if (state.screen === 'dep') renderDep(cur);
      showToast(OK_ICON + `<span>سپرده لغو شد و ${gT(cur.amount)} به کیف پول برگشت</span>`);
      sendSms(SMS_TEXT.stakeCancel(cur));
    } });
  }
  $('#scGo').addEventListener('click', async () => {
    setLoading($('#scGo'), true); await wait(800); setLoading($('#scGo'), false); closeModal($('#stCancelModal'));
    cur.status = 'cancelled'; cur.cancelledAt = J_TODAY; cur.cancelledTime = nowHM();
    renderDeposits(); renderHistory(); renderWallet(); renderTotals(); if (state.screen === 'dep') renderDep(cur);
    showToast(OK_ICON + `<span>سپرده لغو شد و ${gT(cur.amount)} به کیف پول برگشت</span>`); sendSms(SMS_TEXT.stakeCancel(cur));
  });

  const depsFor = mode => mode === 'none' ? [] : mode === 'one' ? MOCK_DEPOSITS().slice(0, 1) : MOCK_DEPOSITS();
  function setDeps(){
    const free = freeGold();
    STK.deposits = test.balance === '1' ? depsFor(test.deps) : [];
    STK.goldTotal = f3(free + stakedGold() + orderGold());          // keep the free gold the same, only the deposits change
    dpFilter = 'active'; renderDeposits(); renderStake(); renderTotals(); renderWallet(); fillTpBal();
  }
  function resetStake(){
    const has = test.balance === '1';
    STK.deposits = has ? depsFor(test.deps) : [];
    STK.goldTotal = has ? f3(2.710 + stakedGold() + 0.5) : 0; STK.silver = has ? 120.5 : 0; STK.toman = has ? 25000000 : 0; STK.seenIntro = false; STK.seq = 5; dpLanding = false;
    S.raw = ''; S.plan = null; S.req = ''; C.renew = 'principal'; C.agree = false; stStack = []; dpFilter = 'active';
    renderStake(); renderDeposits(); if (typeof resetWallet === 'function') resetWallet();
  }


  /* =====================================================================
     9) کیف پول + تاریخچه (wallet tab, gold sheet, history)
     Balances live in STK (toman, goldTotal); frozen gold = active deposits + open limit-sell orders.
     ===================================================================== */
  Object.assign(screens, { wallet:$('#screenWallet'), history:$('#screenHistory') });
  var HIST = [];
  const COST_PER_G = 26450000, COST_PER_G_AG = 470000;   // mock average buy prices (gold · silver)                       // mock average buy price → «سود/زیان کل»
  const tt = (y, m, d, t) => [y, m, d, t];
  const MOCK_HIST = () => [
    { id:'h1', tab:'trade', side:'sell', asset:'gold', limit:true,  status:'open', grams:0.500, price:28000000, fee:0.005, date:tt(1405,8,9,'۰۹:۱۰'), code:'LMT8Q2ZK4PRA' },
    { id:'h2', tab:'trade', side:'buy',  asset:'gold', limit:true,  status:'open', grams:0.300, price:24500000, fee:0.005, date:tt(1405,8,8,'۲۱:۴۰'), code:'LMT5D9WX0TQE' },
    { id:'h3', tab:'trade', side:'sell', asset:'gold', limit:false, status:'done', grams:0.195, price:25634000, fee:0.005, date:tt(1405,8,9,'۰۸:۵۶'), code:'VNC666YTELLB' },
    { id:'h4', tab:'trade', side:'sell', asset:'gold', limit:false, status:'done', grams:0.959, price:26044000, fee:0.005, date:tt(1405,8,5,'۱۵:۴۸'), code:'QLRKGKW5R9U4' },
    { id:'h5', tab:'trade', side:'buy',  asset:'gold', limit:false, status:'done', grams:0.929, price:26885000, fee:0,     date:tt(1405,8,1,'۱۲:۵۸'), code:'XEVLYPY3QW54' },
    { id:'h6', tab:'trade', side:'sell', asset:'gold', limit:true,  status:'cancelled_user', grams:0.074, price:27000000, fee:0.005, date:tt(1405,7,26,'۱۶:۳۵'), code:'TKGSJSZTKLPY' },
    { id:'h7', tab:'trade', side:'buy',  asset:'gold', limit:true,  status:'done', grams:0.036, price:25711000, fee:0.005, date:tt(1405,7,26,'۱۳:۱۶'), code:'F4WZLKFWCYJS' },
    { id:'h8', tab:'trade', side:'buy',  asset:'gold', limit:true,  status:'rejected', grams:0.150, price:23000000, fee:0.005, date:tt(1405,7,12,'۱۰:۰۲'), code:'RJ7Q0MNA2XUE', reason:'قیمت واردشده معتبر نیست.' },
    { id:'d1', tab:'deposit', title:'واریز تومان', asset:'toman', v:24976165, src:'درگاه پرداخت', status:'done', date:tt(1405,8,1,'۱۲:۵۶'), code:'RW3MVYGRZ44Q' },
    { id:'d2', tab:'deposit', title:'واریز داخلی (زرپین به زرپین)', asset:'gold', v:0.06, src:'از <bdi dir="ltr">۰۹۱۲ ••• ۴۵۶۷</bdi>', status:'done', date:tt(1405,7,27,'۱۶:۵۴'), code:'MEXP4DFDVWMN' },
    { id:'d3', tab:'deposit', title:'واریز تومان', asset:'toman', v:26218440, src:'درگاه پرداخت', status:'done', date:tt(1405,7,24,'۱۹:۵۸'), code:'N6CVBR6T66YQ' },
    { id:'d4', tab:'deposit', title:'واریز تومان', asset:'toman', v:2618097, src:'درگاه پرداخت', status:'rejected', date:tt(1405,7,20,'۱۶:۲۷'), code:'AJRQSD94FBKWU' },
    { id:'d5', tab:'deposit', title:'جایزه دعوت دوست', asset:'gold', v:0.003, src:'دعوت از <bdi dir="ltr">۰۹۳۵ ••• ۸۸۲۱</bdi>', status:'done', date:tt(1405,7,19,'۱۴:۲۳'), code:'3GA4SVMMJYSC' },
    { id:'w0', tab:'withdraw', title:'برداشت تومان', asset:'toman', v:3500000, fee:2000, iban:'i1', status:'queued', date:'now-6', code:'WDQ4N8ZK2LM1' },
    { id:'w4', tab:'withdraw', title:'برداشت تومان', asset:'toman', v:8000000, fee:2000, iban:'i2', status:'waiting', date:'now-95', sent:'now-88', code:'WDW7P3XC9QA2' },
    { id:'w1', tab:'withdraw', title:'برداشت تومان', asset:'toman', v:5000000, fee:2000, iban:'i1', status:'done', date:tt(1405,8,3,'۱۱:۰۵'), sent:'۱۱:۰۶', paid:'۱۴:۰۲', code:'WD2LQ7N0XKA1' },
    { id:'w2', tab:'withdraw', title:'انتقال داخلی (زرپین به زرپین)', asset:'gold', v:0.1, src:'به <bdi dir="ltr">۰۹۳۵ ••• ۱۲۳۴</bdi>', status:'done', date:tt(1405,7,15,'۰۹:۴۲'), code:'TR8V0QZ3MHC2' },
    { id:'w5', tab:'withdraw', title:'برداشت تومان', asset:'toman', v:2400000, fee:2000, iban:'i3', status:'failed', date:tt(1405,7,22,'۰۹:۳۰'), sent:'۰۹:۳۱', failAt:'۱۱:۱۲', code:'WDF0K6R2TB8M' },
    { id:'w3', tab:'withdraw', title:'برداشت تومان', asset:'toman', v:12000000, fee:2000, iban:'i1', status:'cancelled_user', date:tt(1405,7,9,'۱۸:۱۱'), code:'WD7C2ZK1PQ0R' },
  ];
  // only four states in the history: موفق · ناموفق · باز · در حال انجام (the reason lives in the details)
  const HSTATUS = { queued:['در حال انجام', 'open'], waiting:['در حال انجام', 'open'], failed:['ناموفق', 'bad'], d_prep:['در حال انجام', 'open'], d_ready:['در حال انجام', 'open'], d_done:['موفق', 'ok'], cancelled_branch:['ناموفق', 'bad'], done:['موفق', 'ok'], open:['باز', 'open'], held:['در حال انجام', 'open'], cancelled_user:['ناموفق', 'bad'], cancelled_sys:['ناموفق', 'bad'], rejected:['ناموفق', 'bad'] };
  const ASSET_FA = { toman:'تومان', gold:'طلا', silver:'نقره' };
  const hTitle = h => (h.tab === 'deposit' ? 'واریز ' : 'برداشت ') + ASSET_FA[h.asset];
  const hDesc = h => h.desc || ({ 'واریز تومان':'افزایش موجودی از درگاه پرداخت', 'برداشت تومان':'تسویه به حساب بانکی', 'واریز داخلی (زرپین به زرپین)':'انتقال از کاربر زرپین', 'انتقال داخلی (زرپین به زرپین)':'انتقال به کاربر زرپین', 'جایزه دعوت دوست':'جایزه دعوت دوست', 'درآمد سپرده طلا':'واریز سود سپرده' })[h.title] || h.title;
  const tKey = h => jIdx(h.date) * 1440 + (+toEn(h.date[3] || '0:0').split(':').reduce((a, b, i) => i ? +a * 60 + +b : +b, 0));
  const hDate = h => jFmtT(h.date, h.date[3]);
  const nowHM = () => { const n = new Date(); return toFa(String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0')); };
  const code12 = () => Array.from({ length:12 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const T_ = n => fmtNum(Math.round(n)) + ' تومان';
  const amt = h => h.asset === 'toman' ? T_(h.v) : g3(h.v);
  // staking events, derived live from the deposits
  function stakeEvents(){
    const ev = [];
    STK.deposits.forEach(d => {
      const p = planOf(d.planId), t = (d.contractAcceptedAt && d.contractAcceptedAt[3]) || '۱۰:۰۰', lbl = `درآمد طلایی · ${toFa(p.months)} ماهه`;
      if (d.status === 'matured')                         // only the yield is new gold in the wallet; freezing / releasing the principal isn't a deposit or withdrawal
        ev.push({ dep:d.id, id:'sp' + d.id, tab:'deposit', title:'درآمد سپرده طلا', asset:'gold', v:d.paidProfit ?? profitOf(d), src:lbl, status:'done', date:tt(...d.end, '۰۰:۰۰'), code:'PRF' + d.id.toUpperCase() + 'M3ZK' });
    });
    return ev;
  }
  // orders placed on the buy/sell page land here (and move the balances)
  function recordTrade(q){
    const h = { id:'n' + Date.now(), tab:'trade', side:q.buy ? 'buy' : 'sell', asset:q.asset || 'gold', limit:!!q.custom, status:q.custom ? 'open' : 'done',
      grams:f3(q.grams), price:q.p, fee:q.f, date:[...J_TODAY, nowHM()], code:code12() };
    if (!q.silent){ HIST.unshift(h); sendSms(q.custom ? SMS_TEXT.limit(q) : q.buy ? SMS_TEXT.buy(q) : SMS_TEXT.sell(q)); }
    if (!q.custom){
      const k = h.asset === 'silver' ? 'silver' : 'goldTotal';
      if (q.buy){ STK[k] = f3(STK[k] + h.grams); STK.toman = Math.max(0, STK.toman - q.toman); }
      else { STK[k] = f3(STK[k] - h.grams); STK.toman += Math.round(q.toman); }
    } else if (q.buy) STK.toman = Math.max(0, STK.toman - Math.round(q.toman));      // a limit buy holds its toman
    renderTotals(); renderWallet(); renderTrade();
    return h;
  }

  // ---------- wallet ----------
  const plSet = (prefix, v, word) => {
    const up = v >= 0;
    $('#' + prefix + 'Dot').className = 'pl-dot ' + (up ? 'up' : 'down');
    $('#' + prefix + 'L').textContent = (up ? 'سود ' : 'زیان ') + word;
    $('#' + prefix).innerHTML = hidden ? MASK : `<bdi>${up ? '' : '−'}${fmtNum(Math.abs(Math.round(v)))}</bdi> تومان`;
  };
  function renderWallet(){
    const p = MARKET.gold.v, g = STK.goldTotal, has = test.balance === '1';
    const ps = MARKET.silver.v, sg = STK.silver || 0;
    plSet('walToday', g * (p - MARKET.gold.open) + sg * (ps - MARKET.silver.open), 'امروز'); plSet('walAll', g * (p - COST_PER_G) + sg * (ps - COST_PER_G_AG), 'کل');
    $$('.gw[data-gw="wallet"]').forEach(el => gwRender(el, 'wallet'));
    $('#walToman').textContent = hidden ? MASK : fmtNum(STK.toman + orderToman()) + ' تومان';
    $('#walGoldG').textContent = hidden ? MASK : g3(g);
    $('#walGoldT').textContent = hidden ? MASK : T_(g * p);
    const pct = (p / MARKET.gold.open - 1) * 100, c = $('#walGoldChg');
    c.className = 'chg-pill ' + (pct >= 0 ? 'up' : 'down'); c.textContent = (pct >= 0 ? '▲ ' : '▼ ') + fmtNum(Math.abs(pct), 2) + '٪';
    $('#walGold').disabled = !has && !g;
    $('#walSilverG').textContent = hidden ? MASK : g3(sg);
    $('#walSilverT').textContent = hidden ? MASK : T_(sg * ps);
    const pcs = (ps / MARKET.silver.open - 1) * 100, cs = $('#walSilverChg');
    cs.className = 'chg-pill ' + (pcs >= 0 ? 'up' : 'down'); cs.textContent = (pcs >= 0 ? '▲ ' : '▼ ') + fmtNum(Math.abs(pcs), 2) + '٪';
    $('#walSilver').disabled = !has && !sg;
    if ($('#goldModal').classList.contains('open')) renderGoldSheet();
  }
  let gsOpen = true;
  const MASK = '••••';
  // one sheet for both metals: gold (staking · orders · loan can freeze it) or silver (only open sell orders)
  let gsAsset = 'gold', gsGoldImg = null;
  const ORD_K = a => `<span class="tip-k" data-tip="${a === 'تومان' ? 'این مقدار ممکن است به‌دلیل این موارد مسدود شده باشد:|سفارش باز خرید با قیمت مشخص' : a === 'نقره' ? 'این مقدار ممکن است به‌دلیل این موارد مسدود شده باشد:|سفارش باز فروش نقره با قیمت مشخص' : 'این مقدار ممکن است به‌دلیل این موارد مسدود شده باشد:|سفارش باز فروش طلا با قیمت مشخص|تحویل فیزیکی طلا (تا زمان دریافت شمش)'}">سایر${INFO_I}</span>`;
  function renderGoldSheet(){
    if (gsAsset === 'toman') return renderTomanSheet();
    setTransfer(false);
    $('#gsSheet').classList.remove('toman'); $('#gsImg').hidden = false;
    $('#goldModal [data-act="deposit"]').classList.add('soon');
    const ag = gsAsset === 'silver';
    const p = MARKET[gsAsset].v, g = ag ? STK.silver : STK.goldTotal, free = ag ? freeSilver() : freeGold(), st = ag ? 0 : stakedGold(), og = orderGold(gsAsset), lg = ag ? 0 : loanGold(), frz = f3(st + og + lg);
    if (!gsGoldImg) gsGoldImg = $('#gsImg').src;
    $('#gsName').textContent = ag ? 'نقره' : 'طلای ۱۸ عیار'; $('#gsSheet').setAttribute('aria-label', ag ? 'نقره' : 'طلای ۱۸ عیار'); $('#gsSheet').classList.toggle('silver', ag);
    $('#gsImg').src = ag ? $('#walSilver img').src : gsGoldImg;
    $('#goldModal [data-act="delivery"]').hidden = ag;          // physical delivery is gold-only
    const G = v => hidden ? MASK : g3(v), TT = v => hidden ? MASK : T_(v);
    $('#gsG').textContent = G(g); $('#gsT').textContent = TT(g * p);
    plSet('gsToday', g * (p - MARKET[gsAsset].open), 'امروز'); plSet('gsAll', g * (p - (ag ? COST_PER_G_AG : COST_PER_G)), 'کلی');
        // frozen = loan collateral + درآمد طلایی deposits + the main wallet (open orders etc. — can't be told apart there → one title)
    $('#gsBox').hidden = false;
    $('#gsFree').textContent = G(free); $('#gsFreeT').textContent = TT(free * p);
    $('#gsFrz').textContent = G(frz); $('#gsFrzT').textContent = TT(frz * p);
    $('#gsFrzBtn').hidden = !frz;
    const rows = [['وثیقه وام', lg, 'loan'], ['سپرده درآمد طلایی', st, 'stake'], [ORD_K(ag ? 'نقره' : 'طلا'), og, 'orders']].filter(r => r[1] > 0);
    $('#gsSubIn').innerHTML = rows.map(([k, v, go2]) => `<button type="button" class="gs-row sub link" data-go="${go2}"><span>${k}</span><div class="gs-num"><div><b>${G(v)}</b><small>${TT(v * p)}</small></div><svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg></div></button>`).join('');
    $('#gsSub').hidden = !frz; $('#gsSub').classList.toggle('open', gsOpen); $('#gsFrzBtn').classList.toggle('open', gsOpen); $('#gsFrzBtn').setAttribute('aria-expanded', gsOpen);
  }
  // toman: total = free + held by open buy orders; deposit works (top-up), withdraw/transfer still «به‌زودی»
  function renderTomanSheet(){
    const free = STK.toman, ot = orderToman(), TT = v => hidden ? MASK : T_(v);
    setTransfer(true);
    $('#gsSheet').classList.remove('silver'); $('#gsSheet').classList.add('toman');
    $('#gsName').textContent = 'تومان'; $('#gsSheet').setAttribute('aria-label', 'تومان');
    $('#gsImg').hidden = true;
    $('#goldModal [data-act="delivery"]').hidden = true;
    $('#goldModal [data-act="deposit"]').classList.remove('soon');
    $('#gsG').textContent = TT(free + ot);
        $('#gsBox').hidden = false;
    $('#gsFree').textContent = TT(free); $('#gsFrz').textContent = TT(ot);
    $('#gsFrzBtn').hidden = !ot;
    $('#gsSubIn').innerHTML = ot ? `<button type="button" class="gs-row sub link" data-go="orders"><span>${ORD_K('تومان')}</span><div class="gs-num"><div><b>${TT(ot)}</b></div><svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg></div></button>` : '';
    $('#gsSub').hidden = !ot; $('#gsSub').classList.toggle('open', gsOpen); $('#gsFrzBtn').classList.toggle('open', gsOpen); $('#gsFrzBtn').setAttribute('aria-expanded', gsOpen);
  }
  $('#walTomanBtn').addEventListener('click', () => { gsAsset = 'toman'; renderGoldSheet(); openModal($('#goldModal')); });
  $('#goldModal [data-act="deposit"]').addEventListener('click', e => { if (gsAsset !== 'toman') return; e.stopPropagation(); closeModal($('#goldModal')); setTimeout(openTopup, 200); }, true);
  $('#walGold').addEventListener('click', () => { gsAsset = 'gold'; renderGoldSheet(); openModal($('#goldModal')); });
  $('#walSilver').addEventListener('click', () => { gsAsset = 'silver'; renderGoldSheet(); openModal($('#goldModal')); });
  // toman sheet: «انتقال» becomes «خرید» (→ buy gold)
  var TR_HTML = null;
  const BUY_ACT = '<span class="p"><svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 8.5h13.6l-1.1 10.6a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8L5.2 8.5Z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/></svg></span><span class="l">خرید</span>';
  function setTransfer(buy){
    const b = $('#goldModal [data-act="transfer"]'); if (TR_HTML == null) TR_HTML = b.innerHTML;
    b.innerHTML = buy ? BUY_ACT : TR_HTML; b.classList.toggle('soon', !buy); b.dataset.buy = buy ? '1' : '';
  }
  $('#goldModal [data-act="transfer"]').addEventListener('click', e => {
    if (!e.currentTarget.dataset.buy) return; e.stopPropagation(); closeModal($('#goldModal'));
    setTimeout(() => { stStack = []; setAsset('gold'); setSide('buy'); switchTab('trade'); }, 200);
  }, true);
  $('#gsFrzBtn').addEventListener('click', () => { gsOpen = !gsOpen; renderGoldSheet(); });
  $('#gsSub').addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return; closeModal($('#goldModal'));
    if (b.dataset.go === 'stake') setTimeout(openStake, 200);
    else if (b.dataset.go === 'loan') setTimeout(openLoan, 200);                    // the deposit itself
    else setTimeout(() => { HF.tab = 'trade'; HF.openOnly = true; renderHistory(); stGo('history'); }, 200);   // open orders
  });
  $('#walHist').addEventListener('click', () => { renderHistory(); stGo('history'); });
  $('#trHist').addEventListener('click', () => { if (!state.loggedIn) return openLogin(); HF.tab = 'trade'; renderHistory(); stGo('history'); });
  $('#hsBack').addEventListener('click', () => { stBack(); markTabs(); });

  // ---------- history ----------
  const HF = { tab:'trade', openOnly:false, from:null, to:null, status:'all', asset:'all' };
  function histItems(){
    let list = HIST.concat(stakeEvents(), dlvEvents()).filter(h => h.tab === HF.tab);
    if (HF.tab === 'trade' && HF.openOnly) list = list.filter(h => h.status === 'open');
    if (HF.from) list = list.filter(h => jIdx(h.date) >= jIdx(HF.from));
    if (HF.to) list = list.filter(h => jIdx(h.date) <= jIdx(HF.to));
    if (HF.status !== 'all') list = list.filter(h => HF.status === 'cancelled' ? h.status.startsWith('cancelled') : HF.status === 'open' ? ['open', 'held', 'd_prep', 'd_ready'].includes(h.status) : HF.status === 'done' ? ['done', 'd_done'].includes(h.status) : h.status === HF.status);
    if (HF.asset !== 'all') list = list.filter(h => h.asset === HF.asset);
    return list.sort((a, b) => tKey(b) - tKey(a));
  }
  const tri = up => `<i class="hs-tri ${up ? 'up' : 'down'}"></i>`;
  function histCard(h){
    const [st, sc] = HSTATUS[h.status];
    if (h.tab === 'trade'){
      const val = h.grams * h.price, buy = h.side === 'buy';
      return `<article class="hs-card tap" data-od="${h.id}"><div class="hs-cols"><div class="hs-r">
          <div class="hs-title">${buy ? 'خرید' : 'فروش'} ${h.asset === 'gold' ? 'طلا' : 'نقره'} ${tri(buy)}${h.limit ? '<em class="hs-tag">قیمت مشخص</em>' : ''}</div>
          <div class="hs-st ${sc}">${st}</div><div class="hs-m">${hDate(h)}</div><div class="hs-m">شماره پیگیری: <bdi>${h.code}</bdi></div></div>
        <div class="hs-l"><b>${g3(h.grams)}</b><div class="hs-m">قیمت هر گرم: ${T_(h.price)}</div><div class="hs-m">ارزش ${aw(h.asset)}: ${T_(val)}</div><div class="hs-m">کارمزد: ${T_(val * h.fee)}</div></div></div>
        <button type="button" class="hs-more" data-od="${h.id}">جزئیات</button></article>`;
    }
    if (h.tab === 'delivery'){              // one log per bar
      return `<article class="hs-card tap" data-dlv="${h.dlv}"><div class="hs-cols"><div class="hs-r">
          <div class="hs-title">تحویل ${h.title} ${tri(false)}</div><div class="hs-st ${sc}">${st}</div><div class="hs-m">${hDate(h)}</div><div class="hs-m">کد پیگیری: <bdi>${h.code}</bdi></div></div>
        <div class="hs-l"><b>${g3(h.v)}</b><div class="hs-m">کارمزد ضرب: ${sout(h.feeG)}</div><div class="hs-m">${h.branch}</div></div></div>
        <button type="button" class="hs-more" data-dlv="${h.dlv}">پیگیری وضعیت ${'<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg>'}</button></article>`;
    }
    const dep = h.dep ? ` data-dep="${h.dep}"` : ` data-tx="${h.id}"`;
    if (isWd(h)) return `<article class="hs-card"><div class="hs-cols"><div class="hs-r">
        <div class="hs-title">${hTitle(h)} ${tri(false)}</div><div class="hs-st ${sc}">${st}</div><div class="hs-m">${hDate(h)}</div></div>
      <div class="hs-l"><b>${amt(h)}</b><div class="hs-m">${hDesc(h)}</div><div class="hs-m">شماره پیگیری: <bdi>${h.code}</bdi></div></div></div>
      ${h.status === 'queued' ? '<p class="hs-rnote">هر وقت رسید بانکی صادر شد، از همین‌جا می‌توانید آن را ببینید.</p>'
        : `<button type="button" class="hs-more" data-rcpt="${h.id}"${wdRcptOk(h) ? '' : ' disabled'}>مشاهده رسید بانکی ${WD_CHEV}</button>`}</article>`;
    return `<article class="hs-card flat tap"${dep}><div class="hs-cols"><div class="hs-r">
        <div class="hs-title">${hTitle(h)} ${tri(h.tab === 'deposit')}</div><div class="hs-st ${sc}">${st}</div><div class="hs-m">${hDate(h)}</div></div>
      <div class="hs-l"><b>${amt(h)}</b><div class="hs-m">${hDesc(h)}</div><div class="hs-m">شماره پیگیری: <bdi>${h.code}</bdi></div></div></div></article>`;
  }
  function renderHistory(){
    $$('#hsTabs button').forEach(b => { const on = b.dataset.t === HF.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('#hsOpen').hidden = HF.tab !== 'trade'; $('#hsOpen').classList.toggle('on', HF.openOnly);
    $$('.hs-date').forEach(b => { const v = HF[b.dataset.d]; b.querySelector('b').textContent = v ? jFmt(v) : '-'; b.classList.toggle('set', !!v); });
    const act = HF.status !== 'all' || HF.asset !== 'all' || !!HF.from || !!HF.to || HF.openOnly;
    $('#hsFilterBtn').classList.toggle('on', act); $('#hfReset').hidden = !act;
    hfPick('hfStatus', HF.status); hfPick('hfAsset', HF.asset);
    const list = histItems();
    $('#hsList').innerHTML = list.length ? list.map(histCard).join('') : `<div class="hs-empty"><b>موردی برای نمایش وجود ندارد</b><p>${({ trade:'سفارش‌های خرید و فروش طلا و نقره شما اینجا نمایش داده می‌شود.', deposit:'واریزهای تومانی شما به کیف پول اینجا نمایش داده می‌شود.', withdraw:'برداشت‌ها و انتقال‌های شما اینجا نمایش داده می‌شود.', delivery:'سفارش‌های تحویل فیزیکی شمش و سکه اینجا نمایش داده می‌شود.' })[HF.tab] || ''}</p></div>`;
  }
  $('#hsTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; HF.tab = b.dataset.t; HF.openOnly = false; renderHistory(); $('#hsList').scrollTop = 0; });
  $('#hsOpen').addEventListener('click', () => { HF.openOnly = !HF.openOnly; renderHistory(); });
  // date range: the existing Jalali wheel sheet
  $$('.hs-date').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.d, cur0 = HF[k] || J_TODAY;
    pickDate(k === 'from' ? 'از تاریخ' : 'تا تاریخ', cur0, v => { HF[k] = v; if (HF.from && HF.to && jIdx(HF.from) > jIdx(HF.to)) HF[k === 'from' ? 'to' : 'from'] = v; renderHistory(); });
  }));
  // filters: the button opens / closes the panel under the tabs (animated); chips apply at once
  const hfPick = (box, v) => $$('#' + box + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  function setFilters(open){ HF.panel = open; const w = $('#hsFwrap'); w.classList.toggle('open', open); w.inert = !open; $('#hsFilterBtn').setAttribute('aria-expanded', open); $('#hsFilterBtn').classList.toggle('open', open); }
  $('#hsFilterBtn').addEventListener('click', () => setFilters(!HF.panel));
  $('#hfStatus').addEventListener('click', e => { const b = e.target.closest('button'); if (b){ HF.status = b.dataset.v; renderHistory(); } });
  $('#hfAsset').addEventListener('click', e => { const b = e.target.closest('button'); if (b){ HF.asset = b.dataset.v; renderHistory(); } });
  $('#hfReset').addEventListener('click', () => { HF.status = 'all'; HF.asset = 'all'; HF.from = HF.to = null; HF.openOnly = false; renderHistory(); });
  // details sheet
  let odCur = null;
  const odRow = (k, v, cls = '') => `<div class="od-row ${cls}"><span>${k}</span><b>${v}</b></div>`;
  function openOrder(h){
    odCur = h; const [st, sc] = HSTATUS[h.status];
    let rows = odRow('وضعیت', `<em class="od-badge ${sc}">${st}</em>`);
    if (h.tab === 'trade'){
      const buy = h.side === 'buy', val = h.grams * h.price, fee = val * h.fee;
      $('#odTitle').textContent = `جزئیات سفارش ${buy ? 'خرید' : 'فروش'} ${h.asset === 'gold' ? 'طلا' : 'نقره'}`;
      rows += odRow('نوع سفارش', h.limit ? 'قیمت مشخص' : 'قیمت بازار') + odRow('مقدار ' + aw(h.asset), g3(h.grams)) + odRow('قیمت هر گرم', T_(h.price)) + odRow('ارزش ' + aw(h.asset), T_(val)) + '<hr>';
      rows += odRow(h.status === 'open' && !buy ? 'کارمزد (هنگام اجرا کسر می‌شود)' : 'کارمزد', T_(fee));
      rows += h.status === 'open' ? (buy ? odRow('مبلغ مسدودشده', T_(val + fee), 'strong') : odRow(asOf(h.asset).of + ' مسدودشده', g3(h.grams), 'strong'))
            : h.status === 'done' ? odRow(buy ? 'مبلغ پرداختی' : 'مبلغ دریافتی', T_(buy ? val + fee : val - fee), 'strong')
            : odRow(buy ? 'مبلغ بازگشتی به کیف پول' : 'طلای آزادشده', buy ? T_(val + fee) : g3(h.grams), 'strong');
      if (h.reason) rows += `<p class="st-note od-reason">دلیل رد: ${h.reason}</p>`;
    } else {
      $('#odTitle').textContent = 'جزئیات درخواست تحویل فیزیکی';
      rows += odRow('مقدار طلا', g3(h.v)) + odRow('کارمزد', g3(h.feeG)) + odRow('روش ارسال', h.ship) + '<hr>' + `<div class="od-row addr"><span>نشانی</span><b>${h.addr}</b></div>`;
    }
    $('#odDate').textContent = hDate(h);
    $('#odBody').innerHTML = rows;
    $('#odCode').innerHTML = `شماره پیگیری <bdi>${h.code}</bdi>`;
    $('#odCancel').hidden = h.status !== 'open';
    $('#odInvoice').hidden = !(h.tab === 'trade' && h.status === 'done');
    $('#odBody').scrollTop = 0; stGo('order');
  }
  $('#hsList').addEventListener('click', e => {
    const r = e.target.closest('[data-rcpt]'); if (r){ if (!r.disabled) openJibit(HIST.find(h => h.id === r.dataset.rcpt), r); return; }
    const v = e.target.closest('[data-dlv]'); if (v) return openTrack(v.dataset.dlv);
    const d = e.target.closest('[data-dep]'); if (d) return openDep(STK.deposits.find(x => x.id === d.dataset.dep));
    const t = e.target.closest('[data-tx]'); if (t) return openTx(HIST.find(h => h.id === t.dataset.tx));
    const b = e.target.closest('[data-od]'); if (b) openOrder(HIST.find(h => h.id === b.dataset.od));
  });
  $('#odCancel').addEventListener('click', () => {
    $('#ocText').textContent = odCur.side === 'buy' ? 'مبلغ مسدودشده به موجودی کیف پول شما بازمی‌گردد.' : 'طلای مسدودشده به موجودی شما بازمی‌گردد.';
    openModal($('#ocModal'));
  });
  $('#ocGo').addEventListener('click', () => {
    const h = odCur; h.status = 'cancelled_user';
    if (h.side === 'buy') STK.toman += Math.round(h.grams * h.price * (1 + h.fee));
    closeModal($('#ocModal')); renderHistory(); renderWallet(); renderTotals(); renderTrade(); if (state.screen === 'order') openOrder(h);
    showToast(OK_ICON + '<span>سفارش لغو شد</span>');
  });
  WAL_READY = true;
  // deposits & withdrawals: same details sheet as orders
  const TX = {
    'واریز تومان':                    ['روش واریز', s => s],
    'واریز داخلی (زرپین به زرپین)':   ['فرستنده', s => s.replace(/^از /, '')],
    'جایزه دعوت دوست':              ['دوست دعوت‌شده', s => s.replace(/^دعوت از /, '')],
    'برداشت تومان':                   ['حساب مقصد', s => s.replace(/^به حساب /, '')],
    'انتقال داخلی (زرپین به زرپین)':  ['گیرنده', s => s.replace(/^به /, '')],
  };
  const TX_NOTE = { rejected:'پرداخت ناموفق بود. اگر مبلغی از حساب شما کسر شده، حداکثر تا ۷۲ ساعت به حساب شما برمی‌گردد.', cancelled_user:'این درخواست را لغو کرده‌اید و مبلغ آن به کیف پول شما برگشت.' };
  function openTx(h){
    odCur = h; const [st, sc] = HSTATUS[h.status], [lbl, fx] = TX[h.title] || ['جزئیات', s => s];
    $('#odTitle').textContent = 'جزئیات ' + h.title;
    $('#odDate').textContent = hDate(h);
    let rows = odRow('وضعیت', `<em class="od-badge ${sc}">${st}</em>`);
    rows += odRow(h.asset === 'toman' ? 'مبلغ' : 'مقدار طلا', amt(h), 'strong');
    if (h.asset === 'gold' || h.asset === 'silver') rows += odRow('ارزش تقریبی امروز', T_(h.v * MARKET[h.asset].v));
    rows += odRow(lbl, fx(h.src));
    if (TX_NOTE[h.status]) rows += `<p class="st-note od-reason">${TX_NOTE[h.status]}</p>`;
    $('#odBody').innerHTML = rows;
    $('#odCode').innerHTML = `شماره پیگیری <bdi>${h.code}</bdi>`;
    $('#odCancel').hidden = true; $('#odInvoice').hidden = h.status !== 'done';
    $('#odBody').scrollTop = 0; stGo('order');
  }
  function resetWallet(){
    HIST = test.balance === '1' ? MOCK_HIST().map(wdLive) : [];
    Object.assign(HF, { tab:'trade', openOnly:false, from:null, to:null, status:'all', asset:'all' }); gsOpen = true;
    if (typeof resetDlv === 'function') resetDlv();
    renderWallet(); renderHistory();
  }

  /* =====================================================================
     10) تحویل فیزیکی — PHYSICAL DELIVERY (designs: Section 1–5)
     choose bars → delivery branch → pre-invoice (buy the shortfall through the one purchase flow) → tracking
     Every bar is its own log in the wallet history («تحویل فیزیکی» tab), with its own tracking code.
     ===================================================================== */
  Object.assign(screens, { addrMap:$('#screenAddrMap'), dlRcp:$('#screenDlRcp'), dlvAddr:$('#screenDlvAddr'), addrForm:$('#screenAddrForm'), addrs:$('#screenAddrs'), dlv:$('#screenDlv'), dlvLoc:$('#screenDlvLoc'), dlvInv:$('#screenDlvInv'), dlvTrack:$('#screenDlvTrack'), dlvCancel:$('#screenDlvCancel') });
  const BARS = [                                              // weight & minting fee in grams (۱ سوت = ۰٫۰۰۱ گرم)
    { id:'b05', w:0.5, fee:0.065, name:'شمش ۵۰۰ سوتی', img:'assets/b05-6bf9f7.png' },
    { id:'b1',  w:1,   fee:0.075, name:'شمش ۱ گرمی',   img:'assets/b1-577927.png' },
    { id:'b25', w:2.5, fee:0.125, name:'شمش ۲٫۵ گرمی', img:'assets/b25-a40ac2.png' },
    { id:'b5',  w:5,   fee:0.2,   name:'شمش ۵ گرمی',   img:'assets/b5-651f40.png' },
    { id:'b10', w:10,  fee:0.28,  name:'شمش ۱۰ گرمی',  img:'assets/b10-da6c0f.png' },
    { id:'b20', w:20,  fee:0.45,  name:'شمش ۲۰ گرمی',  img:'assets/b20-9954dd.png' },
  ];
  const DL_STACK = 'assets/dl-stack-5a514f.png', DL_BOX = 'assets/dlg-ill-59587d.png', DL_DRONE = 'assets/dl-drone-c9b69c.png';
  const barOf = id => BARS.find(b => b.id === id);
  const sout = g => toFa(Math.round(g * 1000)) + ' سوت';
  const DL_CITIES = [['tehran','تهران',2], ['yazd','یزد',7], ['mashhad','مشهد',5], ['shiraz','شیراز',6], ['gorgan','گرگان',7], ['rasht','رشت',6]];   // Tehran first
  const BRANCHES = [
    { id:'z1', city:'tehran', name:'گالری زرپین', code:'۱۰۰۱', addr:'تهران، سعادت‌آباد، مجتمع بوستان، واحد ۶۱۲', own:true },   // Zarpin's own branch: always first, gold
    { id:'t2', city:'tehran', name:'سکه پرواز', code:'۱۰۰۴', addr:'تهران، پونک، مجتمع بوستان، واحد ۶۱۲' },
    { id:'t3', city:'tehran', name:'امان شمش زرین', code:'۱۰۰۷', addr:'تهران، میدان هروی، خیابان موسوی، بعد از تقاطع مکران، مجتمع تجاری مایسا، طبقه اول، انتهای رمپ دوم، ورودی پلاک ۵۰' },
    { id:'t4', city:'tehran', name:'گالری در', code:'۱۰۱۲', addr:'تهران، تهرانپارس (۲۰۲ شرقی)، پلاک ۳۸۳، مجتمع نارسیس، طبقه ۲، واحد ۲۰۳' },
    { id:'y1', city:'yazd', name:'گالری راضی‌زاده', code:'۲۰۰۳', addr:'یزد، بلوار جمهوری، مجتمع تجاری ستاره، واحد ۱۴' },
    { id:'y2', city:'yazd', name:'سکه پرواز', code:'۲۰۰۸', addr:'یزد، خیابان کاشانی، پلاک ۲۱' },
    { id:'m1', city:'mashhad', name:'طلای رضوی', code:'۳۰۰۲', addr:'مشهد، بلوار سجاد، مجتمع الماس، طبقه همکف، واحد ۸' },
    { id:'s1', city:'shiraz', name:'گالری پارس', code:'۴۰۰۵', addr:'شیراز، بلوار زند، پلاک ۴' },
    { id:'g1', city:'gorgan', name:'زرگری مهر', code:'۵۰۰۱', addr:'گرگان، خیابان ولیعصر، عدالت ۳۲' },
    { id:'r1', city:'rasht', name:'گالری سبز', code:'۶۰۰۴', addr:'رشت، خیابان معلم، مجتمع گلسار، واحد ۵' },
  ];
  const branchOf = id => BRANCHES.find(b => b.id === id), cityOf = c => DL_CITIES.find(x => x[0] === c);
  const jAddDays = ([y, m, d], n) => { d += n; while (d > daysIn(y, m)){ d -= daysIn(y, m); if (++m > 12){ m = 1; y++; } } while (d < 1){ if (--m < 1){ m = 12; y--; } d += daysIn(y, m); } return [y, m, d]; };
  const readyBy = city => jAddDays(J_TODAY, cityOf(city)[2]);
  var DL = { method:'branch', addr:null, qty:{}, branch:null, useWallet:true, cities:new Set(), q:'', orders:[], seenIntro:false, cur:null, from:'home', open:false, reason:null, note:'' };
  const DSTAT = { hold:['در انتظار تأیید','gold','d_prep'], prep:['در حال آماده‌سازی','blue','d_prep'], delay:['در حال آماده‌سازی','blue','d_prep'], ready:['آماده تحویل','blue','d_ready'], done:['تحویل شده','green','d_done'],
                  cx_user:['لغو شده','grey','cancelled_user'], cx_branch:['لغو شده','grey','cancelled_branch'],
                  courier:['در حال ارسال','blue','d_ready'], onway:['در حال ارسال','blue','d_ready'], fail:['تحویل ناموفق','grey','cancelled_branch'] };
  const isOpenOrder = o => ['hold','prep','delay','ready','courier','onway'].includes(o.status);

  // ---------- D1 choose bars ----------
  function dlTotals(){
    let g = 0, n = 0; BARS.forEach(b => { const q = DL.qty[b.id] || 0; g += (b.w + b.fee) * q; n += q; });
    return { g, n, toman: g * MARKET.gold.v };
  }
  function renderDlv(){
    $('#dlBars').innerHTML = BARS.map(b => { const n = DL.qty[b.id] || 0;
      return `<div class="dl-bar" data-b="${b.id}"><img src="${b.img}" alt="" width="29" height="49"><div class="dl-bt"><b>${b.name} <small>(کارمزد ضرب ${sout(b.fee)})</small></b><div class="dl-r2"><span><bdi>${fmtNum(Math.round((b.w + b.fee) * MARKET.gold.v))}</bdi> تومان</span>
        <div class="dl-step"><button type="button" class="dl-pm" data-d="1" aria-label="افزودن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M11.25 18V6C11.25 5.58579 11.5858 5.25 12 5.25C12.4142 5.25 12.75 5.58579 12.75 6V18C12.75 18.4142 12.4142 18.75 12 18.75C11.5858 18.75 11.25 18.4142 11.25 18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button><b>${toFa(n)}</b><button type="button" class="dl-pm" data-d="-1"${n ? '' : ' disabled'} aria-label="کم کردن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button></div></div></div></div>`; }).join('');
    const t = dlTotals();
    $('#dlFree').textContent = g3(freeGold()); $('#dlTotal').textContent = T_(t.toman);
    $('#dlGo').disabled = !t.n;
    // an order on its way → status card on top
    const o = DL.orders.find(isOpenOrder), st = $('#dlStatus');
    st.hidden = !o;
    if (o && o.method === 'ship'){ st.dataset.id = o.id; st.innerHTML = shipStatusCard(o); return; }
    if (o){
      const b = branchOf(o.branch), d = o.status === 'delay' ? o.newDate : o.ready;
      st.dataset.id = o.id;
      st.innerHTML = `<img src="${DL_BOX}" alt="" width="52" height="50"><span><b>${o.status === 'hold' ? 'سفارش در انتظار تأیید' : o.status === 'delay' ? 'تأخیر در آماده‌سازی سفارش' : o.status === 'ready' ? 'سفارش شما آماده تحویل است' : 'سفارش در حال آماده‌سازی'}</b>
        <small>${o.status === 'hold' ? 'طلای سفارش در کیف پول شما مسدود شد و سفارش در حال بررسی است.' : o.status === 'delay' ? `بابت تأخیر پیش‌آمده متأسفیم. سفارش شما همچنان در حال آماده‌سازی توسط فروشگاه است و تا ${jFmt(d, false)} آماده تحویل خواهد بود.`
              : o.status === 'ready' ? `می‌توانید سفارش را با کارت ملی از ${b.name} تحویل بگیرید.`
              : `سفارش شما در حال آماده‌سازی توسط فروشگاه است و تا ${jFmt(d, false)} آماده تحویل خواهد بود.`}</small>
        ${o.status === 'delay' ? '<em class="dl-pill soon">تماس با پشتیبانی</em>' : ''}</span>`;
    }
  }
  $('#dlBars').addEventListener('click', e => {
    const pm = e.target.closest('.dl-pm'); if (!pm || pm.disabled) return;
    const id = pm.closest('.dl-bar').dataset.b; DL.qty[id] = Math.max(0, Math.min(20, (DL.qty[id] || 0) + +pm.dataset.d)); renderDlv();
  });
  $('#dlStatus').addEventListener('click', e => { if (e.target.closest('.dl-pill')) return; openTrack($('#dlStatus').dataset.id); });
  function openDlv(){
    if (gate()) return;
    if ($('#goldModal').classList.contains('open')) closeModal($('#goldModal'));
    DL.from = ['history', 'dlv', 'dlvLoc', 'dlvInv', 'dlvTrack', 'dlvCancel', 'dlvAddr', 'addrForm', 'addrMap', 'dlRcp'].includes(state.screen) ? 'home' : state.screen;
    renderDlv(); $('#screenDlv .dl-scroll').scrollTop = 0; stGo('dlv');
  }
  Object.assign(screens, { dlOrders:$('#screenDlOrders') });
  const DO_BADGE = { hold:'wait', courier:'wait', onway:'wait', fail:'can', prep:'wait', delay:'wait', ready:'wait', done:'act', cx_user:'can', cx_branch:'can' };
  function renderDlOrders(){
    const empty = !DL.orders.length;
    $('#doList').hidden = empty; $('#doEmpty').hidden = !empty; $('#doFoot').hidden = empty; $('#doWrap').classList.toggle('is-empty', empty);
    const card = o => `<button type="button" class="dp-card" data-o="${o.id}"><div class="dp-top"><b>${toFa(o.units.length)} شمش · ${g3(o.grams)}</b><span class="dp-badge ${DO_BADGE[o.status]}">${DSTAT[o.status][0]}</span></div>
      <div class="dp-meta"><span>${dlWhere(o)}</span><span>${jFmt(o.date, false)}</span></div></button>`;
    const open = DL.orders.filter(isOpenOrder), past = DL.orders.filter(o => !isOpenOrder(o));
    $('#doList').innerHTML = (open.length ? `<p class="do-h">سفارش‌های جاری</p><div class="dp-list">${open.map(card).join('')}</div>` : '')
      + (past.length ? `<p class="do-h">سفارش‌های قبلی</p><div class="dp-list">${past.map(card).join('')}</div>` : '');
  }
  function openDlOrders(){
    if (gate()) return;
    if ($('#goldModal').classList.contains('open')) closeModal($('#goldModal'));
    renderDlOrders(); $('#doWrap').scrollTop = 0; stGo('dlOrders');
  }
  $('#doList').addEventListener('click', e => { const c = e.target.closest('[data-o]'); if (c) openTrack(c.dataset.o); });
  $('#doNew').addEventListener('click', openDlv); $('#doEmptyNew').addEventListener('click', openDlv);
  FEATURE_INTROS.delivery.img = DL_DRONE; renderIntro($('#doIntro'), 'delivery');
  $$('[data-dlv]').forEach(b => b.addEventListener('click', openDlOrders));
  $('#dlGo').addEventListener('click', () => openModal($('#dlMethodModal')));
  function openLocs(){ DL.method = 'branch'; DL.q = ''; dlSet(''); renderLocs(); $('#dlLocs').scrollTop = 0; stGo('dlvLoc'); }
  $$('.dl-back').forEach(b => b.addEventListener('click', stBack));
  $$('.dl-faq').forEach(b => b.addEventListener('click', () => openFaq('delivery')));
  $$('.dl-hist').forEach(b => b.addEventListener('click', () => { HF.tab = 'delivery'; HF.openOnly = false; renderHistory(); stGo('history'); }));

  // ---------- D2 delivery branch ----------
  const dlSinput = $('#dlSinput');
  function dlSet(v){ DL.q = v; $('#dlSval').textContent = v; if (dlSinput.value !== v) dlSinput.value = v; $('#dlSearch').classList.toggle('has', !!v); renderLocs(); }
  registerInput(dlSinput, 'alpha', k => { if (k === 'done') return closeKb(); dlSet(k === 'del' ? DL.q.slice(0, -1) : DL.q + (k === ' ' ? ' ' : k)); });
  inputs.get(dlSinput).lang = 'fa';
  dlSinput.addEventListener('input', () => dlSet(dlSinput.value));
  dlSinput.addEventListener('focus', () => $('#dlSearch').classList.add('focused'));
  dlSinput.addEventListener('blur', () => $('#dlSearch').classList.remove('focused'));
  $('#dlSearch').addEventListener('click', () => { dlSinput.focus({ preventScroll:true }); openKb(dlSinput); });
  function renderLocs(){
    const q = DL.q.trim(), filtered = DL.cities.size > 0;           // no province picked = every province
    $('#dlFilterBtn').classList.toggle('on', filtered);
    const list = BRANCHES.filter(b => (!filtered || DL.cities.has(b.city)) && (!q || (b.name + ' ' + b.addr + ' ' + cityOf(b.city)[1]).includes(q)));
    if (!list.length && filtered){                                   // step 1: the filter may be the reason → offer to clear it
      $('#dlLocs').innerHTML = `<div class="dl-empty"><img src="${DL_DRONE}" alt="" width="96" height="95"><b>${q ? 'با این فیلتر و جستجو' : 'با این فیلتر'} چیزی پیدا نشد</b>
        <p>استان‌های دیگری انتخاب کنید یا فیلترها را حذف کنید.</p><button type="button" class="btn dl-clear" id="dlClear"><span class="label">حذف فیلترها</span></button></div>`;
      return;
    }
    if (!list.length){                                               // step 2: nothing even without a filter → home delivery
      $('#dlLocs').innerHTML = `<div class="dl-empty"><img src="${DL_DRONE}" alt="" width="96" height="95"><b>متأسفانه هنوز ${q ? 'در «' + q + '» ' : 'در این استان‌ها '}شعبه‌ای نداریم</b>
        <p>می‌توانید شمش را با ارسال پستی سفارش دهید تا به نشانی شما ارسال شود.</p><button type="button" class="btn dl-home" data-ship><span class="label">ارسال شمش به آدرس من</span></button></div>`;
      return;
    }
    $('#dlLocs').innerHTML = DL_CITIES.filter(c => list.some(b => b.city === c[0])).map(([c, name]) =>
      `<div class="dl-city"><span>${name}</span><small>تحویل تا ${jFmt(readyBy(c), false)}</small></div>` +
      list.filter(b => b.city === c).map(b => `<button type="button" class="dl-loc${b.own ? ' own' : ''}" data-id="${b.id}"><span class="l1"><b>${b.name}</b>${b.own ? '<em class="dl-own">شعبه زرپین</em>' : ''}<small>کد شعبه ${b.code}</small></span><p>${b.addr}</p></button>`).join('')).join('')
      + `<button type="button" class="dl-nocity" data-ship>${DL_TRUCK}<span><b>شهرتان را پیدا نکردید؟</b><small>شمش را به هر نقطه از ایران برایتان ارسال می‌کنیم.</small></span>${WD_CHEV}</button>`;
  }
  $('#dlLocs').addEventListener('click', e => { if (e.target.closest('#dlClear')){ DL.cities = new Set(); return renderLocs(); }
    if (e.target.closest('[data-ship]')){ closeKb(); return goShip(); }
    const b = e.target.closest('.dl-loc'); if (!b) return; closeKb(); DL.branch = b.dataset.id; DL.open = false; renderInv(); $('#dlInv').scrollTop = 0; stGo('dlvInv'); });
  // city filter
  let dlPick = new Set();
  function renderCities(){ $('#dlCities').innerHTML = DL_CITIES.map(([c, n]) => `<button type="button" class="dl-ck${dlPick.has(c) ? ' on' : ''}" data-c="${c}"><span class="box"><svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.82998 18.5691C8.63998 18.5691 8.44998 18.4991 8.29998 18.3491L3.00998 13.0591C2.71998 12.7691 2.71998 12.2891 3.00998 11.9991C3.29998 11.7091 3.77998 11.7091 4.06998 11.9991L8.82998 16.7591L19.94 5.64914C20.23 5.35914 20.71 5.35914 21 5.64914C21.29 5.93914 21.29 6.41914 21 6.70914L9.35998 18.3491C9.20998 18.4991 9.01998 18.5691 8.82998 18.5691Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></span>${n}</button>`).join(''); }
  $('#dlFilterBtn').addEventListener('click', () => { closeKb(); dlPick = new Set(DL.cities); renderCities(); openModal($('#dlFilterModal')); });
  $('#dlCities').addEventListener('click', e => { const b = e.target.closest('.dl-ck'); if (!b) return; const c = b.dataset.c; dlPick.has(c) ? dlPick.delete(c) : dlPick.add(c); renderCities(); });
  $('#dlCityApply').addEventListener('click', () => { DL.cities = new Set(dlPick); closeModal($('#dlFilterModal')); renderLocs(); });

  // ---------- D3 pre-invoice ----------
  function dlCalc(){
    const items = BARS.filter(b => DL.qty[b.id]).map(b => ({ b, n:DL.qty[b.id] }));
    const gW = items.reduce((a, x) => a + x.b.w * x.n, 0), gF = items.reduce((a, x) => a + x.b.fee * x.n, 0), gT = f3(gW + gF), free = freeGold();
    const short = gT > free + 1e-9 ? Math.ceil((gT - free) * 1000 - 1e-6) / 1000 : 0;
    const p = MARKET.gold.v, f = fee(), buyT = short * p * (1 + f), isShip = DL.method === 'ship' && !!adOf(DL.addr), shipBase = isShip ? SHIP_BASE : 0, ins = isShip ? insOf(gT * p) : 0, ship = shipBase + ins, need = buyT + ship, walletUse = DL.useWallet ? Math.min(STK.toman, need) : 0;
    return { items, gW, gF, gT, free, short, p, f, buyT, shipBase, ins, ship, need, walletUse, pay:Math.max(0, Math.round(need - walletUse)) };
  }
  const irow = (k, v, cls = '') => `<div class="dl-row ${cls}"><span>${k}</span><b>${v}</b></div>`;
  function branchBlock(b, city, dateLbl){
    return `<div class="dl-br"><div class="l1"><b>${b.name}</b><small>کد شعبه ${b.code}</small></div><p>${b.addr}</p>
      ${dateLbl ? `<div class="dl-when"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.2503 12V2.75H6.00026C4.78298 2.75 3.71817 3.42324 3.1653 4.41504C2.96364 4.77685 2.5066 4.90674 2.14479 4.70508C1.78305 4.50339 1.65311 4.04635 1.85475 3.68457C2.66193 2.23652 4.21766 1.25 6.00026 1.25H15.0003C15.4144 1.25013 15.7503 1.58587 15.7503 2V12C15.7503 13.5141 14.5144 14.7499 13.0003 14.75H12.0003C11.586 14.75 11.2503 14.4142 11.2503 14C11.2503 13.5858 11.586 13.25 12.0003 13.25H13.0003C13.6859 13.2499 14.2503 12.6857 14.2503 12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M1.25 17C1.25 16.5858 1.58579 16.25 2 16.25C2.41421 16.25 2.75 16.5858 2.75 17C2.75 18.2458 3.75421 19.25 5 19.25H5.35645C5.68459 18.0984 6.7458 17.25 8 17.25C9.2542 17.25 10.3154 18.0984 10.6436 19.25H13.3564C13.6846 18.0984 14.7458 17.25 16 17.25C17.2542 17.25 18.3154 18.0984 18.6436 19.25H19C20.2458 19.25 21.25 18.2458 21.25 17V14.75H19C18.0358 14.75 17.25 13.9642 17.25 13V10C17.25 9.03709 18.0337 8.25212 18.9961 8.25L17.9287 6.38281C17.699 5.99103 17.2842 5.75 16.8398 5.75H15.75L15.7503 12C15.7503 13.5141 14.5144 14.7499 13.0003 14.75H12.0003C11.586 14.75 11.2503 14.4142 11.2503 14C11.2503 13.5858 11.586 13.25 12.0003 13.25H13.0003C13.6859 13.2499 14.2503 12.6857 14.2503 12L14.25 5C14.25 4.58579 14.5858 4.25 15 4.25H16.8398C17.7716 4.25 18.6244 4.72282 19.1318 5.47852L19.2285 5.63379L19.2314 5.6377L20.9414 8.62793C21.0739 8.85993 21.0725 9.14482 20.9385 9.37598C20.8043 9.60726 20.5574 9.74998 20.29 9.75H19C18.8642 9.75 18.75 9.86421 18.75 10V13C18.75 13.1358 18.8642 13.25 19 13.25H22C22.4142 13.25 22.75 13.5858 22.75 14V17C22.75 19.0742 21.0742 20.75 19 20.75H18C17.5858 20.75 17.25 20.4142 17.25 20C17.25 19.3142 16.6858 18.75 16 18.75C15.3142 18.75 14.75 19.3142 14.75 20C14.75 20.4142 14.4142 20.75 14 20.75H10C9.58579 20.75 9.25 20.4142 9.25 20C9.25 19.3142 8.68579 18.75 8 18.75C7.31421 18.75 6.75 19.3142 6.75 20C6.75 20.4142 6.41421 20.75 6 20.75H5C2.92579 20.75 1.25 19.0742 1.25 17Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M9.25 20C9.25 19.3096 8.69036 18.75 8 18.75C7.30964 18.75 6.75 19.3096 6.75 20C6.75 20.6904 7.30964 21.25 8 21.25C8.69036 21.25 9.25 20.6904 9.25 20ZM10.75 20C10.75 21.5188 9.51878 22.75 8 22.75C6.48122 22.75 5.25 21.5188 5.25 20C5.25 18.4812 6.48122 17.25 8 17.25C9.51878 17.25 10.75 18.4812 10.75 20Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M17.25 20C17.25 19.3096 16.6904 18.75 16 18.75C15.3096 18.75 14.75 19.3096 14.75 20C14.75 20.6904 15.3096 21.25 16 21.25C16.6904 21.25 17.25 20.6904 17.25 20ZM18.75 20C18.75 21.5188 17.5188 22.75 16 22.75C14.4812 22.75 13.25 21.5188 13.25 20C13.25 18.4812 14.4812 17.25 16 17.25C17.5188 17.25 18.75 18.4812 18.75 20Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M20.29 8.25L20.3896 8.25684C20.6197 8.28765 20.8246 8.42306 20.9414 8.62793L22.6514 11.6289C22.7158 11.742 22.75 11.8698 22.75 12V14C22.75 14.4142 22.4142 14.75 22 14.75H19C18.0358 14.75 17.25 13.9642 17.25 13V10C17.25 9.03579 18.0358 8.25 19 8.25H20.29ZM18.75 13C18.75 13.1358 18.8642 13.25 19 13.25H21.25V12.1973L19.8545 9.75H19C18.8642 9.75 18.75 9.86421 18.75 10V13Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M8 7.25C8.41421 7.25 8.75 7.58579 8.75 8C8.75 8.41421 8.41421 8.75 8 8.75H2C1.58579 8.75 1.25 8.41421 1.25 8C1.25 7.58579 1.58579 7.25 2 7.25H8Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M6 10.25C6.41421 10.25 6.75 10.5858 6.75 11C6.75 11.4142 6.41421 11.75 6 11.75H2C1.58579 11.75 1.25 11.4142 1.25 11C1.25 10.5858 1.58579 10.25 2 10.25H6Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M4 13.25C4.41421 13.25 4.75 13.5858 4.75 14C4.75 14.4142 4.41421 14.75 4 14.75H2C1.58579 14.75 1.25 14.4142 1.25 14C1.25 13.5858 1.58579 13.25 2 13.25H4Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>${dateLbl}</div>` : ''}</div>`;
  }
  function renderInv(){
    const c = dlCalc(), ship = DL.method === 'ship', b = branchOf(DL.branch), a = adOf(DL.addr); if (ship ? !a : !b) return;
    const rc = DL.rcp || (DL.rcp = owner());
    let h = (ship ? shipBlock(a) + `<div class="sec-div"></div><div class="dl-rcp"><div class="l1"><b>تحویل‌گیرنده</b><button type="button" class="icon-btn dl-edit" id="dlRcpEdit" aria-label="ویرایش تحویل‌گیرنده"><svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.26 3.6 5.05 12.29c-.31.33-.61.98-.67 1.43l-.37 3.24c-.13 1.17.71 1.97 1.87 1.77l3.22-.55c.45-.08 1.08-.41 1.39-.75l8.21-8.69c1.42-1.5 2.06-3.21-.15-5.3-2.2-2.07-3.87-1.34-5.29.16Z"/><path d="M11.89 5.05a6.13 6.13 0 0 0 5.45 5.15M3 22h18"/></svg></button></div>${rcpRows(rc)}
        <p class="dl-info">سفارش فقط به صاحب کد ملی تحویل‌گیرنده تحویل داده می‌شود.</p></div>`
      : branchBlock(b, b.city, `آماده تحویل تا ${jFmt(readyBy(b.city), false)}`) + '<p class="dl-info">همراه داشتن کارت ملی هنگام تحویل الزامی است.</p>') + '<div class="sec-div"></div>';
    h += `<div class="dl-row dl-req${DL.open ? ' open' : ''}"><button type="button" class="dl-exp" id="dlExp" aria-expanded="${DL.open}">مقدار شمش طلای درخواستی <svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.31455 9.31175C6.11314 9.51075 6 9.78061 6 10.062C6 10.3434 6.11314 10.6132 6.31455 10.8122L11.2521 15.6893C11.4536 15.8882 11.7268 16 12.0117 16C12.2966 16 12.5698 15.8882 12.7712 15.6893L17.7088 10.8122C17.8998 10.6113 18.0042 10.3449 17.9999 10.0693C17.9955 9.79377 17.8828 9.53068 17.6856 9.33573C17.4884 9.14078 17.2221 9.02927 16.9431 9.0248C16.6641 9.02032 16.3943 9.12323 16.1908 9.31175L12.0117 13.4386L7.83364 9.31069C7.63218 9.11176 7.35897 9 7.07409 9C6.78922 9 6.51601 9.11282 6.31455 9.31175Z" fill="currentColor"/></svg></button><b>${g3(c.gW)}</b></div>`;
    h += `<div class="dl-itw${DL.open ? ' open' : ''}" id="dlItw"${DL.open ? '' : ' inert'}><div class="dl-itc"><div class="dl-items">${c.items.map(x => `<div class="dl-it"><img src="${x.b.img}" alt="" width="18" height="30"><span><b>${x.b.name} × ${toFa(x.n)}</b><small>کارمزد ضرب ${sout(x.b.fee)}</small></span><em>${T_((x.b.w + x.b.fee) * x.n * c.p)}</em></div>`).join('')}<button type="button" class="dl-pill" id="dlEdit">ویرایش</button></div></div></div>`;
    h += irow('مجموع کارمزد ضرب', g3(c.gF)) + irow('مجموع', g3(c.gT), 'strong') + '<div class="dl-hr"></div>' + irow('موجودی طلای کیف‌پول', g3(c.free));
    if (c.short) h += irow('کسری', g3(c.short), 'short');
    if (c.ship) h += '<div class="dl-hr"></div>' + irow('هزینه ارسال', T_(c.shipBase)) + irow(`<span class="tip-k" data-tip="هزینه بیمه ${T_(INS_PER_M)} به ازای هر ۱ میلیون تومان از ارزش سفارش است.">هزینه بیمه${INFO_I}</span>`, T_(c.ins));
    $('#dlInv').innerHTML = h;
    let f = '';
    if (c.short || c.ship){
      if (STK.toman > 0) f += `<button type="button" class="sw-card dl-wsw${DL.useWallet ? ' on' : ''}" id="dlWallet" role="switch" aria-checked="${DL.useWallet}"><span class="sw-t"><small>استفاده از موجودی کیف‌پول</small><b>${T_(STK.toman)}</b></span><span class="sw" aria-hidden="true"><i><b></b><b></b><b></b></i></span></button>`;
      f += irow('قابل پرداخت', T_(c.pay), 'pay');
      if (c.pay > MAX_BUY_T) f += `<p class="dl-err">حداکثر مبلغ پرداخت از درگاه ۴۰۰٬۰۰۰٬۰۰۰ تومان است. تعداد شمش‌ها را کمتر کنید.</p>`;
    }
    if ((c.short || c.ship) && c.pay > MAX_BUY_T) f += '<button type="button" class="btn btn-secondary" id="dlEdit2"><span class="label">ویرایش سفارش</span></button>';
    else f += `<button type="button" class="btn" id="dlPay"><span class="label">${c.pay ? 'پرداخت و ثبت سفارش' : c.short ? 'خرید طلا و ثبت سفارش' : 'ثبت سفارش'}</span><span class="spinner" aria-hidden="true"></span></button>`;
    $('#dlIfoot').innerHTML = f;
  }
  $('#dlInv').addEventListener('click', e => {
    if (e.target.closest('#dlExp')){                                 // animate in place (no re-render)
      DL.open = !DL.open; const w = $('#dlItw');
      w.classList.toggle('open', DL.open); w.inert = !DL.open;
      $('#dlInv .dl-req').classList.toggle('open', DL.open); $('#dlExp').setAttribute('aria-expanded', DL.open); return;
    }
    if (e.target.closest('#dlEdit')) return openEdit();
  });
  $('#dlIfoot').addEventListener('click', async e => {
    if (e.target.closest('#dlWallet')){ DL.useWallet = !DL.useWallet; return renderInv(); }
    if (e.target.closest('#dlEdit2')) return openEdit();
    const btn = e.target.closest('#dlPay'); if (!btn) return;
    const c = dlCalc();
    if (c.short && !btn.dataset.ok){ return openShort({ g:c.gT, free:c.free, short:c.short }, 'سفارش', 'سفارش تحویل را ثبت کنید', () => { btn.dataset.ok = '1'; btn.click(); delete btn.dataset.ok; }); }
    openOtpSheet({ title:'تأیید سفارش تحویل', cta:c.short || c.pay ? 'تأیید و ادامه' : 'تأیید و ثبت سفارش', what:'ثبت سفارش تحویل فیزیکی', onVerify:() => {
      const d0 = dlCalc();
      if (!d0.short && !d0.pay) return startDlvOnly(placeOrder);
      // shipping only → pay the fee through the gateway; with a shortfall → THE purchase flow carries the fee too (one payment). Both end in the request step.
      const sh = DL.method === 'ship';
      if (!d0.short) return openConfirm(() => { const d = dlCalc(); return { kind:'deposit', toman:d.pay, title:'پرداخت هزینه ارسال', ship:d.ship, wallet:d.walletUse, silent:true, dlv:true, dlvShip:sh, onDone:placeOrder }; });
      openConfirm(() => { const d = dlCalc();
        return { grams:d.short, toman:d.buyT, feeT:d.short * d.p * d.f, p:d.p, f:d.f, buy:true, topup:d.pay > 0, custom:false, wallet:d.walletUse, ship:d.ship, silent:true, dlv:true, dlvShip:sh, onDone:placeOrder }; });
    } });
  });
  // edit quantities (sheet)
  let eQty = {};
  function renderEdit(){
    $('#dlEBars').innerHTML = BARS.map(b => { const n = eQty[b.id] || 0;
      return `<div class="dl-bar" data-b="${b.id}"><img src="${b.img}" alt="" width="29" height="49"><div class="dl-bt"><b>${b.name} <small>(کارمزد ضرب ${sout(b.fee)})</small></b><div class="dl-r2"><span><bdi>${fmtNum(Math.round((b.w + b.fee) * MARKET.gold.v))}</bdi> تومان</span>
        <div class="dl-step"><button type="button" class="dl-pm" data-d="1" aria-label="افزودن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M11.25 18V6C11.25 5.58579 11.5858 5.25 12 5.25C12.4142 5.25 12.75 5.58579 12.75 6V18C12.75 18.4142 12.4142 18.75 12 18.75C11.5858 18.75 11.25 18.4142 11.25 18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button><b>${toFa(n)}</b><button type="button" class="dl-pm" data-d="-1"${n ? '' : ' disabled'} aria-label="کم کردن"><svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 11.25C18.4142 11.25 18.75 11.5858 18.75 12C18.75 12.4142 18.4142 12.75 18 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12C5.25 11.5858 5.58579 11.25 6 11.25H18Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button></div></div></div></div>`; }).join('');
    const keep = DL.qty; DL.qty = eQty; const c = dlCalc(); DL.qty = keep;
    $('#dlEBal').innerHTML = `<div><span>موجودی طلای کیف‌پول</span><b>${g3(c.free)}</b></div><div><span>موجودی تومانی کیف‌پول</span><b>${T_(STK.toman)}</b></div>`;
    $('#dlEPay').textContent = T_(c.short ? c.pay : 0); $('#dlEOk').disabled = !Object.values(eQty).some(Boolean);
  }
  function openEdit(){ eQty = { ...DL.qty }; renderEdit(); openModal($('#dlEditModal')); }
  $('#dlEBars').addEventListener('click', e => { const pm = e.target.closest('.dl-pm'); if (!pm || pm.disabled) return; const id = pm.closest('.dl-bar').dataset.b; eQty[id] = Math.max(0, Math.min(20, (eQty[id] || 0) + +pm.dataset.d)); renderEdit(); });
  $('#dlEOk').addEventListener('click', () => { DL.qty = { ...eQty }; closeModal($('#dlEditModal')); renderInv(); renderDlv(); });

  const dcode6 = () => String(Math.floor(100000 + Math.random() * 900000));   // کد تحویل: one per bar, given at the branch
  function placeOrder(){
    const c = dlCalc(), ship = DL.method === 'ship', b = ship ? branchOf('z1') : branchOf(DL.branch), a = ship ? adOf(DL.addr) : null;
    STK.goldTotal = f3(STK.goldTotal - c.gT);
    if (ship) STK.toman = Math.max(0, STK.toman - c.ship);
    const units = c.items.flatMap(x => Array.from({ length:x.n }, () => ({ b:x.b.id, code:code12(), dcode:dcode6() })));
    const o = { id:'o' + Date.now(), branch:b.id, units, date:[...J_TODAY, nowHM()], status:'hold', ready:ship ? shipBy(a.city) : readyBy(b.city), p:c.p, grams:c.gW, feeG:c.gF,
      method:ship ? 'ship' : 'branch', addr:ship ? { ...a } : null, rcp:ship ? { ...(DL.rcp || owner()) } : null, shipFee:c.ship, baseFee:c.shipBase, insFee:c.ins, dcode:dcode6() };
    DL.orders.unshift(o); DL.qty = {};
    renderTotals(); renderWallet(); renderDlv(); renderDlOrders();
    stStack = DL.from === 'dlOrders' ? ['home', 'dlOrders'] : [DL.from]; DL.cur = o.id; renderTrack(); go('dlvTrack');
    showToast(OK_ICON + `<span>سفارش تحویل ثبت شد · ${toFa(units.length)} شمش</span>`);
    if (ship) return sendSms(`سفارش ارسال ${toFa(units.length)} شمش طلا (${g3(c.gW)}) ثبت شد و ${g3(c.gT)} طلا در کیف پول شما مسدود شد.\nزمان ارسال: ${shipEta(a.city)}\nکد تحویل بعد از شروع ارسال برایتان پیامک می‌شود.`);
    sendSms(SMS_TEXT.dlvPlaced(units.length, c.gW, b.name, jFmt(o.ready, false)));
  }

  // ---------- D4 tracking ----------
  const orderOf = id => DL.orders.find(o => o.id === id);
  function openTrack(id){ DL.cur = id; renderTrack(); $('#dlTrack').scrollTop = 0; stGo('dlvTrack'); }
  // shared pieces of the tracking page (branch + home delivery)
  const TICO = c => `<span class="tl-ic ${c}">${c === 'done' ? TL_OK : c === 'bad' ? TL_X : c === 'now' ? TL_NOW : TL_OFF}</span>`;
  const tli = (c, t, when, d = '') => `<li class="${c}">${TICO(c)}<div><p class="t"><b>${t}</b>${when ? `<small>${when}</small>` : ''}</p>${d}</div></li>`;
  function dlTop(o){
    const [stl, stc] = DSTAT[o.status], one = o.units.length === 1, img = one ? barOf(o.units[0].b).img : DL_STACK;
    return `<div class="dl-ts"><img src="${img}" alt="" width="29" height="49"><div class="r"><b>${one ? barOf(o.units[0].b).name + ' طلای ۱۸ عیار' : fmtG(o.grams, 3) + ' گرم شمش طلای ۱۸ عیار'}</b><em class="dl-st ${stc}">${stl}</em></div>
      <div class="l"><button type="button" class="dl-pill" id="dlTDet">جزئیات</button><b>${T_((o.grams + o.feeG) * o.p)}</b></div></div>`;
  }
  // the delivery code exists only once delivery starts: branch → order ready at the branch · home → shipping started
  function dlCodeBox(o){
    const ship = o.method === 'ship', st = o.status;
    if (st.startsWith('cx') || st === 'done' || st === 'fail') return '';
    const live = ship ? ['courier', 'onway'].includes(st) : st === 'ready';
    if (!live) return '';                                                   // code not generated yet → nothing
    if (ship) return `<div class="ad-code"><span><small>کد تحویل سفارش</small><b>${toFa(o.dcode)}</b></span></div>
      <p class="ad-codep">هنگام تحویل، این کد را همراه کارت ملی ${o.rcp && !o.rcp.self ? 'تحویل‌گیرنده (' + o.rcp.name + ')' : 'خود'} به پیک ارائه دهید. این کد را به کس دیگری ندهید.</p>`;
    return `<div class="ad-code multi"><span><small>کد تحویل شمش‌ها</small>${o.units.map(u => `<em><i>${barOf(u.b).name}</i><b>${toFa(u.dcode)}</b></em>`).join('')}</span></div>
      <p class="ad-codep">هنگام تحویل، کد هر شمش را همراه کارت ملی به شعبه ارائه دهید.</p>`;
  }
  function dlFoot(o, cancelable){
    const st = o.status, cx = st.startsWith('cx'), btn = $('#dlTBtn');
    btn.classList.remove('btn-secondary');
    btn.querySelector('.label').textContent = st === 'done' ? 'نمایش فاکتور' : 'جزئیات خرید';   // no invoice before the gold is delivered
    $('#dlMCancel').hidden = !cancelable.includes(st);                                                         // cancel only until the order is ready
  }
  const frozeLi = (o, cx) => tli('done', 'ثبت سفارش و مسدودسازی طلا', jFmt(o.date), `<p class="d">${g3(o.grams + o.feeG)} طلا در کیف پول شما ${cx ? 'مسدود شده بود.' : 'مسدود شد.'}</p>`);
  const holdLi = (k, st) => tli(k, 'تأیید سفارش', st === 'hold' ? 'در حال بررسی' : '', st === 'hold' ? '<p class="d">سفارش شما در حال بررسی و ثبت در سیستم زرپین است.</p>' : '');
  function renderTrack(){
    const o = orderOf(DL.cur); if (!o) return;
    if (o.method === 'ship') return renderShipTrack(o);
    const b = branchOf(o.branch), st = o.status, cx = st.startsWith('cx');
    const pos = ['hold', 'prep', 'ready', 'done'].indexOf(st === 'delay' ? 'prep' : st);
    const sc = k => cx ? 'off' : pos > k ? 'done' : pos === k ? (k === 3 ? 'done' : 'now') : 'off';
    let h = dlTop(o) + dlCodeBox(o) + `<div class="sec-div"></div><ol class="dl-tl${cx ? ' cx' : ''}">`;
    h += frozeLi(o, cx) + holdLi(sc(0), st);
    h += tli(sc(1), 'آماده‌سازی سفارش', st === 'delay' ? 'تأخیر' : st === 'prep' ? 'تا ' + jFmt(o.ready, false) : '',
      st === 'delay' ? `<p class="d">بابت تأخیر پیش‌آمده متأسفیم. سفارش شما همچنان در حال آماده‌سازی است و <b>تا ${jFmt(o.newDate, false)}</b> آماده تحویل خواهد بود.</p><button type="button" class="dl-pill soon">تماس با پشتیبانی</button>` : '');
    h += tli(sc(2), 'آماده تحویل در شعبه', st === 'ready' || st === 'done' ? jFmt(o.ready) : '', branchBlock(b));
    h += tli(st === 'done' ? 'done' : 'off', 'تحویل شد', st === 'done' && o.doneAt ? jFmt(o.doneAt) : '');
    if (cx) h += tli('bad', st === 'cx_user' ? 'سفارش توسط شما لغو شد' : 'سفارش توسط شعبه لغو شد', o.cxAt ? jFmt(o.cxAt) : '',
      `<p class="d">${st === 'cx_user' ? 'طلای این سفارش از حالت مسدود خارج شد و در کیف پول شما آزاد است.' : 'شعبه امکان آماده‌سازی این سفارش را نداشت و طلای آن در کیف پول شما آزاد شد.'}</p><button type="button" class="dl-pill soon">تماس با پشتیبانی</button>`);
    $('#dlTrack').innerHTML = h + '</ol>';
    dlFoot(o, ['hold', 'prep', 'delay']);
  }
  $('#dlTrack').addEventListener('click', e => { if (e.target.closest('#dlTDet, #dlTCodes')) openDetails(false); });
  $('#dlTBtn').addEventListener('click', () => {
    const o = orderOf(DL.cur);
    return openDetails(o.status === 'done');
    DL.qty = {}; o.units.forEach(u => DL.qty[u.b] = (DL.qty[u.b] || 0) + 1);       // re-order: same bars, fresh prices
    renderDlv(); stGo('dlv');
  });
  $('#dlMore').addEventListener('click', () => openModal($('#dlMenuModal')));
  $('#dlMenuModal .dl-menu').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b || b.classList.contains('soon')) return; closeModal($('#dlMenuModal'));
    if (b.dataset.m === 'details') setTimeout(() => openDetails(false), 200);
    if (b.dataset.m === 'cancel') setTimeout(() => openModal($('#dlCxModal')), 200);
  });
  // «جزئیات خرید» while the order is open · «فاکتور» only after the gold is delivered
  function openDetails(inv){
    const o = orderOf(DL.cur); $('#screenDlDet .title').textContent = inv ? 'فاکتور' : 'جزئیات خرید';
    $('#dlDet').innerHTML = o.units.map(u => { const b = barOf(u.b);
      return `<div class="dl-du"><img src="${b.img}" alt="" width="18" height="30"><span><b>${b.name}</b><small>کارمزد ضرب ${sout(b.fee)}</small><button type="button" class="dl-code" data-code="${u.code}"><svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.25 12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H6.90039C5.22436 8.75 4.246 9.08994 3.66797 9.66797C3.08994 10.246 2.75 11.2244 2.75 12.9004V17.0996C2.75 18.7756 3.08994 19.754 3.66797 20.332C4.246 20.9101 5.22436 21.25 6.90039 21.25H11.0996C12.7756 21.25 13.754 20.9101 14.332 20.332C14.9101 19.754 15.25 18.7756 15.25 17.0996V12.9004ZM16.75 17.0996C16.75 18.9236 16.3895 20.3956 15.3926 21.3926C14.3956 22.3895 12.9236 22.75 11.0996 22.75H6.90039C5.07642 22.75 3.60439 22.3895 2.60742 21.3926C1.61045 20.3956 1.25 18.9236 1.25 17.0996V12.9004C1.25 11.0764 1.61045 9.60439 2.60742 8.60742C3.60439 7.61045 5.07642 7.25 6.90039 7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V17.0996Z" fill="currentColor"/> <path d="M21.25 11.0996V6.90039C21.25 5.22436 20.9101 4.246 20.332 3.66797C19.754 3.08994 18.7756 2.75 17.0996 2.75H12.9004C11.2244 2.75 10.246 3.08994 9.66797 3.66797C9.08994 4.246 8.75 5.22436 8.75 6.90039V7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V15.25H17.0996C18.7756 15.25 19.754 14.9101 20.332 14.332C20.9101 13.754 21.25 12.7756 21.25 11.0996ZM22.75 11.0996C22.75 12.9236 22.3895 14.3956 21.3926 15.3926C20.3956 16.3895 18.9236 16.75 17.0996 16.75H16C15.5858 16.75 15.25 16.4142 15.25 16V12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H8C7.58579 8.75 7.25 8.41421 7.25 8V6.90039C7.25 5.07642 7.61045 3.60439 8.60742 2.60742C9.60439 1.61045 11.0764 1.25 12.9004 1.25H17.0996C18.9236 1.25 20.3956 1.61045 21.3926 2.60742C22.3895 3.60439 22.75 5.07642 22.75 6.90039V11.0996Z" fill="currentColor"/></svg>کد پیگیری <bdi>${u.code}</bdi></button>${o.method === 'ship' || o.status !== 'ready' ? '' : `<span class="dl-dcode">کد تحویل <b><bdi>${toFa(u.dcode)}</bdi></b></span>`}</span><em>${T_((b.w + b.fee) * o.p)}</em></div>`; }).join('')
      + '<div class="dl-dsum">' + irow('مجموع طلای درخواستی', g3(o.grams)) + irow('مجموع کارمزد ضرب', g3(o.feeG)) + irow('معادل', T_((o.grams + o.feeG) * o.p), 'strong')
      + (o.method === 'ship' ? irow('هزینه ارسال', T_(o.baseFee || SHIP_BASE)) + irow('هزینه بیمه', T_(o.insFee || insOf((o.grams + o.feeG) * o.p))) : '')
      + (inv ? irow('تاریخ تحویل', o.doneAt ? jFmt(o.doneAt) : '—') + irow('شماره فاکتور', `<bdi dir="ltr">INV-${o.units[0].code.slice(0, 8)}</bdi>`) : '') + '</div>';
    $('#dlDetBody').scrollTop = 0; stGo('dlDet');
  }
  $('#dlDet').addEventListener('click', e => { const c = e.target.closest('.dl-code'); if (!c) return; try { navigator.clipboard.writeText(c.dataset.code); } catch {} showToast(OK_ICON + '<span>کد پیگیری کپی شد</span>'); });

  // ---------- D5 cancel ----------
  const dlTinput = $('#dlTinput');
  function renderCx(){
    $$('#dlReasons .dl-r').forEach(r => { const on = r.dataset.r === DL.reason; r.classList.toggle('on', on); r.setAttribute('aria-checked', on); });
    $('#dlNote').hidden = DL.reason !== 'other';
    $('#dlTval').textContent = DL.note; $('#dlTa').classList.toggle('has', !!DL.note);
    $('#dlCxGo').disabled = !DL.reason || (DL.reason === 'other' && !DL.note.trim());
  }
  $('#dlCxYes').addEventListener('click', () => { closeModal($('#dlCxModal')); DL.reason = null; DL.note = ''; dlTinput.value = ''; renderCx(); setTimeout(() => stGo('dlvCancel'), 150); });
  $('#dlReasons').addEventListener('click', e => { const r = e.target.closest('.dl-r'); if (!r) return; DL.reason = r.dataset.r; renderCx(); if (DL.reason === 'other') setTimeout(() => { dlTinput.focus({ preventScroll:true }); openKb(dlTinput); }, 60); else closeKb(); });
  registerInput(dlTinput, 'alpha', k => { if (k === 'done') return closeKb(); DL.note = k === 'del' ? DL.note.slice(0, -1) : (DL.note + k).slice(0, 200); dlTinput.value = DL.note; renderCx(); });
  inputs.get(dlTinput).lang = 'fa';
  dlTinput.addEventListener('input', () => { DL.note = dlTinput.value.slice(0, 200); renderCx(); });
  dlTinput.addEventListener('focus', () => $('#dlTa').classList.add('focused'));
  dlTinput.addEventListener('blur', () => $('#dlTa').classList.remove('focused'));
  $('#dlTa').addEventListener('click', () => { dlTinput.focus({ preventScroll:true }); openKb(dlTinput); });
  $('#dlCxBack').addEventListener('click', stBack);
  $('#dlCxGo').addEventListener('click', async () => {
    const btn = $('#dlCxGo'); if (btn.disabled) return; closeKb();
    setLoading(btn, true); await wait(900); setLoading(btn, false);
    const o = orderOf(DL.cur); o.status = 'cx_user'; o.cxAt = [...J_TODAY, nowHM()]; o.reason = DL.reason;
    STK.goldTotal = f3(STK.goldTotal + o.grams + o.feeG);              // the order's gold goes back to the wallet
    if (o.method === 'ship') STK.toman += o.shipFee || 0;              // not handed to the courier yet → shipping fee back too
    renderTotals(); renderWallet(); renderDlv(); renderTrack(); stBack();
    showToast(OK_ICON + `<span>سفارش لغو شد و ${g3(o.grams + o.feeG)} طلا از حالت مسدود خارج شد</span>`);
    sendSms(SMS_TEXT.dlvCxUser(o.grams + o.feeG));
  });

  function dlvEvents(){                                                      // one history item per delivery request
    return DL.orders.map(o => { const one = o.units.length === 1;
      return { dlv:o.id, id:'dl' + o.id, tab:'delivery', asset:'gold', v:o.grams, feeG:o.feeG, title:one ? barOf(o.units[0].b).name : `${toFa(o.units.length)} شمش طلا`, status:DSTAT[o.status][2], date:o.date, code:o.units[0].code, branch:dlWhere(o) }; });
  }
  // mock orders (test panel: «سفارش تحویل باز»)
  function resetDlv(){
    DL.qty = {}; DL.branch = null; DL.method = 'branch'; DL.rcp = null; DL.useWallet = true;
    ADDRS = test.balance === '1' ? ADDRS_DEMO() : []; DL.addr = ADDRS[0] ? ADDRS[0].id : null; DL.cities = new Set(); DL.q = ''; DL.seenIntro = false;
    const u = (...ids) => ids.map(b => ({ b, code:code12(), dcode:dcode6() }));
    const mk = (id, branch, units, date, status, extra = {}) => { const g = units.reduce((a, x) => a + barOf(x.b).w, 0), f = units.reduce((a, x) => a + barOf(x.b).fee, 0);
      return { id, branch, units, date, status, ready:jAddDays(date.slice(0, 3), 2), p:24237000, grams:g, feeG:f, ...extra }; };
    DL.orders = test.balance === '1' && test.dlvHist === '1' ? [
      mk('od1', 'z1', u('b1', 'b1'), tt(1405, 7, 2, '۱۱:۴۰'), 'done', { doneAt:[1405, 7, 5, '۱۷:۰۲'] }),
      mk('od2', 't2', u('b1'), tt(1405, 6, 28, '۰۵:۳۳'), 'cx_user', { cxAt:[1405, 6, 28, '۰۹:۱۰'] }),
      mk('od3', 's1', u('b05'), tt(1405, 6, 12, '۱۲:۲۴'), 'cx_branch', { cxAt:[1405, 6, 14, '۱۰:۳۰'] }),
    ] : [];
    if (test.balance === '1' && test.dlv && test.dlv !== 'none'){
      const d = jAddDays(J_TODAY, -1), o = mk('od4', 'z1', u('b05', 'b1', 'b1', 'b1'), [...d, '۱۴:۲۰'], test.dlv);
      if (test.dlv === 'delay') o.newDate = jAddDays(J_TODAY, 6);
      if (test.dlv === 'ready') o.ready = J_TODAY;
      if (test.dlv === 'done'){ o.ready = jAddDays(J_TODAY, -1); o.doneAt = [...J_TODAY, '۱۱:۲۰']; }
      if (test.dlv.startsWith('cx')) o.cxAt = [...J_TODAY, '۰۹:۴۵'];
      DL.orders.unshift(o);
    }
    if (test.balance === '1' && test.dlvShip && test.dlvShip !== 'none') DL.orders.unshift(shipMock(test.dlvShip));
  }


  /* ---------- D2b ارسال به آدرس (home delivery) + آدرس‌های من ----------
     bars → «روش تحویل» → address (saved / new) → delivery time → pre-invoice (gold shortfall + shipping fee = one payment) → tracking
     Shipping fee comes from the backend per address; here it is a mock table by city. One delivery code per shipped order. */
  const DL_TRUCK = '<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.75 5.75h11v10h-11z"/><path d="M13.75 9.25h4l3.5 3.5v3h-7.5"/><circle cx="7" cy="17.5" r="1.75"/><circle cx="17.5" cy="17.5" r="1.75"/></svg>', DL_PIN = '<svg class="ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  const SHIP_CITIES = [['تهران', 180000], ['کرج', 220000], ['قم', 240000], ['اصفهان', 290000], ['شیراز', 310000], ['مشهد', 320000], ['تبریز', 320000], ['رشت', 290000],
    ['اهواز', 340000], ['کرمان', 340000], ['کرمانشاه', 340000], ['یزد', 300000], ['ارومیه', 340000], ['بندرعباس', 380000], ['زاهدان', 390000], ['قشم', 420000]];
  const SHIP_BASE = 210000, INS_PER_M = 5000;                                   // shipping flat fee · insurance per 1,000,000 toman of order value
  const insOf = v => Math.ceil(v / 1e6) * INS_PER_M;
  const ADDRS_DEMO = () => [
    { id:'a1', title:'خانه', city:'تهران', addr:'سعادت‌آباد، خیابان سرو غربی، کوچه نیلوفر، ساختمان آرین', plq:'12', unit:'4', post:'1998765432', mx:0, my:0 },
    { id:'a2', title:'محل کار', city:'اصفهان', addr:'خیابان چهارباغ بالا، مجتمع پارک، طبقه سوم', plq:'85', unit:'3', post:'8173645912', mx:-180, my:120 }];
  var ADDRS = [];
  const adOf = id => ADDRS.find(a => a.id === id);
  const adLine = a => `${a.city}، ${a.addr}، پلاک ${toFa(a.plq)}${a.unit ? '، واحد ' + toFa(a.unit) : ''}`;
  const adPost = a => `کد پستی <bdi dir="ltr">${toFa(a.post)}</bdi>`;
  const owner = () => ({ name:($('#mnName').textContent || '').trim(), nid:'0016547829', mob:/^09\d{9}$/.test(state.phone || '') ? state.phone : '09366629947', self:true });
  const rcpRows = r => irow('نام و نام خانوادگی', r.name) + irow('کد ملی', `<bdi dir="ltr">${toFa(r.nid || '')}</bdi>`) + irow('شماره موبایل', `<bdi dir="ltr">${toFa(r.mob)}</bdi>`);
  const rcpLine = r => `${r.name} · <bdi dir="ltr">${toFa(r.mob)}</bdi>${r.self ? ' <small>(خودم)</small>' : ''}`;
  const dlWhere = o => o.method === 'ship' ? 'ارسال به ' + o.addr.city : branchOf(o.branch).name;
  // delivery window: Tehran up to 48 h, other cities up to 72 h (weekends included); no time-slot picking for now
  const shipHours = city => city === 'تهران' ? 48 : 72;
  const shipEta = city => `حداکثر ${toFa(shipHours(city))} ساعت پس از ثبت سفارش`;
  const shipBy = city => jAddDays(J_TODAY, shipHours(city) / 24);
  const byLbl = d => `${WEEK[jDow(d)]} ${jFmt(d, false)}`;
  const ICON_EDIT = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>';
  const ICON_DEL = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
  const ICON_PLUS = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  function shipBlock(a){
    return `<div class="dl-br"><div class="l1"><b>${a.title}</b><small>${adPost(a)}</small></div><p>${adLine(a)}</p><div class="dl-when">${WD_CLOCK}<b>ارسال ${shipEta(a.city)}</b></div></div>`;
  }
  // method sheet
  $('#dmOpts').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; closeModal($('#dlMethodModal')); setTimeout(() => b.dataset.m === 'ship' ? goShip() : openLocs(), 180); });
  // W2 address
  function goShip(){ DL.method = 'ship'; DL.rcp = DL.rcp || owner(); if (!adOf(DL.addr)) DL.addr = ADDRS[0] ? ADDRS[0].id : null; renderDlAddr(); $('#dlAddrs').scrollTop = 0; stGo('dlvAddr'); }
  const adCard = (a, pick) => pick
    ? `<div class="ad-card pick ${a.id === DL.addr ? 'on' : ''}" data-a="${a.id}" role="radio" tabindex="0" aria-checked="${a.id === DL.addr}"><i aria-hidden="true"></i><span class="t"><b>${a.title}</b><p>${adLine(a)}</p><small>${adPost(a)}</small></span><span class="ad-acts"><button type="button" data-edit="${a.id}" aria-label="ویرایش آدرس">${ICON_EDIT}</button></span></div>`
    : `<div class="ad-card"><span class="t"><b>${a.title}</b><p>${adLine(a)}</p><small>${adPost(a)}</small></span><span class="ad-acts"><button type="button" data-edit="${a.id}" aria-label="ویرایش آدرس">${ICON_EDIT}</button><button type="button" class="danger" data-del="${a.id}" aria-label="حذف آدرس">${ICON_DEL}</button></span></div>`;
  const adEmpty = (t, p) => `<div class="ad-empty">${DL_PIN}<b>${t}</b><p>${p}</p></div>`;
  function renderDlAddr(){
    $('#dlAddrs').innerHTML = (ADDRS.length ? ADDRS.map(a => adCard(a, true)).join('') : adEmpty('هنوز آدرسی ثبت نکرده‌اید', 'آدرسی که شمش باید به آن ارسال شود را اضافه کنید.'))
      + `<button type="button" class="ad-new" id="dlAddrNew">${ICON_PLUS}افزودن آدرس جدید</button>`;
    $('#dlAddrGo').disabled = !adOf(DL.addr);
  }
  $('#dlAddrs').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'); if (ed){ e.stopPropagation(); return openAdf(adOf(ed.dataset.edit), () => { stBack(); renderDlAddr(); }); }
    if (e.target.closest('#dlAddrNew')) return openAdf(null, a => { DL.addr = a.id; stBack(); renderDlAddr(); });
    const c = e.target.closest('[data-a]'); if (c){ DL.addr = c.dataset.a; renderDlAddr(); }
  });
  $('#dlAddrGo').addEventListener('click', () => { if (!adOf(DL.addr)) return; DL.open = false; renderInv(); $('#dlInv').scrollTop = 0; stGo('dlvInv'); });

  // address: pin on the map first → city + address auto-filled (editable) → plaque, unit, postal code → title last (unique)
  const MAP_PLACES = [['تهران', 'سعادت‌آباد، خیابان سرو غربی، کوچه نیلوفر'], ['تهران', 'ونک، خیابان ملاصدرا، کوچه شیراز جنوبی'], ['تهران', 'یوسف‌آباد، خیابان ابن‌سینا، کوچه هفدهم'],
    ['تهران', 'پاسداران، خیابان گلستان یکم، کوچه مریم'], ['تهران', 'شهرک غرب، بلوار فرحزادی، خیابان زرافشان'], ['تهران', 'تجریش، خیابان دربند، کوچه مقصودی'], ['تهران', 'نیاوران، خیابان باهنر، کوچه طاهری']];
  const placeAt = (x, y) => MAP_PLACES[Math.abs(Math.round(x / 70) * 3 + Math.round(y / 70) * 5) % MAP_PLACES.length];
  const AF = { id:null, title:'', city:'', addr:'', plq:'', unit:'', post:'', mx:0, my:0, bad:'', err:'', after:null };
  const AM = { x:0, y:0, fromForm:false, busy:false };
  const amSet = () => { $('#amMap').style.setProperty('--x', AM.x + 'px'); $('#amMap').style.setProperty('--y', AM.y + 'px'); };
  async function amLookup(){ AM.busy = true; const b = $('#amAddr'); b.textContent = 'در حال یافتن آدرس…'; b.classList.add('wait'); $('#amGo').disabled = true;
    await wait(500); const [c, ad] = placeAt(AM.x, AM.y); b.textContent = `${c}، ${ad}`; b.classList.remove('wait'); $('#amGo').disabled = false; AM.busy = false; }
  function openMap(fromForm){ AM.fromForm = fromForm; AM.x = fromForm ? AF.mx : 0; AM.y = fromForm ? AF.my : 0; amSet(); amLookup(); stGo('addrMap'); }
  (() => { const w = $('#amWrap'); let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
    w.addEventListener('pointerdown', e => { if (e.target.closest('#amMe')) return; on = true; sx = e.clientX; sy = e.clientY; ox = AM.x; oy = AM.y; w.classList.add('drag'); w.setPointerCapture(e.pointerId); });
    w.addEventListener('pointermove', e => { if (!on) return; AM.x = Math.max(-700, Math.min(700, ox + e.clientX - sx)); AM.y = Math.max(-700, Math.min(700, oy + e.clientY - sy)); amSet(); });
    const end = () => { if (!on) return; on = false; w.classList.remove('drag'); amLookup(); };
    w.addEventListener('pointerup', end); w.addEventListener('pointercancel', end); })();
  $('#amMe').addEventListener('click', () => { AM.x = 0; AM.y = 0; amSet(); amLookup(); });
  $('#amGo').addEventListener('click', () => {
    if (AM.busy) return; const [c, ad] = placeAt(AM.x, AM.y);
    Object.assign(AF, { city:c, addr:ad, mx:AM.x, my:AM.y }); if (AF.bad === 'city' || AF.bad === 'addr'){ AF.bad = ''; AF.err = ''; }
    renderAdf();
    if (AM.fromForm) return stBack();
    $('#adfScroll').scrollTop = 0; stGo('addrForm');
  });
  $('#adfMove').addEventListener('click', () => { closeKb(); openMap(true); });
  const ADF = [['adfAddr', 'addr', 'alpha', 150], ['adfPlq', 'plq', 'num', 5], ['adfUnit', 'unit', 'num', 4], ['adfPost', 'post', 'num', 10], ['adfName', 'title', 'alpha', 24]];
  const titleTaken = t => ADDRS.some(x => x.id !== AF.id && x.title.trim() === t.trim());
  function renderAdf(){
    $('#adfTitle').textContent = AF.id ? 'ویرایش آدرس' : 'جزئیات آدرس';
    $('#adfMapBg').style.setProperty('--x', AF.mx * 0.5 + 'px'); $('#adfMapBg').style.setProperty('--y', AF.my * 0.5 + 'px');
    $$('#adfTitles button').forEach(b => { b.classList.toggle('on', b.dataset.t === AF.title.trim()); b.disabled = titleTaken(b.dataset.t); });
    $('#adfCityVal').textContent = AF.city; $('#adfCity').classList.toggle('has', !!AF.city); $('#adfCity').classList.toggle('bad', AF.bad === 'city');
    ADF.forEach(([w, k, t]) => { const v = AF[k], inp = $('#' + w + 'In');
      $('#' + w + 'Val').textContent = t === 'num' ? toFa(v) : v; $('#' + w).classList.toggle('has', !!v); $('#' + w).classList.toggle('bad', AF.bad === k);
      if (inp.value !== v) inp.value = v; });
    $('#adfErr').textContent = AF.err; $('#adfDel').hidden = !AF.id;
    const host = { city:'#adfCity', addr:'#adfAddr', plq:'.adf-2', unit:'.adf-2', post:'#adfPost', title:'#adfTitles' }[AF.bad];
    if (host) $(host).after($('#adfErr')); else $('#adfScroll').appendChild($('#adfErr'));
  }
  function openAdf(a, after){
    Object.assign(AF, a ? { ...a } : { id:null, title:'', city:'', addr:'', plq:'', unit:'', post:'', mx:0, my:0 }, { bad:'', err:'', after });
    renderAdf();
    if (!a) return openMap(false);                                   // new address → the map comes first
    $('#adfScroll').scrollTop = 0; stGo('addrForm');
  }
  // one text-field binder for the custom keyboard (address form + recipient)
  function bindField(w, t, max, get, set, render){
    const inp = $('#' + w + 'In');
    registerInput(inp, t, key => { if (key === 'done') return closeKb(); const cur = get(), d = toEn(key);
      set(key === 'del' ? cur.slice(0, -1) : t === 'num' ? (/^\d$/.test(d) && cur.length < max ? cur + d : cur) : (cur + key).slice(0, max)); render(); });
    if (t === 'alpha') inputs.get(inp).lang = 'fa';
    inp.addEventListener('input', () => { set(t === 'num' ? toEn(inp.value).replace(/\D/g, '').slice(0, max) : inp.value.slice(0, max)); render(); });
    inp.addEventListener('focus', () => $('#' + w).classList.add('focused')); inp.addEventListener('blur', () => $('#' + w).classList.remove('focused'));
    $('#' + w).addEventListener('click', () => { inp.focus({ preventScroll:true }); openKb(inp); });
  }
  ADF.forEach(([w, k, t, max]) => bindField(w, t, max, () => AF[k], v => { AF[k] = v; if (AF.bad === k){ AF.bad = ''; AF.err = ''; } }, renderAdf));
  $('#adfTitles').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b && !b.disabled){ AF.title = b.dataset.t; if (AF.bad === 'title'){ AF.bad = ''; AF.err = ''; } renderAdf(); } });
  $('#adfCity').addEventListener('click', () => {
    closeKb();
    $('#adCities').innerHTML = SHIP_CITIES.map(([c]) => `<button type="button" class="wd-ibl ${c === AF.city ? 'on' : ''}" data-c="${c}"><span><b>${c}</b></span><i aria-hidden="true"></i></button>`).join('');
    openModal($('#adCityModal'));
  });
  $('#adCities').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; AF.city = b.dataset.c; if (AF.bad === 'city'){ AF.bad = ''; AF.err = ''; } renderAdf(); setTimeout(() => closeModal($('#adCityModal')), 120); });
  function adfCheck(){
    if (!AF.city) return ['city', 'شهر را انتخاب کنید.'];
    if (AF.addr.trim().length < 10) return ['addr', 'نشانی را کامل وارد کنید (خیابان، کوچه، ساختمان).'];
    if (!AF.plq) return ['plq', 'پلاک را وارد کنید.'];
    if (!AF.unit) return ['unit', 'واحد را وارد کنید (برای خانه‌ی ویلایی ۱ بنویسید).'];
    if (AF.post.length !== 10) return ['post', 'کد پستی باید ۱۰ رقم باشد.'];
    if (!AF.title.trim()) return ['title', 'برای این آدرس یک عنوان بنویسید.'];
    if (titleTaken(AF.title)) return ['title', `آدرسی با عنوان «${AF.title.trim()}» دارید؛ عنوان دیگری بنویسید.`];
    return null;
  }
  $('#adfSave').addEventListener('click', async () => {
    closeKb(); const bad = adfCheck();
    if (bad){ [AF.bad, AF.err] = bad; renderAdf(); const el = $({ city:'#adfCity', addr:'#adfAddr', plq:'#adfPlq', unit:'#adfUnit', post:'#adfPost', title:'#adfName' }[bad[0]]); if (el){ const sc = $('#adfScroll'); sc.scrollTo({ top:sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 3, behavior:'smooth' }); shake(el); } return; }
    setLoading($('#adfSave'), true); await wait(600); setLoading($('#adfSave'), false);
    const a = { id:AF.id || 'a' + Date.now(), title:AF.title.trim(), city:AF.city, addr:AF.addr.trim(), plq:AF.plq, unit:AF.unit, post:AF.post, mx:AF.mx, my:AF.my };
    const k = ADDRS.findIndex(x => x.id === a.id); if (k >= 0) ADDRS[k] = a; else ADDRS.push(a);
    showToast(OK_ICON + `<span>${k >= 0 ? 'آدرس ویرایش شد' : 'آدرس ذخیره شد'}</span>`);
    const m = stStack.lastIndexOf('addrMap'); if (m >= 0) stStack.splice(m, 1);       // map → form → save: back past the map
    renderAddrs(); (AF.after || stBack)(a);
  });
  // تحویل‌گیرنده (on the pre-invoice; account owner by default, editable)
  const RC = { name:'', nid:'', mob:'', err:'', bad:'' };
  function renderRc(){
    [['rcName', 'name'], ['rcNid', 'nid'], ['rcMob', 'mob']].forEach(([w, k]) => { $('#' + w + 'Val').textContent = k === 'name' ? RC[k] : toFa(RC[k]); $('#' + w).classList.toggle('has', !!RC[k]); $('#' + w).classList.toggle('bad', RC.bad === k); if ($('#' + w + 'In').value !== RC[k]) $('#' + w + 'In').value = RC[k]; });
    $('#rcErr').textContent = RC.err;
  }
  bindField('rcName', 'alpha', 40, () => RC.name, v => { RC.name = v; RC.err = ''; RC.bad = ''; }, renderRc);
  bindField('rcNid', 'num', 10, () => RC.nid, v => { RC.nid = v; RC.err = ''; RC.bad = ''; }, renderRc);
  bindField('rcMob', 'num', 11, () => RC.mob, v => { RC.mob = v; RC.err = ''; RC.bad = ''; }, renderRc);
  function openRcp(){ const r = DL.rcp || owner(); Object.assign(RC, { name:r.name, nid:r.nid || '', mob:r.mob, err:'', bad:'' }); renderRc(); stGo('dlRcp'); }
  $('#rcSelf').addEventListener('click', () => { const o = owner(); Object.assign(RC, { name:o.name, nid:o.nid, mob:o.mob, err:'', bad:'' }); renderRc(); });
  $('#rcSave').addEventListener('click', () => {
    closeKb();
    if (RC.name.trim().length < 3){ RC.bad = 'name'; RC.err = 'نام و نام خانوادگی تحویل‌گیرنده را وارد کنید.'; renderRc(); return shake($('#rcName')); }
    if (RC.nid.length !== 10){ RC.bad = 'nid'; RC.err = 'کد ملی باید ۱۰ رقم باشد.'; renderRc(); return shake($('#rcNid')); }
    if (!/^09\d{9}$/.test(RC.mob)){ RC.bad = 'mob'; RC.err = 'شماره موبایل درست نیست.'; renderRc(); return shake($('#rcMob')); }
    const p = DL.rcp || owner();
    if (RC.name.trim() === p.name && RC.nid === (p.nid || '') && RC.mob === p.mob) return stBack();      // nothing changed
    $('#rcOkTxt').innerHTML = `هنگام تحویل، پیک سفارش را فقط به <b>${RC.name.trim()}</b> با کد ملی <b><bdi dir="ltr">${toFa(RC.nid)}</bdi></b> تحویل می‌دهد و به هیچ شخص دیگری تحویل داده نمی‌شود.`;
    openModal($('#rcOkModal'));
  });
  $('#rcOkGo').addEventListener('click', () => {
    const o = owner(); DL.rcp = { name:RC.name.trim(), nid:RC.nid, mob:RC.mob, self:RC.name.trim() === o.name && RC.nid === o.nid && RC.mob === o.mob };
    closeModal($('#rcOkModal')); stBack(); renderInv(); showToast(OK_ICON + '<span>تحویل‌گیرنده به‌روز شد</span>');
  });
  $('#rcCancel').addEventListener('click', () => { closeKb(); stBack(); });
  $('#dlInv').addEventListener('click', e => { if (e.target.closest('#dlRcpEdit')) openRcp(); });
  let adDelId = null;
  function askDel(id){ adDelId = id; $('#adDelTxt').textContent = `آدرس «${adOf(id).title}» از آدرس‌های شما حذف می‌شود. سفارش‌های ثبت‌شده تغییری نمی‌کنند.`; openModal($('#adDelModal')); }
  $('#adfDel').addEventListener('click', () => askDel(AF.id));
  $('#adDelGo').addEventListener('click', () => {
    ADDRS = ADDRS.filter(a => a.id !== adDelId); if (DL.addr === adDelId) DL.addr = ADDRS[0] ? ADDRS[0].id : null;
    closeModal($('#adDelModal')); renderAddrs(); renderDlAddr();
    if (state.screen === 'addrForm') stBack();
    showToast(OK_ICON + '<span>آدرس حذف شد</span>');
  });
  // «آدرس‌های من» (navigation menu)
  function renderAddrs(){
    $('#adList').innerHTML = ADDRS.length ? ADDRS.map(a => adCard(a, false)).join('') : adEmpty('هنوز آدرسی ثبت نکرده‌اید', 'آدرس‌هایی که اینجا ذخیره کنید، هنگام سفارش ارسال شمش آماده انتخاب‌اند.');
  }
  function openAddrs(){ if (gate()) return; renderAddrs(); $('#adList').scrollTop = 0; stGo('addrs'); }
  $('#adList').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'); if (ed) return openAdf(adOf(ed.dataset.edit), () => stBack());
    const dl = e.target.closest('[data-del]'); if (dl) askDel(dl.dataset.del);
  });
  $('#adNew').addEventListener('click', () => openAdf(null, () => stBack()));

  // landing status card + tracking for shipped orders
  function shipStatusCard(o){
    const t = { hold:'سفارش در انتظار تأیید', prep:'سفارش در حال آماده‌سازی برای ارسال', courier:'ارسال سفارش شروع شد', onway:'پیک در مسیر آدرس شماست' }[o.status];
    const code = ['courier', 'onway'].includes(o.status);
    return `<img src="${DL_BOX}" alt="" width="52" height="50"><span><b>${t}</b><small>تحویل تا ${byLbl(o.ready)}${code ? `<br>کد تحویل: <b><bdi dir="ltr">${toFa(o.dcode)}</bdi></b>` : ''}</small></span>`;
  }
  function renderShipTrack(o){
    const st = o.status, cx = st === 'cx_user';
    const pos = st === 'fail' ? 3 : ['hold', 'prep', 'courier', 'done'].indexOf(st === 'onway' ? 'courier' : st);
    const sc = k => cx ? 'off' : pos > k ? 'done' : pos === k ? (k === 3 ? 'done' : 'now') : 'off';
    let h = dlTop(o) + dlCodeBox(o) + `<div class="sec-div"></div><ol class="dl-tl${cx ? ' cx' : ''}">`;
    h += frozeLi(o, cx) + holdLi(sc(0), st);
    h += tli(sc(1), 'آماده‌سازی سفارش', st === 'prep' ? 'در حال انجام' : '');
    h += tli(sc(2), 'در حال ارسال', ['courier', 'onway'].includes(st) ? 'تحویل تا ' + byLbl(o.ready) : '',
      st === 'courier' ? '<p class="d">سفارش به پیک بیمه‌شده تحویل شد و کد تحویل برایتان پیامک شد.</p>' : st === 'onway' ? `<div class="ad-courier"><span>پیک: رضا احمدی · <bdi dir="ltr">${toFa('0912 345 6789')}</bdi></span><button type="button" class="dl-pill soon">تماس با پیک</button></div>` : '');
    if (st === 'fail') h += tli('bad', 'تحویل ناموفق', o.failAt ? jFmt(o.failAt) : '', '<p class="d">تحویل‌گیرنده در زمان تحویل حاضر نبود یا کد تحویل و کارت ملی ارائه نشد. سفارش به <b>گالری زرپین</b> برگشت؛ برای ارسال دوباره یا تحویل حضوری با پشتیبانی هماهنگ کنید.</p><button type="button" class="dl-pill soon">تماس با پشتیبانی</button>');
    else h += tli(st === 'done' ? 'done' : 'off', 'تحویل شد', st === 'done' && o.doneAt ? jFmt(o.doneAt) : '');
    if (cx) h += tli('bad', 'سفارش توسط شما لغو شد', o.cxAt ? jFmt(o.cxAt) : '', '<p class="d">طلای این سفارش آزاد شد و هزینه ارسال و بیمه به کیف پول شما برگشت.</p>');
    h += '</ol><div class="sec-div"></div><p class="dl-sh">آدرس تحویل</p>'
      + `<div class="dl-br"><div class="l1"><b>${o.addr.title}</b><small>${adPost(o.addr)}</small></div><p>${adLine(o.addr)}</p>${st === 'done' ? `<div class="dl-when">${WD_CLOCK}<b>تحویل شده در ${o.doneAt ? jFmt(o.doneAt) : jFmt(o.ready, false)}</b></div>` : cx || st === 'fail' ? '' : `<div class="dl-when">${WD_CLOCK}<b>تحویل تا ${byLbl(o.ready)}</b></div>`}</div>`
      + '<div class="sec-div"></div><p class="dl-sh">تحویل‌گیرنده</p>' + rcpRows(o.rcp || owner())
      + (isOpenOrder(o) ? '<p class="dl-info" style="margin-top:8px">سفارش فقط به صاحب کد ملی تحویل‌گیرنده تحویل داده می‌شود.</p>' : '');
    $('#dlTrack').innerHTML = h;
    dlFoot(o, ['hold', 'prep']);
  }
  $('#dlTrack').addEventListener('click', e => { const c = e.target.closest('#adCopy'); if (!c) return; try { navigator.clipboard.writeText(c.dataset.code); } catch {} showToast(OK_ICON + '<span>کد تحویل کپی شد</span>'); });
  // mock shipped order for the test panel
  function shipMock(status){
    if (!ADDRS.length) ADDRS = ADDRS_DEMO();
    const back = ['done', 'fail'].includes(status), d = jAddDays(J_TODAY, back ? -4 : -1), sd = back ? jAddDays(J_TODAY, -2) : jAddDays(J_TODAY, status === 'prep' ? 2 : 0);
    const units = [{ b:'b1', code:code12(), dcode:dcode6() }, { b:'b1', code:code12(), dcode:dcode6() }];
    return { id:'os1', method:'ship', branch:'z1', units, date:[...d, '۱۰:۱۵'], status, ready:sd, p:24237000, grams:2, feeG:0.15, addr:{ ...ADDRS[0] }, rcp:owner(), shipFee:SHIP_BASE + insOf(2.15 * 24237000), baseFee:SHIP_BASE, insFee:insOf(2.15 * 24237000), cxAt:status === 'cx_user' ? [...J_TODAY, '۰۹:۴۰'] : null, dcode:'482910',
      doneAt:status === 'done' ? [...sd, '۱۳:۴۰'] : null, failAt:status === 'fail' ? [...sd, '۱۴:۰۵'] : null };
  }
  function openShipMock(status){ forceStake(); test.dlvShip = status; resetDlv(); syncTp(); renderDlv(); openTrack('os1'); }


  /* =====================================================================
     11) منوی حساب (navigation menu) — the profile icon in the home header
     ===================================================================== */
  Object.assign(screens, { api:$('#screenApi'), apiForm:$('#screenApiForm'), apiKeys:$('#screenApiKeys') });
  const menuModal = $('#menuModal');
  function openMenu(){ if (!state.loggedIn) return openLogin(); $('#menuModal .mn-body').scrollTop = 0; openModal(menuModal); }
  $$('[data-menu]').forEach(b => b.addEventListener('click', openMenu));
  $$('#menuModal [data-soon], #menuModal .mn-pill').forEach(b => b.addEventListener('click', () => showToast('<span>این بخش در قدم‌های بعدی طراحی می‌شود</span>')));
  $('#mnTerms').addEventListener('click', () => { const t = $('#termsModal'); if (t) openModal(t); else showToast('<span>این بخش در قدم‌های بعدی طراحی می‌شود</span>'); });
  $('#mnDark').addEventListener('click', async e => {             // dark tokens exist; the screens are not dark-ready yet
    const b = e.currentTarget; b.classList.add('on'); b.setAttribute('aria-checked', 'true');
    showToast('<span>حالت تاریک در قدم‌های بعدی فعال می‌شود</span>');
    await wait(700); b.classList.remove('on'); b.setAttribute('aria-checked', 'false');
  });
  $('#mnLogout').addEventListener('click', () => { closeModal(menuModal); stStack = []; if (state.screen !== 'home'){ go('home', true); markTabs(); } setTimeout(() => $('#logoutBtn').click(), 300); });
  $('#mnApi').addEventListener('click', () => { closeModal(menuModal); setTimeout(openApi, 180); });
  $('#mnAddr').addEventListener('click', () => { closeModal(menuModal); setTimeout(openAddrs, 180); });
  $('#mnCards').addEventListener('click', () => { closeModal(menuModal); setTimeout(openMyCards, 180); });

  /* =====================================================================
     12) مدیریت API — list · create (title + allowed IPs + OTP) · keys shown once · edit IPs (OTP) · delete (OTP)
     ===================================================================== */
  var API = { keys:[], max:3, name:'', ip:'', ips:[], noLim:false, trade:false, fresh:null, delId:null };
  const hex = n => Array.from({ length:n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  const b62 = n => Array.from({ length:n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[Math.floor(Math.random() * 57)]).join('');
  function mkKey(title, ips, trade, date){ return { id:'k' + Date.now() + Math.floor(Math.random() * 99), title, ips:[...ips], trade, key:'zp_' + hex(32), secret:b62(48), date:date || [...J_TODAY, nowHM()], used:null }; }
  function resetApi(){
    API.keys = test.apis === 'some' ? [
      Object.assign(mkKey('ربات معاملاتی', ['185.143.232.10', '185.143.232.0/24', '91.98.12.40', '5.160.218.7', '79.127.88.0/22', '185.8.172.10-185.8.172.20', '94.182.40.15'], true, [1405, 7, 21, '۱۰:۱۵']), { used:[1405, 8, 12, '۰۹:۴۲'] }),
      mkKey('داشبورد حسابداری', ['91.98.12.40'], false, [1405, 6, 30, '۱۸:۰۲']),
    ] : [];
  }
  const ipToN = ip => ip.split('.').reduce((a, x) => a * 256 + +x, 0);
  const ipOk = ip => /^(\d{1,3})(\.\d{1,3}){3}$/.test(ip) && ip.split('.').every(x => +x <= 255 && String(+x) === x);
  function ipCheck(raw){                                   // → { v } or { err }
    const v = raw.trim(); if (!v) return { err:'' };
    if (v.includes('/')){ const [ip, m] = v.split('/'); if (!ipOk(ip) || !/^\d{1,2}$/.test(m) || +m < 8 || +m > 32) return { err:'رنج CIDR معتبر نیست؛ مثل 185.143.232.0/24' }; return { v }; }
    if (v.includes('-')){ const [a, c] = v.split('-'); if (!ipOk(a) || !ipOk(c)) return { err:'بازه معتبر نیست؛ مثل 185.143.232.10-185.143.232.20' }; if (ipToN(a) >= ipToN(c)) return { err:'ابتدای بازه باید از انتهای آن کوچک‌تر باشد.' }; return { v }; }
    if (!ipOk(v)) return { err:'IP معتبر نیست؛ مثل 185.143.232.10' };
    return { v };
  }
  const ipChip = v => `<bdi dir="ltr">${v}</bdi>`;
  const maskKey = k => k.slice(0, 7) + '••••••' + k.slice(-4);
  const IP_SHOW = 4;                                       // tags visible before "+N more"
  const ipOpen = new Set();                                // cards whose IP list is expanded
  const ipTogLabel = (open, n) => open ? 'نمایش کمتر' : `${toFa(n)} مورد دیگر`;
  function ipTags(k){
    if (!k.ips.length) return `<div class="api-ips"><span>IPهای مجاز</span><div class="api-tags"><span class="api-tag open-ip">بدون محدودیت، از هر IP</span></div></div>`;
    const open = ipOpen.has(k.id), many = k.ips.length > IP_SHOW;
    const tog = !many ? '' : `<button type="button" class="api-tag more" data-ipt="${k.id}" aria-expanded="${open}">${ipTogLabel(open, k.ips.length - IP_SHOW)}</button>`;
    return `<div class="api-ips"><span>IPهای مجاز <small>(${toFa(k.ips.length)})</small></span><div class="api-tags${open ? ' open' : ''}">${k.ips.map((v, i) => `<bdi class="api-tag${i >= IP_SHOW ? ' x' : ''}" dir="ltr">${v}</bdi>`).join('')}${tog}</div></div>`;
  }
  const permText = k => k.trade ? 'خواندن، معامله' : 'خواندن';
  function renderApi(){
    const n = API.keys.length;
    $('#apiEmpty').hidden = !!n; $('#apiFull').hidden = !n; $('#screenApi .api-body').classList.toggle('is-empty', !n);
    $('#apiList').innerHTML = API.keys.map(k => `<article class="api-card" data-id="${k.id}">
      <div class="api-ct"><div class="api-ctt"><b>${k.title}</b><small>${k.trade ? 'دسترسی خواندن و معامله' : 'دسترسی خواندن'}</small></div><button type="button" class="api-more api-del" data-more="${k.id}" aria-label="حذف ${k.title}"><svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.9802 4.73047C14.3454 4.73048 17.7202 4.90202 21.0739 5.23438C21.486 5.27536 21.7867 5.64259 21.7458 6.05469C21.7048 6.46674 21.3376 6.7674 20.9255 6.72656C17.6197 6.39896 14.2946 6.23048 10.9802 6.23047C9.0255 6.23047 7.07005 6.32888 5.11496 6.52637L5.11301 6.52734L3.07297 6.72656C2.66077 6.76697 2.2941 6.4659 2.25364 6.05371C2.21322 5.64151 2.5143 5.27484 2.92649 5.23438L4.96457 5.03516C6.96942 4.83265 8.97497 4.73047 10.9802 4.73047Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M13.3093 1.25C14.2442 1.25 14.967 1.45535 15.4382 1.99805C15.8645 2.48931 15.953 3.13766 16.0193 3.54492L16.239 4.84473C16.3081 5.25313 16.0331 5.64085 15.6247 5.70996C15.2164 5.77894 14.8296 5.50306 14.7605 5.09473L14.5398 3.79492V3.79102C14.4561 3.278 14.4026 3.09341 14.3054 2.98145C14.2514 2.91929 14.0632 2.75 13.3093 2.75H10.6902C9.92407 2.75 9.74154 2.9148 9.6931 2.96973C9.60107 3.0742 9.54973 3.24971 9.4597 3.78418L9.239 5.09375C9.17041 5.50216 8.78412 5.77842 8.37572 5.70996C7.96722 5.64136 7.69188 5.2542 7.76048 4.8457L7.98021 3.53613C8.05008 3.12122 8.13791 2.46544 8.5681 1.97754C9.04216 1.43996 9.76627 1.25 10.6902 1.25H13.3093Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M18.8978 8.39219C19.311 8.41887 19.6244 8.77493 19.598 9.18809L18.9486 19.2584L18.9476 19.2623C18.9209 19.6436 18.8926 20.0652 18.8138 20.4566C18.7334 20.8558 18.592 21.2772 18.305 21.651C17.7039 22.4337 16.6799 22.7506 15.2093 22.7506H8.7894C7.31902 22.7505 6.2958 22.4336 5.69467 21.651C5.40761 21.2772 5.26627 20.8558 5.18588 20.4566C5.10705 20.0652 5.07783 19.6436 5.05112 19.2623V19.2584L4.4017 9.18809C4.37527 8.77492 4.68869 8.41887 5.1019 8.39219C5.51507 8.36576 5.87112 8.67918 5.8978 9.09239L6.54819 19.1578L6.59116 19.7057C6.60769 19.8711 6.62849 20.0212 6.65659 20.1607C6.71114 20.4314 6.7864 20.6095 6.88413 20.7369C7.05294 20.9567 7.47024 21.2505 8.7894 21.2506H15.2093C16.5287 21.2506 16.9457 20.9567 17.1146 20.7369C17.2125 20.6095 17.2885 20.4317 17.3431 20.1607C17.3993 19.8819 17.4232 19.5615 17.4515 19.1578L18.1009 9.09239C18.1276 8.67911 18.4845 8.36565 18.8978 8.39219Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M13.6599 15.75C14.0741 15.75 14.4099 16.0858 14.4099 16.5C14.4099 16.9142 14.0741 17.25 13.6599 17.25H10.3298C9.91562 17.25 9.57983 16.9142 9.57983 16.5C9.57983 16.0858 9.91562 15.75 10.3298 15.75H13.6599Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M14.4998 11.75C14.914 11.75 15.2498 12.0858 15.2498 12.5C15.2498 12.9142 14.914 13.25 14.4998 13.25H9.49976C9.08554 13.25 8.74976 12.9142 8.74976 12.5C8.74976 12.0858 9.08554 11.75 9.49976 11.75H14.4998Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></button></div>
      <div class="api-kr"><span>API Key</span><code dir="ltr">${maskKey(k.key)}</code><button type="button" class="api-copy" data-copy="${k.id}" aria-label="کپی API Key"><svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.25 12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H6.90039C5.22436 8.75 4.246 9.08994 3.66797 9.66797C3.08994 10.246 2.75 11.2244 2.75 12.9004V17.0996C2.75 18.7756 3.08994 19.754 3.66797 20.332C4.246 20.9101 5.22436 21.25 6.90039 21.25H11.0996C12.7756 21.25 13.754 20.9101 14.332 20.332C14.9101 19.754 15.25 18.7756 15.25 17.0996V12.9004ZM16.75 17.0996C16.75 18.9236 16.3895 20.3956 15.3926 21.3926C14.3956 22.3895 12.9236 22.75 11.0996 22.75H6.90039C5.07642 22.75 3.60439 22.3895 2.60742 21.3926C1.61045 20.3956 1.25 18.9236 1.25 17.0996V12.9004C1.25 11.0764 1.61045 9.60439 2.60742 8.60742C3.60439 7.61045 5.07642 7.25 6.90039 7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V17.0996Z" fill="currentColor"/> <path d="M21.25 11.0996V6.90039C21.25 5.22436 20.9101 4.246 20.332 3.66797C19.754 3.08994 18.7756 2.75 17.0996 2.75H12.9004C11.2244 2.75 10.246 3.08994 9.66797 3.66797C9.08994 4.246 8.75 5.22436 8.75 6.90039V7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V15.25H17.0996C18.7756 15.25 19.754 14.9101 20.332 14.332C20.9101 13.754 21.25 12.7756 21.25 11.0996ZM22.75 11.0996C22.75 12.9236 22.3895 14.3956 21.3926 15.3926C20.3956 16.3895 18.9236 16.75 17.0996 16.75H16C15.5858 16.75 15.25 16.4142 15.25 16V12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H8C7.58579 8.75 7.25 8.41421 7.25 8V6.90039C7.25 5.07642 7.61045 3.60439 8.60742 2.60742C9.60439 1.61045 11.0764 1.25 12.9004 1.25H17.0996C18.9236 1.25 20.3956 1.61045 21.3926 2.60742C22.3895 3.60439 22.75 5.07642 22.75 6.90039V11.0996Z" fill="currentColor"/></svg>کپی</button></div>
      ${ipTags(k)}
    </article>`).join('');
    const full = n >= API.max;
    $('#apiCap').textContent = n ? `${toFa(n)} از ${toFa(API.max)} API` : '';
    $('#apiCap').hidden = !n || full;
    $('#apiMax').hidden = !full;
    $('#apiNew').disabled = full;
  }
  function openApi(){ if (gate()) return; renderApi(); $('#screenApi .api-body').scrollTop = 0; stGo('api'); }
  $('#apiNew').addEventListener('click', () => { if (API.keys.length < API.max) openApiForm(null); });   // at the cap: inline warning + disabled button (no sheet)
  $('#apiList').addEventListener('click', e => {
    const t = e.target.closest('[data-ipt]');
    if (t){                                                // expand / collapse the IP tags, smoothly
      const id = t.dataset.ipt, box = t.closest('.api-tags'), card = box.closest('.api-card'), extra = [...box.querySelectorAll('.x')], open = !ipOpen.has(id);
      open ? ipOpen.add(id) : ipOpen.delete(id);
      const flip = () => { box.classList.toggle('open', open); t.textContent = ipTogLabel(open, extra.length); t.setAttribute('aria-expanded', open); };
      if (open){ morphHeight(card, flip); fadeIn(extra); }
      else fadeOut(extra).then(() => morphHeight(card, flip));
      return;
    }
    const c = e.target.closest('[data-copy]'), more = e.target.closest('[data-more]');
    if (c){ const k = API.keys.find(x => x.id === c.dataset.copy); try { navigator.clipboard.writeText(k.key); } catch {} return showToast(OK_ICON + '<span>API Key کپی شد</span>'); }
    if (more){ API.delId = more.dataset.more; const k = API.keys.find(x => x.id === API.delId); $('#apiDelTitle').innerHTML = `حذف کلید «<bdi>${k.title}</bdi>»`; openModal($('#apiDelModal')); }
  });
  $('#apiDelYes').addEventListener('click', () => {
    closeModal($('#apiDelModal'));
    const k = API.keys.find(x => x.id === API.delId);
    setTimeout(() => openOtpSheet({ title:'تأیید حذف API', cta:'تأیید و حذف', what:'حذف API', onVerify:() => {
      API.keys = API.keys.filter(x => x.id !== k.id); renderApi();
      showToast(OK_ICON + `<span>کلید «<bdi>${k.title}</bdi>» حذف شد</span>`); sendSms(SMS_TEXT.apiDeleted(k.title));
    } }), 220);
  });

  // ---------- create form ----------
  const afNameIn = $('#afNameIn'), afIpIn = $('#afIpIn');
  function renderForm(){
    $('#afNameVal').textContent = API.name; $('#afName').classList.toggle('has', !!API.name); 
    if (afNameIn.value !== API.name) afNameIn.value = API.name;
    $('#afIpVal').textContent = API.ip; $('#afIp').classList.toggle('has', !!API.ip);
    if (afIpIn.value !== API.ip) afIpIn.value = API.ip;
    const chk = ipCheck(API.ip), dup = chk.v && API.ips.includes(chk.v), full = API.ips.length >= 10;
    const err = API.ipErr || (dup ? 'این مورد قبلاً اضافه شده است.' : full ? 'حداکثر ۱۰ IP یا رنج می‌توانید اضافه کنید.' : '');
    $('#afIpErr').textContent = err; $('#afIpErr').hidden = !err; $('#afIp').classList.toggle('bad', !!err);
    $('#afIpAdd').disabled = !chk.v || dup || full;
    $('#afIps').innerHTML = API.ips.map((v, i) => `<span class="api-badge"><bdi dir="ltr">${v}</bdi><button type="button" data-rm="${i}" aria-label="حذف ${v}"><svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M17.4697 5.46967C17.7626 5.17678 18.2374 5.17678 18.5303 5.46967C18.8232 5.76256 18.8232 6.23732 18.5303 6.53022L13.0606 11.9999L18.5303 17.4697C18.8232 17.7626 18.8232 18.2373 18.5303 18.5302C18.2374 18.8231 17.7626 18.8231 17.4697 18.5302L12 13.0605L6.53028 18.5302C6.23738 18.8231 5.76262 18.8231 5.46973 18.5302C5.17684 18.2373 5.17684 17.7626 5.46973 17.4697L10.9395 11.9999L5.46973 6.53022C5.17684 6.23732 5.17684 5.76256 5.46973 5.46967C5.76262 5.17678 6.23738 5.17678 6.53028 5.46967L12 10.9394L17.4697 5.46967Z" fill="currentColor"/></svg></button></span>`).join('');
    $('#afBtn').disabled = !API.name.trim() || (!API.noLim && !API.ips.length);  // at least one IP, or «بدون محدودیت IP» checked
    const nl = $('#afNoLim'); nl.classList.toggle('on', API.noLim); nl.setAttribute('aria-checked', String(API.noLim));
    $('#afIp').classList.toggle('dis', API.noLim); afIpIn.disabled = API.noLim; $('#afIps').classList.toggle('dis', API.noLim);
    if (API.noLim){ $('#afIpAdd').disabled = true; $('#afIpErr').hidden = true; $('#afIp').classList.remove('bad'); }
    $('#afTrade').classList.toggle('on', API.trade); $('#afTrade').setAttribute('aria-checked', String(API.trade));
  }
  // permissions: read is fixed on; trade is the user's choice
  const toggleTrade = () => { API.trade = !API.trade; renderForm(); };
  $('#afTrade').addEventListener('click', toggleTrade);
  $('#afTrade').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); toggleTrade(); } });
  function openApiForm(){
    API.name = ''; API.ips = []; API.ip = ''; API.ipErr = ''; API.noLim = false; API.trade = false;
    renderForm(); $('#screenApiForm .api-body').scrollTop = 0; stGo('apiForm');
  }
  registerInput(afNameIn, 'alpha', k => { if (k === 'done') return closeKb(); API.name = (k === 'del' ? API.name.slice(0, -1) : API.name + k).slice(0, 30); renderForm(); });
  inputs.get(afNameIn).lang = 'fa';
  afNameIn.addEventListener('input', () => { API.name = afNameIn.value.slice(0, 30); renderForm(); });
  registerInput(afIpIn, 'alpha', k => { if (k === 'done'){ if (!API.ip) return closeKb(); addIp(); if (!API.ipErr) closeKb(); return; } API.ipErr = ''; API.ip = k === 'del' ? API.ip.slice(0, -1) : (API.ip + (k === ' ' ? '' : k)).slice(0, 33); renderForm(); });
  inputs.get(afIpIn).start = '123';
  afIpIn.addEventListener('input', () => { API.ipErr = ''; API.ip = afIpIn.value.replace(/\s/g, '').slice(0, 33); renderForm(); });
  [['afName', afNameIn], ['afIp', afIpIn]].forEach(([w, inp]) => {
    inp.addEventListener('focus', () => $('#' + w).classList.add('focused')); inp.addEventListener('blur', () => $('#' + w).classList.remove('focused'));
    $('#' + w).addEventListener('click', () => { if (inp.disabled) return; inp.focus({ preventScroll:true }); openKb(inp); });
  });
  function addIp(){
    const c = ipCheck(API.ip);
    if (!c.v){ API.ipErr = c.err || 'یک IP یا رنج وارد کنید.'; renderForm(); return shake($('#afIp')); }
    if (API.ips.includes(c.v) || API.ips.length >= 10) return;
    API.ips.push(c.v); API.ip = ''; API.ipErr = ''; renderForm();
  }
  const toggleNoLim = () => { API.noLim = !API.noLim; if (API.noLim){ closeKb(); API.ipErr = ''; } renderForm(); };
  $('#afNoLim').addEventListener('click', toggleNoLim);
  $('#afNoLim').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); toggleNoLim(); } });
  $('#afIpAdd').addEventListener('mousedown', e => e.preventDefault());
  $('#afIpAdd').addEventListener('click', addIp);
  $('#afIps').addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (!r) return; API.ips.splice(+r.dataset.rm, 1); renderForm(); });
  $('#afBtn').addEventListener('click', () => {
    if ($('#afBtn').disabled) return; closeKb();
    const btn = $('#afBtn'); setLoading(btn, true);            // no OTP for creating a key
    setTimeout(() => {
      setLoading(btn, false);
      const k = mkKey(API.name.trim(), API.noLim ? [] : API.ips, API.trade); API.keys.unshift(k); renderApi();
      showKeys(k); sendSms(SMS_TEXT.apiCreated(k.title));
    }, 900);
  });

  // ---------- keys, shown once ----------
  function showKeys(k){
    API.fresh = k;
    $('#akTitle').innerHTML = `کلید «<bdi>${k.title}</bdi>» ساخته شد`;
    $('#akKey').textContent = k.key; $('#akSecret').textContent = k.secret;
    $('#akMeta').innerHTML = `<span>دسترسی‌ها</span><ul class="ak-perms"><li>${k.trade ? 'خواندن و معامله' : 'فقط خواندن'}</li></ul><span>IPهای مجاز</span><ul>${k.ips.length ? k.ips.map(v => `<li><bdi dir="ltr">${v}</bdi></li>`).join('') : '<li class="ak-open">بدون محدودیت، از هر IP</li>'}</ul>`;
    $('#screenApiKeys .api-body').scrollTop = 0;
    if (state.screen === 'apiForm') go('apiKeys');          // replaces the form: back from here = the list
    else stGo('apiKeys');
  }
  $('#screenApiKeys').addEventListener('click', e => {
    const c = e.target.closest('[data-copy]'); if (!c || !API.fresh) return;
    try { navigator.clipboard.writeText(c.dataset.copy === 'key' ? API.fresh.key : API.fresh.secret); } catch {}
    showToast(OK_ICON + `<span>${c.dataset.copy === 'key' ? 'API Key' : 'Secret Key'} کپی شد</span>`);
  });
  const askCloseKeys = () => openModal($('#akCloseModal'));
  $('#akClose').addEventListener('click', askCloseKeys); $('#akDone').addEventListener('click', askCloseKeys);
  $('#akCloseYes').addEventListener('click', () => {
    closeModal($('#akCloseModal')); const t = API.fresh && API.fresh.title; API.fresh = null;
    renderApi(); stBack(); if (t) showToast(OK_ICON + `<span>کلید «<bdi>${t}</bdi>» آماده استفاده است</span>`);
  });

  /* =====================================================================
     10) وام با وثیقه طلا — gold-backed loan through Vancy (product flow v1, 14 Aban 1405)
     Zarpin: calculator → details → prerequisites → lock sheet (shortfall buy via THE purchase flow + OTP) → Vancy (simulated) → bank.
     Collateral = loan amount ÷ 70 % (on the loan amount, not the total repayment). Zarpin takes no fee. The user can cancel until the bank
     approves; nothing is cancelled until Vancy confirms it. Collateral is released all at once at the end (no gradual release). Locked collateral is not free gold (like a deposit) and is released automatically on
     reject / expiry / cancel / settle. Numbers the spec leaves open (Vancy fee, Zarpin fee, Gardeshgari's rate) are null → «—».
     ===================================================================== */
  Object.assign(screens, { loan:$('#screenLoan'), loanDet:$('#screenLoanDet'), 
    loans:$('#screenLoans'), loanView:$('#screenLoanView') });
  const LTV = 0.7, LN_WARN = 0.8, LN_SELL = 0.9, LN_DEADLINE_BD = 7, DASH = '—';
  // ⚠ ASSUMED numbers (placeholders until the real ones arrive): Vancy's operation fee, Zarpin's fee, early-settlement fee.
  //   Vancy fee + Zarpin fee are collected with the first installment.
  const LN_FEES = { vancy:500000, zarpinPct:0, earlyPct:0.01 };         // Zarpin: no fee at all
  const zpFee = L => Math.round(L * LN_FEES.zarpinPct / 1000) * 1000;
  const firstFees = L => LN_FEES.vancy + zpFee(L);
  const PROVIDERS = [
    // logo: a placeholder mark (initials + colour) until the banks' logo files are added
    { id:'blu',     name:'وام بلوبانک',       bank:'بلوبانک',       min:10e6, max:300e6, months:[3, 6, 12], rate:23,   type:'cash', mark:'بلو', color:'#1F6FEB' },
    { id:'gardesh', name:'وام بانک گردشگری', bank:'بانک گردشگری', min:10e6, max:100e6, months:[3, 6, 12], rate:24, type:'cash', mark:'گ',   color:'#0E8A6A' },
    { id:'saman',   name:'وام بانک سامان',   bank:'بانک سامان',   min:20e6, max:200e6, months:[6, 12],    rate:25, type:'cash', mark:'س',   color:'#2B4C9B' },
  ];
  const provOf = id => PROVIDERS.find(p => p.id === id);
  const ceil3 = x => Math.ceil(x * 1000 - 1e-6) / 1000;
  const LOCKS = ['pending', 'active'];
  const LST = { pending:['در ونسی', 'wait'], active:['فعال', 'act'], rejected:['ردشده', 'can'],
                expired:['لغو از سوی ونسی', 'can'], cancelled:['لغوشده', 'can'], settled:['تسویه‌شده', 'mat'], liquidated:['لیکوئیدشده', 'bad'] };
  const ORD = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم', 'یازدهم', 'دوازدهم'];
  const ordFa = n => ORD[n - 1] || toFa(n) + 'م';
  const rnd4 = v => Math.round(v / 1e4) * 1e4;
  const provCell = p => `<span class="ln-logo xs" style="background:${p.color}">${p.mark}</span>${p.bank} <small class="ln-sub">از طریق ونسی</small>`;
  const codeCell = c => `<bdi dir="ltr">${c}</bdi><button type="button" class="cp-btn" data-copycode="${c}" aria-label="کپی کد پیگیری"><svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.25 12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H6.90039C5.22436 8.75 4.246 9.08994 3.66797 9.66797C3.08994 10.246 2.75 11.2244 2.75 12.9004V17.0996C2.75 18.7756 3.08994 19.754 3.66797 20.332C4.246 20.9101 5.22436 21.25 6.90039 21.25H11.0996C12.7756 21.25 13.754 20.9101 14.332 20.332C14.9101 19.754 15.25 18.7756 15.25 17.0996V12.9004ZM16.75 17.0996C16.75 18.9236 16.3895 20.3956 15.3926 21.3926C14.3956 22.3895 12.9236 22.75 11.0996 22.75H6.90039C5.07642 22.75 3.60439 22.3895 2.60742 21.3926C1.61045 20.3956 1.25 18.9236 1.25 17.0996V12.9004C1.25 11.0764 1.61045 9.60439 2.60742 8.60742C3.60439 7.61045 5.07642 7.25 6.90039 7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V17.0996Z" fill="currentColor"/> <path d="M21.25 11.0996V6.90039C21.25 5.22436 20.9101 4.246 20.332 3.66797C19.754 3.08994 18.7756 2.75 17.0996 2.75H12.9004C11.2244 2.75 10.246 3.08994 9.66797 3.66797C9.08994 4.246 8.75 5.22436 8.75 6.90039V7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V15.25H17.0996C18.7756 15.25 19.754 14.9101 20.332 14.332C20.9101 13.754 21.25 12.7756 21.25 11.0996ZM22.75 11.0996C22.75 12.9236 22.3895 14.3956 21.3926 15.3926C20.3956 16.3895 18.9236 16.75 17.0996 16.75H16C15.5858 16.75 15.25 16.4142 15.25 16V12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H8C7.58579 8.75 7.25 8.41421 7.25 8V6.90039C7.25 5.07642 7.61045 3.60439 8.60742 2.60742C9.60439 1.61045 11.0764 1.25 12.9004 1.25H17.0996C18.9236 1.25 20.3956 1.61045 21.3926 2.60742C22.3895 3.60439 22.75 5.07642 22.75 6.90039V11.0996Z" fill="currentColor"/></svg></button>`;
  const loanCode = () => 'ZL' + String(Math.floor(10000000 + Math.random() * 89999999));
  const LIVE = ['pending', 'active'];
  const liveLoan = () => LN && LN.loans.find(l => LIVE.includes(l.status));
  const ICON_BANK = '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5 12 4l9 5.5"/><path d="M4.5 10v8M9 10v8M15 10v8M19.5 10v8"/><path d="M3 20.5h18"/></svg>';
  // weekdays: business days skip Thursday & Friday (spec: 14 Aban + 7 business days = 24 Aban)
  const DOW0 = new Date().getDay();
  const jDow = j => (((DOW0 + jIdx(j) - jIdx(J_TODAY)) % 7) + 7) % 7;
  const addBizDays = (j, n) => { let d = j; while (n > 0){ d = jAddDays(d, 1); const w = jDow(d); if (w !== 4 && w !== 5) n--; } return d; };
  const jAddM = ([y, m, d], n) => { const t = y * 12 + (m - 1) + n, yy = Math.floor(t / 12), mm = t - yy * 12 + 1; return [yy, mm, Math.min(d, daysIn(yy, mm))]; };
  const pmt = (L, rate, n) => rate == null ? null : Math.floor(L * (rate / 1200) / (1 - Math.pow(1 + rate / 1200, -n)) / 100) * 100;
  const balAfter = (l, k) => l.rate == null ? l.amount * (1 - k / l.months)
    : Math.max(0, l.amount * Math.pow(1 + l.rate / 1200, k) - l.inst * (Math.pow(1 + l.rate / 1200, k) - 1) / (l.rate / 1200));
  const TD = n => n == null ? DASH : T_(n);
  const DASH_T = '<span class="ln-sub">' + DASH + '</span>';

  var LN = null;                                                   // var: freeGold() may ask before this module has run
  function loanGold(){ return LN ? LN.loans.filter(l => LOCKS.includes(l.status)).reduce((s, l) => s + l.grams, 0) : 0; }
  const LQ = { prov:'blu', raw:'', months:12, consent:false, req:'' };


  /* ---------- shared loan pieces: hero (image + amount), unified check marks ---------- */
  const LN_IMG = () => $('#walGold img').src;
  function loanHero(p, L, sub, label = 'مبلغ وام'){
    return `<div class="lx-hero"><span class="lx-glow"></span><img src="${LN_IMG()}" alt=""><span class="lx-logo" style="background:${p.color}">${p.mark}</span></div>
      <div class="lx-amt"><small>${label}</small><b>${fmtNum(L)} <span>تومان</span></b><em>${sub}</em></div>`;
  }
  // one check mark for the whole app: green disc + white tick (same as the toast / timeline «done»), pops in
  const CK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5"/></svg>';
  const EX = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 6.5v7M12 17.5v.01"/></svg>';

  /* ---------- L1 calculator ---------- */
  function lnCalc(){
    const p = provOf(LQ.prov), L = +LQ.raw || 0, px = MARKET.gold.v, free = freeGold();
    const maxBy = Math.min(p.max, Math.floor(free * px * LTV / 1e6) * 1e6);
    let err = '';
    if (LQ.raw && L < p.min) err = `حداقل مبلغ وام ${p.bank}: ${MIL(p.min)} تومان`;
    else if (L > p.max) err = `سقف وام ${p.bank}: ${MIL(p.max)} تومان`;
    const valid = !!LQ.raw && !err, grams = L ? ceil3(L / LTV / px) : 0;
    const short = valid && grams > free + 1e-9 ? ceil3(grams - free) : 0;
    const inst = valid ? pmt(L, p.rate, LQ.months) : null;
    return { p, L, px, free, maxBy, err, valid, grams, short, inst, months:LQ.months, interest: inst != null ? inst * LQ.months - L : null };
  }
  const lnInput = $('#lnInput');
  function renderLoan(){
    const c = lnCalc();
    // «حداکثر» = the most the user's free gold covers (within this provider's range); tap = fill it in
    const canMax = c.maxBy >= c.p.min;
    $('#lnCap').innerHTML = canMax ? `با موجودی شما تا <b>${MIL(c.maxBy)} تومان</b>` : '';
    $('#lnCap').disabled = !canMax; $('#lnCap').hidden = !canMax; $('#lnCap').classList.toggle('on', canMax && +LQ.raw === c.maxBy);
    if (!$('#lnProvs').children.length || $('#lnProvs').dataset.on !== LQ.prov){
      $('#lnProvs').dataset.on = LQ.prov;
      $('#lnProvs').innerHTML = PROVIDERS.map(p => `<button type="button" class="ln-prov${p.id === LQ.prov ? ' on' : ''}" data-p="${p.id}" role="radio" aria-checked="${p.id === LQ.prov}">
        <span class="ln-ptop"><span class="ln-logo" style="background:${p.color}">${p.mark}</span><em class="ln-tag">نقدی</em></span>
        <span class="ln-pt"><b>${p.name}</b><small>از طریق ونسی</small></span><span class="ln-range">${toFa(p.min / 1e6)} تا ${toFa(p.max / 1e6)} میلیون تومان</span></button>`).join('');
    }
    $('#lnVal').textContent = fmtRaw(LQ.raw); if (lnInput.value !== LQ.raw) lnInput.value = LQ.raw;
    const msg = c.err || LQ.req;
    $('#lnHint').textContent = msg || `بین ${MIL(c.p.min)} تا ${MIL(c.p.max)} تومان`; $('#lnHint').classList.toggle('bad', !!msg);
    $('#lnCard').classList.toggle('bad', !!msg);
    lnDots();
    const sl = $('#lnSlider'); sl.min = c.p.min; sl.max = c.p.max; sl.value = Math.min(c.p.max, Math.max(c.p.min, c.L || c.p.min));
    sl.style.setProperty('--fill', (c.L ? (sl.value - c.p.min) / (c.p.max - c.p.min) * 100 : 0) + '%');
    $('#lnMonths').innerHTML = c.p.months.map(m => `<button type="button" data-m="${m}" class="${m === LQ.months ? 'on' : ''}">${toFa(m)} ماه</button>`).join('');
    $('#lnColl').textContent = c.valid ? g3(c.grams) : DASH;
    $('#lnInst').textContent = c.valid ? TD(c.inst) : DASH;
  }
  // skeleton on the live numbers while the quote «loads» after any change (amount · provider · months)
  let lnSkT = null;
  function lnSkel(){ const els = [$('#lnColl'), $('#lnInst')]; els.forEach(e => e.classList.add('skel')); clearTimeout(lnSkT); lnSkT = setTimeout(() => els.forEach(e => e.classList.remove('skel')), 700); }
  let lnTypeT = 0;   // typing: the numbers re-quote 1s after the last key · slider: when the thumb is released
  function lnSet(r, how){ LQ.raw = r; LQ.req = ''; renderLoan(); clearTimeout(lnTypeT); if (!LQ.raw) return; if (how === 'type') lnTypeT = setTimeout(lnSkel, 1000); else if (how !== 'drag') lnSkel(); }
  registerInput(lnInput, 'num', k => lnSet(typeInto(LQ.raw, k, false, 9), 'type'));
  lnInput.addEventListener('input', () => lnSet(cleanNum(lnInput.value, false, 9), 'type'));
  lnInput.addEventListener('focus', () => { $('#lnCard').classList.add('focused'); $('#lnNum').classList.add('focused'); });
  lnInput.addEventListener('blur',  () => { $('#lnCard').classList.remove('focused'); $('#lnNum').classList.remove('focused'); });
  $('#lnCard').addEventListener('click', e => { if (!e.target.closest('input')){ lnInput.focus({ preventScroll:true }); openKb(lnInput); } });
  $('#lnCap').addEventListener('click', () => { closeKb(); const c = lnCalc(); if (c.maxBy >= c.p.min){ lnSet(String(c.maxBy)); $('#lnVal').animate([{ opacity:.3, transform:'translateY(4px)' }, { opacity:1, transform:'none' }], { duration:msOf('--dur-base'), easing:tok('--ease-out') }); } });
  $('#lnSlider').addEventListener('input', e => { closeKb(); lnSet(String(Math.round(+e.target.value / 1e6) * 1e6), 'drag'); });
  $('#lnSlider').addEventListener('change', () => { if (LQ.raw) lnSkel(); });   // thumb released
  function lnDots(){ const w = $('#lnProvs'), n = w.children.length, max = w.scrollWidth - w.clientWidth; const i = max > 0 ? Math.round(Math.abs(w.scrollLeft) / max * (n - 1)) : 0;
    if ($('#lnDots').children.length !== n) $('#lnDots').innerHTML = '<i></i>'.repeat(n); $$('#lnDots i').forEach((d, k) => d.classList.toggle('on', k === i)); }
  $('#lnProvs').addEventListener('scroll', lnDots, { passive:true });
  $('#lnProvs').addEventListener('click', e => { const b = e.target.closest('.ln-prov'); if (b) b.scrollIntoView({ behavior:'smooth', inline:'center', block:'nearest' }); });
  $('#lnProvs').addEventListener('click', e => { const b = e.target.closest('.ln-prov'); if (!b) return; closeKb(); LQ.prov = b.dataset.p; const p = provOf(LQ.prov); if (!p.months.includes(LQ.months)) LQ.months = p.months[p.months.length - 1]; renderLoan(); if (LQ.raw) lnSkel(); });
  $('#lnMonths').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; closeKb(); LQ.months = +b.dataset.m; renderLoan(); if (LQ.raw) lnSkel(); });
  $('#lnBtn').addEventListener('click', () => {
    const c = lnCalc();
    if (!LQ.raw || c.err){ if (!LQ.raw) LQ.req = 'مبلغ وام را وارد کنید.'; renderLoan(); shake($('#lnCard')); lnInput.focus({ preventScroll:true }); return openKb(lnInput); }
    closeKb(); LN.draft = { prov:LQ.prov, raw:LQ.raw, months:LQ.months }; renderLoanHome();
    renderLoanDet(); $('#ldBody').scrollTop = 0; stGo('loanDet');
  });

  /* ---------- L2 details ---------- */
  const estStart = () => jAddDays(J_TODAY, 7);                     // estimated disbursement → installment dates are estimates
  function schedRows(c, start, l){
    let h = '';
    for (let i = 1; i <= c.months; i++){
      const amt = c.inst == null ? DASH : fmtNum(c.inst + (i === 1 ? firstFees(c.L) : 0));
      let st = '';
      if (l){
        const ded = (l.deducted || []).find(d => d.n === i);
        st = i <= l.paid ? (ded ? '<em class="dp-badge bad ln-st">کسر از وثیقه</em>' : '<em class="dp-badge act ln-st">پرداخت شد</em>') : i === l.paid + 1 ? '<em class="dp-badge wait ln-st">قسط بعدی</em>' : '';
      }
      h += `<div class="ln-tr${l && i <= l.paid ? ' paid' : ''}"><span>قسط ${toFa(i)}</span><span>${st || jFmt(jAddM(start, i))}</span><b>${amt}${i === 1 ? ' <small>(با هزینه‌ها)</small>' : ''}</b></div>`;
    }
    return h;
  }
  function renderLoanDet(){
    const c = lnCalc(), p = c.p, ff = firstFees(c.L);
    let h = loanHero(p, c.L, `${toFa(c.months)} ماهه · ${p.name}`);
    h += '<div class="lx-rows">' + srow('تأمین‌کننده', provCell(p)) + srow('قسط ماهانه', TD(c.inst))
      + srow('وثیقه طلا', `${g3(c.grams)} <small class="ln-sub">≈ ${T_(c.grams * c.px)}</small>`) + '</div>';
    h += '<div class="sec-div"></div><div class="lx-card"><div class="lx-h">هزینه‌ها</div>'
      + srow(`سود بانک <small class="ln-sub">${p.rate == null ? DASH : pctFa(p.rate) + ' سالانه'}</small>`, TD(c.interest))
      + srow('هزینه عملیات ونسی <small class="ln-sub">با قسط اول</small>', T_(LN_FEES.vancy))
      + srow('کارمزد زرپین', '<span class="lx-free">رایگان</span>')
      + srow('مجموع بازپرداخت', c.inst == null ? DASH : T_(c.inst * c.months + ff), 'total') + '</div>';
    h += `<div class="sec-div"></div><div class="lx-schedw"><button type="button" class="lx-link" id="ldSched" aria-expanded="false"><span><b>جدول اقساط</b><small>${toFa(c.months)} قسط · تاریخ‌ها پس از واریز قطعی می‌شوند</small></span><i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></i></button>
      <div class="lx-sched" id="ldTable" hidden><div class="ln-table">${schedRows(c, estStart())}</div></div></div>`;
    h += `<div class="sec-div"></div><div class="lx-card"><div class="lx-h">مسیر دریافت</div>${routeSteps(p, 0)}</div>`;
    h += '<ul class="ln-rules"><li>اگر قسطی پرداخت نشود، معادل همان قسط از طلای وثیقه کسر می‌شود.</li><li>وثیقه تا پایان وام قفل است و با پرداخت همه اقساط، یکجا آزاد می‌شود.</li><li>اگر ارزش وثیقه به حد فروش برسد، وثیقه فروخته و وام بسته می‌شود.</li></ul>';
    $('#ldBody').innerHTML = h;
  }
  $('#ldBody').addEventListener('click', e => {
    const b = e.target.closest('#ldSched'); if (!b) return;
    const t = $('#ldTable'), open = t.hidden;
    morphHeight(b.parentElement, () => { t.hidden = !open; b.setAttribute('aria-expanded', open); b.classList.toggle('open', open); });
    if (open){ fadeIn([...t.querySelectorAll('.ln-tr')].slice(0, 8), 20); setTimeout(() => b.scrollIntoView({ block:'start', behavior:'smooth' }), 60); }
  });
  $('#ldBtn').addEventListener('click', () => { if (test.kyc !== '1') return openKycSheet(openLock); openLock(); });   // not verified → KYC sheet here, then the lock sheet

  /* ---------- L3 prerequisites, route, consent ---------- */
  function routeSteps(p, at){                                      // at = index of the current step (0 … 3)
    const S_ = [['ثبت درخواست', 'زرپین'], ['قفل وثیقه', 'زرپین · با تأیید شما'], ['احراز و تأیید بانک', `ونسی · ${p.bank}`], ['دریافت وام', 'واریز به حساب شما']];
    return '<ol class="ln-steps">' + S_.map(([t, s_], i) => `<li class="${i < at ? 'done' : i === at ? 'now' : 'wait'}" style="--i:${i}"><span class="ln-sn">${i < at ? CK : toFa(i + 1)}</span><div><b>${t}</b><small>${s_}</small></div></li>`).join('') + '</ol>';
  }

  /* ---------- L4 lock sheet: price window 1 (fixed price until confirm), shortfall buy, OTP ---------- */
  let LK = null;
  function lkRecalc(){ LK.grams = ceil3(LK.L / LTV / LK.px); const free = freeGold(); LK.fromW = Math.min(free, LK.grams); LK.short = ceil3(Math.max(0, LK.grams - free)); }
  function openLock(){
    const c = lnCalc(); LK = { ...c, px:MARKET.gold.v, bought:0, moved:false, movedFrom:null, deadline:addBizDays(J_TODAY, LN_DEADLINE_BD) };
    lkRecalc(); renderLock(); openModal($('#lnLockModal'));
  }
  const lkPay = () => LK.short * LK.px * (1 + fee());
  function renderLock(){
    let h = srow('وثیقه لازم', g3(LK.grams)) + srow('از موجودی شما', g3(LK.fromW));
    if (LK.bought) h += srow('خرید کسری', `${g3(LK.bought)} <small class="ln-sub">خریداری شد ✓</small>`);
    if (LK.short) h += srow('خرید کسری', g3(LK.short));
    h += srow('قیمت هر گرم', T_(LK.px));
    if (LK.short) h += srow('کارمزد خرید', fee() ? T_(LK.short * LK.px * fee()) : 'رایگان');
    h += srow('مبلغ پرداخت', LK.short ? T_(lkPay()) : '۰ تومان', 'total');
    $('#lkRows').innerHTML = h;
    $('#lkWarn span').innerHTML = 'با تأیید، وثیقه قفل می‌شود و به ونسی می‌روید. اگر ونسی درخواست را رد یا لغو کند، وثیقه یکجا آزاد می‌شود و طلای خریده‌شده به‌صورت طلا در کیف پول شما می‌ماند.';
    $('#lkMoved').hidden = LK.movedFrom == null;
    if (LK.movedFrom != null) $('#lkMoved span').textContent = `قیمت طلا تغییر کرد؛ وثیقه از ${g3(LK.movedFrom)} به ${g3(LK.grams)} تغییر کرد.`;
    $('#lkBtn .label').textContent = LK.short ? `خرید ${g3(LK.short)} طلا` : 'تأیید و قفل وثیقه';
  }
  $('#lkBtn').addEventListener('click', async () => {
    // the quote was valid for ~10 minutes; at confirmation the price is checked once (test panel: «قیمت لحظه تأیید»)
    if (test.loanPx === 'moved' && !LK.moved){
      const before = LK.grams; LK.moved = true; LK.px = Math.round(LK.px * 0.996 / 1000) * 1000; lkRecalc();
      if (LK.grams !== before){ LK.movedFrom = before; renderLock(); return shake($('#lkMoved')); }
    }
    if (LK.short){
      closeModal($('#lnLockModal'));
      const g = LK.short;
      const make = () => { const p = LK.px, f = fee(), toman = g * p * (1 + f), w = wallet();
        return { grams:g, toman, feeT:g * p * f, p, f, buy:true, topup:toman > w.toman, custom:false, wallet:w.toman, onDone:afterShortBuy, stake:true }; };
      return setTimeout(() => openShort({ g:LK.grams, free:LK.fromW, short:g }, 'وثیقه', 'وثیقه را قفل کنید', () => openConfirm(make)), 280);   // sheet first, then THE purchase flow
    }
    setLoading($('#lkBtn'), true); await wait(900); setLoading($('#lkBtn'), false); closeModal($('#lnLockModal'));
    setTimeout(lockLoan, 220);
  });
  function afterShortBuy(){                                        // «ادامه» on the purchase result → back to the same sheet
    LK.bought = f3(LK.bought + LK.short); lkRecalc(); renderLoan(); renderTotals();
    go('loanDet', true); setTimeout(() => { renderLock(); openModal($('#lnLockModal')); }, 420);
  }
  function lockLoan(){
    const p = LK.p;
    const l = { id:'ln' + (LN.seq++), code:loanCode(), prov:p.id, amount:LK.L, months:LK.months, rate:p.rate, inst:LK.inst, grams:LK.grams, px:LK.px, bought:LK.bought,
      status:'pending', lockedAt:[...J_TODAY, nowHM()], deadline:LK.deadline, paid:0, deducted:[], added:[] };
    LN.loans.unshift(l); LN.draft = null; LN.cur = l;
    sendSms(SMS_TEXT.loanLock(l));
    LQ.raw = ''; renderLoan(); refreshLoanUI();
    openVancy(l);                                                   // locked the moment it is sent to Vancy
  }

  /* ---------- L5 Vancy: the user leaves the app (real Vancy), comes back → «وام‌های من» shows where the request stands ---------- */
  function toVancy(after){
    $('#rdSpin img').src = $('#brSpin img').src;
    stGo('redir');
    setTimeout(() => {
      if (state.screen !== 'redir') return;
      showToast('<span>در نسخه واقعی، اینجا ونسی باز می‌شود</span>');
      after ? after() : stBack();
    }, 2400);
  }
  function openVancy(l){
    LN.cur = l; renderLoanHome();
    toVancy(() => { stStack = ['home']; LN.cur = l; lvTab = 'det'; $('#screenLoanView .title').textContent = 'وام'; renderLoanView(); go('loanView'); });
  }
  /* ---------- L6 my loans ---------- */
  function loanMeta(l){
    const p = provOf(l.prov);
    if (l.status === 'pending') return `ادامه در ونسی · ${g3(l.grams)} قفل`;
    if (l.status === 'liquidated') return `وثیقه فروخته شد · ${g3(l.left)} به کیف پول برگشت`;
    if (l.status === 'active') return l.paid >= l.months ? 'همه اقساط پرداخت شد' : `قسط بعدی ${jFmt(jAddM(l.disbursedAt, l.paid + 1), false)} · ${TD(l.inst)}`;
    return `وثیقه آزاد شد${l.endedAt ? ' · ' + jFmt(l.endedAt, false) : ''}`;
  }
  function renderLoans(){
    const empty = !LN.loans.length;
    $('#lnList').hidden = empty; $('#lnEmpty').hidden = !empty; $('#lnFoot').hidden = empty || !!liveLoan(); $('#lnListWrap').classList.toggle('is-empty', empty);
    $('#lnList').innerHTML = LN.loans.map(l => { const [st, cls] = LST[l.status], H = l.status === 'active' ? healthOf(l) : null;
      return `<button type="button" class="dp-card" data-id="${l.id}"><div class="dp-top"><b>${fmtNum(l.amount)} تومان · ${provOf(l.prov).bank}</b><span class="dp-badge ${cls}">${st}</span></div><div class="dp-meta"><span>${loanMeta(l)}</span><span>${toFa(l.months)} ماهه</span></div>`
        + (H ? `<div class="dp-health ${H.st}"><i></i><b>${H.st === 'warn' ? 'در حد هشدار' : 'وثیقه سالم'}</b><span>ارزش وثیقه ${T_(rnd4(H.val))}</span></div>` : '') + '</button>'; }).join('');
  }
  $('#lnList').addEventListener('click', e => { const c = e.target.closest('.dp-card'); if (c) openLoanView(LN.loans.find(l => l.id === c.dataset.id)); });
  $('#lnNew').addEventListener('click', () => openCalc(true));
  $('#lnEmptyNew').addEventListener('click', () => openCalc(true));

  /* ---------- L7 one loan, every status ---------- */
  let lvTab = 'det';
  function openLoanView(l, asSection = false){ LN.cur = l; lvTab = 'det'; $('#screenLoanView .title').textContent = asSection ? 'وام' : 'جزئیات وام'; renderLoanView(); $('#lvBody').scrollTop = 0; stGo('loanView');
    if (l.status === 'active' && l.first && !gtSeen) setTimeout(() => { if (state.screen === 'loanView' && !document.querySelector('.modal.open')) openTour(); }, 900); }
  // debt ÷ collateral value. Test panel «سلامت وثیقه» forces a ratio; adding collateral lowers it in proportion (g0 = grams when forced)
  function healthOf(l){
    const debt = balAfter(l, l.paid);
    const forced = test.loanHealth === 'warn' ? 0.84 : test.loanHealth === 'sell' ? 0.93 : 0;
    if (forced && l.g0 == null) l.g0 = l.grams;
    const ratio = forced ? forced * l.g0 / l.grams : debt / (l.grams * MARKET.gold.v);
    const pxNow = debt / (l.grams * ratio);                        // the gold price that gives this ratio (demo)
    return { debt, ratio, pxNow, val:l.grams * pxNow, warnV:debt / LN_WARN, sellV:debt / LN_SELL, st: ratio >= LN_SELL ? 'bad' : ratio >= LN_WARN ? 'warn' : 'ok' };
  }
  /* hero gauge: the collateral's value in toman on a 220° arc. 0 = value equals the debt, 1 = twice the debt.
     Zones: sale (red) · warning (amber) · healthy. A tail runs from the value at disbursement (70 %) to now, then the marker pops. */
  // the arc alone (shared by the loan page and the guide). 0 = value equals the debt, 1 = twice the debt; zones: sale · warning · healthy.
  // A tail runs from the value at disbursement (70 %) to now, then the marker pops. Right after disbursement there is no tail — just the marker.
  function gaugeSvg(ratio, startLabel = 'شروع وام'){
    const cx = 160, cy = 120, R = 120, SW = 220, A0 = 160;
    const tOf = r => Math.max(0, Math.min(1, (1 / r - 1 / LN_SELL) / (2 - 1 / LN_SELL)));   // 0 = the sale point (a point, not a range)
    const ang = t => (A0 + SW * t) * Math.PI / 180;
    const P = (t, r = R) => [cx + r * Math.cos(ang(t)), cy - r * Math.sin(ang(t))];
    const f1 = v => v.toFixed(1);
    const arc = (a, b, r = R) => { const [x1, y1] = P(a, r), [x2, y2] = P(b, r); return `M${f1(x1)} ${f1(y1)} A${r} ${r} 0 ${Math.abs(b - a) * SW > 180 ? 1 : 0} ${b > a ? 0 : 1} ${f1(x2)} ${f1(y2)}`; };
    const tS = tOf(LN_SELL), tW = tOf(LN_WARN), tN = tOf(ratio), t0 = tOf(LTV);
    let ticks = '';
    for (let i = 0; i <= 64; i++){ const t = i / 64, mj = i % 8 === 0, [x1, y1] = P(t, R - 13), [x2, y2] = P(t, R - (mj ? 23 : 18)); ticks += `<line${mj ? ' class="mj"' : ''} x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`; }
    const [sx, sy] = P(t0), [mx, my] = P(tN), [lx, ly] = P(t0, R + 22), [qx, qy] = P(0), [ql, qm] = P(0, R + 26);
    return `<svg viewBox="0 0 320 272" aria-hidden="true">
        <path class="lh-track" d="${arc(0, 1)}"/><path class="lh-zone warn" d="${arc(0, tW)}"/><path class="lh-zone bad" d="${arc(0, .035)}"/>
        <g class="lh-ticks">${ticks}</g>
        ${Math.abs(tN - t0) > .004 ? `<path class="lh-tail" pathLength="1" d="${arc(t0, tN)}"/>` : ''}
        <circle class="lh-start" cx="${f1(sx)}" cy="${f1(sy)}" r="5"/>
        <g class="lh-mark"><circle cx="${f1(mx)}" cy="${f1(my)}" r="10"/></g>
        <g class="lh-cap"><text x="${f1(lx)}" y="${f1(ly + 4)}">${startLabel}</text></g>
      </svg>`;
  }
  const LH_WORD = { ok:'وضعیت سالم', warn:'در حد هشدار', bad:'فروش وثیقه' };
  function heroGauge(l, H){
    return `<div class="lh ${H.st}"><div class="lh-g">${gaugeSvg(H.ratio)}
      <div class="lh-in"><button type="button" class="lh-lbl" data-lv="tour" aria-label="ارزش طلای وثیقه — راهنمای نمودار"><span>ارزش طلای وثیقه</span><i class="lh-info"><svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21.25 12C21.25 6.91421 17.0858 2.75 12 2.75C6.91421 2.75 2.75 6.91421 2.75 12C2.75 17.0858 6.91421 21.25 12 21.25C17.0858 21.25 21.25 17.0858 21.25 12ZM22.75 12C22.75 17.9142 17.9142 22.75 12 22.75C6.08579 22.75 1.25 17.9142 1.25 12C1.25 6.08579 6.08579 1.25 12 1.25C17.9142 1.25 22.75 6.08579 22.75 12Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M11.25 13V8C11.25 7.58579 11.5858 7.25 12 7.25C12.4142 7.25 12.75 7.58579 12.75 8V13C12.75 13.4142 12.4142 13.75 12 13.75C11.5858 13.75 11.25 13.4142 11.25 13Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M12.0034 15C12.5557 15 13.0034 15.4477 13.0034 16C13.0034 16.5523 12.5557 17 12.0034 17H11.9946C11.4423 17 10.9946 16.5523 10.9946 16C10.9946 15.4477 11.4423 15 11.9946 15H12.0034Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg></i></button><b>${fmtNum(rnd4(H.val))}</b><span class="u">تومان</span><span class="lh-st"><i></i>${LH_WORD[H.st]}</span><span class="lh-pill">${g3(l.grams)} طلای ۱۸ عیار</span></div></div>
      <p class="lh-px">قیمت هر گرم طلا: ${T_(H.pxNow)}</p></div>`
      + (H.st === 'warn' ? `<div class="snack warn lh-warnbox">${WARN_SVG}<span>ارزش وثیقه به حد هشدار رسیده است. برای جلوگیری از فروش وثیقه، وثیقه را افزایش دهید.</span></div>` : '')
      + `<div class="sec-div"></div><div class="lx-rows lh-rows">`
      + srow(`<span class="tip-k" data-tip="اگر ارزش وثیقه به این مبلغ برسد، وام در حد هشدار است: پیامک می‌گیرید و با افزایش وثیقه، وام به وضعیت سالم برمی‌گردد.">حد هشدار${INFO_I}</span>`, T_(rnd4(H.warnV)))
      + srow(`<span class="tip-k" data-tip="اگر ارزش وثیقه به این مبلغ برسد، وثیقه فروخته می‌شود، بدهی وام تسویه و وام بسته می‌شود و باقی‌مانده طلا به کیف پول شما برمی‌گردد.">حد فروش${INFO_I}</span>`, T_(rnd4(H.sellV)))
      + `</div><button type="button" class="lh-help" data-lv="guide">اگر به حد هشدار برسم چه کنم؟ <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg></button>`;
  }
  /* first look at an active loan → a 3-step guide: one sample gauge per state («if it looks like this, it means …») */
  var gtSeen = false, gtStep = 0;
  const GT = [
    ['ok',   0.62, 'وام شما سالم است', 'نقطه نشان می‌دهد ارزش وثیقه الان کجاست و خط، تغییر آن از «شروع وام» تا امروز. وقتی وام تازه فعال شده، فقط نقطه را می‌بینید. تا وقتی نقطه بیرون از محدوده نارنجی است، کاری لازم نیست.'],
    ['warn', 0.84, 'وام در حد هشدار است', 'قیمت طلا پایین آمده و نقطه به محدوده نارنجی رسیده. پیامک هشدار می‌گیرید؛ با افزایش وثیقه، وام به وضعیت سالم برمی‌گردد.'],
    ['bad',  0.93, 'وثیقه فروخته می‌شود', 'اگر نقطه به بخش قرمز ابتدای نمودار (حد فروش) برسد، وثیقه فروخته می‌شود، بدهی تسویه و وام بسته می‌شود. باقی‌مانده طلا به کیف پول شما برمی‌گردد.'],
  ];
  function renderTour(){
    const [st, r, t, d] = GT[gtStep];
    $('#gtStage').innerHTML = `<div class="lh ${st} gt-g"><div class="lh-g">${gaugeSvg(r)}<div class="lh-in"><span class="lh-st"><i></i>${LH_WORD[st]}</span></div></div></div><h3 class="gt-t">${t}</h3><p class="gt-d">${d}</p>`;
    $$('#gtDots i').forEach((x, i) => x.classList.toggle('on', i === gtStep));
    $('#gtNext .label').textContent = gtStep === GT.length - 1 ? 'متوجه شدم' : 'بعدی';
  }
  function openTour(){ gtSeen = true; gtStep = 0; renderTour(); openModal($('#lnTourModal')); }
  $('#gtNext').addEventListener('click', () => {
    if (gtStep === GT.length - 1) return closeModal($('#lnTourModal'));
    const el = $('#gtStage'), d = msOf('--dur-base'), e = tok('--ease-out');
    el.animate([{ opacity:1, transform:'none' }, { opacity:0, transform:'translateX(16px)' }], { duration:d, easing:e }).finished.then(() => {
      gtStep++; renderTour(); el.animate([{ opacity:0, transform:'translateX(-16px)' }, { opacity:1, transform:'none' }], { duration:d, easing:e });
    });
  });
  function lvPanel(l, H){
    const p = provOf(l.prov), [st, cls] = LST[l.status], done = l.paid >= l.months;
    if (lvTab === 'hist') return lvHist(l);
    if (lvTab === 'inst') return `<p class="lv-isum">${toFa(l.paid)} از ${toFa(l.months)} قسط پرداخت شده${done ? '' : ` · قسط بعدی ${jFmt(jAddM(l.disbursedAt, l.paid + 1), false)}`}</p><div class="ln-table">${schedRows({ months:l.months, inst:l.inst, L:l.amount }, l.disbursedAt, l)}</div>`;
    return '<div class="lx-rows">' + srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`) + srow('کد پیگیری', codeCell(l.code)) + srow('مبلغ وام', T_(l.amount)) + srow('تأمین‌کننده', provCell(p))
      + srow('مانده بدهی', T_(H.debt)) + srow('قسط ماهانه', TD(l.inst)) + srow('مدت', `${toFa(l.months)} ماه`) + srow('وثیقه', g3(l.grams)) + srow('تاریخ واریز', jFmt(l.disbursedAt)) + '</div>'
;
  }
  // collateral history: every change to the locked gold, newest first
  function lvHist(l){
    const ded = l.deducted || [], add = l.added || [], sum = a => a.reduce((t, x) => t + x.g, 0);
    const g0 = f3(l.grams + sum(ded) - sum(add) + (l.sold || 0));
    const ev = [{ d:l.lockedAt, t:'قفل وثیقه', s:'ارسال درخواست به ونسی', v:`+${g3(g0)}`, c:'in' }];
    if (l.disbursedAt) ev.push({ d:l.disbursedAt, t:'واریز وام', s:`${T_(l.amount)} به حساب ${provOf(l.prov).bank}`, v:'', c:'' });
    add.forEach(a => ev.push({ d:a.date, t:'افزایش وثیقه', s:'از کیف پول طلا', v:`+${g3(a.g)}`, c:'in' }));
    ded.forEach(a => ev.push({ d:a.date, t:'کسر از وثیقه', s:`قسط ${ordFa(a.n)} پرداخت نشد`, v:`−${g3(a.g)}`, c:'out' }));
    if (l.sold) ev.push({ d:l.endedAt, t:'فروش وثیقه', s:'رسیدن به حد فروش', v:`−${g3(l.sold)}`, c:'out' });
    const key = d => (d[0] * 400 + d[1] * 32 + d[2]);
    ev.sort((a, b) => key(b.d) - key(a.d));
    return `<p class="lv-isum">وثیقه فعلی: ${g3(l.grams)}</p><div class="lv-hist">` + ev.map(e => `<div class="lv-ev"><span><b>${e.t}</b><small>${e.s} · ${jFmt(e.d, false)}</small></span>${e.v ? `<em class="${e.c}">${e.v}</em>` : ''}</div>`).join('') + '</div>';
  }
  function renderLoanView(){
    const l = LN.cur; if (!l) return;
    const p = provOf(l.prov), [st, cls] = LST[l.status];
    let h = loanHero(p, l.amount, `${toFa(l.months)} ماهه · ${p.name}`);
    let f = '';
    const base = srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`);
    $('#lvSupport').hidden = l.status !== 'pending';
    if (l.status === 'pending'){                                     // after Vancy: no status until the bank pays and Vancy sends the schedule
      h += '<div class="lx-rows">' + base + srow('کد پیگیری', codeCell(l.code)) + srow('تأمین‌کننده', provCell(p)) + srow('وثیقه قفل‌شده', g3(l.grams)) + srow('قسط ماهانه', TD(l.inst)) + srow('تاریخ قفل', jFmtT(l.lockedAt, l.lockedAt[3])) + '</div>';
      h += `<div class="snack warn">${WARN_SVG}<span>ادامه درخواست در ونسی است. وقتی ${p.bank} وام را واریز کند، وضعیت اینجا به‌روز می‌شود و پیامک می‌گیرید. تا آن زمان ${g3(l.grams)} طلا برای این وام قفل می‌ماند.</span></div>`;
      h += `<div class="sec-div"></div><div class="lx-card"><div class="lx-h">مسیر دریافت</div>${routeSteps(p, 2)}</div>`;
      f = '<button type="button" class="btn" data-lv="vancy"><span class="label">ادامه در ونسی</span></button>';
    } else if (l.status === 'active'){
      const H = healthOf(l), done = l.paid >= l.months;
      h = heroGauge(l, H)
        + `<div class="sec-div"></div><div class="hs-tablist lv-tabs" id="lvTabs" role="tablist">${[['det', 'جزئیات'], ['inst', 'اقساط'], ['hist', 'تاریخچه']].map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" class="${lvTab === k ? 'on' : ''}" aria-selected="${lvTab === k}">${t}</button>`).join('')}</div>`
        + `<div class="lv-panel" id="lvPanel">${lvPanel(l, H)}</div>`;
      const pay = done ? '' : `<button type="button" class="btn${H.st === 'warn' ? ' btn-secondary' : ''}" data-lv="pay"><span class="label">پرداخت قسط ${ordFa(l.paid + 1)}</span></button>`;
      const add = `<button type="button" class="btn${H.st === 'warn' ? '' : ' btn-secondary'}" data-lv="add"><span class="label">افزایش وثیقه</span></button>`;
      f = H.st === 'warn' ? add + pay : pay + add;                   // add collateral: always possible, primary only at the warning level
    } else if (l.status === 'liquidated'){
      h = `<div class="lh bad"><div class="lh-g">${gaugeSvg(LN_SELL)}<div class="lh-in"><small>ارزش وثیقه در لحظه فروش</small><b>${fmtNum(rnd4(l.debtPaid / LN_SELL))}</b><span class="u">تومان</span><span class="lh-st"><i></i>لیکوئید شد</span><span class="lh-pill">${g3(l.sold)} از وثیقه فروخته شد</span></div></div></div>`;
      h += `<div class="snack warn lh-warnbox">${WARN_SVG}<span>ارزش وثیقه به حد فروش رسید. ${g3(l.sold)} از وثیقه فروخته شد، بدهی وام (${T_(l.debtPaid)}) تسویه شد و وام بسته شد. ${g3(l.left)} باقی‌مانده به کیف پول شما برگشت.</span></div>`;
      h += '<div class="sec-div"></div><div class="lx-rows">' + base + srow('کد پیگیری', codeCell(l.code)) + srow('وثیقه فروخته‌شده', g3(l.sold)) + srow('بدهی تسویه‌شده', T_(l.debtPaid)) + srow('برگشت به کیف پول', g3(l.left)) + (l.endedAt ? srow('تاریخ', jFmt(l.endedAt)) : '') + '</div>';
      f = '<button type="button" class="btn" data-lv="new"><span class="label">درخواست وام جدید</span></button>';
    } else {
      const why = { rejected:`درخواست در ونسی رد شد${l.reason ? ` (${l.reason})` : ''}.`, expired:'ونسی درخواست را لغو کرد.',
                    cancelled:'درخواست را لغو کردید و ونسی آن را تأیید کرد.', settled:'وام به‌طور کامل تسویه شد.' }[l.status];
      h += `<div class="snack ok">${OK_ICON}<span>${why} ${g3(l.grams)} طلای وثیقه یکجا آزاد شد و در کیف پول شما قابل استفاده است.${l.bought ? ` طلای خریده‌شده (${g3(l.bought)}) به‌صورت طلا در کیف پول ماند.` : ''}</span></div>`;
      h += '<div class="lx-rows">' + base + srow('کد پیگیری', codeCell(l.code)) + srow('وثیقه آزادشده', g3(l.grams)) + srow('تاریخ قفل', jFmt(l.lockedAt)) + (l.endedAt ? srow('تاریخ آزادسازی', jFmt(l.endedAt)) : '') + '</div>';
      f = '<button type="button" class="btn" data-lv="new"><span class="label">درخواست وام جدید</span></button>';
    }
    $('#lvBody').innerHTML = h; $('#lvFoot').innerHTML = f; $('#lvFoot').hidden = !f;
  }
  const WARN_SVG = $('#lkWarn svg') ? $('#lkWarn svg').outerHTML : '';
  function release(l, status, extra = {}){ Object.assign(l, { status, endedAt:[...J_TODAY, nowHM()] }, extra); refreshLoanUI(); if (state.screen === 'loanView') renderLoanView(); }
  $('#lvBody').addEventListener('click', e => {
    const cp = e.target.closest('[data-copycode]');
    if (cp){ try { navigator.clipboard.writeText(cp.dataset.copycode); } catch {} return showToast(OK_ICON + '<span>کد پیگیری کپی شد</span>'); }
    if (e.target.closest('[data-lv="guide"]')) return openGuide();
    if (e.target.closest('[data-lv="tour"]')) return openTour();
    const tb = e.target.closest('#lvTabs [data-tab]'); if (!tb || tb.dataset.tab === lvTab) return;
    lvTab = tb.dataset.tab;
    $$('#lvTabs button').forEach(x => { const on = x === tb; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    const pn = $('#lvPanel'); morphHeight(pn, () => { pn.innerHTML = lvPanel(LN.cur, healthOf(LN.cur)); });
    fadeIn([...pn.querySelectorAll('.sr, .ln-tr, .lv-isum, .lv-ev')].slice(0, 10), 20);
  });
  $('#lvSupport').addEventListener('click', () => showToast('<span>درخواست شما ثبت شد؛ پشتیبانی به‌زودی با شما تماس می‌گیرد</span>'));
  $('#lvFoot').addEventListener('click', e => {
    const b = e.target.closest('[data-lv]'); if (!b) return; const l = LN.cur, a = b.dataset.lv;
    if (a === 'vancy') return openVancy(l);
    if (a === 'help') return showToast('<span>درخواست شما ثبت شد؛ پشتیبانی به‌زودی با شما تماس می‌گیرد</span>');
    if (a === 'pay') return toVancy();
    if (a === 'add') return openLnAdd();
    if (a === 'new') return openCalc(true);
    if (a === 'cancel'){ $('#lcxText').textContent = `درخواست لغو وام ${fmtNum(l.amount)} تومانی برای ونسی فرستاده می‌شود. با تأیید ونسی، ${g3(l.grams)} طلای وثیقه یکجا آزاد می‌شود.${l.bought ? ' طلای خریده‌شده به‌صورت طلا در کیف پول شما می‌ماند.' : ''}`; return openModal($('#lnCxModal')); }
  });
  $('#lcxGo').addEventListener('click', () => {
    closeModal($('#lnCxModal'));
    setTimeout(() => openOtpSheet({ title:'تأیید لغو درخواست وام', cta:'تأیید و لغو درخواست', what:'لغو درخواست وام', onVerify:() => {
      const l = LN.cur; l.status = 'cancelling'; refreshLoanUI(); if (state.screen === 'loanView') renderLoanView();
      showToast(OK_ICON + '<span>درخواست لغو برای ونسی فرستاده شد</span>');
      setTimeout(() => { if (l.status !== 'cancelling') return; release(l, 'cancelled'); sendSms(SMS_TEXT.loanCancelled(l)); }, 4000);   // demo: Vancy confirms a few seconds later
    } }), 220);
  });
  $('#lstGo').addEventListener('click', async () => {
    setLoading($('#lstGo'), true); await wait(1100); setLoading($('#lstGo'), false); closeModal($('#lnStModal'));
    const l = LN.cur; release(l, 'settled', { paid:l.months }); sendSms(SMS_TEXT.loanSettled(l)); showToast(OK_ICON + `<span>وام تسویه شد و ${g3(l.grams)} آزاد شد</span>`);
  });


  /* ---------- L8 increase collateral: at least enough to leave the warning level; short → buy via THE purchase flow; OTP ---------- */
  Object.assign(screens, { cards:$('#screenCards'), cardAdd:$('#screenCardAdd'), lnAdd:$('#screenLnAdd'), lnGuide:$('#screenLnGuide'), redir:$('#screenRedir') });
  const LA = { raw:'', req:'' };
  const laInput = $('#laInput');
  function laCalc(){
    const l = LN.cur, H = healthOf(l), x = +LA.raw || 0, px = H.pxNow, free = freeGold();
    const min = f3(Math.max(0.001, ceil3(H.debt / (LN_WARN * px) - l.grams) + 0.001));      // below this → still at the warning level
    const rec = f3(Math.max(min, ceil3(H.debt / (LTV * px) - l.grams)));                   // back to 70 %
    const r2 = H.debt / ((l.grams + x) * px);
    return { l, H, x, px, free, min, rec, r2, short: x > free + 1e-9 ? ceil3(x - free) : 0 };
  }
  function renderLa(){
    const c = laCalc(), warn = c.H.st === 'warn';
    $('#laFree').textContent = `موجودی آزاد: ${g3(c.free)}`;
    $('#laVal').textContent = fmtRaw(LA.raw); if (laInput.value !== LA.raw) laInput.value = LA.raw;
    $('#laHint').textContent = LA.req; $('#laHint').classList.toggle('bad', !!LA.req); $('#laCard').classList.toggle('bad', !!LA.req);
    // the minimum that takes the loan out of the warning level — a card the user can tap to fill it in
    $('#laMin').hidden = !warn;
    $('#laMin').innerHTML = `<span><b>حداقل ${g3(c.min)}</b><small>کمتر از این مقدار، وام را از حد هشدار خارج نمی‌کند</small></span><em>انتخاب</em>`;
    $('#laMin').classList.toggle('on', warn && +LA.raw === c.min);
    const x = c.x, g2 = f3(c.l.grams + x), st2 = c.r2 >= LN_WARN ? 'warn' : 'ok';
    $('#laNow').innerHTML = srow('وثیقه فعلی', g3(c.l.grams)) + srow('ارزش وثیقه', T_(rnd4(c.H.val)))
      + (x ? srow('وثیقه پس از افزایش', g3(g2)) + srow('ارزش پس از افزایش', T_(rnd4(g2 * c.px))) + srow('وضعیت پس از افزایش', `<em class="dp-badge ${st2 === 'ok' ? 'act' : 'warn'}">${st2 === 'ok' ? 'سالم' : 'حد هشدار'}</em>`) : '');
    $('#laBtn .label').textContent = x && c.short ? `خرید ${g3(c.short)} طلا و افزایش وثیقه` : 'افزایش وثیقه';
  }
  function laSet(r){ const had = !!+LA.raw; LA.raw = r; LA.req = ''; if (had !== !!+LA.raw) morphHeight($('#laNow'), renderLa); else renderLa(); }
  function openLnAdd(){ if (!LN.cur) return; LA.raw = ''; LA.req = ''; renderLa(); $('#laScroll').scrollTop = 0; stGo('lnAdd'); }
  registerInput(laInput, 'num', k => laSet(typeInto(LA.raw, k, true, 3)));
  laInput.addEventListener('input', () => laSet(cleanNum(laInput.value, true, 3)));
  laInput.addEventListener('focus', () => { $('#laCard').classList.add('focused'); $('#laNum').classList.add('focused'); });
  laInput.addEventListener('blur',  () => { $('#laCard').classList.remove('focused'); $('#laNum').classList.remove('focused'); });
  $('#laCard').addEventListener('click', e => { if (!e.target.closest('input')){ laInput.focus({ preventScroll:true }); openKb(laInput); } });
  $('#laMin').addEventListener('click', () => { closeKb(); laSet(String(laCalc().min)); $('#laVal').animate([{ opacity:.3, transform:'translateY(4px)' }, { opacity:1, transform:'none' }], { duration:msOf('--dur-base'), easing:tok('--ease-out') }); });
  $('#laBtn').addEventListener('click', () => {
    const c = laCalc();
    if (!+LA.raw){ LA.req = 'مقدار افزایش وثیقه را وارد کنید.'; renderLa(); shake($('#laCard')); laInput.focus({ preventScroll:true }); return openKb(laInput); }
    closeKb();
    if (c.H.st === 'warn' && c.x < c.min){                          // not blocked — just asked
      $('#llText').innerHTML = `با این مقدار، وام <b class="c-danger">همچنان در حد هشدار می‌ماند</b>. مطمئن هستید؟`;
      $('#llRows').innerHTML = srow('مقدار واردشده', g3(c.x)) + srow('حداقل برای خروج از حد هشدار', g3(c.min)) + srow('وضعیت پس از افزایش', '<em class="dp-badge warn">حد هشدار</em>');
      return openModal($('#laLowModal'));
    }
    laGo();
  });
  $('#llGo').addEventListener('click', () => { closeModal($('#laLowModal')); setTimeout(laGo, 220); });
  function laGo(){
    const c = laCalc();
    if (c.short){
      const g = c.short;
      const make = () => { const p = MARKET.gold.v, f = fee(), toman = g * p * (1 + f), w = wallet();
        return { grams:g, toman, feeT:g * p * f, p, f, buy:true, topup:toman > w.toman, custom:false, wallet:w.toman, onDone:afterLaBuy, stake:true }; };
      return openShort({ g:c.x, free:c.free, short:g }, 'افزایش وثیقه', 'وثیقه را افزایش دهید', () => openConfirm(make));
    }
    applyLa();
  }
  function afterLaBuy(){ renderTotals(); go('lnAdd', true); renderLa(); setTimeout(applyLa, 420); }
  async function applyLa(){                                         // no OTP for adding collateral
    setLoading($('#laBtn'), true); await wait(800); setLoading($('#laBtn'), false);
    const c = laCalc(), l = c.l; l.grams = f3(l.grams + c.x); (l.added = l.added || []).push({ g:c.x, date:[...J_TODAY] }); LA.raw = '';
    sendSms(SMS_TEXT.loanAdded(c.x)); refreshLoanUI(); renderLoanView();
    const i = stStack.lastIndexOf('loanView'); if (i >= 0) stStack = stStack.slice(0, i);
    go('loanView', true); $('#lvBody').scrollTop = 0;
    showToast(OK_ICON + `<span>${g3(c.x)} به وثیقه اضافه شد${healthOf(l).st === 'ok' ? '؛ وام شما سالم است' : ''}</span>`);
  }

  /* ---------- L9 «what if I reach the warning level» — a short illustrated guide. Images: put a data URI / file path in LN_GUIDE_IMG ---------- */
  const LN_GUIDE_IMG = ['', '', ''];
  function openGuide(){
    const l = LN.cur && LN.cur.status === 'active' ? LN.cur : null, H = l && healthOf(l);
    const steps = [
      ['قیمت طلا پایین می‌آید', 'با افت قیمت طلا، ارزش طلای وثیقه هم کم می‌شود. وقتی بدهی وام به ۸۰٪ ارزش وثیقه برسد، وام به حد هشدار می‌رسد.' + (H ? ` در وام شما، یعنی وقتی ارزش وثیقه به ${T_(rnd4(H.warnV))} برسد.` : '')],
      ['به شما پیامک می‌زنیم', 'همان لحظه پیامک هشدار می‌گیرید و با ورود به اپ هم خبردار می‌شوید. وضعیت وام در «وام‌های من» هم «در حد هشدار» نشان داده می‌شود.'],
      ['وثیقه را افزایش دهید', 'در جزئیات وام، «افزایش وثیقه» را بزنید و طلای بیشتری به وثیقه اضافه کنید تا وام به وضعیت سالم برگردد. اگر طلای کافی ندارید، همان‌جا می‌توانید بخرید.'],
    ];
    $('#lgBody').innerHTML = steps.map(([t, d], i) => `<div class="lgd-step" style="--i:${i}"><div class="lgd-img${LN_GUIDE_IMG[i] ? ' has' : ''}">${LN_GUIDE_IMG[i] ? `<img src="${LN_GUIDE_IMG[i]}" alt="">` : `<span>جای تصویر ${toFa(i + 1)}</span>`}</div><b><em>${toFa(i + 1)}</em>${t}</b><p>${d}</p></div>`).join('')
      + `<div class="lgd-note" style="--i:3"><b>اگر کاری نکنید</b><p>اگر ارزش وثیقه به حد فروش (۹۰٪)${H ? ` یعنی ${T_(rnd4(H.sellV))}` : ''} برسد، وثیقه فروخته می‌شود، بدهی وام تسویه و وام بسته می‌شود. باقی‌مانده طلا به کیف پول شما برمی‌گردد.</p></div>`;
    $('#lgBtn').dataset.add = l && H.st === 'warn' ? '1' : '';
    $('#lgBtn .label').textContent = $('#lgBtn').dataset.add ? 'افزایش وثیقه' : 'متوجه شدم';
    $('#lgBody').scrollTop = 0; stGo('lnGuide');
  }
  $('#lgBtn').addEventListener('click', () => $('#lgBtn').dataset.add ? openLnAdd() : stBack());

  /* ---------- a loan at the warning level → a sheet when the app opens ---------- */
  var lwSeen = false;
  function maybeLoanWarn(){
    if (lwSeen || !LN || !state.loggedIn || state.screen !== 'home') return false;
    const l = LN.loans.find(x => x.status === 'active' && healthOf(x).st === 'warn'); if (!l) return false;
    lwSeen = true; LN.cur = l;
    $('#lwImg').src = $('#brPayWarn').src;
    $('#lwText').textContent = `ارزش وثیقه وام ${MIL(l.amount)} تومانی شما به حد هشدار رسیده و به حد فروش نزدیک است. برای جلوگیری از فروش وثیقه و بسته‌شدن وام، وثیقه را افزایش دهید.`;
    openModal($('#lnWarnModal')); return true;
  }
  $('#lwGo').addEventListener('click', () => { const l = LN.cur; closeModal($('#lnWarnModal')); setTimeout(() => openLoanView(l), 220); });

  /* ---------- FAQ (same sheet as درآمد طلایی) ---------- */
  FAQS.loan = { title:'پرسش‌های متداول', items:[
    { q:'وثیقه وام چقدر است؟', a:'وثیقه بر اساس مبلغ وام حساب می‌شود: ارزش طلای وثیقه باید دست‌کم مبلغ وام تقسیم بر ۷۰٪ باشد. مثلاً برای وام ۷۰ میلیون تومانی، حدود ۱۰۰ میلیون تومان طلا قفل می‌شود.' },
    { q:'آیا طلای من فروخته می‌شود؟', a:'خیر، طلا فقط قفل می‌شود. فقط اگر قسطی پرداخت نشود معادل همان قسط از وثیقه کسر می‌شود، یا اگر ارزش وثیقه به حد فروش برسد، وثیقه فروخته و وام بسته می‌شود.' },
    { q:'حد هشدار و حد فروش چیست؟', a:'اگر با افت قیمت طلا، بدهی وام به ۸۰٪ ارزش وثیقه برسد، وام در حد هشدار است و پیامک می‌گیرید. با افزایش وثیقه وام به وضعیت سالم برمی‌گردد. اگر به ۹۰٪ برسد، وثیقه فروخته می‌شود، بدهی تسویه و وام بسته می‌شود و باقی‌مانده طلا به کیف پول شما برمی‌گردد.' },
    { q:'زرپین کارمزد می‌گیرد؟', a:'خیر. زرپین برای وام کارمزدی نمی‌گیرد. فقط سود بانک و هزینه عملیات ونسی (همراه قسط اول) دریافت می‌شود.' },
    { q:'اقساط را کجا پرداخت کنم؟', a:'اقساط در ونسی پرداخت می‌شود. در جزئیات وام، «پرداخت قسط» را بزنید تا به ونسی منتقل شوید.' },
    { q:'اگر قسطی را پرداخت نکنم چه می‌شود؟', a:'معادل همان قسط از طلای وثیقه کسر می‌شود و وام ادامه پیدا می‌کند.' },
    { q:'می‌توانم درخواست وام را لغو کنم؟', a:'وثیقه وقتی قفل می‌شود که «تأیید و قفل وثیقه» را بزنید و درخواست به ونسی برود؛ از آن به بعد درخواست از زرپین لغو نمی‌شود. اگر ونسی درخواست را رد یا لغو کند، وثیقه یکجا آزاد می‌شود.' },
    { q:'چه اطلاعاتی به ونسی فرستاده می‌شود؟', a:'با قفل وثیقه، اطلاعات هویتی شما (نام، کد ملی و شماره موبایل) و مشخصات وام برای ادامه درخواست به ونسی فرستاده می‌شود. بقیه مراحل (احراز، اعتبارسنجی و امضای قرارداد) در ونسی انجام می‌شود.' },
    { q:'بعد از رفتن به ونسی، وضعیت درخواستم را کجا ببینم؟', a:'مراحل ونسی و بررسی بانک در ونسی دنبال می‌شود. به‌محض واریز وام، وضعیت در زرپین به‌روز می‌شود و پیامک می‌گیرید.' },
    { q:'می‌توانم همزمان چند وام داشته باشم؟', a:'خیر. هر کاربر در هر زمان فقط یک وام در جریان می‌تواند داشته باشد؛ پس از پایان آن می‌توانید وام جدید بگیرید.' },
    { q:'برای وام باید احراز هویت شده باشم؟', a:'بله. اگر هنوز احراز هویت نکرده‌اید، با زدن «قفل وثیقه» در جزئیات وام، احراز هویت باز می‌شود و پس از آن ادامه می‌دهید.' },
    { q:'وثیقه کی آزاد می‌شود؟', a:'پس از پرداخت همه اقساط، کل وثیقه یکجا آزاد می‌شود.' },
  ] };
  $$('.ln-faq').forEach(b => b.addEventListener('click', () => openFaq('loan')));


  /* ---------- TOOLTIP (component): any element with data-tip="…" shows a bubble above it (arrow on the anchor);
     tap again or anywhere else closes it. Motion: fade + 6px rise, --dur-base, ease-out. INFO_I = the 16px «i» mark, 8px from its title. ---------- */
  const INFO_I = '<i class="tip-ic" aria-hidden="true">' + ($('.wl-i') ? $('.wl-i').outerHTML.replace('class="ico wl-i" width="15" height="15"', 'class="ico" width="16" height="16"') : '') + '</i>';
  let tipEl = null, tipFor = null;
  function hideTip(){ if (!tipEl) return; const t = tipEl; tipEl = null; tipFor = null; t.classList.remove('on'); setTimeout(() => t.remove(), msOf('--dur-base')); }
  function showTip(anchor){
    hideTip(); const d = device.getBoundingClientRect(), k = d.width / device.offsetWidth, a = anchor.getBoundingClientRect();
    const t = document.createElement('div'); t.className = 'tip'; t.setAttribute('role', 'tooltip'); const tp = anchor.dataset.tip.split('|'); t.innerHTML = `<span>${tp[0]}</span>${tp.length > 1 ? `<ul>${tp.slice(1).map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<i class="tip-ar"></i>`;
    device.appendChild(t);
    const W = device.offsetWidth, w = Math.min(W - 32, 280); t.style.width = w + 'px';
    const cx = (a.left + a.width / 2 - d.left) / k, top = (a.top - d.top) / k;
    const left = Math.max(16, Math.min(W - 16 - w, cx - w / 2));
    t.style.left = left + 'px'; t.style.top = (top - t.offsetHeight - 10) + 'px';
    t.querySelector('.tip-ar').style.left = (cx - left - 6) + 'px';
    if (top - t.offsetHeight - 10 < 50){ t.classList.add('below'); t.style.top = ((a.bottom - d.top) / k + 10) + 'px'; }
    tipEl = t; tipFor = anchor; void t.offsetWidth; t.classList.add('on');
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-tip]');
    if (a){ e.stopPropagation(); e.preventDefault(); return tipFor === a ? hideTip() : showTip(a); }
    if (tipEl && !e.target.closest('.tip')) hideTip();
  }, true);
  document.addEventListener('scroll', e => { if (tipFor && e.target.contains && e.target.contains(tipFor)) hideTip(); }, true);   // only the anchor's own scroller (carousels keep moving)

  /* ---------- home card: pending in Vancy · in review · unfinished calculator ---------- */
  function renderLoanHome(){
    const l = homeLoan();
    const h = l ? `<div class="ln-hc" data-lnh="view" role="button" tabindex="0"><b>طلای شما برای وام قفل شده است</b><small>${g3(l.grams)} طلا برای وام ${MIL(l.amount)} تومانی قفل شده، ولی هنوز به ونسی نرفته‌اید. برای دریافت وام، مراحل را در ونسی ادامه دهید.</small>
      <div class="ln-hc-b"><button type="button" class="pill-btn" data-lnh="vancy">ادامه در ونسی</button><button type="button" class="pill-btn ghost" data-lnh="help">مشکلی دارم</button></div></div>` : '';
    $$('.ln-home').forEach(c => { c.innerHTML = h; c.hidden = !h; });
  }
  function homeLoan(){ return null; }                                // no «locked, not at Vancy» state any more → no home card
  $$('.ln-home').forEach(c => c.addEventListener('click', e => {
    const b = e.target.closest('[data-lnh]'); if (!b) return;
    const l = homeLoan(); if (!l) return;
    if (b.dataset.lnh === 'vancy') return openVancy(l);
    if (b.dataset.lnh === 'help') return showToast('<span>درخواست شما ثبت شد؛ پشتیبانی به‌زودی با شما تماس می‌گیرد</span>');
    openLoanView(l);
  }));

  /* ---------- entry, reset, test data ---------- */
  function openLoan(){ if (!state.loggedIn) return openLogin(); const l = liveLoan(); if (l) return openLoanView(l, true); renderLoans(); $('#lnListWrap').scrollTop = 0; stGo('loans'); }   // the tile always lands on «وام‌های من» (empty state when none)
  FEATURE_INTROS.loan = { title:'<span>وام</span> با وثیقه طلا', sub:'طلایتان را وثیقه بگذارید و بدون فروش آن، از بانک‌های همکار وام نقدی بگیرید.', cta:'درخواست وام', items:[
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.75" y="6.75" width="18.5" height="11" rx="2.5"/><circle cx="12" cy="12.25" r="2.25"/><path d="M6 9.75v5M18 9.75v5"/></svg>', 'وام نقدی تا ۳۰۰ میلیون تومان', 'از بانک‌های همکار، از طریق ونسی؛ طلای شما فروخته نمی‌شود.'],
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.75" y="10.75" width="14.5" height="10.5" rx="2.5"/><path d="M8 10.75V7.5a4 4 0 0 1 8 0v3.25"/><circle cx="12" cy="16" r="1.25"/></svg>', 'طلا وثیقه می‌ماند', 'وثیقه تا پایان وام قفل است و با تسویه خودکار آزاد می‌شود.'],
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M12 7v5l3 2"/></svg>', 'همه‌چیز پیش از پرداخت روشن', 'وثیقه، اقساط و هزینه‌ها را قبل از هر پرداختی می‌بینید.'],
  ] };
  renderIntro($('#lnIntro'), 'loan');
  function openCalc(fresh){
    if (!state.loggedIn) return openLogin();                         // KYC is asked on the details page, at «قفل وثیقه»
    { const l = liveLoan(); if (l) return openLoanView(l, true); }    // one loan in progress at a time
    if (fresh || !LN.draft){ LQ.raw = ''; LQ.prov = 'blu'; LQ.months = 12; } else Object.assign(LQ, LN.draft);
    LQ.req = ''; LQ.consent = false; renderLoan(); $('#lnScroll').scrollTop = 0; stGo('loan');
  }
  $$('[data-loan]').forEach(b => b.addEventListener('click', openLoan));
  function refreshLoanUI(){ renderLoanHome(); renderTotals(); fillTpBal(); renderStake(); renderTrade(); if (state.screen === 'loans') renderLoans(); }
  function mockLoans(kind){
    if (!['pending', 'active', 'rejected', 'expired'].includes(kind)) return [];
    const px = MARKET.gold.v, L = 50e6, inst = pmt(L, 23, 12), grams = ceil3(L / LTV / px);
    const l = { id:'ln0', code:'ZL40817263', prov:'blu', amount:L, months:12, rate:23, inst, grams, px, bought:0.571, lockedAt:[...jAddDays(J_TODAY, -1), '۱۰:۰۶'], paid:0, deducted:[] };
    l.deadline = addBizDays(l.lockedAt, LN_DEADLINE_BD); l.status = kind; l.added = [];
    if (kind === 'active'){
      l.lockedAt = [...jAddM(J_TODAY, -3), '۱۰:۰۶']; l.disbursedAt = jAddDays(jAddM(J_TODAY, -3), 6); l.paid = 2;
      const g = ceil3(inst / px); l.deducted = [{ n:2, g, date:jAddM(l.disbursedAt, 2) }]; l.added = [{ g:0.25, date:jAddDays(J_TODAY, -6) }]; l.grams = f3(grams - g + 0.25);
      if (test.loanHealth === 'sell'){ const H = healthOf(l), sold = ceil3(H.debt / H.pxNow); Object.assign(l, { status:'liquidated', sold, left:f3(l.grams - sold), debtPaid:H.debt, endedAt:[...J_TODAY] }); }
    }
    if (kind === 'rejected'){ l.endedAt = [...J_TODAY]; l.reason = 'رتبه اعتباری کافی نبود'; }
    if (kind === 'expired'){ l.lockedAt = [...jAddDays(J_TODAY, -10), '۱۰:۰۶']; l.deadline = addBizDays(l.lockedAt, LN_DEADLINE_BD); l.endedAt = [...J_TODAY]; }
    return [l];
  }
  function resetLoan(){
    const free = freeGold();
    LN = { loans:mockLoans(test.loan), draft:null, seq:1, cur:null };
    if (test.balance === '1' || loanGold()) STK.goldTotal = f3(free + stakedGold() + orderGold() + loanGold());   // free gold stays the same; locked gold comes on top
    LQ.raw = ''; LQ.prov = 'blu'; LQ.months = 12; LQ.consent = false; LQ.req = ''; LK = null;
    renderLoan(); renderLoanHome();
  }
  Object.assign(SMS_TEXT, {
    loanLock:      l => `${g3(l.grams)} طلای شما برای وام ${fmtNum(l.amount)} تومانی قفل شد.\nبرای دریافت وام، مراحل احراز هویت و امضای قرارداد را در ونسی کامل کنید.`,
    loanRemind:    l => `وام ${fmtNum(l.amount)} تومانی شما آماده است و فقط تکمیل مراحل ونسی مانده.\nاگر مشکلی دارید، از بخش پشتیبانی اپ زرپین به ما پیام دهید.`,
    loanDraft:     a => `وام ${MIL(a)} تومانی شما نیمه‌کاره مانده است. برای ادامه، اپ زرپین را باز کنید.`,
    loanExpired:   l => `ونسی درخواست وام شما را لغو کرد و ${g3(l.grams)} طلای وثیقه به کیف پول شما برگشت.`,
    loanPaid:      l => `${fmtNum(l.amount)} تومان به حساب ${provOf(l.prov).bank} شما واریز شد و وام شما فعال است.`,
    loanRejected:  l => `درخواست وام شما در ونسی رد شد${l.reason ? ` (${l.reason})` : ''} و ${g3(l.grams)} طلای وثیقه به کیف پول شما برگشت.`,
    loanCancelled: l => `ونسی لغو درخواست وام شما را تأیید کرد و ${g3(l.grams)} طلای وثیقه به کیف پول شما برگشت.`,
    loanDeduct:    (n, g) => `قسط ${toFa(n)} وام شما پرداخت نشد و معادل آن (${g3(g)}) از طلای وثیقه کسر شد.`,
    loanWarn:      () => 'ارزش وثیقه وام شما با افت قیمت طلا به حد هشدار رسید. برای جلوگیری از فروش وثیقه، از اپ زرپین وثیقه را افزایش دهید.',
    loanAdded:     (g) => `${g3(g)} به وثیقه وام شما اضافه شد و وام از حد هشدار خارج شد.`,
    loanSold:      (g, left) => `ارزش وثیقه وام شما به حد فروش رسید. ${g3(g)} از وثیقه فروخته شد، بدهی تسویه و وام بسته شد. ${g3(left)} باقی‌مانده به کیف پول شما برگشت.`,
    loanSettled:   l => `وام شما تسویه شد و ${g3(l.grams)} طلای وثیقه به کیف پول شما برگشت.`,
  });

  /* =====================================================================
     TEST STATE — a few independent switches instead of a long scenario list.
       login   : start as guest or logged in
       balance : home shows a balance or zero
       tiles   : how many service tiles the old home shows (layout test)
       number  : what happens after OTP — new number (referral + KYC) or registered (straight home)
     Changing any switch resets the prototype to the home screen in that state.
     ===================================================================== */
  var CAMP_SILVER = false, svSeen = false;
  const test = { rf:'both', dlvShip:'none', ciState:'none', ciMetal:'gold', ciProv:'zarpin', ciHealth:'safe', ciFind:'ok', ciRes:'ok', goal:'mid', loan:'none', kyc:'1', bank:'ok', loanPx:'same', loanHealth:'ok', login:'1', balance:'1', apis:'some', number:'new', homev:'old', tiles:'5', tradev:'old', deps:'many', buyres:'ok', dlvRes:'ok', dlv:'none', dlvHist:'0' };
  const TRADES = { new:$('#screenTrade2'), old:$('#screenTrade') };
  const TOTAL = 201061381;
  const tpToggle = $('#tpToggle'), tpPanel = $('#tpPanel');
  function applyTest(){ GL.ov = null; GL.pend = false;
    const loggedIn = test.login === '1';
    state.persona = { loggedIn, registered: test.number === 'old', kyc: test.number === 'old' && test.kyc === '1', total: test.balance === '1' ? TOTAL : 0 };
    $$('.modal.open').forEach(closeModal); closeKb(); resetAuth();
    screens.home = HOMES[test.homev];                  // new or old home design (test panel)
    const other = HOMES[test.homev === 'new' ? 'old' : 'new']; other.dataset.pos = 'next'; other.inert = true;
    screens.trade = TRADES[test.tradev];               // proposed or current buy/sell page (test panel)
    const otherT = TRADES[test.tradev === 'new' ? 'old' : 'new']; otherT.dataset.pos = 'next'; otherT.inert = true;
    Object.keys(screens).forEach(n => setPos(n, n === 'home' ? 'current' : 'next', false));
    state.screen = 'home'; kycFromLogin = false; kycRestore(); markTabs(); resetTrade();
    state.loggedIn = loggedIn; device.classList.toggle('logged-in', loggedIn);
    if (loggedIn){ state.phone = '09123456789'; $('#homePhone').textContent = fmtPhone(state.phone); }
    LN = null; resetStake(); resetLoan(); if (CI_READY) resetCi(); hidden = false;   // LN cleared first: the old loan's collateral must not count against the fresh balance
    renderTotals(); renderTiles(+test.tiles); fillTpBal();
    $$('.home-scroll').forEach(s => s.scrollTo({ top:0 }));
    syncTp(); resetApi();
    tpPanel.dataset.login = test.login; tpPanel.dataset.homev = test.homev; $('#tpTiles').textContent = toFa(test.tiles);
    $('#tpCurrent').textContent = [loggedIn ? 'واردشده' : 'مهمان', test.balance === '1' ? 'با موجودی' : 'بدون موجودی', test.number === 'new' ? 'شماره جدید' : 'شماره ثبت‌شده', test.kyc === '1' ? 'احرازشده' : 'احراز نشده'].join(' · ');
    caption();
  }
  function syncTp(){ device.classList.toggle('no-kyc', test.kyc !== '1'); $$('.tp-panel [data-t]').forEach(g => { const v = test[g.dataset.t]; if (g.tagName === 'SELECT') g.value = v; else g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); });  if (typeof syncSw === 'function' && $('#tpCampSw')) syncSw(); }
  $$('.tp-panel select[data-t]').forEach(sel => sel.addEventListener('change', () => setTest(sel.dataset.t, sel.value)));
  $$('.tp-panel [data-t] button').forEach(b => b.addEventListener('click', () => setTest(b.parentElement.dataset.t, b.dataset.v)));
  function setTest(k, v){
    test[k] = v;
    if (k === 'loan'){ resetLoan(); refreshLoanUI(); if (['loans', 'loanView', 'vancy'].includes(state.screen)) applyTest(); return syncTp(); }
    if (k === 'loanHealth'){ lwSeen = false; resetLoan(); refreshLoanUI(); syncTp(); if (state.screen === 'loanView' && LN.loans[0]){ LN.cur = LN.loans[0]; renderLoanView(); } return; }
    if (['bank', 'loanPx'].includes(k)){ syncTp(); if (state.screen === 'loanView') renderLoanView(); return; }
    if (k === 'apis'){ resetApi(); renderApi(); return syncTp(); }
    if (k === 'rf'){ resetRf(); renderRf(); if (state.screen === 'inviteHist') renderRfHist(); return syncTp(); }
    if (k === 'dlv' || k === 'dlvHist'){
      resetDlv(); renderDlv(); syncTp();
      const o = DL.orders.find(x => x.id === 'od4');                // a status change the user would be texted about
      if (k === 'dlv' && o && o.status === 'delay') sendSms(SMS_TEXT.dlvDelay(branchOf(o.branch).name, jFmt(o.newDate, false)), { delay:300 });
      if (k === 'dlv' && o && o.status === 'ready') sendSms(SMS_TEXT.dlvReady(o.units.length, branchOf(o.branch).name, o.units.map(u => u.dcode)), { delay:300 });
      return;
    }
    if (k.startsWith('ci')){                                   // خرید قسطی: rebuild the credit, stay in the feature
      syncTp(); if (k === 'ciRes') return;
      if (k === 'ciFind'){ if (state.screen === 'ciReq') renderCiReq(); return; }
      resetCi(); if (state.screen.startsWith('ci')){ $$('.modal.open').forEach(closeModal); ciGoHome(); } return;
    }
    if (k === 'buyres' || k === 'dlvRes') return syncTp();                       // no reset
    if (k === 'goal'){ GL.ov = null; GL.pend = false; GL.below = goalHave() < goalTarget(); renderGoals(); renderTrade(); return syncTp(); }
    if (k === 'deps'){ setDeps(); return syncTp(); }           // swap deposits in place (no reset)
    applyTest();
  }
  // manual balances (free gold + toman), applied live
  const tpGold = $('#tpGold'), tpToman = $('#tpToman'), tpSilver = $('#tpSilver');
  function fillTpBal(){ tpGold.value = String(freeGold()); tpSilver.value = String(freeSilver()); tpToman.value = String(STK.toman); }
  tpSilver.addEventListener('change', () => { const v = parseFloat(toEn(tpSilver.value).replace(/[^\d.]/g, '')); if (!isNaN(v)) STK.silver = f3(v + orderGold('silver')); afterBal(); });
  tpGold.addEventListener('change', () => { const v = parseFloat(toEn(tpGold.value).replace(/[^\d.]/g, '')); if (!isNaN(v)) STK.goldTotal = f3(v + stakedGold() + orderGold()); afterBal(); });
  tpToman.addEventListener('change', () => { const v = parseInt(toEn(tpToman.value).replace(/\D/g, ''), 10); if (!isNaN(v)) STK.toman = v; afterBal(); });
  function afterBal(){ fillTpBal(); renderTotals(); renderWallet(); renderStake(); renderTrade(); renderDeposits(); showToast('<span>موجودی به‌روز شد</span>'); }
  // SMS previews: every text the app sends, with sample values
  const SMS_DEMO = [
    ['otpLogin',    'کد ورود',                      () => `کد ورود شما: ${toFa('123456')}\nاین کد را در اختیار دیگران قرار ندهید.`],
    ['buy',         'خرید طلا',                     () => SMS_TEXT.buy({ grams:0.381, toman:10000000 })],
    ['sell',        'فروش طلا',                     () => SMS_TEXT.sell({ grams:0.5, toman:13105000 })],
    ['limit',       'ثبت سفارش با قیمت مشخص',      () => SMS_TEXT.limit({ buy:true, grams:1, p:25800000 })],
    ['topup',       'واریز تومان',                  () => SMS_TEXT.topup(5000000, 30000000)],
    ['stake',       'ثبت سپرده',                    () => SMS_TEXT.stake({ amount:5, months:6, rate:2.5, end:jAddDays(J_TODAY, 183), time:'۱۴:۲۰' })],
    ['stakeOtp',    'کد تأیید لغو سپرده',           () => SMS_TEXT.stakeOtp('123456')],
    ['stakeCancel', 'لغو سپرده',                    () => SMS_TEXT.stakeCancel({ amount:5 })],
    ['stakeMature', 'سررسید سپرده',                 () => SMS_TEXT.stakeMature(5, 5.125)],
    ['stakeRenew',  'سررسید و تمدید خودکار',        () => SMS_TEXT.stakeRenew(5, 0.125, 6)],
    ['dlvPlaced',   'ثبت سفارش تحویل',              () => SMS_TEXT.dlvPlaced(4, 3.5, 'گالری زرپین', jFmt(jAddDays(J_TODAY, 2), false))],
    ['dlvDelay',    'تأخیر در آماده‌سازی',          () => SMS_TEXT.dlvDelay('گالری زرپین', jFmt(jAddDays(J_TODAY, 6), false))],
    ['dlvReady',    'آماده تحویل',                () => SMS_TEXT.dlvReady(4, 'گالری زرپین', ['482913', '660154', '907321', '135288'])],
    ['dlvOtp',      'کد تأیید سفارش تحویل',         () => otpSms('ثبت سفارش تحویل فیزیکی', '123456')],
    ['apiOtp',      'کد تأیید ساخت / حذف API', () => otpSms('ساخت API', '123456')],
    ['apiCreated',  'ساخت API',                     () => SMS_TEXT.apiCreated('ربات معاملاتی')],
    ['apiDeleted',  'حذف API',                      () => SMS_TEXT.apiDeleted('ربات معاملاتی')],
    ['dlvDone',     'تحویل شد',                     () => SMS_TEXT.dlvDone(4, 'گالری زرپین')],
    ['dlvCxUser',   'لغو سفارش تحویل (کاربر)',      () => SMS_TEXT.dlvCxUser(3.79)],
    ['loanLock',    'قفل وثیقه وام',              () => SMS_TEXT.loanLock({ grams:3.281, amount:50000000, deadline:jAddDays(J_TODAY, 10) })],
    ['loanRemind',  'یادآوری وام (+۲۴ ساعت)',        () => SMS_TEXT.loanRemind({ amount:50000000 })],
    ['loanExpired', 'لغو درخواست از سوی ونسی',            () => SMS_TEXT.loanExpired({ grams:3.281 })],
    ['loanPaid',    'واریز وام',                     () => SMS_TEXT.loanPaid({ amount:50000000, prov:'blu' })],
    ['loanRejected','رد درخواست وام',                () => SMS_TEXT.loanRejected({ grams:3.281, reason:'رتبه اعتباری کافی نبود' })],
    ['loanCancelled','لغو درخواست وام',              () => SMS_TEXT.loanCancelled({ grams:3.281 })],
    ['loanDeduct',  'کسر قسط از وثیقه',              () => SMS_TEXT.loanDeduct(2, 0.18)],
    ['loanWarn',    'هشدار سلامت وثیقه',             () => SMS_TEXT.loanWarn()],
    ['loanAdded',   'افزایش وثیقه',                  () => SMS_TEXT.loanAdded(0.35)],
    ['loanSold',    'فروش وثیقه (لیکوئید)',          () => SMS_TEXT.loanSold(4.12, 0.46)],
    ['loanSettled', 'تسویه وام',                   () => SMS_TEXT.loanSettled({ grams:3.281 })],
    ['dlvCxBranch', 'لغو سفارش تحویل (شعبه)',       () => SMS_TEXT.dlvCxBranch('سکه پرواز', 0.565)],
  ];
  // a separate page with every SMS the app sends (title + full text); «نمایش» plays it on the phone
  function renderSmsPage(){
    $('#smsList').innerHTML = SMS_DEMO.map(([k, n, f]) => `<article class="smsp-item"><div class="smsp-t"><b>${n}</b><button type="button" data-sms="${k}">نمایش</button></div><p>${f().replace(/\n/g, '<br>')}</p></article>`).join('');
  }
  $('#tpSmsOpen').addEventListener('click', () => { renderSmsPage(); $('#smsPage').hidden = false; });
  $('#smsPageX').addEventListener('click', () => { $('#smsPage').hidden = true; });
  $('#smsPage').addEventListener('click', e => {
    if (e.target === e.currentTarget) return ($('#smsPage').hidden = true);
    const b = e.target.closest('[data-sms]'); if (!b) return; const d = SMS_DEMO.find(x => x[0] === b.dataset.sms); if (d) sendSms(d[2](), { delay:150 });
  });
  function setPanel(open){ tpToggle.setAttribute('aria-expanded', open); }   // the panel is always open (no `hidden`: some hosts force [hidden] to display:none)
  tpToggle.addEventListener('click', e => { e.stopPropagation(); setPanel(tpPanel.hidden); });
  document.addEventListener('pointerdown', e => { if (!tpPanel.hidden && !e.target.closest('.tp-wrap')) setPanel(false); });
  const wide = () => true;                 // panel is always open now
  applyTest(); fillPrices();

  /* ---------- jump straight to any screen / sheet (keeps the current test switches) ---------- */
  function showOnly(name){
    Object.keys(screens).forEach(n => setPos(n, n === name ? 'current' : n === 'home' ? 'under' : 'next', false));
    state.screen = name; caption();
  }
  function openTrade(){ switchTab('trade'); }
  function forceStake(){ if (test.login !== '1' || test.balance !== '1'){ test.login = '1'; test.balance = '1'; applyTest(); } }
  function forceDeps(){ forceStake(); if (test.deps === 'none'){ test.deps = 'many'; syncTp(); setDeps(); } }
  function forceT2(){ if (test.login !== '1' || test.tradev !== 'new' || test.balance !== '1'){ test.login = '1'; test.tradev = 'new'; test.balance = '1'; applyTest(); } switchTab('trade'); }

  /* =====================================================================
     10b) خرید قسطی — credit gold purchase. Flow from the Figma «Section 1»; every piece is the app's own component
     (the loan's calculator, details, hero gauge, tabs and sheets · feature intro · FAQ sheet · OTP sheet · result page).
       tile → «خرید قسطی»: the live credit, or the list (empty → feature intro)
       request (amount · months · provider) → details + terms →
         zarpin: pay services fee + 1st instalment → OTP → active (gold lands in the wallet as collateral)
         others: OTP → registered → hand-off to the provider (ونسی / ازکی‌وام) → pending · «بعداً» = unfinished
       active: hero gauge (healthy / warning) · tabs جزئیات / اقساط / تاریخچه · increase collateral · pay an instalment (zarpin)
     Numbers marked ASSUMED are placeholders until product sends the real values.
     ===================================================================== */
  Object.assign(screens, { ciList:$('#screenCiList'), ciView:$('#screenCiView'), ciReq:$('#screenCiReq'), ciDet:$('#screenCiDet'), ciAdd:$('#screenCiAdd'), ciRes:$('#screenCiRes') });
  const CI_MIN = 10e6, CI_MAX = 200e6;
  const CI_FEE = 0.03;                       // ASSUMED: «هزینه زیرساخت و خدمات» = 3٪ of the credit
  const CI_WARN = 0.977, CI_SELL = 0.905;    // warning / sale limits as a share of the credit (design: 70M → 68.36M / 63.36M)
  const CI_LIM = { gold:[CI_WARN, CI_SELL], silver:[0.95, 0.85] };   // ASSUMED: silver swings more → a wider safety margin
  const mW = m => m === 'silver' ? 'نقره' : 'طلا', mY = m => m === 'silver' ? 'نقره‌ی' : 'طلای', mPx = m => MARKET[m || 'gold'].v;
  var metalPick = null;                      // the shared «انتخاب دارایی» sheet: who gets the pick (null → the trade form)
  const CI_PROVS = [
    { id:'zarpin',  name:'زرپین',        bank:'زرپین',        mark:'ز',   color:'#AC6E26', rate:23, min:10e6, max:100e6, months:[6, 12],      via:'', metals:['gold', 'silver'] },
    { id:'blu',     name:'بلوبانک',      bank:'بلوبانک',      mark:'بلو', color:'#1F6FEB', rate:23, min:20e6, max:150e6, months:[6, 12, 18],  via:'ونسی', metals:['gold'] },
    { id:'ayandeh', name:'بانک آینده',   bank:'بانک آینده',   mark:'آ',   color:'#7A4E1D', rate:25, min:10e6, max:120e6, months:[6, 12, 24],  via:'ازکی‌وام', metals:['gold'] },
    { id:'gardesh', name:'بانک گردشگری', bank:'بانک گردشگری', mark:'گ',   color:'#0E8A6A', rate:24, min:50e6, max:200e6, months:[12, 18, 24], via:'ازکی‌وام', metals:['gold'] },
  ];
  const ciProv = id => CI_PROVS.find(p => p.id === id);
  const CI_BAR = 'assets/ci-bar-cfc157.webp';
  const ciLogo = p => `<span class="ln-logo xs" style="background:${p.color}">${p.mark}</span>`;
  const ciHero = (p, L, sub, m) => { const h = loanHero(p, L, sub + (m === 'silver' ? ' · نقره' : ''), 'مبلغ اعتبار'); return m === 'silver' ? h.replace(LN_IMG(), $('#walSilver img').src) : h; };
  const ciProvCell = p => `${ciLogo(p)}${p.name}${p.via ? ` <small class="ln-sub">از طریق ${p.via}</small>` : ''}`;
  const ciTip = (t, tip) => `<span class="tip-k" data-tip="${tip}">${t}${INFO_I}</span>`;
  const TIP = {
    fee:'هزینه دریافت اعتبار؛ مجموع هزینه عملیات و کارمزد دریافت اعتبار.',
    grams:'مقدار دریافتی بر اساس قیمت همین لحظه است و در زمان تأیید تأمین‌کننده، با قیمت همان لحظه نهایی می‌شود.',
    warn:'اگر ارزش وثیقه به این مبلغ برسد، اعتبار در حد هشدار است: پیامک می‌گیرید و با افزایش وثیقه، به وضعیت سالم برمی‌گردد.',
    sell:'اگر ارزش وثیقه به این مبلغ برسد، وثیقه فروخته (لیکوئید) و اعتبار بسته می‌شود؛ باقی‌مانده به کیف پول شما برمی‌گردد.',
  };

  /* ---------- the credits ---------- */
  var CI = null, CIS = [], CI_READY = false, ciWarnSeen = false;
  const ciQuote = (p, L, months, metal = 'gold') => { const inst = pmt(L, p.rate, months); return { p, L, months, metal, rate:p.rate, inst, total:inst * months, fee:Math.round(L * CI_FEE / 1e4) * 1e4, grams:f3(L / mPx(metal)) }; };
  function ciMake(pid, L, months, status, k = 1.0186, paid = 0, metal = 'gold'){
    const q = ciQuote(ciProv(pid), L, months, metal);
    return { ...q, id:'c' + Math.random().toString(36).slice(2, 7), status, paid, grams:f3(L * k / mPx(metal)), recv:f3(L * k / mPx(metal)),
      start:jAddM(jAddDays(J_TODAY, 2), -(paid + 1)), reqAt:[...J_TODAY, '۱۴:۲۷'], code:loanCode().replace('ZL', 'ZC'), events:[], deducted:[] };
  }
  const ciDue = (c, n) => jAddM(c.start, n - (c.upfront ? 1 : 0));          // zarpin: the 1st instalment is paid on the day of receipt
  const ciLive = () => CIS.find(c => ['active', 'pending', 'abandoned'].includes(c.status)) || null;
  function ciHealth(c, add = 0){
    const [wk, sk] = CI_LIM[c.metal || 'gold'], v = (c.grams + add) * mPx(c.metal), warnV = Math.round(c.L * wk), sellV = Math.round(c.L * sk);
    const startV = c.L * (wk + .0416);                                                               // value when the credit started (design: 71.3M for 70M)
    const inv = 1 / LN_WARN + (v - warnV) * (1 / LTV - 1 / LN_WARN) / (startV - warnV);        // the loan gauge's scale: «شروع» → 0.7, warning → 0.8
    return { val:v, warnV, sellV, ratio:1 / Math.max(.5, inv), st: v <= sellV ? 'bad' : v < warnV ? 'warn' : 'ok' };
  }
  const ciMinAdd = c => { const H = ciHealth(c); return H.st === 'warn' ? f3(Math.max(.001, ceil3((H.warnV * 1.002 - H.val) / mPx(c.metal)))) : 0; };
  function resetCi(){
    const t = test.ciState, metal = test.ciMetal || 'gold', pid = test.ciProv === 'zarpin' || metal === 'silver' ? 'zarpin' : 'blu';
    CIS = [];
    if (t === 'past' || t === 'active'){
      const s = ciMake('ayandeh', 50e6, 6, 'settled'); s.paid = 6; s.start = jAddM(J_TODAY, -14); s.ended = jAddM(J_TODAY, -8);
      const l = ciMake('blu', 150e6, 12, 'liquidated', .89); l.paid = 4; l.start = jAddM(J_TODAY, -7); l.ended = jAddM(J_TODAY, -2); l.sold = f3(l.grams * .78); l.left = f3(l.grams - l.sold);
      CIS.push(s, l);
    }
    if (['pending', 'abandoned', 'active'].includes(t)){
      const [wk] = CI_LIM[metal], c = ciMake(pid, 70e6, 12, t, test.ciHealth === 'warn' ? wk - .0155 : wk + .0416, t === 'active' && pid === 'zarpin' ? 2 : 0, metal);
      if (t === 'active'){
        c.events = [{ d:c.start, k:'recv', g:c.recv }];
        if (pid === 'zarpin'){ c.events.push({ d:jAddM(c.start, 1), k:'inst', t:c.inst }); c.events.push({ d:jAddM(c.start, 2), k:'inst', t:c.inst }); }
        c.events.push({ d:jAddDays(J_TODAY, -6), k:'add', g:.23 });
      } else c.start = J_TODAY;
      CIS.unshift(c);
    }
    CI = ciLive(); ciWarnSeen = false; ciAddTried = false;
  }

  /* ---------- entry: the live credit, or «خرید قسطی» (list · empty → feature intro) ---------- */
  FEATURE_INTROS.credit = { img:CI_BAR, title:'<span>خرید قسطی</span> طلا و نقره', sub:'طلا یا نقره را همین حالا به کیف پولتان بیاورید و هزینه‌اش را در اقساط ماهانه بپردازید.', cta:'درخواست اعتبار', items:[
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 5.6v5.6c0 4.3 2.9 8.1 7 9.8 4.1-1.7 7-5.5 7-9.8V5.6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>', 'بدون چک و ضامن', 'اعتبار ۱۰ تا ۲۰۰ میلیون تومان از زرپین و تأمین‌کننده‌های همکار.'],
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.25" y="5.25" width="17.5" height="15.5" rx="3"/><path d="M3.25 9.75h17.5M8 3.25v3.5M16 3.25v3.5M8 14h2M14 14h2M8 17h2"/></svg>', 'اقساط ۶ تا ۲۴ ماهه', 'قسط ماهانه و همه هزینه‌ها پیش از تأیید روشن است.'],
    ['<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18.5 7.5 9h9L20 18.5H4Z"/><path d="M9.5 9 11 5h2l1.5 4"/></svg>', 'از همان روز اول مال شماست', 'طلا یا نقره‌ی خریده‌شده تا پایان اقساط وثیقه اعتبار است و ارزشش را حفظ می‌کند.'],
  ] };
  renderIntro($('#ciIntro'), 'credit');
  FAQS.credit = { title:'پرسش‌های متداول', items:[
    { q:'خرید قسطی چیست؟', a:'با خرید قسطی، طلا یا نقره را همین حالا به کیف پول زرپین خود می‌آورید و هزینه آن را در اقساط ماهانه پرداخت می‌کنید. طلا یا نقره‌ی خریده‌شده تا پایان اقساط، وثیقه اعتبار است.' },
    { q:'نقره را هم می‌توانم قسطی بخرم؟', a:'بله. در صفحه درخواست اعتبار، از دکمه کنار «مبلغ اعتبار» نقره را انتخاب کنید. فعلاً اعتبار نقره فقط از زرپین ارائه می‌شود.' },
    { q:'چه مقدار اعتبار می‌توانم بگیرم؟', a:'از ۱۰ تا ۲۰۰ میلیون تومان، بسته به تأمین‌کننده و مدت بازپرداخت (۶ تا ۲۴ ماه).' },
    { q:'چه هزینه‌هایی دارد؟', a:'سود سالانه هر تأمین‌کننده و هزینه زیرساخت و خدمات پیش از تأیید در «جزئیات اعتبار» نمایش داده می‌شود. در اعتبار زرپین، هزینه خدمات و قسط اول هنگام دریافت پرداخت می‌شود.' },
    { q:'حد هشدار و حد فروش چیست؟', a:'اگر با افت قیمت، ارزش وثیقه به حد هشدار برسد، پیامک می‌گیرید و با افزایش وثیقه به وضعیت سالم برمی‌گردید. اگر به حد فروش برسد، وثیقه فروخته و اعتبار بسته می‌شود.' },
    { q:'اقساط را چطور پرداخت کنم؟', a:'اقساط اعتبار زرپین از همین صفحه (کیف پول یا درگاه) پرداخت می‌شود. اقساط سایر تأمین‌کننده‌ها در وب‌سایت همان تأمین‌کننده پرداخت می‌شود.' },
    { q:'اگر قسطی را پرداخت نکنم چه می‌شود؟', a:'معادل همان قسط از وثیقه کسر می‌شود و در تاریخچه اعتبار نمایش داده می‌شود.' },
  ] };
  $$('.ci-faq').forEach(b => b.addEventListener('click', () => openFaq('credit')));
  function openCi(){ if (!state.loggedIn) return openLogin(); const c = ciLive(); if (c) return openCiView(c, true); renderCiList(); $('#ciListWrap').scrollTop = 0; stGo('ciList'); }
  $('#homeCredit').addEventListener('click', openCi);
  const CST = { active:['فعال', 'act'], pending:['در حال بررسی', 'wait'], abandoned:['تکمیل نشده', 'warn'], settled:['تسویه‌شده', 'mat'], liquidated:['لیکوئیدشده', 'bad'], cancelled:['لغوشده', 'can'] };
  function ciMeta(c){
    if (c.status === 'pending') return `در حال بررسی در ${c.p.via}`;
    if (c.status === 'abandoned') return `ادامه در ${c.p.via} تکمیل نشده`;
    if (c.status === 'liquidated') return `وثیقه فروخته شد · ${g3(c.left)} به کیف پول برگشت`;
    if (c.status === 'active') return c.paid >= c.months ? 'همه اقساط پرداخت شد' : `قسط بعدی ${jFmt(ciDue(c, c.paid + 1), false)} · ${T_(c.inst)}`;
    return `${c.status === 'cancelled' ? 'لغو شد' : 'تسویه شد'}${c.ended ? ' · ' + jFmt(c.ended, false) : ''}`;
  }
  function renderCiList(){
    const empty = !CIS.length;
    $('#ciList').hidden = empty; $('#ciEmpty').hidden = !empty; $('#ciListFoot').hidden = empty || !!ciLive(); $('#ciListWrap').classList.toggle('is-empty', empty);
    $('#ciList').innerHTML = CIS.map(c => { const [st, cls] = CST[c.status], H = c.status === 'active' ? ciHealth(c) : null;
      return `<button type="button" class="dp-card" data-id="${c.id}"><div class="dp-top"><b>${fmtNum(c.L)} تومان · ${c.p.name}${c.metal === 'silver' ? ' · نقره' : ''}</b><span class="dp-badge ${cls}">${st}</span></div><div class="dp-meta"><span>${ciMeta(c)}</span><span>${toFa(c.months)} ماهه</span></div>`
        + (H ? `<div class="dp-health ${H.st}"><i></i><b>${H.st === 'warn' ? 'در حد هشدار' : 'وثیقه سالم'}</b><span>ارزش وثیقه ${T_(rnd4(H.val))}</span></div>` : '') + '</button>'; }).join('');
  }
  $('#ciList').addEventListener('click', e => { const b = e.target.closest('.dp-card'); if (b) openCiView(CIS.find(c => c.id === b.dataset.id)); });
  $('#ciNew').addEventListener('click', () => openCiReq());
  $('#ciEmptyNew').addEventListener('click', () => openCiReq());
  $('#ciAllBtn').addEventListener('click', () => { renderCiList(); stGo('ciList'); });

  /* ---------- request: amount · months · provider (the loan calculator's parts) ---------- */
  const RQ = { raw:'70000000', months:12, prov:'zarpin', req:'', metal:'gold' };
  const ciInput = $('#ciInput');
  function openCiReq(){
    if (!state.loggedIn) return openLogin();
    { const c = ciLive(); if (c) return openCiView(c, true); }                   // one credit at a time
    RQ.req = ''; renderCiReq(); $('#ciReqS').scrollTop = 0; stGo('ciReq');
  }
  const ciMatches = L => test.ciFind === 'none' ? [] : CI_PROVS.filter(p => p.metals.includes(RQ.metal) && L >= p.min && L <= p.max && p.months.includes(RQ.months));
  function renderCiReq(){
    const L = +RQ.raw || 0, ok = L >= CI_MIN && L <= CI_MAX;
    $('#ciVal').textContent = fmtRaw(RQ.raw); if (ciInput.value !== RQ.raw) ciInput.value = RQ.raw;
    $('#ciMetal span').textContent = mW(RQ.metal); $('#ciMetal img').src = metalImg(RQ.metal);
    $('#ciCap').innerHTML = L ? `معادل <b>${g3(L / mPx(RQ.metal))} ${mW(RQ.metal)}</b>` : ''; $('#ciCap').hidden = !L;
    const msg = RQ.req || (RQ.raw && !ok ? 'مبلغ اعتبار باید بین ۱۰ تا ۲۰۰ میلیون تومان باشد.' : '');
    $('#ciHint').textContent = msg || 'بین ۱۰ تا ۲۰۰ میلیون تومان'; $('#ciHint').classList.toggle('bad', !!msg); $('#ciCard').classList.toggle('bad', !!msg);
    const sl = $('#ciSlider'); sl.value = Math.min(CI_MAX, Math.max(CI_MIN, L || CI_MIN)); sl.style.setProperty('--fill', (L ? (sl.value - CI_MIN) / (CI_MAX - CI_MIN) * 100 : 0) + '%');
    $('#ciMonths').innerHTML = [6, 12, 18, 24].map(m => `<button type="button" data-m="${m}" class="${m === RQ.months ? 'on' : ''}">${toFa(m)} ماه</button>`).join('');
    const list = ok ? ciMatches(L) : [];
    if (!list.some(p => p.id === RQ.prov) && list.length) RQ.prov = list[0].id;
    $('#ciOffers').innerHTML = !ok ? '<p class="ci-none">مبلغ اعتبار را وارد کنید تا تأمین‌کننده‌های مناسب را ببینید.</p>'
      : !list.length ? `<div class="snack warn">${WARN_SVG}<span>${RQ.metal === 'silver' && test.ciFind !== 'none' ? 'اعتبار نقره فعلاً فقط از زرپین است و برای این مبلغ و مدت ارائه نمی‌شود. مبلغ (تا ۱۰۰ میلیون) یا مدت (۶ یا ۱۲ ماه) را تغییر دهید.' : 'برای این مبلغ و مدت، تأمین‌کننده‌ای پیدا نشد. مبلغ یا مدت بازپرداخت را تغییر دهید.'}</span></div>`
      : list.map(p => `<button type="button" class="ln-prov${p.id === RQ.prov ? ' on' : ''}" data-p="${p.id}" role="radio" aria-checked="${p.id === RQ.prov}">
          <span class="ln-ptop">${ciLogo(p).replace(' xs', '')}<em class="ln-tag${p.via ? ' via' : ''}">${p.via ? 'از طریق ' + p.via : 'دریافت آنی'}</em></span>
          <span class="ln-pt"><b>${p.name}</b><small>بدون چک و ضامن · سود سالانه ${pctFa(p.rate)}</small></span><span class="ln-range">قسط ماهانه <b class="ci-inst">${T_(ciQuote(p, L, RQ.months).inst)}</b></span></button>`).join('');
  }
  let ciSkT = null, ciTypeT = 0;
  function ciSkel(){ const els = $$('#ciOffers .ci-inst'); els.forEach(e => e.classList.add('skel')); clearTimeout(ciSkT); ciSkT = setTimeout(() => els.forEach(e => e.classList.remove('skel')), 700); }
  function ciSet(r, how){ RQ.raw = r; RQ.req = ''; renderCiReq(); clearTimeout(ciTypeT); if (!RQ.raw) return; if (how === 'type') ciTypeT = setTimeout(ciSkel, 1000); else if (how !== 'drag') ciSkel(); }
  registerInput(ciInput, 'num', k => ciSet(typeInto(RQ.raw, k, false, 9), 'type'));
  ciInput.addEventListener('input', () => ciSet(cleanNum(ciInput.value, false, 9), 'type'));
  ciInput.addEventListener('focus', () => { $('#ciCard').classList.add('focused'); $('#ciNum').classList.add('focused'); });
  ciInput.addEventListener('blur',  () => { $('#ciCard').classList.remove('focused'); $('#ciNum').classList.remove('focused'); });
  $('#ciCard').addEventListener('click', e => { if (!e.target.closest('input')){ ciInput.focus({ preventScroll:true }); openKb(ciInput); } });
  $('#ciCap').addEventListener('click', () => openCiInfo(RQ.metal === 'silver' ? $('#walSilver img').src : CI_BAR, `مقدار ${mY(RQ.metal)} دریافتی`, `مقدار ${mW(RQ.metal)} بر اساس مبلغ اعتبار و قیمت لحظه‌ای ${mW(RQ.metal)} محاسبه شده است. چون تأیید تأمین‌کننده ممکن است زمان‌بر باشد، مقدار نهایی با قیمت لحظه تأیید و تخصیص اعتبار محاسبه می‌شود.`));
  $('#ciMetal').addEventListener('click', () => { closeKb(); metalPick = m => { if (m === RQ.metal) return; RQ.metal = m; RQ.req = ''; renderCiReq(); if (RQ.raw) ciSkel(); }; $$('#metalModal [data-asset]').forEach(o => o.classList.toggle('on', o.dataset.asset === RQ.metal)); openModal($('#metalModal')); });
  $('#ciSlider').addEventListener('input', e => { closeKb(); ciSet(String(Math.round(+e.target.value / 1e6) * 1e6), 'drag'); });
  $('#ciSlider').addEventListener('change', () => { if (RQ.raw) ciSkel(); });
  $('#ciMonths').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; closeKb(); RQ.months = +b.dataset.m; renderCiReq(); if (RQ.raw) ciSkel(); });
  $('#ciOffers').addEventListener('click', e => { const b = e.target.closest('.ln-prov'); if (!b) return; closeKb(); RQ.prov = b.dataset.p; $$('#ciOffers .ln-prov').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); });
  $('#ciReqBtn').addEventListener('click', () => {
    const L = +RQ.raw || 0, list = L >= CI_MIN && L <= CI_MAX ? ciMatches(L) : [];
    if (!RQ.raw || L < CI_MIN || L > CI_MAX){ if (!RQ.raw) RQ.req = 'مبلغ اعتبار را وارد کنید.'; renderCiReq(); shake($('#ciCard')); ciInput.focus({ preventScroll:true }); return openKb(ciInput); }
    if (!list.length) return shake($('#ciOffers'));
    closeKb(); openCiDet(ciQuote(ciProv(RQ.prov), L, RQ.months, RQ.metal));
  });

  /* ---------- details (the loan details' parts) + terms ---------- */
  let Q = null, ciAgree = false;
  const ciSteps = (p, at, m = 'gold') => {
    const S_ = p.via ? [['ثبت درخواست', 'زرپین'], ['تأیید با کد', 'زرپین'], ['احراز هویت و اعتبارسنجی', `${p.via} · ${p.bank}`], ['واریز ' + mW(m), 'به کیف پول زرپین شما']]
                     : [['ثبت درخواست', 'زرپین'], ['پرداخت هزینه خدمات و قسط اول', 'کیف پول یا درگاه'], ['تأیید با کد', 'زرپین'], ['واریز ' + mW(m), 'آنی، به کیف پول زرپین شما']];
    return '<ol class="ln-steps">' + S_.map(([t, s_], i) => `<li class="${i < at ? 'done' : i === at ? 'now' : 'wait'}" style="--i:${i}"><span class="ln-sn">${i < at ? CK : toFa(i + 1)}</span><div><b>${t}</b><small>${s_}</small></div></li>`).join('') + '</ol>';
  };
  const ciSched = (c, start) => { let h = ''; for (let i = 1; i <= c.months; i++){ const ded = (c.deducted || []).find(d => d.n === i);
    const st = c.paid == null ? '' : i <= c.paid ? (ded ? '<em class="dp-badge bad ln-st">کسر از وثیقه</em>' : '<em class="dp-badge act ln-st">پرداخت شد</em>') : i === c.paid + 1 ? '<em class="dp-badge wait ln-st">قسط بعدی</em>' : '';
    h += `<div class="ln-tr${c.paid != null && i <= c.paid ? ' paid' : ''}"><span>قسط ${toFa(i)}</span><span>${st || jFmt(c.upfront ? jAddM(start, i - 1) : jAddM(start, i))}</span><b>${fmtNum(c.inst)}</b></div>`; } return h; };
  function openCiDet(q){ Q = q; ciAgree = false; renderCiDet(); $('#ciDetB').scrollTop = 0; stGo('ciDet'); }
  function renderCiDet(){
    const q = Q, p = q.p, z = !p.via;
    let h = ciHero(p, q.L, `${toFa(q.months)} ماهه · ${p.name}`, q.metal);
    h += '<div class="lx-rows">' + srow('تأمین‌کننده', ciProvCell(p)) + srow('قسط ماهانه', T_(q.inst))
      + srow(z ? mY(q.metal) + ' دریافتی' : ciTip(mY(q.metal) + ' دریافتی', TIP.grams), `${z ? '' : 'حدود '}${g3(q.grams)} <small class="ln-sub">≈ ${T_(q.L)}</small>`) + srow('ضمانت', 'بدون چک و ضامن') + '</div>';
    h += '<div class="sec-div"></div><div class="lx-card"><div class="lx-h">هزینه‌ها</div>'
      + srow(`سود اقساط <small class="ln-sub">${pctFa(q.rate)} سالانه</small>`, T_(q.total - q.L)) + srow(ciTip('هزینه زیرساخت و خدمات', TIP.fee), T_(q.fee))
      + srow('مجموع بازپرداخت', T_(q.total + q.fee), 'total') + '</div>';
    h += z ? `<div class="sec-div"></div><div class="lx-card"><div class="lx-h">پرداخت هنگام دریافت</div>${srow('هزینه زیرساخت و خدمات', T_(q.fee))}${srow('قسط اول', T_(q.inst))}${srow('مبلغ قابل پرداخت', T_(q.fee + q.inst), 'total')}</div>`
      : `<div class="snack warn">${WARN_SVG}<span>هزینه زیرساخت و خدمات پس از تأیید ${p.via}، از ${mY(q.metal)} واریزشده به کیف پول زرپین شما کسر می‌شود.</span></div>`;
    h += `<div class="sec-div"></div><div class="lx-schedw"><button type="button" class="lx-link" id="ciSched" aria-expanded="false"><span><b>جدول اقساط</b><small>${toFa(q.months)} قسط · تاریخ‌ها پس از دریافت قطعی می‌شوند</small></span><i aria-hidden="true">${FAQ_CHEV}</i></button>
      <div class="lx-sched" id="ciTable" hidden><div class="ln-table">${ciSched({ ...q, paid:null, upfront:!p.via }, J_TODAY)}</div></div></div>`;
    h += `<div class="sec-div"></div><div class="lx-card"><div class="lx-h">مسیر دریافت</div>${ciSteps(p, 0, q.metal)}</div>`;
    h += `<ul class="ln-rules"><li>${mY(q.metal)} خریده‌شده تا پایان اقساط وثیقه اعتبار است و با پرداخت همه اقساط آزاد می‌شود.</li><li>اگر قسطی پرداخت نشود، معادل همان قسط از وثیقه کسر می‌شود.</li><li>اگر ارزش وثیقه به حد فروش برسد، وثیقه فروخته و اعتبار بسته می‌شود.</li></ul>`;
    $('#ciDetB').innerHTML = h; ciAgreeSync();
    $('#ciDetBtn .label').textContent = z ? `تأیید و پرداخت ${T_(q.fee + q.inst)}` : 'تأیید و ادامه';
  }
  function ciAgreeSync(){ $('#ciAgree').classList.toggle('on', ciAgree); $('#ciAgree').setAttribute('aria-checked', ciAgree); if (ciAgree) $('#ciAgree').classList.remove('error'); }
  $('#ciDetB').addEventListener('click', e => {
    const b = e.target.closest('#ciSched'); if (!b) return;
    const t = $('#ciTable'), open = t.hidden;
    morphHeight(b.parentElement, () => { t.hidden = !open; b.setAttribute('aria-expanded', open); b.classList.toggle('open', open); });
    if (open){ fadeIn([...t.querySelectorAll('.ln-tr')].slice(0, 8), 20); setTimeout(() => b.scrollIntoView({ block:'start', behavior:'smooth' }), 60); }
  });
  $('#ciAgree').addEventListener('click', e => { if (e.target.closest('.terms-link')) return; ciAgree = !ciAgree; ciAgreeSync(); });
  function openCiTerms(){
    const via = Q && Q.p.via ? Q.p.via : 'زرپین', mw = mW(Q && Q.metal);
    $('#ciTermsB').innerHTML = [['شرایط خرید اعتباری ' + mw, `خرید اعتباری ${mw} از زرپین با تأمین مالی ${via} انجام می‌شود. مبلغ اعتبار پس از تأیید هویت و اعتبارسنجی خریدار تخصیص داده می‌شود. قیمت نهایی ${mw} بر اساس نرخ لحظه تأیید و تخصیص اعتبار محاسبه می‌شود و ممکن است با مبلغ تخمینی اولیه متفاوت باشد.`],
      ['تعهدات خریدار', 'خریدار متعهد می‌شود اقساط را در سررسیدهای تعیین‌شده پرداخت کند. در صورت تأخیر، جریمه دیرکرد مطابق مصوبات بانک مرکزی به بدهی افزوده می‌شود و عدم پرداخت ممکن است به سامانه‌های اعتبارسنجی گزارش شود.'],
      ['الزامات بازپرداخت', `بازپرداخت طبق جدول اقساط انجام می‌شود و پرداخت زودتر از موعد بدون جریمه ممکن است. در صورت نکول، ${via} حق مطالبه کل مبلغ باقی‌مانده را به‌صورت یکجا دارد و زرپین می‌تواند ارائه خدمات به خریدار را متوقف کند.`]]
      .map(([t, d]) => `<div class="rule-card"><div class="rc-head"><b>${t}</b></div><p class="ci-rp">${d}</p></div>`).join('');
    openModal($('#ciTermsModal'));
  }
  $('#ciTerms').addEventListener('click', openCiTerms);
  $('#ciTermsOk').addEventListener('click', () => { ciAgree = true; ciAgreeSync(); closeModal($('#ciTermsModal')); });
  $('#ciDetBtn').addEventListener('click', () => {
    if (!ciAgree){ $('#ciAgree').classList.add('error'); shake($('#ciAgree')); return showToast('<span>برای ادامه، شرایط و تعهدات را بپذیرید</span>'); }
    if (test.kyc !== '1') return openKycSheet(ciProceed);
    ciProceed();
  });
  function ciProceed(){
    if (Q.p.via) return ciOtp(() => { const c = ciMake(Q.p.id, Q.L, Q.months, 'abandoned', 1.0186, 0, Q.metal); c.start = J_TODAY; CIS.unshift(c); CI = c;
      ciResult({ img:$('#brOk .br-img').src, t:'درخواست شما ثبت شد', p:`برای ادامه دریافت اعتبار (احراز هویت و اعتبارسنجی) به وب‌سایت ${Q.p.via} منتقل می‌شوید.`,
        rows:srow('مبلغ اعتبار', T_(Q.L)) + srow('تأمین‌کننده', ciProvCell(Q.p)) + srow('کد پیگیری', codeCell(c.code)), main:['ادامه در ' + Q.p.via, () => ciToProvider(c)], sub:['بعداً', () => openCiView(c, true, true)] }); });
    openCiPay({ title:'پرداخت هزینه و قسط اول', amount:Q.fee + Q.inst, rows:srow('هزینه زیرساخت و خدمات', T_(Q.fee)) + srow('قسط اول', T_(Q.inst)), onPaid:() => ciOtp(() => {
      const c = ciMake('zarpin', Q.L, Q.months, 'active', 1, 1, Q.metal); c.start = J_TODAY; c.upfront = true; c.grams = c.recv = Q.grams; c.events = [{ d:J_TODAY, k:'recv', g:Q.grams }, { d:J_TODAY, k:'inst', t:Q.inst }];
      CIS.unshift(c); CI = c; if (Q.metal === 'silver') STK.silver = f3((STK.silver || 0) + Q.grams); else STK.goldTotal = f3(STK.goldTotal + Q.grams); renderTotals(); renderWallet();
      sendSms(`اعتبار خرید ${mW(Q.metal)} زرپین فعال شد.\n${g3(Q.grams)} ${mW(Q.metal)} به کیف پول شما واریز شد.\nقسط بعدی: ${T_(Q.inst)}`);
      ciResult({ img:$('#brOk .br-img').src, t:'اعتبار شما فعال شد', p:`${g3(Q.grams)} ${mW(Q.metal)} به کیف پول شما واریز شد و تا پایان اقساط وثیقه اعتبار است.`,
        rows:srow('مبلغ اعتبار', T_(Q.L)) + srow(mY(Q.metal) + ' دریافتی', g3(Q.grams)) + srow('قسط ماهانه', T_(Q.inst)) + srow('پرداخت‌شده امروز', T_(Q.fee + Q.inst), 'total'),
        main:['مشاهده اعتبار', () => openCiView(c, true, true)], sub:['کیف پول', () => { stStack = []; switchTab('wallet'); }] });
    }) });
  }
  const ciOtp = after => openOtpSheet({ title:'تأیید درخواست اعتبار', cta:'تأیید و ادامه', what:'دریافت اعتبار خرید', onVerify:after });
  // hand-off to the provider: the app's «در حال انتقال» page; back in the app the request is in review
  function ciRedir(via, after){
    $('#rdSpin img').src = $('#brSpin img').src; $('#screenRedir h2').textContent = 'در حال انتقال به ' + via; stGo('redir');
    setTimeout(() => { $('#screenRedir h2').textContent = 'در حال انتقال به ونسی'; if (state.screen !== 'redir') return; showToast(`<span>در نسخه واقعی، اینجا ${via} باز می‌شود</span>`); after(); }, 2400);
  }
  function ciToProvider(c){
    ciRedir(c.p.via, () => {
      c.status = 'pending'; c.start = J_TODAY;
      sendSms(`درخواست اعتبار خرید طلای شما در ${c.p.via} ثبت شد و در حال بررسی است. نتیجه با پیامک اطلاع داده می‌شود.`, { delay:1600 });
      openCiView(c, true, true);
    });
  }

  /* ---------- payment sheet (the loan's lock-sheet layout): wallet first, the rest through the gateway ---------- */
  let PAY = null;
  function openCiPay(cfg){ PAY = { ...cfg, useW:STK.toman > 0 }; $('#ciPayT').textContent = cfg.title; renderCiPay(); openModal($('#ciPayModal')); }
  function renderCiPay(){
    const w = PAY.useW ? Math.min(STK.toman, PAY.amount) : 0, gw = PAY.amount - w;
    if (!PAY.amount){ $('#ciPayB').innerHTML = `<div class="stc-rows">${PAY.rows || ''}</div><p class="ci-note">مقدار ${mW(CI && CI.metal)} از موجودی کیف پول شما به وثیقه منتقل می‌شود.</p>`; $('#ciPayBtn .label').textContent = 'تأیید و افزایش وثیقه'; return; }
    $('#ciPayB').innerHTML = `<div class="stc-rows">${PAY.rows || ''}${srow('مبلغ کل', T_(PAY.amount), 'total')}</div>
      <button type="button" class="sw-card${PAY.useW ? ' on' : ''}" id="ciUseW" role="switch" aria-checked="${PAY.useW}" ${STK.toman ? '' : 'disabled'}><span class="sw-t"><b>استفاده از موجودی کیف پول</b><small>موجودی: ${T_(STK.toman)}</small></span><span class="sw" aria-hidden="true"><i><b></b><b></b><b></b></i></span></button>
      <div class="stc-rows">${srow('از کیف پول', T_(w))}${srow('پرداخت از درگاه', T_(gw), 'total')}</div>`;
    $('#ciPayBtn .label').textContent = gw ? `پرداخت ${T_(gw)}` : 'پرداخت از کیف پول';
  }
  $('#ciPayB').addEventListener('click', e => { if (e.target.closest('#ciUseW') && STK.toman && PAY){ PAY.useW = !PAY.useW; renderCiPay(); } });
  $('#ciPayBtn').addEventListener('click', async () => {
    if (!PAY) return; const b = $('#ciPayBtn'), w = PAY.useW ? Math.min(STK.toman, PAY.amount) : 0;
    setLoading(b, true); await wait(PAY.amount - w ? 1600 : 900); setLoading(b, false);         // gateway: demo — paid straight away
    STK.toman -= w; renderTotals(); renderWallet();
    closeModal($('#ciPayModal')); const f = PAY.onPaid, info = { fromW:w, gw:PAY.amount - w }; PAY = null; setTimeout(() => f(info), 260);
  });
  // one result page for the whole feature (the purchase flow's result layout)
  let RS = null;
  function ciResult(r){
    RS = r;
    $('#ciResB').innerHTML = `<img class="br-img" src="${r.img}" alt="" width="80" height="80"><h2>${r.t}</h2>${r.p ? `<p>${r.p}</p>` : ''}${r.rows ? `<div class="stc-rows br-rows">${r.rows}</div>` : ''}
      <div class="br-acts"><button type="button" class="btn" data-r="main"><span class="label">${r.main[0]}</span><span class="spinner" aria-hidden="true"></span></button>${r.sub ? `<button type="button" class="btn-naked" data-r="sub">${r.sub[0]}</button>` : ''}</div>`;
    if (state.screen === 'ciRes') fadeIn([...$('#ciResB').children]); else stGo('ciRes');
  }
  $('#ciResB').addEventListener('click', e => {
    const cp = e.target.closest('[data-copycode]'); if (cp){ try { navigator.clipboard.writeText(cp.dataset.copycode); } catch {} return showToast(OK_ICON + '<span>کد پیگیری کپی شد</span>'); }
    const b = e.target.closest('[data-r]'); if (b && RS) RS[b.dataset.r][1](b);
  });

  /* ---------- one credit, every status (the loan page's parts: hero gauge · tabs · footer) ---------- */
  let ciTab = 'det';
  function openCiView(c, asSection = false, reset = false){
    CI = c; ciTab = 'det'; $('#screenCiView .title').textContent = asSection ? 'خرید قسطی' : 'جزئیات اعتبار';
    $('#ciAllBtn').hidden = !asSection; renderCiView(); $('#ciViewB').scrollTop = 0;
    if (reset){ $$('.modal.open').forEach(closeModal); stStack = ['home']; go('ciView', true); } else stGo('ciView');
    if (c.status === 'active' && ciHealth(c).st === 'warn' && !ciWarnSeen) setTimeout(() => { if (state.screen === 'ciView' && !document.querySelector('.modal.open')) ciWarnSheet(); }, 700);
  }
  function ciGauge(c, H){
    return `<div class="lh ${H.st}"><div class="lh-g">${gaugeSvg(H.ratio, 'شروع اعتبار')}
      <div class="lh-in"><span class="lh-lbl"><span>ارزش ${mY(c.metal)} وثیقه</span></span><b>${fmtNum(rnd4(H.val))}</b><span class="u">تومان</span><span class="lh-st"><i></i>${LH_WORD[H.st]}</span><span class="lh-pill">${g3(c.grams)} ${c.metal === 'silver' ? 'نقره' : 'طلای ۱۸ عیار'}</span></div></div>
      <p class="lh-px">قیمت هر گرم ${mW(c.metal)}: ${T_(mPx(c.metal))}</p></div>`
      + (H.st === 'warn' ? `<div class="snack warn lh-warnbox">${WARN_SVG}<span>ارزش وثیقه به حد هشدار رسیده است. برای جلوگیری از فروش وثیقه، وثیقه را افزایش دهید.</span></div>` : '')
      + `<div class="sec-div"></div><div class="lx-rows lh-rows">${srow(ciTip('حد هشدار', TIP.warn), T_(rnd4(H.warnV)))}${srow(ciTip('حد فروش', TIP.sell), T_(rnd4(H.sellV)))}</div>`
      + `<button type="button" class="lh-help" data-cv="faq">اگر به حد هشدار برسم چه کنم؟ <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg></button>`;
  }
  function ciPanel(c){
    if (ciTab === 'inst') return `<p class="lv-isum">${toFa(c.paid)} از ${toFa(c.months)} قسط پرداخت شده${c.paid < c.months ? ` · قسط بعدی ${jFmt(ciDue(c, c.paid + 1), false)}` : ''}${c.p.via ? ` · پرداخت در ${c.p.via}` : ''}</p><div class="ln-table">${ciSched(c, c.start)}</div>`;
    if (ciTab === 'hist'){
      const EV = { recv:['دریافت اعتبار', `${mY(c.metal)} خریده‌شده · وثیقه اعتبار`, 'in', e => '+' + g3(e.g)], inst:['پرداخت قسط', 'از کیف پول یا درگاه', '', e => T_(e.t)],
                   add:['افزایش وثیقه', `از کیف پول ${mW(c.metal)}`, 'in', e => '+' + g3(e.g)], ded:['کسر از وثیقه', 'قسط پرداخت نشد', 'out', e => '−' + g3(e.g)] };
      const ev = [...c.events].sort((a, b) => jIdx(b.d) - jIdx(a.d));
      return `<p class="lv-isum">وثیقه فعلی: ${g3(c.grams)}</p><div class="lv-hist">` + ev.map(e => { const [t, s_, cl, v] = EV[e.k]; return `<div class="lv-ev"><span><b>${t}</b><small>${s_} · ${jFmt(e.d, false)}</small></span><em class="${cl}">${v(e)}</em></div>`; }).join('') + '</div>';
    }
    const [st, cls] = CST[c.status];
    return '<div class="lx-rows">' + srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`) + srow('کد پیگیری', codeCell(c.code)) + srow('مبلغ اعتبار', T_(c.L)) + srow('تأمین‌کننده', ciProvCell(c.p))
      + srow('مانده بدهی', T_(Math.max(0, c.inst * (c.months - c.paid)))) + srow('قسط ماهانه', T_(c.inst)) + srow('مدت', `${toFa(c.months)} ماه`) + srow('سود سالانه', pctFa(c.rate))
      + srow(ciTip('هزینه زیرساخت و خدمات', TIP.fee), T_(c.fee)) + srow('وثیقه', `${g3(c.grams)} ${mW(c.metal)}`) + srow('تاریخ دریافت', jFmt(c.start)) + '</div>';
  }
  function renderCiView(){
    const c = CI; if (!c) return;
    const p = c.p, [st, cls] = CST[c.status], newBtn = ciLive() ? '' : '<button type="button" class="btn" data-cv="new"><span class="label">درخواست اعتبار جدید</span></button>';
    let h = '', f = '';
    if (c.status === 'pending' || c.status === 'abandoned'){
      const ab = c.status === 'abandoned';
      h = ciHero(p, c.L, `${toFa(c.months)} ماهه · ${p.name}`, c.metal)
        + '<div class="lx-rows">' + srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`) + srow('کد پیگیری', codeCell(c.code)) + srow('تأمین‌کننده', ciProvCell(p)) + srow('قسط ماهانه', T_(c.inst))
        + srow(ciTip(mY(c.metal) + ' دریافتی', TIP.grams), 'حدود ' + g3(c.recv)) + srow('تاریخ درخواست', jFmtT(c.reqAt, c.reqAt[3])) + '</div>'
        + `<div class="snack warn">${WARN_SVG}<span>${ab ? `درخواست شما در ${p.via} تکمیل نشده است. اگر تکمیل نشود، به‌صورت خودکار لغو می‌شود.` : `درخواست شما در ${p.via} در حال بررسی است. بررسی ممکن است تا ۳ روز کاری طول بکشد؛ نتیجه را با پیامک اطلاع می‌دهیم.`}</span></div>`
        + `<div class="sec-div"></div><div class="lx-card"><div class="lx-h">مسیر دریافت</div>${ciSteps(p, 2, c.metal)}</div>`;
      f = ab ? `<button type="button" class="btn" data-cv="resume"><span class="label">ادامه در ${p.via}</span></button><button type="button" class="btn-naked danger" data-cv="cancel">لغو درخواست</button>` : '';
    } else if (c.status === 'active'){
      const H = ciHealth(c), z = !p.via, done = c.paid >= c.months;
      h = ciGauge(c, H) + `<div class="sec-div"></div><div class="hs-tablist lv-tabs" id="ciTabs" role="tablist">${[['det', 'جزئیات'], ['inst', 'اقساط'], ['hist', 'تاریخچه']].map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" class="${ciTab === k ? 'on' : ''}" aria-selected="${ciTab === k}">${t}</button>`).join('')}</div>`
        + `<div class="lv-panel" id="ciPanel">${ciPanel(c)}</div>`;
      const pay = done ? '' : `<button type="button" class="btn${H.st === 'warn' ? ' btn-secondary' : ''}" data-cv="pay"><span class="label">${z ? 'پرداخت قسط ' + ordFa(c.paid + 1) : 'پرداخت قسط در ' + p.via}</span></button>`;
      const add = `<button type="button" class="btn${H.st === 'warn' ? '' : ' btn-secondary'}" data-cv="add"><span class="label">افزایش وثیقه</span></button>`;
      f = H.st === 'warn' ? add + pay : pay + add;
    } else if (c.status === 'liquidated'){
      h = `<div class="lh bad"><div class="lh-g">${gaugeSvg(LN_SELL, 'شروع اعتبار')}<div class="lh-in"><small>ارزش وثیقه در لحظه فروش</small><b>${fmtNum(rnd4(c.L * CI_SELL))}</b><span class="u">تومان</span><span class="lh-st"><i></i>لیکوئید شد</span><span class="lh-pill">${g3(c.sold)} از وثیقه فروخته شد</span></div></div></div>`
        + `<div class="snack warn lh-warnbox">${WARN_SVG}<span>ارزش وثیقه به حد فروش رسید. ${g3(c.sold)} از وثیقه فروخته شد، بدهی تسویه و اعتبار بسته شد. ${g3(c.left)} باقی‌مانده به کیف پول شما برگشت.</span></div>`
        + '<div class="sec-div"></div><div class="lx-rows">' + srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`) + srow('کد پیگیری', codeCell(c.code)) + srow('مبلغ اعتبار', T_(c.L)) + srow('تأمین‌کننده', ciProvCell(p))
        + srow('وثیقه فروخته‌شده', g3(c.sold)) + srow('برگشت به کیف پول', g3(c.left)) + srow('تاریخ', jFmt(c.ended)) + '</div>';
      f = newBtn;
    } else {
      h = ciHero(p, c.L, `${toFa(c.months)} ماهه · ${p.name}`, c.metal)
        + `<div class="snack ok">${OK_ICON}<span>${c.status === 'settled' ? `همه اقساط پرداخت شد و ${g3(c.grams)} ${mY(c.metal)} وثیقه آزاد شد.` : 'درخواست اعتبار لغو شد.'}</span></div>`
        + '<div class="lx-rows">' + srow('وضعیت', `<em class="dp-badge ${cls}">${st}</em>`) + srow('کد پیگیری', codeCell(c.code)) + srow('تأمین‌کننده', ciProvCell(p)) + srow('قسط ماهانه', T_(c.inst)) + (c.ended ? srow('تاریخ', jFmt(c.ended)) : '') + '</div>';
      f = newBtn;
    }
    $('#ciViewB').innerHTML = h; $('#ciViewF').innerHTML = f; $('#ciViewF').hidden = !f;
  }
  $('#ciViewB').addEventListener('click', e => {
    const cp = e.target.closest('[data-copycode]');
    if (cp){ try { navigator.clipboard.writeText(cp.dataset.copycode); } catch {} return showToast(OK_ICON + '<span>کد پیگیری کپی شد</span>'); }
    if (e.target.closest('[data-cv="faq"]')) return openFaq('credit');
    const tb = e.target.closest('#ciTabs [data-tab]'); if (!tb || tb.dataset.tab === ciTab) return;
    ciTab = tb.dataset.tab;
    $$('#ciTabs button').forEach(x => { const on = x === tb; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    const pn = $('#ciPanel'); morphHeight(pn, () => { pn.innerHTML = ciPanel(CI); });
    fadeIn([...pn.querySelectorAll('.sr, .ln-tr, .lv-isum, .lv-ev')].slice(0, 10), 20);
  });
  $('#ciViewF').addEventListener('click', e => {
    const a = e.target.closest('[data-cv]')?.dataset.cv; if (!a) return; const c = CI;
    if (a === 'add') return openCiAdd();
    if (a === 'pay') return c.p.via ? ciRedir(c.p.via, () => stBack()) : openCiInst(c);
    if (a === 'resume') return ciToProvider(c);
    if (a === 'new') return openCiReq();
    if (a === 'cancel') return openCiInfo($('#brPayWarn').src, 'درخواست اعتبار لغو شود؟', `درخواست اعتبار ${fmtNum(c.L)} تومانی از ${c.p.name} لغو می‌شود.`, ['انصراف', 'لغو درخواست', () =>
      openOtpSheet({ title:'تأیید لغو درخواست اعتبار', cta:'تأیید و لغو درخواست', what:'لغو درخواست اعتبار', onVerify:() => { c.status = 'cancelled'; c.ended = J_TODAY; renderCiView(); showToast(OK_ICON + '<span>درخواست اعتبار لغو شد</span>'); } })]);
  });
  // a small dialog (the app's dlg): info, or a confirm when `act` is given
  function openCiInfo(img, t, p, act){
    $('#ciInfoImg').src = img; $('#ciInfoT').textContent = t; $('#ciInfoP').textContent = p;
    $('#ciInfoBtns').innerHTML = act ? `<button type="button" class="btn btn-secondary" data-x><span class="label">${act[0]}</span></button><button type="button" class="btn" id="ciInfoGo"><span class="label">${act[1]}</span></button>`
      : '<button type="button" class="btn btn-secondary" data-x><span class="label">متوجه شدم</span></button>';
    $('#ciInfoBtns [data-x]').addEventListener('click', () => closeModal($('#ciInfoModal')));
    if (act) $('#ciInfoGo').addEventListener('click', () => { closeModal($('#ciInfoModal')); setTimeout(act[2], 220); });
    openModal($('#ciInfoModal'));
  }
  function ciWarnSheet(){
    ciWarnSeen = true; const c = CI, m = ciMinAdd(c);
    openCiInfo($('#brPayWarn').src, 'اعتبار شما در حد هشدار است', `ارزش وثیقه اعتبار ${MIL(c.L)} تومانی شما به حد هشدار رسیده و به حد فروش نزدیک است. با افزایش دست‌کم ${g3(m)} وثیقه، اعتبار به وضعیت سالم برمی‌گردد.`, ['بعداً', 'افزایش وثیقه', openCiAdd]);
  }

  /* ---------- increase collateral (the loan's «افزایش وثیقه» page) ---------- */
  const CA = { raw:'', req:'' };
  var ciAddTried = false;
  const ciaInput = $('#ciaInput');
  function ciaCalc(){ const c = CI, H = ciHealth(c), x = +CA.raw || 0, free = c.metal === 'silver' ? (STK.silver || 0) : freeGold(), min = ciMinAdd(c), H2 = ciHealth(c, x); return { c, H, x, free, min, H2, short: x > free + 1e-9 ? ceil3(x - free) : 0 }; }
  const ciStBadge = H => `<em class="dp-badge ${H.st === 'ok' ? 'act' : 'warn'}">${H.st === 'ok' ? 'سالم' : 'حد هشدار'}</em>`;
  function renderCia(){
    const k = ciaCalc(), warn = k.H.st === 'warn';
    $('#ciaFree').textContent = `موجودی آزاد ${mW(k.c.metal)}: ${g3(k.free)}`;
    $('#ciaVal').textContent = fmtRaw(CA.raw); if (ciaInput.value !== CA.raw) ciaInput.value = CA.raw;
    const low = warn && k.x && k.x < k.min ? 'با این مقدار، اعتبار همچنان در حد هشدار می‌ماند.' : '';
    $('#ciaHint').textContent = CA.req || low; $('#ciaHint').classList.toggle('bad', !!(CA.req || low)); $('#ciaCard').classList.toggle('bad', !!CA.req);
    $('#ciaMin').hidden = !warn;
    $('#ciaMin').innerHTML = `<span><b>حداقل ${g3(k.min)}</b><small>کمتر از این مقدار، اعتبار را از حد هشدار خارج نمی‌کند</small></span><em>انتخاب</em>`;
    $('#ciaMin').classList.toggle('on', warn && +CA.raw === k.min);
    $('#ciaNow').innerHTML = srow('وثیقه فعلی', g3(k.c.grams)) + srow('ارزش وثیقه', T_(rnd4(k.H.val)))
      + (k.x ? srow('وثیقه پس از افزایش', g3(f3(k.c.grams + k.x))) + srow('ارزش پس از افزایش', T_(rnd4(k.H2.val))) + srow('وضعیت پس از افزایش', ciStBadge(k.H2)) : '');
    $('#ciaBtn .label').textContent = k.x && k.short ? `خرید ${g3(k.short)} ${mW(k.c.metal)} و افزایش وثیقه` : 'افزایش وثیقه';
  }
  function ciaSet(r){ const had = !!+CA.raw; CA.raw = r; CA.req = ''; if (had !== !!+CA.raw) morphHeight($('#ciaNow'), renderCia); else renderCia(); }
  function openCiAdd(){ if (!CI) return; CA.raw = ''; CA.req = ''; renderCia(); $('#ciaScroll').scrollTop = 0; stGo('ciAdd'); }
  registerInput(ciaInput, 'num', k => ciaSet(typeInto(CA.raw, k, true, 3)));
  inputs.get(ciaInput).decimal = () => true;
  ciaInput.addEventListener('input', () => ciaSet(cleanNum(ciaInput.value, true, 3)));
  ciaInput.addEventListener('focus', () => { $('#ciaCard').classList.add('focused'); $('#ciaNum').classList.add('focused'); });
  ciaInput.addEventListener('blur',  () => { $('#ciaCard').classList.remove('focused'); $('#ciaNum').classList.remove('focused'); });
  $('#ciaCard').addEventListener('click', e => { if (!e.target.closest('input')){ ciaInput.focus({ preventScroll:true }); openKb(ciaInput); } });
  $('#ciaMin').addEventListener('click', () => { closeKb(); ciaSet(String(ciaCalc().min)); $('#ciaVal').animate([{ opacity:.3, transform:'translateY(4px)' }, { opacity:1, transform:'none' }], { duration:msOf('--dur-base'), easing:tok('--ease-out') }); });
  $('#ciaBtn').addEventListener('click', () => {
    const k = ciaCalc();
    if (!+CA.raw){ CA.req = 'مقدار افزایش وثیقه را وارد کنید.'; renderCia(); shake($('#ciaCard')); ciaInput.focus({ preventScroll:true }); return openKb(ciaInput); }
    closeKb();
    const rows = srow('مقدار افزایش', g3(k.x)) + srow('از موجودی ' + mW(k.c.metal), g3(f3(k.x - k.short))) + (k.short ? srow('خرید ' + mW(k.c.metal), g3(k.short)) : '') + srow('وضعیت پس از افزایش', ciStBadge(k.H2));
    if (k.short) return openCiPay({ title:'افزایش وثیقه', amount:Math.round(k.short * mPx(k.c.metal) * 1.01), rows, onPaid:() => ciDoAdd(k) });   // shortfall bought at the usual 1 % fee
    openCiPay({ title:'افزایش وثیقه', amount:0, rows, onPaid:() => ciDoAdd(k) });
  });
  function ciDoAdd(k){
    if (test.ciRes === 'fail' && !ciAddTried){
      ciAddTried = true;
      return ciResult({ img:$('#brPayWarn').src, t:'افزایش وثیقه انجام نشد', p:'ارتباط با سرویس برقرار نشد. مقداری از موجودی شما کم نشد.', main:['تلاش دوباره', async b => { setLoading(b, true); await wait(900); setLoading(b, false); ciDoAdd(k); }], sub:['بازگشت به اعتبار', () => openCiView(CI, true, true)] });
    }
    const c = CI; c.grams = f3(c.grams + k.x); c.events.push({ d:J_TODAY, k:'add', g:k.x });
    if (c.metal === 'silver') STK.silver = f3((STK.silver || 0) + k.short - k.x); else STK.goldTotal = f3(STK.goldTotal + k.short - k.x); renderTotals(); renderWallet();
    sendSms(`${g3(k.x)} ${mW(c.metal)} به وثیقه اعتبار خرید ${mW(c.metal)} شما افزوده شد.`);
    const H = ciHealth(c);
    ciResult({ img:$('#brOk .br-img').src, t:'وثیقه افزایش یافت', p:`${g3(k.x)} ${mW(c.metal)} به وثیقه اعتبار شما اضافه شد.`,
      rows:srow('وثیقه فعلی', g3(c.grams)) + srow('ارزش وثیقه', T_(rnd4(H.val))) + srow('وضعیت', ciStBadge(H)), main:['بازگشت به اعتبار', () => openCiView(c, true, true)] });
  }

  /* ---------- pay an instalment (zarpin) ---------- */
  function openCiInst(c){
    const n = c.paid + 1;
    openCiPay({ title:'پرداخت قسط ' + ordFa(n), amount:c.inst, rows:srow('قسط ' + ordFa(n), T_(c.inst)) + srow('سررسید', jFmt(ciDue(c, n))), onPaid:({ fromW, gw }) => {
      c.paid = n; c.events.push({ d:J_TODAY, k:'inst', t:c.inst });
      const done = c.paid >= c.months; if (done){ c.status = 'settled'; c.ended = J_TODAY; }
      sendSms(`قسط ${ordFa(n)} اعتبار خرید ${mW(c.metal)} به مبلغ ${T_(c.inst)} پرداخت شد.`);
      ciResult({ img:$('#brOk .br-img').src, t:`قسط ${ordFa(n)} پرداخت شد`, p:done ? `همه اقساط پرداخت شد و ${g3(c.grams)} ${mY(c.metal)} وثیقه آزاد شد.` : `قسط بعدی: ${jFmt(ciDue(c, n + 1))}`,
        rows:srow('از کیف پول', T_(fromW)) + srow('از درگاه', T_(gw)) + srow('مبلغ کل', T_(c.inst), 'total'),
        main:['بازگشت به اعتبار', () => openCiView(c, true, true)], sub:['صفحه اصلی', () => { stStack = []; go('home', true); markTabs(); }] });
    } });
  }

  /* ---------- test jumps ---------- */
  function ciForce(st, prov, health, metal = 'gold'){
    forceStake(); test.ciMetal = metal;
    if (st) test.ciState = st;
    if (prov) test.ciProv = prov;
    if (health) test.ciHealth = health;
    syncTp(); syncSw(); resetCi(); $$('.modal.open').forEach(closeModal); closeKb();
  }
  function ciGoHome(){ stStack = []; ciWarnSeen = true; openCi(); }
  function ciGoReq(raw = '70000000'){ ciForce('none'); RQ.raw = raw; RQ.months = 12; RQ.prov = 'zarpin'; RQ.metal = 'gold'; stStack = []; openCiReq(); }
  function ciGoDet(pid){ ciGoReq(); RQ.prov = pid; setTimeout(() => openCiDet(ciQuote(ciProv(pid), 70e6, 12)), 450); }
  const ciAct = (prov, health, warnSheet = false, metal = 'gold') => { ciForce('active', prov, health, metal); stStack = []; ciWarnSeen = !warnSheet; openCi(); };
  const ciOtpFill = () => { $('#soInput').value = '123456'; $('#soInput').dispatchEvent(new Event('input')); $('#soBtn').click(); };
  const CI_JUMPS = {
    ciEmpty:     () => { ciForce('none'); ciGoHome(); },
    ciPast:      () => { ciForce('past'); ciGoHome(); },
    ciFaq:       () => { ciForce('none'); ciGoHome(); setTimeout(() => openFaq('credit'), 450); },
    ciReq:       () => ciGoReq(),
    ciReqEmpty:  () => ciGoReq(''),
    ciReqNone:   () => { ciForce('none'); test.ciFind = 'none'; syncSw(); RQ.raw = '70000000'; RQ.months = 12; stStack = []; openCiReq(); },
    ciGoldInfo:  () => { ciGoReq(); setTimeout(() => $('#ciCap').click(), 450); },
    ciDetZ:      () => ciGoDet('zarpin'),
    ciTerms:     () => { ciGoDet('zarpin'); setTimeout(openCiTerms, 900); },
    ciPayZ:      () => { ciGoDet('zarpin'); setTimeout(() => { ciAgree = true; ciAgreeSync(); $('#ciDetBtn').click(); }, 900); },
    ciOtpZ:      () => { CI_JUMPS.ciPayZ(); setTimeout(() => $('#ciPayBtn').click(), 1500); },
    ciDoneZ:     () => { CI_JUMPS.ciOtpZ(); setTimeout(ciOtpFill, 4200); },
    ciDetO:      () => ciGoDet('blu'),
    ciDoneO:     () => { ciGoDet('blu'); setTimeout(() => { ciAgree = true; ciAgreeSync(); $('#ciDetBtn').click(); }, 900); setTimeout(ciOtpFill, 1700); },
    ciRedir:     () => { ciForce('abandoned', 'blu'); stStack = ['home']; ciToProvider(CI); },
    ciPending:   () => { ciForce('pending', 'blu'); ciGoHome(); },
    ciAbandoned: () => { ciForce('abandoned', 'blu'); ciGoHome(); },
    ciActZ:      () => ciAct('zarpin', 'safe'),
    ciActZWarn:  () => ciAct('zarpin', 'warn'),
    ciActO:      () => ciAct('blu', 'safe'),
    ciActOWarn:  () => ciAct('blu', 'warn'),
    ciWarnSheet: () => ciAct('blu', 'warn', true),
    ciInst:      () => { ciAct('zarpin', 'safe'); setTimeout(() => openCiInst(CI), 450); },
    ciAdd:       () => { ciAct('blu', 'safe'); setTimeout(openCiAdd, 450); },
    ciAddWarn:   () => { ciAct('blu', 'warn'); setTimeout(openCiAdd, 450); },
    ciAddOk:     () => { ciAct('blu', 'warn'); setTimeout(() => { CA.raw = String(ciMinAdd(CI)); ciAddTried = true; ciDoAdd(ciaCalc()); }, 450); },
    ciAddFail:   () => { ciAct('blu', 'warn'); setTimeout(() => { CA.raw = String(ciMinAdd(CI)); const r = test.ciRes; test.ciRes = 'fail'; ciAddTried = false; ciDoAdd(ciaCalc()); test.ciRes = r; }, 450); },
    ciReqSilver: () => { ciGoReq(); RQ.metal = 'silver'; renderCiReq(); },
    ciMetalPick: () => { ciGoReq(); setTimeout(() => $('#ciMetal').click(), 450); },
    ciDetS:      () => { ciGoReq(); RQ.metal = 'silver'; renderCiReq(); setTimeout(() => openCiDet(ciQuote(ciProv('zarpin'), 70e6, 12, 'silver')), 450); },
    ciActS:      () => ciAct('zarpin', 'safe', false, 'silver'),
    ciActSWarn:  () => ciAct('zarpin', 'warn', false, 'silver'),
    ciAddS:      () => { ciAct('zarpin', 'warn', false, 'silver'); setTimeout(openCiAdd, 450); },
    ciList:      () => { ciAct('zarpin', 'safe'); setTimeout(() => $('#ciAllBtn').click(), 450); },
    ciLiqView:   () => { ciForce('past'); ciGoHome(); setTimeout(() => openCiView(CIS.find(c => c.status === 'liquidated')), 450); },
  };
  CI_READY = true; resetCi();

  function setLoanTest(v){ forceStake(); test.loan = v; syncTp(); resetLoan(); refreshLoanUI(); }
  function dlFailJump(k){                                      // the delivery failure page, straight from the test panel
    forceStake(); BQ = { dlv:true, ctx:'inflow', asset:'gold' }; cfFrom = 'dlvInv';
    stStack = ['home']; dlFail(k); $('#screenBuy .br-body').scrollTop = 0; go('buy');
  }
  const JUMPS = {
    goalPick:     () => { test.goal = 'none'; GL.ov = .2; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoalPick, 300); },
    goalPickOne:  () => { test.goal = 'none'; GL.ov = 15.7; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoalPick, 300); },
    goalPickMix:  () => { test.goal = 'none'; GL.ov = 25; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoalPick, 300); },
    goalMade:     () => { test.goal = 'none'; GL.ov = .2; GL.made = 0; syncTp(); renderGoals(); renderTrade(); setTimeout(() => { GL.mode = 'new'; saveGoal({ b1:1 }, $('#glPickGo')); }, 300); },
    goalMadeAgain:() => { test.goal = 'none'; GL.ov = .2; GL.made = 1; syncTp(); renderGoals(); renderTrade(); setTimeout(() => { GL.mode = 'new'; saveGoal({ b1:1 }, $('#glPickGo')); }, 300); },
    goalDetails:  () => { test.goal = 'mid'; GL.ov = null; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoal, 300); },
    goalDetailsMix:() => { test.goal = 'far'; GL.ov = null; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoal, 300); },
    goalEdit:     () => { JUMPS.goalDetailsMix(); setTimeout(() => openGoalMix(false, true), 800); },
    goalDelete:   () => { JUMPS.goalDetails(); setTimeout(() => openModal($('#glDelModal')), 800); },
    goalDone:     () => { test.goal = 'done'; GL.ov = null; GL.seen = true; syncTp(); renderGoals(); renderTrade(); setTimeout(openGoalDone, 300); },
    loanCalc:      () => { setLoanTest('none'); openCalc(true); },
    loanKyc:       () => { setLoanTest('none'); test.kyc = '0'; syncTp(); openCalc(true); lnSet('30000000'); $('#lnBtn').click(); setTimeout(() => $('#ldBtn').click(), 450); },
    loanCalcShort: () => { JUMPS.loanCalc(); lnSet('50000000'); },
    loanDetails:   () => { JUMPS.loanCalcShort(); $('#lnBtn').click(); },
    loanLock:      () => { JUMPS.loanDetails(); setTimeout(() => $('#ldBtn').click(), 450); },
    loanLockOk:    () => { setLoanTest('none'); openCalc(true); lnSet('30000000'); $('#lnBtn').click(); setTimeout(() => $('#ldBtn').click(), 450); },
    loanBack:      () => { setLoanTest('pending'); renderLoans(); stStack = ['home']; go('loans'); },
    loanActiveNew: () => { test.loanHealth = 'ok'; setLoanTest('active'); const l = LN.loans[0]; Object.assign(l, { paid:0, deducted:[], grams:ceil3(l.amount / LTV / MARKET.gold.v), disbursedAt:jAddDays(J_TODAY, -1), g0:null, first:true }); refreshLoanUI(); gtSeen = false; openLoanView(l); },
    loanGaugeTour: () => { JUMPS.loanActive(); setTimeout(openTour, 450); },
    loanPending:   () => { setLoanTest('pending'); openLoanView(LN.loans[0]); },
    loanActive:    () => { test.loanHealth = 'ok'; setLoanTest('active'); openLoanView(LN.loans[0]); },
    loanWarn:      () => { test.loanHealth = 'warn'; setLoanTest('active'); openLoanView(LN.loans[0]); },
    loanSell:      () => { test.loanHealth = 'sell'; setLoanTest('active'); openLoanView(LN.loans[0]); },
    loanRejected:  () => { setLoanTest('rejected'); openLoanView(LN.loans[0]); },
    loanExpired:   () => { setLoanTest('expired'); openLoanView(LN.loans[0]); },
    loanAdd:       () => { JUMPS.loanWarn(); setTimeout(openLnAdd, 450); },
    loanGuide:     () => { JUMPS.loanWarn(); setTimeout(openGuide, 450); },
    loanRedirect:  () => { JUMPS.loanActive(); setTimeout(() => $('#lvFoot [data-lv=pay]').click(), 450); },
    loanWarnSheet: () => { test.loanHealth = 'warn'; setLoanTest('active'); lwSeen = false; setTimeout(maybeLoanWarn, 350); },
    loanMy:        () => { setLoanTest('active'); openLoan(); },
    loanMyEmpty:   () => { setLoanTest('none'); openLoan(); },
    home:     () => {},
    price:       () => openPrice('gold'),
    priceSilver: () => openPrice('silver'),
    trade:       () => { openTrade(); setAsset('gold'); },
    tradeSell:   () => { openTrade(); setAsset('gold'); setSide('sell'); },
    tradeSilver: () => { openTrade(); setAsset('silver'); setSide('buy'); },
    tradeSilverSell: () => { openTrade(); setAsset('silver'); setSide('sell'); },
    tradeTyping: () => { openTrade(); setRaw('12222222'); amtInput.focus({ preventScroll:true }); openKb(amtInput); },
    tradeMin:    () => { openTrade(); setRaw('1'); },
    tradeLimit:  () => { openTrade(); test.tradev === 'new' ? editPrice2() : $('#lockBtn').click(); },
    tradeConfirm:() => { forceT2(); setRaw('10000000'); t2Btn.click(); },
    wallet:      () => { forceStake(); switchTab('wallet'); },
    goldSheet:   () => { JUMPS.wallet(); $('#walGold').click(); },
    silverSheet: () => { JUMPS.wallet(); $('#walSilver').click(); },
    history:     () => { JUMPS.wallet(); $('#walHist').click(); },
    historyDep:  () => { JUMPS.history(); $('#hsTabs [data-t=deposit]').click(); },
    withdraw:    () => { if (test.login !== '1'){ test.login = '1'; applyTest(); } WD.rcptFail = false; if (!WD_IBANS.length) WD_IBANS = IBANS_DEMO(); openWithdraw(); },
    withdrawNoIban: () => { JUMPS.withdraw(); WD_IBANS = []; WD.iban = null; renderWd(); },
    withdrawNoIbanSheet: () => { JUMPS.withdrawNoIban(); setTimeout(openIbans, 450); },
    withdrawFilled: () => { JUMPS.withdraw(); wdSet('1500000'); },
    withdrawErr: () => { JUMPS.withdraw(); wdSet(String(Math.floor(STK.toman) + 5000000)); },
    withdrawIban:() => { JUMPS.withdraw(); setTimeout(openIbans, 450); },
    withdrawOtp: () => { JUMPS.withdrawFilled(); setTimeout(() => $('#wdBtn').click(), 450); },
    withdrawDone:() => { JUMPS.withdraw(); placeWd(1500000, WD_IBANS[0]); },
    wdReceipt:   () => { JUMPS.historyWd(); setTimeout(() => { WD.rcptFail = false; $$('#hsList [data-rcpt]')[0].click(); }, 400); },
    wdReceiptErr:() => { JUMPS.historyWd(); setTimeout(() => { WD.rcptFail = true; $$('#hsList [data-rcpt]')[0].click(); }, 400); },
    wdHistRcpt:  () => { JUMPS.historyWd(); setTimeout(() => $('#hsList [data-rcpt]:not(:disabled)')?.scrollIntoView({ block:'center' }), 300); },
    historyWd:   () => { JUMPS.history(); $('#hsTabs [data-t=withdraw]').click(); },
    historyDel:  () => { JUMPS.history(); if (!DL.orders.length){ test.dlvHist = '1'; resetDlv(); renderDlv(); syncTp(); renderHistory(); } $('#hsTabs [data-t=delivery]').click(); },
    orderDetail: () => { JUMPS.history(); setTimeout(() => $('#hsList [data-od]').click(), 450); },
    histDate:    () => { JUMPS.history(); setTimeout(() => $('.hs-date').click(), 450); },
    stFaq:       () => { JUMPS.stake(); setTimeout(() => $('#stHelp').click(), 450); },
    yields:      () => { JUMPS.deposits(); renderYields(); stGo('yields'); },
    yieldsEmpty: () => { forceStake(); test.deps = 'one'; syncTp(); setDeps(); dpLanding = true; renderDeposits(); stGo('deposits'); renderYields(); stGo('yields'); },
    stLanding:   () => { forceStake(); openStake(); },
    stake:       () => { forceStake(); renderStake(); stGo('stake'); },
    stShort:     () => { JUMPS.stake(); S.plan = 'm6'; stSetRaw('20'); stBtn.click(); },
    stConfirm:   () => { JUMPS.stake(); S.plan = 'm6'; stSetRaw('2'); stBtn.click(); },
    stContract:  () => { JUMPS.stConfirm(); setTimeout(() => $('#stcTerms').click(), 450); },
    stDone:      () => { JUMPS.stConfirm(); C.renew = 'off'; C.agree = true; renderStConfirm(); setTimeout(() => $('#stcBtn').click(), 450); },
    deposits:    () => { forceDeps(); dpLanding = true; renderDeposits(); stGo('deposits'); },
    depositEmpty:() => { forceStake(); test.deps = 'none'; syncTp(); setDeps(); openStake(); },
    deposit:     () => { JUMPS.deposits(); setTimeout(() => openDep(STK.deposits[0]), 450); },
    depositMatured:() => { JUMPS.deposits(); setTimeout(() => openDep(STK.deposits.find(d => d.status === 'matured')), 450); },
    stCancel:    () => { JUMPS.deposits(); cur = STK.deposits[0]; setTimeout(askCancel, 450); },
    stOtp:       () => { JUMPS.deposits(); cur = STK.deposits[0]; setTimeout(openOtp, 450); },

    payFail:     () => { const r = test.buyres; test.buyres = 'payfail'; JUMPS.buyWork(); setTimeout(() => { test.buyres = r; }, 2000); },
    topup:       () => { if (test.login !== '1'){ test.login = '1'; applyTest(); } openTopup(); },
    topupInvoice:() => { JUMPS.topup(); tuSet('5000000'); $('#tuBtn').click(); },
    topupOk:     () => { const r = test.buyres; test.buyres = 'ok'; JUMPS.topupInvoice(); setTimeout(() => cfBtn.click(), 500); setTimeout(() => $('#bcPay').click(), 1300); setTimeout(() => { test.buyres = r; }, 3500); },
    dlv:         () => { forceStake(); openDlv(); },
    dlvOrders:   () => { forceStake(); if (!DL.orders.length){ test.dlvHist = '1'; resetDlv(); syncTp(); } openDlOrders(); },
    dlvOrdersEmpty: () => { forceStake(); test.dlvHist = '0'; test.dlv = 'none'; resetDlv(); syncTp(); openDlOrders(); },
    dlvLoc:      () => { JUMPS.dlv(); DL.qty = { b05:1, b1:3 }; renderDlv(); openLocs(); },
    dlvLocEmpty: () => { JUMPS.dlvLoc(); dlSet('قشم'); },
    dlvFilter:   () => { JUMPS.dlvLoc(); setTimeout(() => $('#dlFilterBtn').click(), 450); },
    dlvInv:      () => { JUMPS.dlvLoc(); setTimeout(() => $('#dlLocs .dl-loc').click(), 450); },
    dlvInvOk:    () => { JUMPS.dlv(); DL.qty = { b05:1 }; renderDlv(); openLocs(); setTimeout(() => $('#dlLocs .dl-loc').click(), 450); },
    dlvEdit:     () => { JUMPS.dlvInv(); setTimeout(openEdit, 950); },
    dlvFailPayment:  () => dlFailJump('payment'),
    dlvFailLookup:   () => dlFailJump('depositLookup'),
    dlvFailBuy:      () => dlFailJump('createOrder'),
    dlvFailWithdraw: () => dlFailJump('withdraw'),
    menu:        () => { forceStake(); openMenu(); },
    api:         () => { forceStake(); setTest('apis', 'some'); openApi(); },
    apiEmpty:    () => { forceStake(); setTest('apis', 'none'); openApi(); },
    apiMax:      () => { forceStake(); setTest('apis', 'some'); API.keys.unshift(mkKey('ربات آربیتراژ', ['5.160.218.7'], true)); openApi(); },
    apiNew:      () => { forceStake(); openApi(); setTimeout(() => openApiForm(null), 450); },
    apiOpen:     () => { forceStake(); setTest('apis', 'some'); API.keys.unshift(mkKey('ربات قیمت', [], false)); renderApi(); openApi(); },
    apiIpOn:     () => { forceStake(); openApi(); setTimeout(() => { openApiForm(null); Object.assign(API, { name:'ربات معاملاتی', ips:['185.143.232.10', '91.98.12.0/24'], trade:true }); renderForm(); }, 450); },
    apiNoLim:    () => { forceStake(); openApi(); setTimeout(() => { openApiForm(null); Object.assign(API, { name:'ربات قیمت', noLim:true }); renderForm(); }, 450); },
    apiKeysOpen: () => { forceStake(); setTest('apis', 'some'); openApi(); setTimeout(() => { const k = mkKey('ربات قیمت', [], false); API.keys.unshift(k); renderApi(); showKeys(k); }, 450); },
    apiKeys:     () => { forceStake(); setTest('apis', 'some'); openApi(); setTimeout(() => { const k = mkKey('ربات معاملاتی', ['185.143.232.10'], true); API.keys.unshift(k); renderApi(); showKeys(k); }, 450); },
    dlvMethod:   () => { JUMPS.dlv(); DL.qty = { b1:2 }; renderDlv(); setTimeout(() => $('#dlGo').click(), 450); },
    dlvNoCity:   () => { JUMPS.dlvLoc(); setTimeout(() => $('#dlLocs').scrollTop = 9999, 500); },
    dlvShipAddr: () => { JUMPS.dlv(); DL.qty = { b1:2 }; renderDlv(); goShip(); },
    dlvShipAddrEmpty: () => { JUMPS.dlv(); ADDRS = []; DL.addr = null; DL.qty = { b1:2 }; renderDlv(); goShip(); },
    dlvAddrNew:  () => { JUMPS.dlvShipAddr(); setTimeout(() => $('#dlAddrNew').click(), 450); },
    dlvAddrErr:  () => { JUMPS.dlvAddrForm(); setTimeout(() => $('#adfSave').click(), 1900); },
    dlvAddrCity: () => { JUMPS.dlvAddrForm(); setTimeout(() => $('#adfCity').click(), 1900); },
    dlvShipInv:  () => { JUMPS.dlvShipAddr(); setTimeout(() => $('#dlAddrGo').click(), 450); },
    dlvShipInvPay: () => { forceStake(); STK.toman = 0; renderWallet(); JUMPS.dlvShipInv(); },
    dlvShipPrep: () => openShipMock('prep'),
    dlvShipCourier: () => openShipMock('courier'),
    dlvShipOnway: () => openShipMock('onway'),
    dlvShipDone: () => openShipMock('done'),
    dlvShipFail: () => openShipMock('fail'),
    addrs:       () => { forceStake(); resetDlv(); openAddrs(); },
    addrsEmpty:  () => { forceStake(); resetDlv(); ADDRS = []; openAddrs(); },
    addrEdit:    () => { JUMPS.addrs(); setTimeout(() => openAdf(ADDRS[1], () => stBack()), 450); },
    okDeposit:   () => { forceStake(); BQ = { kind:'deposit', toman:5000000, payAmt:5000000, ctx:'deposit' }; payToWallet(5000000); depositSucceeded(); $('#screenBuy .br-body').scrollTop = 0; go('buy'); },
    okWithdraw:  () => { JUMPS.withdrawDone(); },
    okBuy:       () => { forceStake(); BQ = { asset:'gold', grams:1.25, p:MARKET.gold.v, f:fee(), toman:1.25 * MARKET.gold.v, buy:true, custom:false, ctx:'trade' }; buySucceeded(); $('#screenBuy .br-body').scrollTop = 0; go('buy'); },
    okSell:      () => { forceStake(); sellSucceeded({ asset:'gold', grams:0.5, p:MARKET.gold.v, f:fee(), toman:0.5 * MARKET.gold.v, buy:false, custom:false }); },
    topupPay:    () => { forceStake(); openTopup(); tuSet('5000000'); },
    topupFaq:    () => { JUMPS.topupPay(); setTimeout(() => $('.tu-faq').click(), 450); },
    cardsEmpty:  () => { JUMPS.topupPay(); CARDS = []; setTimeout(() => $('#tuBtn').click(), 450); },
    myCards:     () => { forceStake(); if (!CARDS.length) CARDS = CARDS_DEMO(); openMyCards(); },
    myCardsEmpty:() => { forceStake(); CARDS = []; openMyCards(); },
    cardEdit:    () => { JUMPS.myCards(); setTimeout(() => openCardAdd(CARDS[0].id), 450); },
    cardDel:     () => { JUMPS.myCards(); setTimeout(() => $('#mcList [data-del]').click(), 450); },
    cardsList:   () => { if (!CARDS.length) CARDS = CARDS_DEMO(); JUMPS.topupPay(); setTimeout(() => $('#tuBtn').click(), 450); },
    dlvAddrMap:  () => { JUMPS.dlvShipAddr(); setTimeout(() => $('#dlAddrNew').click(), 450); },
    dlvAddrForm: () => { JUMPS.dlvAddrMap(); setTimeout(() => $('#amGo').click(), 1300); },
    dlvAddrDup:  () => { JUMPS.dlvAddrForm(); setTimeout(() => { Object.assign(AF, { plq:'7', unit:'2', post:'1234567890', title:'خانه' }); renderAdf(); $('#adfSave').click(); }, 1900); },
    dlvRcp:      () => { JUMPS.dlvShipInv(); setTimeout(() => openRcp(), 1500); },
    dlvIntro:    () => { forceStake(); test.dlvHist = '0'; resetDlv(); syncTp(); openDlv(); },
    dlvHold:     () => { forceStake(); test.dlv = 'hold'; resetDlv(); syncTp(); openTrack('od4'); },
    dlvShipHold: () => openShipMock('hold'),
    dlvShipCx:   () => openShipMock('cx_user'),
    dlvShipInvoice: () => { openShipMock('done'); setTimeout(() => $('#dlTBtn').click(), 400); },
    dlvPrep:     () => { forceStake(); test.dlv = 'prep'; resetDlv(); syncTp(); openTrack('od4'); },
    dlvDelay:    () => { forceStake(); test.dlv = 'delay'; resetDlv(); openTrack('od4'); },
    dlvReady:    () => { forceStake(); test.dlv = 'ready'; resetDlv(); openTrack('od4'); },
    dlvDone:     () => { forceStake(); resetDlv(); openTrack('od1'); },
    dlvCxUser:   () => { forceStake(); resetDlv(); openTrack('od2'); },
    dlvCxBranch: () => { forceStake(); resetDlv(); openTrack('od3'); },
    dlvMenu:     () => { JUMPS.dlvPrep(); setTimeout(() => $('#dlMore').click(), 450); },
    dlvDetails:  () => { JUMPS.dlvPrep(); setTimeout(openDetails, 450); },
    dlvCancel:   () => { JUMPS.dlvPrep(); setTimeout(() => $('#dlCxYes').click(), 450); },
    dlvHist:     () => { JUMPS.history(); if (!DL.orders.length){ test.dlvHist = '1'; resetDlv(); renderDlv(); syncTp(); renderHistory(); } $('#hsTabs [data-t=delivery]').click(); },
    buyWork:     () => { JUMPS.tradeTopup(); setTimeout(() => cfBtn.click(), 500); setTimeout(() => $('#bcPay').click(), 1300); },
    payCards:    () => { CARDS = CARDS_DEMO(); cardSel = 'c1'; JUMPS.tradeTopup(); setTimeout(() => cfBtn.click(), 500); },
    payCardsNone:() => { CARDS = []; JUMPS.tradeTopup(); setTimeout(() => cfBtn.click(), 500); },
    payCardAdd:  () => { JUMPS.payCards(); setTimeout(openCardAdd, 700); },
    buyOk:       () => { const r = test.buyres; test.buyres = 'ok'; JUMPS.buyWork(); setTimeout(() => { test.buyres = r; }, 6000); },
    buyFail:     () => { const r = test.buyres; test.buyres = 'fail'; JUMPS.buyWork(); setTimeout(() => { test.buyres = r; }, 6000); },
    tradeTopup:  () => { forceT2(); setRaw('50000000'); t2Btn.click(); },
    rules:       () => { openTrade(); openModal(rulesModal); },
    limitInfo:   () => { openTrade(); openModal(limitModal); },
    metal:       () => { openTrade(); openModal(metalModal); },
    phone:    () => { showOnly('auth'); phoneInput.focus({ preventScroll:true }); openKb(phoneInput); },
    otp:      () => { showOnly('auth'); setPhone('09123456789'); goOtp(); },
    referral: () => showOnly('referral'),
    kyc:      () => showOnly('kyc'),
    date:     () => { showOnly('kyc'); dobBtn.click(); },
    terms:    () => { showOnly('kyc'); openModal(termsModal); },
    success:  () => showOnly('success'),
    account:  () => { forceStake(); openMenu(); },
  };
  $$('.tp-step button').forEach(b => b.addEventListener('click', () => {
    test.tiles = String(Math.min(6, Math.max(2, +test.tiles + +b.dataset.step))); applyTest();
  }));
  /* ---------- R) دعوت دوست (referral) ----------
     Entry: tile / quick action / banners / wallet strip / menu → #screenInvite (never straight to the share sheet).
     test.rf: none (empty state: intro + code) · pend (invites, no reward yet) · both (rewards + pending).
     Base rule: a successful invite = the friend's FIRST successful purchase → RF_SOT سوت to the inviter only (the friend gets nothing).
     Campaign «دو سوت، دو دوست» (CAMPAIGNS.invite, test panel «کمپین»): on top of that, when an invited friend finishes KYC,
     each of the two gets RF_CAMP_SOT سوت. The page swaps hero + intro to the campaign's while it runs. */
  var RF_READY = false;
  const RF_CODE = 'SDUHFE', RF_SOT = 3, RF_CAMP_SOT = 1;
  const RF_CARDS = { vd:'assets/rf-vd-835eb3.png', vl:'assets/rf-vl-20f08e.png', hd:'assets/rf-hd-4642c5.png', hl:'assets/rf-hl-bc5dd9.png', sd:'assets/rf-sd-80a6af.png', sl:'assets/rf-sl-030a04.png' };
  const RF_GIFT = 'assets/rf-gift-29cdb1.png', RF_HERO = 'assets/rf-hero-18ffe5.png', RF_CAMP_IMG = 'assets/rf-camp-page-cf1541.webp';
  const rfCamp = () => device.dataset.campaign === 'invite';
  const rfText = () => `با کد دعوت من ${RF_CODE} در زرپین ثبت‌نام کن و طلا بخر` + (rfCamp() ? ' تا هر دومون طلا بگیریم.' : '.');
  const RF = { ok:[], pend:[], c:'d', s:'v' };
  function resetRf(){
    const d = n => jAddDays(J_TODAY, -n);
    const OK = [[3, '۱۴:۲۳', 4], [9, '۱۰:۰۵', 11], [17, '۱۸:۴۰', 19], [26, '۰۹:۱۲', 27], [41, '۲۰:۳۱', 44]];   // [days ago bought, time, days ago KYC]
    const PD = [[1, '۱۱:۴۰'], [6, '۱۶:۰۲']];                                                                    // registered + KYC, not bought yet
    RF.ok = test.rf === 'both' ? OK.map(([n, t, k]) => ({ date:d(n), t, kyc:d(k) })) : [];
    RF.pend = test.rf === 'none' ? [] : PD.map(([n, t]) => ({ kyc:d(n), t }));
    RF.c = 'd'; RF.s = 'v';
  }
  // every reward the inviter got: first purchase of each successful friend + (campaign) KYC of every invited friend
  function rfEvents(){
    const ev = RF.ok.map(o => ({ j:o.date, t:o.t, title:'واریز جایزه خرید اول دوست', v:RF_SOT }));
    if (rfCamp()) RF.ok.concat(RF.pend).forEach(o => ev.push({ j:o.kyc, t:o.t, title:'واریز جایزه کمپین دو سوت، دو دوست', v:RF_CAMP_SOT }));
    return ev.sort((x, y) => jIdx(y.j) - jIdx(x.j));
  }
  const rfTotal = () => rfEvents().reduce((a, e) => a + e.v, 0);
  const sotFa = n => toFa(n) + ' سوت طلا';
  const RF_TICK = '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2C6.49 2 2 6.49 2 12C2 17.51 6.49 22 12 22C17.51 22 22 17.51 22 12C22 6.49 17.51 2 12 2ZM16.78 9.7L11.11 15.37C10.97 15.51 10.78 15.59 10.58 15.59C10.38 15.59 10.19 15.51 10.05 15.37L7.22 12.54C6.93 12.25 6.93 11.77 7.22 11.48C7.51 11.19 7.99 11.19 8.28 11.48L10.58 13.78L15.72 8.64C16.01 8.35 16.49 8.35 16.78 8.64C17.07 8.93 17.07 9.4 16.78 9.7Z" fill="currentColor"/></svg>';
  const RF_CLOCK = '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2.75h12M6 21.25h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M7.25 2.75v2.6c0 1.6.8 3.1 2.1 4l2.65 1.9 2.65-1.9c1.3-.9 2.1-2.4 2.1-4v-2.6M7.25 21.25v-2.6c0-1.6.8-3.1 2.1-4l2.65-1.9 2.65 1.9c1.3.9 2.1 2.4 2.1 4v2.6" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';   // Figma: Time/Timer (hourglass)
  const RF_CHEV = '<svg class="ico rf-chev" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.6882 6.31455C14.4893 6.11314 14.2194 6 13.938 6C13.6566 6 13.3868 6.11314 13.1878 6.31455L8.31069 11.2521C8.11176 11.4536 8 11.7268 8 12.0117C8 12.2966 8.11176 12.5698 8.31069 12.7712L13.1878 17.7088C13.3887 17.8998 13.6551 18.0042 13.9307 17.9999C14.2062 17.9955 14.4693 17.8828 14.6643 17.6856C14.8592 17.4884 14.9707 17.2221 14.9752 16.9431C14.9797 16.6641 14.8768 16.3943 14.6882 16.1908L10.5614 12.0117L14.6893 7.83364C14.8882 7.63218 15 7.35897 15 7.0741C15 6.78922 14.8872 6.51601 14.6882 6.31455Z" fill="currentColor"/></svg>';
  const RF_LINK = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.06 10.94a3.74 3.74 0 0 1 0 5.29l-2.83 2.83a3.74 3.74 0 0 1-5.29-5.29l1.42-1.42" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.94 13.06a3.74 3.74 0 0 1 0-5.29l2.83-2.83a3.74 3.74 0 0 1 5.29 5.29l-1.42 1.42" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>', RF_SEND = '<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.4 6.32l8.49-2.83c3.81-1.27 5.88.81 4.62 4.62l-2.83 8.49c-1.9 5.71-5.02 5.71-6.92 0l-.84-2.52-2.52-.84c-5.71-1.9-5.71-5.01 0-6.92Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.11 13.65l3.58-3.59" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const RF_COPY34 = '<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.25 12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H6.90039C5.22436 8.75 4.246 9.08994 3.66797 9.66797C3.08994 10.246 2.75 11.2244 2.75 12.9004V17.0996C2.75 18.7756 3.08994 19.754 3.66797 20.332C4.246 20.9101 5.22436 21.25 6.90039 21.25H11.0996C12.7756 21.25 13.754 20.9101 14.332 20.332C14.9101 19.754 15.25 18.7756 15.25 17.0996V12.9004ZM16.75 17.0996C16.75 18.9236 16.3895 20.3956 15.3926 21.3926C14.3956 22.3895 12.9236 22.75 11.0996 22.75H6.90039C5.07642 22.75 3.60439 22.3895 2.60742 21.3926C1.61045 20.3956 1.25 18.9236 1.25 17.0996V12.9004C1.25 11.0764 1.61045 9.60439 2.60742 8.60742C3.60439 7.61045 5.07642 7.25 6.90039 7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V17.0996Z" fill="currentColor"/> <path d="M21.25 11.0996V6.90039C21.25 5.22436 20.9101 4.246 20.332 3.66797C19.754 3.08994 18.7756 2.75 17.0996 2.75H12.9004C11.2244 2.75 10.246 3.08994 9.66797 3.66797C9.08994 4.246 8.75 5.22436 8.75 6.90039V7.25H11.0996C12.9236 7.25 14.3956 7.61045 15.3926 8.60742C16.3895 9.60439 16.75 11.0764 16.75 12.9004V15.25H17.0996C18.7756 15.25 19.754 14.9101 20.332 14.332C20.9101 13.754 21.25 12.7756 21.25 11.0996ZM22.75 11.0996C22.75 12.9236 22.3895 14.3956 21.3926 15.3926C20.3956 16.3895 18.9236 16.75 17.0996 16.75H16C15.5858 16.75 15.25 16.4142 15.25 16V12.9004C15.25 11.2244 14.9101 10.246 14.332 9.66797C13.754 9.08994 12.7756 8.75 11.0996 8.75H8C7.58579 8.75 7.25 8.41421 7.25 8V6.90039C7.25 5.07642 7.61045 3.60439 8.60742 2.60742C9.60439 1.61045 11.0764 1.25 12.9004 1.25H17.0996C18.9236 1.25 20.3956 1.61045 21.3926 2.60742C22.3895 3.60439 22.75 5.07642 22.75 6.90039V11.0996Z" fill="currentColor"/></svg>', RF_GIFT34 = '<svg class="ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M17.2799 22.2496H6.71985C5.13985 22.2496 3.85986 20.9696 3.85986 19.3896V13.0596C3.85986 12.6496 4.19986 12.3096 4.60986 12.3096H19.3899C19.7999 12.3096 20.1399 12.6496 20.1399 13.0596V19.3896C20.1399 20.9696 18.8599 22.2496 17.2799 22.2496ZM5.35986 13.8096V19.3896C5.35986 20.1396 5.96985 20.7496 6.71985 20.7496H17.2799C18.0299 20.7496 18.6399 20.1396 18.6399 19.3896V13.8096H5.35986Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M19.39 13.8103H4.60999C3.02999 13.8103 1.75 12.6803 1.75 11.3003V9.54027C1.75 8.16027 3.02999 7.03027 4.60999 7.03027H19.39C20.97 7.03027 22.25 8.16027 22.25 9.54027V11.3003C22.25 12.6803 20.97 13.8103 19.39 13.8103ZM4.60999 8.53027C3.86999 8.53027 3.25 8.99027 3.25 9.54027V11.3003C3.25 11.8503 3.86986 12.3096 4.60986 12.3096H19.3899C20.1299 12.3096 20.75 11.8503 20.75 11.3003V9.54027C20.75 8.99027 20.13 8.53027 19.39 8.53027H4.60999Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M10.7301 8.52957C10.3201 8.52957 9.90006 8.46957 9.49006 8.38957C7.88006 8.07957 6.57009 6.97957 6.15009 5.58957C5.82009 4.48957 6.09009 3.40957 6.90009 2.60957C7.70009 1.81957 8.77005 1.56956 9.85005 1.89956C11.22 2.32956 12.3101 3.64957 12.6101 5.27957C12.7901 6.25957 12.8901 7.35958 12.2301 8.01958C11.8401 8.39958 11.3001 8.52957 10.7301 8.52957ZM8.93006 3.24957C8.62006 3.24957 8.28008 3.34957 7.95008 3.66957C7.43008 4.17957 7.47009 4.74956 7.58009 5.14956C7.84009 6.01957 8.70009 6.70957 9.77009 6.91957C10.9501 7.14957 11.15 6.96958 11.16 6.95958C11.17 6.94958 11.3501 6.74957 11.1301 5.55957C10.9301 4.47957 10.2401 3.59957 9.39008 3.33957C9.26008 3.27957 9.10006 3.24957 8.93006 3.24957Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/> <path d="M13.27 8.53004C12.7 8.53004 12.16 8.40005 11.77 8.02005C11.1 7.35005 11.2 6.26004 11.39 5.28004C11.69 3.66004 12.78 2.33004 14.15 1.90004C15.23 1.56004 16.2999 1.82004 17.0999 2.61004C17.9099 3.41004 18.1799 4.49004 17.8499 5.59004C17.4299 6.98004 16.12 8.08004 14.51 8.39004C14.1 8.46004 13.67 8.53004 13.27 8.53004ZM15.07 3.25004C14.9 3.25004 14.7399 3.28005 14.5999 3.33005C13.7499 3.60005 13.07 4.47005 12.86 5.55005C12.63 6.74005 12.82 6.95004 12.83 6.95004C12.84 6.95004 13.0399 7.14005 14.2199 6.91005C15.2899 6.70005 16.1499 6.01004 16.4099 5.14004C16.5299 4.75004 16.56 4.17005 16.04 3.66005C15.72 3.35005 15.38 3.25004 15.07 3.25004Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/></svg>';
  const RF_TICK34 = RF_TICK.replace(/width="16" height="16"/, 'width="34" height="34"');
  FEATURE_INTROS.invite = { img:RF_HERO, title:`هر دعوت موفق، <span>${toFa(RF_SOT)} سوت</span> طلا`, sub:'دوستانتان را به زرپین دعوت کنید و با اولین خرید هر کدام، طلا جایزه بگیرید.', items:[
    [RF_COPY34, 'کد را بفرستید', 'دعوت‌نامه یا کد دعوت خود را برای دوستانتان بفرستید.'],
    [RF_TICK34, 'دوستتان طلا بخرد', 'دوست شما هنگام ثبت‌نام کد شما را وارد می‌کند و در زرپین طلا می‌خرد.'],
    [RF_GIFT34, 'طلا جایزه بگیرید', `با اولین خرید موفق دوستتان، ${toFa(RF_SOT)} سوت طلای آب‌شده به کیف پول شما واریز می‌شود.`] ] };
  // campaign copy (Figma: Referral campaign). Steps double as the compact list under the reward card.
  const RF_CAMP_STEPS = [[RF_LINK, 'لینک دعوتت رو بگیر', 'لینک اختصاصی دعوتت رو بردار.'], [RF_SEND, 'بدون محدودیت دوستات رو دعوت کن', 'لینک دعوتت رو برای دوستات بفرست تا در زرپین ثبت‌نام کنن.', 'دوستات رو دعوت کن'], [RF_GIFT34.replace(/width="34" height="34"/, 'width="18" height="18"'), 'هر دو طلا بگیرین', `با تکمیل احراز هویت هر دوست، ${toFa(RF_CAMP_SOT)} سوت طلا به هر کدومتون هدیه می‌رسه.`]];
  FEATURE_INTROS.inviteCamp = { img:RF_CAMP_IMG, title:'دو سوت، دو دوست!', sub:'با ثبت‌نام هر دوست، هم خودت طلا بگیر، هم دوستت. تعداد دعوت‌ها نامحدوده!', items:RF_CAMP_STEPS.map(([ic, t, d]) => [ic.replace(/width="18" height="18"/, 'width="34" height="34"'), t, d]) };
  FAQS.invite = { title:'پرسش‌های متداول', items:[
    { q:'دعوت موفق چیست؟', a:'دعوتی که دوست شما با کد دعوت شما در زرپین ثبت‌نام کند و اولین خرید موفق طلا را انجام دهد.' },
    { q:'جایزه هر دعوت موفق چقدر است؟', a:`${toFa(RF_SOT)} سوت طلای آب‌شده برای هر دعوت موفق. این جایزه فقط به دعوت‌کننده تعلق می‌گیرد.` },
    { q:'جایزه کی و کجا واریز می‌شود؟', a:'بعد از اولین خرید موفق دوستتان، جایزه به کیف پول طلای شما واریز می‌شود و در تاریخچه کیف پول، تب «واریز» با عنوان «جایزه دعوت دوست» نمایش داده می‌شود.' },
    { q:'دعوت در انتظار یعنی چه؟', a:'دوست شما با کد شما ثبت‌نام کرده ولی هنوز طلا نخریده است. با اولین خرید موفق او، دعوت موفق می‌شود و جایزه را می‌گیرید.' },
    { q:'کمپین «دو سوت، دو دوست» چیست؟', a:`در مدت کمپین، با تکمیل احراز هویت هر دوستی که دعوت کرده‌اید، ${toFa(RF_CAMP_SOT)} سوت طلا به شما و ${toFa(RF_CAMP_SOT)} سوت طلا به دوستتان هدیه داده می‌شود. جایزه خرید اول هم سر جایش است.` },
    { q:'سقفی برای تعداد دعوت‌ها هست؟', a:'خیر. برای هر دعوت موفق جداگانه جایزه می‌گیرید.' },
    { q:'دوستم کد دعوت را کجا وارد کند؟', a:'در مرحله «کد معرف» هنگام ثبت‌نام در زرپین. بعد از پایان ثبت‌نام، کد دعوت دیگر قابل وارد کردن نیست.' } ] };
  function renderRf(){
    const cp = rfCamp(), empty = !RF.ok.length && !RF.pend.length;
    $('#screenInvite').classList.toggle('rf-camp', cp);
    renderIntro($('#rfIntro'), cp ? 'inviteCamp' : 'invite');
    $('#rfHeroImg').src = cp ? RF_CAMP_IMG : RF_HERO;
    $('#rfHeroH').innerHTML = cp ? FEATURE_INTROS.inviteCamp.title : FEATURE_INTROS.invite.title;
    $('#rfHeroP').textContent = cp ? FEATURE_INTROS.inviteCamp.sub : 'دعوت موفق یعنی اولین خرید موفق دوست شما در زرپین با کد دعوت شما.';
    const intro = empty && !cp;                              // campaign: no separate empty state — hero + full steps + footer (Figma)
    $('#rfFull').hidden = intro; $('#rfEmpty').hidden = !intro; $('#rfFoot').hidden = intro; $('#rfSum').hidden = empty;
    $('#rfWrap').classList.toggle('is-empty', intro);
    $('#rfSteps').classList.toggle('full', empty);
    const got = rfTotal();
    const meta = (RF.ok.length ? `<span class="rf-ok">${RF_TICK}${toFa(RF.ok.length)} دعوت موفق</span>` : '') + (RF.ok.length && RF.pend.length ? '<i class="rf-sep"></i>' : '')
      + (RF.pend.length ? `<span class="rf-pd">${RF_CLOCK}${toFa(RF.pend.length)} دعوت در انتظار</span>` : '');
    $('#rfSum').innerHTML = `<span class="rf-chip"><img src="${RF_GIFT}" alt="" width="56" height="56"></span><span class="rf-st"><b>${got ? `${sotFa(got)} <span>جایزه گرفته‌اید.</span>` : 'هنوز جایزه‌ای نگرفته‌اید.'}</b><span class="rf-meta">${meta}</span></span>${RF_CHEV}`;
    $('#rfSteps').hidden = !cp;
    $('#rfSteps').innerHTML = cp ? RF_CAMP_STEPS.map(([ic, t, d, sh]) => `<li><span class="rf-sic">${ic}</span><span class="rf-stx"><b>${empty ? t : sh || t}</b>${empty ? `<small>${d}</small>` : ''}</span></li>`).join('') : '';
  }
  function renderRfHist(){
    const ev = rfEvents(), got = rfTotal();
    $('#rhSum').innerHTML = srow('تعداد دعوت موفق', toFa(RF.ok.length) + ' نفر') + srow('دعوت در انتظار', toFa(RF.pend.length) + ' نفر') + srow('مجموع جایزه دریافتی', got ? `<span class="ok">${sotFa(got)}</span>` : '۰ سوت');
    $('#rhList').innerHTML = ev.length ? `<div class="dp-hist">${ev.map(e => `<div class="dp-ev rf-ev"><div><b>${e.title}</b><small>${jFmtT(e.j, e.t)}</small></div><span>${sotFa(e.v)}</span></div>`).join('')}</div>`
      : `<div class="dp-hempty"><img src="${RF_GIFT}" alt="" width="48" height="48"><b>هنوز جایزه‌ای نگرفته‌اید</b><p>با اولین خرید موفق هر دوستی که دعوت کرده‌اید، جایزه اینجا نمایش داده می‌شود.</p></div>`;
  }
  function openRf(){
    if (gate(openRf)) return;
    $$('.modal.open').forEach(closeModal);
    renderRf(); $('#rfWrap').scrollTop = 0; stGo('invite');
  }
  function openRfHist(){ renderRfHist(); $('#rhWrap').scrollTop = 0; stGo('inviteHist'); }
  function renderShare(){
    const k = RF.s + RF.c;
    $('#rfCard').src = RF_CARDS[k]; $('#rfDl').href = RF_CARDS[k];
    $('#rfPrev').dataset.s = RF.s;
    $$('#rfColors .rf-dot').forEach(b => { const on = b.dataset.c === RF.c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $$('#rfShapes button').forEach(b => b.classList.toggle('on', b.dataset.s === RF.s));
  }
  function openShare(){ renderShare(); openModal($('#rfShareModal')); }
  Object.assign(screens, { invite:$('#screenInvite'), inviteHist:$('#screenInviteHist') });
  $$('[data-rf]').forEach(b => b.addEventListener('click', openRf));
  $('#mnInvite').addEventListener('click', () => { closeModal(menuModal); setTimeout(openRf, 180); });
  $('#rfSum').addEventListener('click', openRfHist);
  $$('.rf-histb').forEach(b => b.addEventListener('click', openRfHist));
  $$('.rf-faq').forEach(b => b.addEventListener('click', () => openFaq('invite')));
  $$('[data-rfshare]').forEach(b => b.addEventListener('click', openShare));
  $$('[data-rfcopy]').forEach(b => b.addEventListener('click', () => { try { navigator.clipboard.writeText(RF_CODE); } catch {} showToast(OK_ICON + '<span>کد دعوت کپی شد</span>'); }));
  $('#rfColors').addEventListener('click', e => { const b = e.target.closest('.rf-dot'); if (b){ RF.c = b.dataset.c; renderShare(); } });
  $('#rfShapes').addEventListener('click', e => { const b = e.target.closest('button'); if (b){ RF.s = b.dataset.s; renderShare(); } });
  $('#rfDl').addEventListener('click', () => showToast(OK_ICON + '<span>تصویر دعوت‌نامه ذخیره شد</span>'));
  $('#rfText').addEventListener('click', () => { try { navigator.clipboard.writeText(rfText()); } catch {} showToast(OK_ICON + '<span>متن دعوت کپی شد</span>'); });
  const rfSet = (v, cp = false) => { test.rf = v; syncTp(); resetRf(); setCampaign(cp ? 'invite' : device.dataset.campaign === 'invite' ? 'none' : device.dataset.campaign); if (typeof syncSw === 'function') syncSw(); };
  Object.assign(JUMPS, {
    rfNone:     () => { rfSet('none'); openRf(); },
    rfPend:     () => { rfSet('pend'); openRf(); },
    rf:         () => { rfSet('both'); openRf(); },
    rfCampNone: () => { rfSet('none', true); openRf(); },
    rfCamp:     () => { rfSet('both', true); openRf(); },
    rfHist:     () => { JUMPS.rf(); setTimeout(openRfHist, 350); },
    rfHistCamp: () => { JUMPS.rfCamp(); setTimeout(openRfHist, 350); },
    rfShare:    () => { JUMPS.rf(); setTimeout(openShare, 350); },
    rfFaq:      () => { JUMPS.rf(); setTimeout(() => openFaq('invite'), 350); },
  });
  resetRf(); RF_READY = true;

  const tpJump = $('#tpJump');
  tpJump.addEventListener('change', () => {
    const k = tpJump.value; tpJump.selectedIndex = 0; tpJump.blur();
    if (k !== 'account') applyTest();          // clean slate in the current test state
    (JUMPS[k] || CI_JUMPS[k])(); if (!wide()) setPanel(false);
    syncUrl(); setTimeout(syncUrl, 1000);
  });


  /* ---------- test panel: switches, per-feature jump lists, section summaries ---------- */
  (() => {
    const SEC_OF = v => /^(dlvShip|dlvAddr|dlvRcp|dlvNoCity|addr)/.test(v) ? 'ship' : v.startsWith('ci') ? 'credit' : v.startsWith('loan') ? 'loan' : v.startsWith('api') ? 'api' : v.startsWith('rf') ? 'invite' : v.startsWith('dlv') ? 'dlv'
      : /^(st[A-Z]|stake$|deposit|yields)/.test(v) ? 'stake'
      : ['trade','tradeSell','tradeSilver','tradeSilverSell','alert','alertList','alertHit','silverIntro','tradeTyping','tradeMin','tradeLimit','rules','limitInfo','metal','tradeConfirm','tradeTopup','buyWork','buyOk','buyFail','payFail'].includes(v) ? 'trade' : 'general';
    const master = $('#tpJump');
    $$('.tp-jumpx').forEach(sel => {                         // each section lists only its own pages (grouped as in the master list)
      let h = '<option value="" selected disabled>رفتن به صفحه…</option>';
      [...master.querySelectorAll('optgroup')].forEach(g => {
        const os = [...g.querySelectorAll('option')].filter(o => SEC_OF(o.value) === sel.dataset.sec);
        if (os.length) h += `<optgroup label="${g.label}">${os.map(o => `<option value="${o.value}">${o.textContent}</option>`).join('')}</optgroup>`;
      });
      sel.innerHTML = h;
      sel.addEventListener('change', () => { const v = sel.value; sel.selectedIndex = 0; sel.blur(); master.value = v; master.dispatchEvent(new Event('change')); });
    });
    // two-option items: a switch writes test[t] = on/off
    $$('.tp-sw[data-t]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); setTest(b.dataset.t, test[b.dataset.t] === b.dataset.on ? b.dataset.off : b.dataset.on); syncSw(); }));
    $('#tpCampSw').addEventListener('click', e => { e.stopPropagation(); setCampaign(device.dataset.campaign === 'none' ? $('#tpCamp').value : 'none'); syncSw(); });
    $('#tpCamp').addEventListener('change', () => syncSw());
    $('#tpSeSw').addEventListener('click', e => { e.stopPropagation(); $(`.scenario button[data-d="${device.classList.contains('se') ? 'x' : 'se'}"]`).click(); syncSw(); });
    $$('.tp-swrow').forEach(r => r.addEventListener('click', e => { if (!e.target.closest('.tp-sw')) r.querySelector('.tp-sw').click(); }));   // the whole row toggles
    const KEY = 'zarpin-tp-open';                            // remember which sections are open
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o) $$('.tp-sec').forEach(d => { d.open = o.includes(d.dataset.sec); }); } catch (e) {}
    $$('.tp-sec').forEach(d => d.addEventListener('toggle', () => { try { localStorage.setItem(KEY, JSON.stringify($$('.tp-sec').filter(x => x.open).map(x => x.dataset.sec))); } catch (e) {} }));
    syncSw();
  })();
  function syncSw(){
    $$('.tp-sw[data-t]').forEach(b => b.setAttribute('aria-checked', test[b.dataset.t] === b.dataset.on));
    $('#tpCampSw').setAttribute('aria-checked', device.dataset.campaign !== 'none');
    $('#tpSeSw').setAttribute('aria-checked', device.classList.contains('se'));
    const user = test.login === '1';
    const general = [user ? 'واردشده' : 'مهمان', user ? (test.balance === '1' ? 'با موجودی' : 'بدون موجودی') : '', test.homev === 'new' ? 'صفحه اصلی جدید' : '',
      device.dataset.campaign !== 'none' ? CAMPAIGNS[device.dataset.campaign].name : '', user ? (test.goal === 'none' ? 'بدون هدف' : 'هدف ' + gFmt(goalTarget())) : '', device.classList.contains('se') ? 'iPhone SE' : ''];
    $$('.tp-sec').forEach(d => {
      const parts = d.dataset.sec === 'general' ? general
        : [...d.querySelectorAll('[data-sum]')].map(x => x.selectedOptions[0] && x.selectedOptions[0].textContent)
          .concat([...d.querySelectorAll('.tp-sw[data-t]')].filter(x => x.getAttribute('aria-checked') === 'true').map(x => x.getAttribute('aria-label')));
      d.querySelector('.tp-sum').textContent = user || d.dataset.sec === 'general' ? parts.filter(Boolean).join(' · ') : '';
    });
  }

  /* ---------- toast ---------- */
  const toast = $('#toast'); let toastT = null;
  function showToast(html){
    toast.innerHTML = html; toast.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 2600);
  }



  /* ---------- silver campaign: banner → buy silver · first visit → intro sheet ---------- */
  function buySilver(){ if (state.screen !== 'trade') { stStack = []; } setAsset('silver'); setSide('buy'); switchTab('trade'); }
  $$('[data-buysilver]').forEach(b => b.addEventListener('click', buySilver));
  $('#svBuy').addEventListener('click', () => setTimeout(buySilver, 180));
  function maybeSilverSheet(){
    if (svSeen || !CAMP_SILVER || !state.loggedIn || state.screen !== 'home') return;
    svSeen = true; setTimeout(() => { if (state.screen === 'home' && !document.querySelector('.modal.open')) openModal($('#svModal')); }, 700);
  }
  setCampaign('silver'); syncSw();                                // the campaign running now
  setTimeout(() => { if (!maybeLoanWarn()) maybeSilverSheet(); }, 400);

  /* ---------- price alert ---------- */
  Object.assign(screens, { alert:$('#screenAlert'), order:$('#screenOrder'), dep:$('#screenDep'), dlDet:$('#screenDlDet') });
  const PA_ASSETS = ['gold', 'silver', 'xau', 'xag', 'mzn'];
  const PA = { asset:'gold', raw:'', err:'', list:[], seq:1 };
  const paInput = $('#paInput');
  const paUnit = a => ASSETS[a].unit;
  const paFmt = (a, v) => (MARKET[a].dec ? toFa(Number(v).toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 })) : fmtNum(Math.round(v))) + ' ' + paUnit(a);
  const ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  const TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5h16M9.5 6.5V4.75h5V6.5M6.5 6.5l.8 12.2a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12.2"/></svg>';
  function paRender(){
    const a = PA.asset, now = MARKET[a].v, v = parseFloat(PA.raw) || 0;
    $('#paAssets').innerHTML = PA_ASSETS.map(k => `<button type="button" role="radio" data-a="${k}" class="${k === a ? 'on' : ''}" aria-checked="${k === a}">${ASSETS[k].name}</button>`).join('');
    $('#paNow').textContent = paFmt(a, now);
    $('#paPh').textContent = 'قیمت به ' + paUnit(a);
    $('#paVal').textContent = PA.raw ? (MARKET[a].dec ? toFa(PA.raw) : fmtRaw(PA.raw)) : ''; if (paInput.value !== PA.raw) paInput.value = PA.raw;
    const d = v ? (v / now - 1) * 100 : 0, dEl = $('#paDiff');
    dEl.textContent = v && Math.abs(d) >= .005 ? `${toFa(Math.abs(d).toFixed(1))}٪ ${d > 0 ? 'بالاتر' : 'پایین‌تر'} از قیمت فعلی` : '';
    dEl.className = v ? (d > 0 ? 'up' : 'down') : '';
    $('#paHint').textContent = PA.err; $('#paHint').classList.toggle('bad', !!PA.err); $('#paCard').classList.toggle('bad', !!PA.err);
    $('#paQuick').innerHTML = [-5, -2, 2, 5].map(x => `<button type="button" data-x="${x}"><bdi dir="ltr">${x > 0 ? '+' : '−'}${toFa(Math.abs(x))}٪</bdi></button>`).join('');
    const L = PA.list;
    $('#paListW').hidden = !L.length;
    $('#paList').innerHTML = L.map(x => `<div class="pa-item" data-id="${x.id}"><span class="pa-dir ${x.dir}">${ARROW}</span><span class="pa-t"><b>${ASSETS[x.asset].name} · ${paFmt(x.asset, x.px)}</b><small>${x.dir === 'up' ? 'وقتی قیمت بالا برود و برسد' : 'وقتی قیمت پایین بیاید و برسد'}</small></span><button type="button" class="pa-del" data-del="${x.id}" aria-label="حذف هشدار">${TRASH}</button></div>`).join('');
  }
  function paSet(r){ PA.raw = r; PA.err = ''; paRender(); }
  registerInput(paInput, 'num', k => paSet(typeInto(PA.raw, k, !!MARKET[PA.asset].dec, 10)));
  inputs.get(paInput).decimal = () => !!MARKET[PA.asset].dec;
  paInput.addEventListener('input', () => paSet(cleanNum(paInput.value, !!MARKET[PA.asset].dec, 10)));
  paInput.addEventListener('focus', () => { $('#paCard').classList.add('focused'); $('#paNum').classList.add('focused'); });
  paInput.addEventListener('blur',  () => { $('#paCard').classList.remove('focused'); $('#paNum').classList.remove('focused'); });
  $('#paCard').addEventListener('click', e => { if (!e.target.closest('input')){ paInput.focus({ preventScroll:true }); openKb(paInput); } });
  $('#paAssets').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === PA.asset) return; PA.asset = b.dataset.a; PA.raw = ''; PA.err = ''; paRender(); });
  $('#paQuick').addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b) return; closeKb();
    const a = PA.asset, m = MARKET[a], v = m.v * (1 + b.dataset.x / 100);
    paSet(m.dec ? v.toFixed(2) : String(Math.round(v / m.step) * m.step));
  });
  $('#paList').addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const row = b.closest('.pa-item');
    fadeOut([row]).then(() => { PA.list = PA.list.filter(x => x.id !== +b.dataset.del); morphHeight($('#paListW'), paRender); });
    showToast(OK_ICON + '<span>هشدار حذف شد</span>');
  });
  $('#paBtn').addEventListener('click', async () => {
    const a = PA.asset, v = parseFloat(PA.raw) || 0, now = MARKET[a].v;
    if (!v) PA.err = 'قیمت هدف را وارد کنید.';
    else if (Math.abs(v / now - 1) < .001) PA.err = 'قیمت هدف باید با قیمت فعلی فرق داشته باشد.';
    else if (PA.list.length >= 10) PA.err = 'حداکثر ۱۰ هشدار فعال می‌توانید داشته باشید.';
    if (PA.err){ paRender(); shake($('#paCard')); return; }
    closeKb(); setLoading($('#paBtn'), true); await wait(600); setLoading($('#paBtn'), false);
    const x = { id:PA.seq++, asset:a, px:v, dir:v > now ? 'up' : 'down' };
    morphHeight($('#paListW'), () => { PA.list.unshift(x); PA.raw = ''; paRender(); });
    fadeIn([$(`#paList [data-id="${x.id}"]`)]);
    showToast(OK_ICON + '<span>هشدار ثبت شد؛ با رسیدن قیمت پیامک می‌گیرید</span>');
  });
  function openAlert(asset){
    if (gate()) return;
    PA.asset = asset || (typeof T !== 'undefined' && T.asset) || 'gold'; PA.raw = ''; PA.err = ''; paRender(); $('#paScroll').scrollTop = 0; stGo('alert');
  }
  $$('[data-alert]').forEach(b => b.addEventListener('click', () => openAlert()));
  SMS_TEXT.priceAlert = x => `هشدار قیمت زرپین: قیمت ${ASSETS[x.asset].name} به ${paFmt(x.asset, x.px)} رسید.\nبرای خرید و فروش، اپ زرپین را باز کنید.`;
  Object.assign(JUMPS, {
    alert:      () => { openTrade(); openAlert('gold'); },
    alertList:  () => { openTrade(); PA.list = [{ id:PA.seq++, asset:'gold', px:27000000, dir:'up' }, { id:PA.seq++, asset:'silver', px:470000, dir:'down' }]; openAlert('gold'); },
    alertHit:   () => { const x = PA.list[0] || { asset:'gold', px:27000000 }; PA.list = PA.list.slice(1); paRender(); sendSms(SMS_TEXT.priceAlert(x), { delay:400 }); },
    silverIntro:() => { JUMPS.home(); switchTab('home'); setTimeout(() => openModal($('#svModal')), 300); },
  });

  /* ---------- URLs: every screen has its own address (…/Zarpin/Home, …/Zarpin/Staking, …/Zarpin/Loans/Details)
     The address bar follows the screen (replaceState). Opening an address lands on that screen through its test jump
     (so the demo data it needs is there). GitHub Pages serves 404.html for unknown paths → it bounces to ?p=<path>. */
  const ROUTES = [
    // [screen, slug, open]
    ['home',      'Home',                 () => JUMPS.home()],
    ['trade',     'Trade',                () => JUMPS.trade()],
    ['alert',     'Trade/PriceAlert',     () => JUMPS.alert()],
    ['price',     'GoldPrice',            () => openPrice('gold')],
    ['price',     'SilverPrice',          () => openPrice('silver')],
    ['price',     'GoldOuncePrice',       () => openPrice('xau')],
    ['price',     'SilverOuncePrice',     () => openPrice('xag')],
    ['price',     'MazanehPrice',         () => openPrice('mzn')],
    ['cards',     'Purchase/Card',        () => JUMPS.payCards()],
    ['cardAdd',   'Purchase/Card/Add',    () => JUMPS.payCardAdd()],
    ['buy',       'Purchase',             () => JUMPS.buyWork()],
    ['topup',     'TopUp',                () => JUMPS.topup()],
    ['wallet',    'Wallet',               () => JUMPS.wallet()],
    ['history',   'Wallet/History',       () => JUMPS.history()],
    ['order',     'Wallet/History/Details', () => JUMPS.orderDetail()],
    ['dep',       'Staking/Deposit',      () => JUMPS.deposit()],
    ['dlDet',     'Delivery/Details',     () => JUMPS.dlvDetails()],
    ['deposits',  'Staking',              () => JUMPS.stLanding()],
    ['stake',     'Staking/New',          () => JUMPS.stake()],
    ['stConfirm', 'Staking/Confirm',      () => JUMPS.stConfirm()],
    ['stDone',    'Staking/Done',         () => JUMPS.stDone()],
    ['yields',    'Staking/Yields',       () => JUMPS.yields()],
    ['dlOrders',  'Delivery',             () => JUMPS.dlvOrders()],
    ['dlv',       'Delivery/New',         () => JUMPS.dlv()],
    ['dlvLoc',    'Delivery/Branch',      () => JUMPS.dlvLoc()],
    ['dlvInv',    'Delivery/Invoice',     () => JUMPS.dlvInv()],
    ['dlvTrack',  'Delivery/Tracking',    () => JUMPS.dlvPrep()],
    ['dlvCancel', 'Delivery/Cancel',      () => JUMPS.dlvCancel()],
    ['invite',    'Invite',               () => JUMPS.rf()],
    ['inviteHist','Invite/History',       () => JUMPS.rfHist()],
    ['api',       'Api',                  () => JUMPS.api()],
    ['apiForm',   'Api/New',              () => JUMPS.apiNew()],
    ['apiKeys',   'Api/Keys',             () => JUMPS.apiKeys()],
    ['loans',     'Loans',                () => JUMPS.loanMy()],
    ['loan',      'Loans/Calculator',     () => JUMPS.loanCalc()],
    ['loanDet',   'Loans/Details',        () => JUMPS.loanDetails()],
    ['ciList',    'Credit',               () => CI_JUMPS.ciEmpty()],
    ['ciView',    'Credit/View',          () => CI_JUMPS.ciActZ()],
    ['ciReq',     'Credit/Request',       () => CI_JUMPS.ciReq()],
    ['ciAdd',     'Credit/AddCollateral', () => CI_JUMPS.ciAdd()],
    ['ciDet',     'Credit/Details',       () => CI_JUMPS.ciDetZ()],
    ['loanView',  'Loans/View',           () => JUMPS.loanActive()],
    ['lnAdd',     'Loans/AddCollateral',  () => JUMPS.loanAdd()],
    ['lnGuide',   'Loans/WarningGuide',   () => JUMPS.loanGuide()],
    ['auth',      'Login',                () => JUMPS.phone()],
    ['referral',  'Referral',             () => JUMPS.referral()],
    ['kyc',       'Verification',         () => JUMPS.kyc()],
    ['success',   'Welcome',              () => JUMPS.success()],
  ];
  const PRICE_SLUG = { gold:'GoldPrice', silver:'SilverPrice', xau:'GoldOuncePrice', xag:'SilverOuncePrice', mzn:'MazanehPrice' };
  // where the app lives: …/Zarpin/ on GitHub Pages, / locally — whatever is left once the screen's slug is taken off
  const ROUTE_IN = (() => {
    const q = new URLSearchParams(location.search).get('p');           // from 404.html
    let path = decodeURI(location.pathname).replace(/index\.html$/, '');
    let slug = '';
    if (q != null){ slug = q.replace(/^\/+|\/+$/g, ''); }
    else {
      const hit = ROUTES.map(r => r[1]).sort((a, b) => b.length - a.length).find(sl => path.replace(/\/+$/, '').toLowerCase().endsWith('/' + sl.toLowerCase()));
      if (hit){ slug = hit; path = path.replace(/\/+$/, '').slice(0, -hit.length); }
    }
    if (!path.endsWith('/')) path += '/';
    return { base:path, slug };
  })();
  function slugOf(screen){ return screen === 'price' ? PRICE_SLUG[pdKey] : (ROUTES.find(r => r[0] === screen) || [])[1]; }
  function syncUrl(){
    if (!ROUTER_READY) return;
    const sl = slugOf(state.screen); if (!sl) return;
    const url = ROUTE_IN.base + sl;
    if (location.pathname !== url) try { history.replaceState(null, '', url); } catch {}
  }
  function openRoute(slug){
    const r = ROUTES.find(x => x[1].toLowerCase() === slug.toLowerCase());
    if (r) try { r[2](); } catch (e) { console.error(e); }
  }
  var ROUTER_READY = false;
  renderOtp(); renderTimer(); caption(); syncHeight();
  setTimeout(() => { if (ROUTE_IN.slug) openRoute(ROUTE_IN.slug); ROUTER_READY = true; syncUrl(); }, 60);
})();
