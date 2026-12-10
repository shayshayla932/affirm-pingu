/* =========================================================================
   Puff redesign layer
   - animated day/night sky + sparkles
   - Vixana-style onboarding → first personalised affirmation → paywall → account
   - paywall (RevenueCat-ready via window.PuffBilling)
   - Puff in empty states, chat avatar, loading, celebrations
   - typewriter reveal for chat replies
   - personal center additions (stats, Puff Plus, sky mode)
   - daily reminder via @capacitor/local-notifications when installed
   Loaded BEFORE app.js; talks to app.js through window.PuffApp (set at boot).
   ========================================================================= */
(function () {
  "use strict";

  /* ---------------- config: edit prices / links here ---------------- */
  const PUFF_CONFIG = {
    trialDays: 3,
    plans: {
      zh: [
        { id: "puff_plus_yearly", name: "年度会员", price: "¥168", per: "约 ¥14 / 月", tag: "省 50%", best: true },
        { id: "puff_plus_monthly", name: "月度会员", price: "¥28", per: "按月付费，随时取消" },
      ],
      en: [
        { id: "puff_plus_yearly", name: "Yearly", price: "$39.99", per: "$3.33 / month", tag: "SAVE 58%", best: true },
        { id: "puff_plus_monthly", name: "Monthly", price: "$7.99", per: "Billed monthly, cancel anytime" },
      ],
    },
    termsUrl: "",
    privacyUrl: "",
  };

  const SKY_MODE_KEY = "puff-sky-mode-v1"; // auto | day | night
  const REMINDER_KEY = "puff-reminder-v1";
  const PROFILE_KEY = "puff-onboarding-profile-v1";
  const PLUS_KEY = "puff-plus-v1";

  /* ---------------- copy ---------------- */
  const COPY = {
    zh: {
      welcomeTitle: "把愿望，<br/>变成每天的小习惯",
      welcomeSub: "棉棉会陪你写下想要的生活，每天几分钟练习、记录和复盘。",
      start: "开始",
      haveAccount: "我已经有账号",
      next: "继续",
      skip: "跳过",
      intentKicker: "第 1 步",
      intentTitle: "最近，你最想改变的是什么？",
      intentSub: "可以多选，棉棉会据此准备你的第一套练习。",
      intents: [
        ["love", "♡", "爱情与关系", "吸引、修复或更好的关系"],
        ["career", "✦", "事业与财富", "机会、收入、理想的工作"],
        ["self", "☀", "自信与自我价值", "更喜欢自己一点"],
        ["calm", "☾", "平静与睡眠", "少一点焦虑和内耗"],
        ["health", "❀", "健康与身体", "更轻盈、更有能量"],
        ["path", "◎", "人生方向", "想清楚自己要什么"],
      ],
      moodKicker: "第 2 步",
      moodTitle: "最近的你，更像哪一种？",
      moods: [
        ["anxious", "≈", "有点焦虑", "脑子停不下来"],
        ["lost", "?", "有点迷茫", "不知道下一步"],
        ["hopeful", "✧", "充满期待", "感觉好事要来了"],
        ["steady", "○", "平静，但想要更多", "准备好往前走"],
      ],
      wordsKicker: "第 3 步",
      wordsTitle: "用你自己的话，写下想要的生活",
      wordsSub: "像它已经发生一样去写。写得越具体，越像你。",
      wordsPh: "比如：我在喜欢的城市，做着有成就感的工作，身边有爱我的人……",
      wordsEx: {
        love: "我和喜欢的人彼此坦诚，每天都很安心",
        career: "我拿到了理想的 offer，收入翻倍",
        self: "我很喜欢现在的自己，说话也更有底气",
        calm: "我每晚都睡得很好，白天心里很松弛",
        health: "我的身体轻盈有力，每天都有好状态",
        path: "我清楚自己想要什么，并且正在靠近它",
      },
      puffWords: "不用写得很完美，这只给你自己看～",
      nameKicker: "第 4 步",
      nameTitle: "棉棉该怎么称呼你？",
      namePh: "你的昵称",
      remindKicker: "第 5 步",
      remindTitle: "每天什么时候，棉棉来提醒你？",
      remindSub: "每天固定几分钟，比偶尔一次长时间更有效。",
      remindOn: "开启每日提醒",
      remindLater: "以后再说",
      remindPuff: "我会轻轻地提醒你，不会打扰你～",
      buildTitle: "棉棉正在为你准备…",
      build: ["读懂你的愿望", "写下你的专属肯定语", "安排今天的小仪式"],
      revealKicker: "为你写好了",
      revealTitle: "这是你的第一句肯定语",
      revealSub: "它会出现在首页，也是今天练习的内容。",
      revealRitual: ["机械 A：把短句重复 33 遍，约 3 分钟", "视觉化：闭上眼，想象它已经发生，5 分钟", "感恩日记：写下今天一件小小的好事"],
      revealCta: "收下，继续",
      accountTitle: "创建账号，<br/>把你的愿望保存好",
      accountSub: "登录后可以和棉棉聊天、每日自动复盘，换手机也不会丢失记录。",
      accountEmail: "用邮箱注册",
      accountLogin: "我已经有账号，登录",
      accountLater: "先逛逛",
      fine: "继续即表示你同意《用户协议》和《隐私政策》。Puff 用于自我探索与情绪陪伴，不构成医疗或心理建议。",
      // paywall
      payTitle: "解锁完整的 Puff",
      paySub: "让棉棉每天陪你，把愿望一点点练成现实。",
      perks: [
        ["♡", "无限和棉棉聊天", "它记得你的愿望和每天的状态"],
        ["✦", "每日自动复盘 + AI 周报", "看见自己在变好"],
        ["☾", "专属肯定语与视觉化脚本", "根据你的情况随时更新"],
        ["❀", "全部棉棉配件与主题", "帽子、毯子、耳机，还有更多"],
      ],
      trialToggle: "先免费试用 {n} 天",
      payCtaTrial: "免费试用 {n} 天",
      payCta: "立即订阅",
      payAfterTrial: "试用结束后 {price}，可随时在系统设置中取消。",
      payRenew: "订阅会自动续费，可随时在系统设置中取消。",
      restore: "恢复购买",
      terms: "用户协议",
      privacy: "隐私政策",
      payNotReady: "支付功能即将开放，先送你免费体验～",
      paySoon: "页面即将上线",
      payDone: "欢迎加入 Puff Plus！",
      payRestoreNone: "没有找到可恢复的购买",
      // in-app
      celebrateRitualTitle: "今天的练习完成啦！",
      celebrateRitualSub: "连续 {n} 天了。棉棉替你记下这一刻 ✦",
      celebrateRitualSub1: "第一天，好的开始。棉棉替你记下这一刻 ✦",
      celebrateDiaryTitle: "收到一份小确幸",
      celebrateDiarySub: "谢谢你愿意记下它，棉棉帮你好好收着。",
      celebrateOk: "好呀",
      emptyDiaryCta: "写下第一篇",
      emptyChatCta: "登录 / 注册",
      statStreak: "连续天数",
      statDays: "练习天数",
      statDiary: "日记篇数",
      plusTitle: "Puff Plus",
      plusSub: "无限对话、每日复盘、全部配件",
      plusGo: "免费试用",
      plusActive: "已开通 · 感谢支持",
      skyTitle: "星空模式",
      skyAuto: "跟随系统",
      skyDay: "白天",
      skyNight: "夜晚",
      remindNotifTitle: "棉棉想你啦 ☁️",
      remindNotifBody: "花 3 分钟，和今天的愿望待一会儿吧。",
      remindSaved: "好的，每天 {t} 提醒你",
      hiMorning: "早上好", hiNoon: "中午好", hiAfternoon: "下午好", hiEvening: "晚上好", hiNight: "夜深了",
      streakChip: "连续 {n} 天",
      streakZero: "今天开始吧",
    },
    en: {
      welcomeTitle: "Turn your wishes<br/>into a daily ritual",
      welcomeSub: "Puff helps you put the life you want into words — then practise, journal and reflect for a few minutes a day.",
      start: "Get started",
      haveAccount: "I already have an account",
      next: "Continue",
      skip: "Skip",
      intentKicker: "Step 1",
      intentTitle: "What would you most like to change?",
      intentSub: "Pick as many as you like. Puff will shape your first practice around them.",
      intents: [
        ["love", "♡", "Love & relationships", "Attract, heal or deepen love"],
        ["career", "✦", "Career & money", "Opportunities, income, dream job"],
        ["self", "☀", "Confidence", "Feel at home in yourself"],
        ["calm", "☾", "Calm & sleep", "Less anxiety, less overthinking"],
        ["health", "❀", "Health & body", "Lighter and more energised"],
        ["path", "◎", "Life direction", "Get clear on what you want"],
      ],
      moodKicker: "Step 2",
      moodTitle: "Lately, you feel more…",
      moods: [
        ["anxious", "≈", "A bit anxious", "My mind won't switch off"],
        ["lost", "?", "A bit lost", "Not sure what's next"],
        ["hopeful", "✧", "Hopeful", "Something good is coming"],
        ["steady", "○", "Steady, but ready for more", "Ready to move forward"],
      ],
      wordsKicker: "Step 3",
      wordsTitle: "Describe the life you want, in your own words",
      wordsSub: "Write it as if it's already happened. The more specific, the more it feels like you.",
      wordsPh: "e.g. I live in a city I love, doing work that matters, surrounded by people who love me…",
      wordsEx: {
        love: "I'm in a calm, honest relationship where I feel safe",
        career: "I landed my dream role and my income doubled",
        self: "I genuinely like who I am and speak up with ease",
        calm: "I sleep deeply and feel at ease during the day",
        health: "My body feels light, strong and full of energy",
        path: "I know what I want and I'm moving towards it",
      },
      puffWords: "It doesn't need to be perfect — this is just for you.",
      nameKicker: "Step 4",
      nameTitle: "What should Puff call you?",
      namePh: "Your name",
      remindKicker: "Step 5",
      remindTitle: "When should Puff check in each day?",
      remindSub: "A few minutes every day works better than one long session now and then.",
      remindOn: "Turn on daily reminder",
      remindLater: "Maybe later",
      remindPuff: "I'll nudge you gently — no spam, promise.",
      buildTitle: "Puff is getting things ready…",
      build: ["Understanding your wish", "Writing your affirmation", "Planning today's ritual"],
      revealKicker: "Made for you",
      revealTitle: "Here's your first affirmation",
      revealSub: "You'll see it on your home screen — it's also today's practice.",
      revealRitual: ["Repetition: say your line 33 times (about 3 min)", "Visualise: close your eyes and live it for 5 min", "Gratitude: note one small good thing from today"],
      revealCta: "Keep it",
      accountTitle: "Create an account<br/>to keep your wishes safe",
      accountSub: "Sign in to chat with Puff, get daily reflections, and keep your journal when you switch phones.",
      accountEmail: "Sign up with email",
      accountLogin: "I have an account — log in",
      accountLater: "Look around first",
      fine: "By continuing you agree to our Terms and Privacy Policy. Puff is for self-reflection and support, not medical or mental-health advice.",
      payTitle: "Unlock all of Puff",
      paySub: "Let Puff be there every day while your wishes take shape.",
      perks: [
        ["♡", "Unlimited chats with Puff", "It remembers your goals and how you've been"],
        ["✦", "Daily reflections + weekly report", "See yourself getting better"],
        ["☾", "Personal affirmations & visualisations", "Updated as your life changes"],
        ["❀", "Every Puff outfit and theme", "Hats, blankets, headphones and more"],
      ],
      trialToggle: "Start with a {n}-day free trial",
      payCtaTrial: "Try free for {n} days",
      payCta: "Subscribe",
      payAfterTrial: "Then {price}. Cancel anytime in your device settings.",
      payRenew: "Renews automatically. Cancel anytime in your device settings.",
      restore: "Restore",
      terms: "Terms",
      privacy: "Privacy",
      payNotReady: "Purchases open soon — enjoy Puff for free in the meantime.",
      paySoon: "Coming soon",
      payDone: "Welcome to Puff Plus!",
      payRestoreNone: "No purchases to restore",
      celebrateRitualTitle: "Today's practice is done!",
      celebrateRitualSub: "That's {n} days in a row. Puff saved this moment for you ✦",
      celebrateRitualSub1: "Day one — a lovely start. Puff saved this moment for you ✦",
      celebrateDiaryTitle: "A little joy, saved",
      celebrateDiarySub: "Thanks for writing it down. Puff will keep it safe.",
      celebrateOk: "Yay",
      emptyDiaryCta: "Write your first entry",
      emptyChatCta: "Sign in / Sign up",
      statStreak: "Day streak",
      statDays: "Days practised",
      statDiary: "Journal entries",
      plusTitle: "Puff Plus",
      plusSub: "Unlimited chats, daily reflections, every outfit",
      plusGo: "Try free",
      plusActive: "Active · thank you",
      skyTitle: "Sky mode",
      skyAuto: "System",
      skyDay: "Day",
      skyNight: "Night",
      remindNotifTitle: "Puff is thinking of you ☁️",
      remindNotifBody: "Take 3 minutes to sit with today's wish.",
      remindSaved: "Done — Puff will remind you at {t}",
      hiMorning: "Good morning", hiNoon: "Good afternoon", hiAfternoon: "Good afternoon", hiEvening: "Good evening", hiNight: "Still up",
      streakChip: "{n}-day streak",
      streakZero: "Start today",
    },
  };

  const AFFIRM = {
    zh: {
      robotic: {
        love: "我被深深地爱着，也值得被爱。",
        career: "好机会总是很容易找到我。",
        self: "我本来的样子，就已经足够好。",
        calm: "我很安全，我可以慢慢来。",
        health: "我的身体每天都更轻盈、更有力。",
        path: "我正走在属于我的路上。",
      },
      story: (name, words) =>
        `${name ? name + "，" : ""}${words.replace(/[。.!！\s]+$/, "")}。这一切正在以最适合我的方式到来，我值得，也已经准备好了。`,
      fallback: "我的生活正在一天天变得更好，我值得拥有我想要的一切。",
    },
    en: {
      robotic: {
        love: "I am deeply loved, and I deserve love.",
        career: "Good opportunities find me easily.",
        self: "I am already enough, exactly as I am.",
        calm: "I am safe. I can take my time.",
        health: "My body feels lighter and stronger every day.",
        path: "I am walking the path that's meant for me.",
      },
      story: (name, words) =>
        `${name ? name + ", " : ""}${words.replace(/[.!\s]+$/, "")}. It's all arriving in the way that's right for me — I deserve it, and I'm ready.`,
      fallback: "My life is getting better every day, and I deserve everything I want.",
    },
  };

  /* ---------------- helpers ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const app = () => window.PuffApp || null;
  function lang() {
    const a = app();
    if (a) return a.getLocale() === "en" ? "en" : "zh";
    try {
      return localStorage.getItem("affirm-pingu-locale-v1") === "en" ? "en" : "zh";
    } catch {
      return "zh";
    }
  }
  function c(key, vars) {
    const L = COPY[lang()];
    let s = L[key] != null ? L[key] : COPY.zh[key];
    if (typeof s === "string" && vars) Object.entries(vars).forEach(([k, v]) => (s = s.replace(`{${k}}`, v)));
    return s;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function puffColor() {
    try {
      return app()?.getTheme()?.puffColor || "pink";
    } catch {
      return "pink";
    }
  }
  function puffSVG(opts = {}) {
    if (!window.Puff || typeof window.Puff.renderSVG !== "function") return "";
    return window.Puff.renderSVG(Object.assign({ color: puffColor() }, opts));
  }
  function toast(msg) {
    const a = app();
    if (a) a.toast(msg);
  }
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }
  function dayKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  }
  function plusActive() {
    return readJSON(PLUS_KEY, null)?.active === true;
  }

  /* ---------------- stats (streak etc.) ---------------- */
  function activityDays() {
    const set = new Set();
    const data = readJSON("affirm-pingu-data-v3", {}) || {};
    Object.entries(data.days || {}).forEach(([k, v]) => { if (Number(v) > 0) set.add(k); });
    Object.entries(data.timeDays || {}).forEach(([k, v]) => { if (Number(v) > 0) set.add(k); });
    Object.entries(data.ritualDays || {}).forEach(([k, v]) => { if (v && (v.robotic || v.visual)) set.add(k); });
    const diary = readJSON("affirm-pingu-diary-v1", []);
    const list = Array.isArray(diary) ? diary : Array.isArray(diary?.entries) ? diary.entries : [];
    list.forEach((e) => { if (e && e.createdAt) set.add(dayKey(new Date(e.createdAt))); });
    return { set, diaryCount: list.length };
  }
  function streak(set) {
    let n = 0;
    const d = new Date();
    if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (set.has(dayKey(d))) {
      n += 1;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  /* ---------------- sky: sparkles + day/night ---------------- */
  const SPARK = '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.2 3.1 9.4 12 12-8.9 2.6-11.2 5.8-12 12-.8-6.2-3.1-9.4-12-12 8.9-2.6 11.2-5.8 12-12z"/></svg>';
  function fillSparkles(host, count = 9) {
    if (!host || host.childElementCount) return;
    for (let i = 0; i < count; i++) {
      const s = document.createElement("span");
      s.className = "puff-sparkle";
      const size = 7 + Math.round(Math.random() * 9);
      s.style.cssText = `left:${Math.round(4 + Math.random() * 90)}%;top:${Math.round(4 + Math.random() * 70)}%;width:${size}px;height:${size}px;animation-delay:${(Math.random() * 4.8).toFixed(2)}s;animation-duration:${(3.8 + Math.random() * 3).toFixed(2)}s`;
      s.innerHTML = SPARK;
      host.appendChild(s);
    }
  }
  function skyMarkup() {
    return '<div class="puff-sky" aria-hidden="true"><span class="puff-sky-glow puff-sky-glow-a"></span><span class="puff-sky-glow puff-sky-glow-b"></span><span class="puff-sky-glow puff-sky-glow-c"></span><span class="puff-sky-stars puff-sky-stars-a"></span><span class="puff-sky-stars puff-sky-stars-b"></span><span class="puff-cloud puff-cloud-a"></span><span class="puff-cloud puff-cloud-b"></span><span class="puff-cloud puff-cloud-c"></span><span class="puff-sparkles"></span></div>';
  }
  const darkMQ = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function skyMode() {
    try {
      const m = localStorage.getItem(SKY_MODE_KEY);
      return m === "day" || m === "night" ? m : "auto";
    } catch {
      return "auto";
    }
  }
  function applySky() {
    const mode = skyMode();
    const night = mode === "night" || (mode === "auto" && darkMQ && darkMQ.matches);
    document.body.classList.toggle("puff-night", !!night);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", night ? "#141729" : "#fbf7f2");
  }
  function setSkyMode(mode) {
    try {
      localStorage.setItem(SKY_MODE_KEY, mode);
    } catch {}
    applySky();
  }
  function watchCustomBg() {
    const check = () => {
      const v = getComputedStyle(document.documentElement).getPropertyValue("--home-bg-image").trim();
      document.body.classList.toggle("has-custom-bg", !!v && v !== "none" && !/sky-home\.png|home-bg\.jpeg/.test(v));
    };
    check();
    new MutationObserver(check).observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  }

  /* ---------------- empty states / loading ---------------- */
  function decorateEmpty(el) {
    if (!el || el.querySelector(".puff-empty-art")) return;
    const kind = el.dataset.puffEmpty || "";
    const art = document.createElement("div");
    art.className = "puff-empty-art";
    art.innerHTML = puffSVG({ eyes: kind === "chat" ? "auto" : "squeeze", glasses: kind === "diary" });
    el.prepend(art);
    if (kind === "diary") {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pz-btn";
      b.textContent = c("emptyDiaryCta");
      b.addEventListener("click", () => document.getElementById("diary-add")?.click());
      el.appendChild(b);
    } else if (kind === "chat" && app() && !app().hasSession()) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pz-btn";
      b.textContent = c("emptyChatCta");
      b.addEventListener("click", () => app()?.openAuth("register"));
      el.appendChild(b);
    }
  }
  function loading(text) {
    const el = document.createElement("div");
    el.className = "pz-loading";
    el.innerHTML = `<div class="pz-loading-art">${puffSVG({ eyes: "squeeze" })}</div><div>${esc(text || "")} <span class="pz-dots"><i></i><i></i><i></i></span></div>`;
    return el;
  }

  /* ---------------- celebration ---------------- */
  function celebrate(kind) {
    const old = $(".pz-celebrate");
    if (old) old.remove();
    const { set } = activityDays();
    const n = Math.max(1, streak(set));
    const isRitual = kind === "ritual";
    const title = isRitual ? c("celebrateRitualTitle") : c("celebrateDiaryTitle");
    const sub = isRitual ? (n > 1 ? c("celebrateRitualSub", { n }) : c("celebrateRitualSub1")) : c("celebrateDiarySub");
    const wrap = document.createElement("div");
    wrap.className = "pz-celebrate";
    wrap.setAttribute("role", "dialog");
    wrap.innerHTML = `<div class="pz-celebrate-card"><div class="pz-celebrate-art">${puffSVG({ eyes: "squeeze", hat: isRitual })}</div><h3>${esc(title)}</h3><p>${esc(sub)}</p><button type="button" class="pz-btn">${esc(c("celebrateOk"))}</button></div>`;
    const card = wrap.firstElementChild;
    const colors = ["#f3b5c9", "#f1c46b", "#b9c6ef", "#9fd1b8", "#d9c8f2"];
    for (let i = 0; i < 22; i++) {
      const p = document.createElement("i");
      p.className = "pz-confetti";
      const ang = (Math.PI * 2 * i) / 22;
      p.style.cssText = `background:${colors[i % colors.length]};--dx:${Math.round(Math.cos(ang) * (90 + Math.random() * 70))}px;--dy:${Math.round(Math.sin(ang) * (90 + Math.random() * 70) - 30)}px;animation-delay:${(Math.random() * 0.15).toFixed(2)}s`;
      card.appendChild(p);
    }
    const close = () => wrap.remove();
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    card.querySelector(".pz-btn").addEventListener("click", close);
    syncWidget();
    document.body.appendChild(wrap);
    try { navigator.vibrate?.(18); } catch {}
  }
  function wireCelebrations() {
    document.addEventListener("click", (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest("#summary-confirm")) {
        setTimeout(() => celebrate("ritual"), 380);
      } else if (t.closest("#diary-save")) {
        const v = document.getElementById("diary-input")?.value.trim();
        if (v) setTimeout(() => celebrate("diary"), 380);
      }
    }, true);
  }

  /* ---------------- chat: typewriter reveal ---------------- */
  function typewrite(bubble) {
    if (!bubble || bubble.dataset.typed) return;
    bubble.dataset.typed = "1";
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const full = nodes.map((n) => n.nodeValue);
    const total = full.reduce((a, s) => a + s.length, 0);
    if (!total) return;
    nodes.forEach((n) => (n.nodeValue = ""));
    bubble.classList.add("pz-streaming");
    const box = document.getElementById("chat-messages");
    const perFrame = Math.max(1, Math.ceil(total / 110)); // ≈ 1.8s max at 60fps
    let i = 0;
    let shown = 0;
    function step() {
      let budget = perFrame;
      while (budget > 0 && i < nodes.length) {
        const target = full[i];
        const cur = nodes[i].nodeValue.length;
        const take = Math.min(budget, target.length - cur);
        nodes[i].nodeValue = target.slice(0, cur + take);
        budget -= take;
        shown += take;
        if (nodes[i].nodeValue.length >= target.length) i += 1;
      }
      if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 140) box.scrollTop = box.scrollHeight;
      if (shown < total) requestAnimationFrame(step);
      else bubble.classList.remove("pz-streaming");
    }
    requestAnimationFrame(step);
  }
  function watchChat() {
    const box = document.getElementById("chat-messages");
    if (!box) return;
    new MutationObserver((muts) => {
      // only animate a single freshly appended assistant reply (not full re-renders)
      const added = [];
      let removedMany = false;
      let pendingGone = false;
      muts.forEach((m) => {
        if (m.removedNodes.length > 2) removedMany = true;
        m.removedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains("pending")) pendingGone = true; });
        m.addedNodes.forEach((n) => { if (n.nodeType === 1) added.push(n); });
      });
      // a real reply replaces the "thinking" bubble in the same tick
      if (!pendingGone || removedMany || added.length > 4) return;
      const rows = added.filter((n) => n.classList.contains("chat-row") && n.classList.contains("assistant") && !n.classList.contains("pending"));
      if (rows.length !== 1) return;
      typewrite(rows[0].querySelector(".chat-bubble"));
    }).observe(box, { childList: true });
    const av = document.getElementById("chat-puff-avatar");
    if (av) av.innerHTML = puffSVG();
  }

  /* ---------------- reminders ---------------- */
  function localNotifications() {
    return window.Capacitor?.Plugins?.LocalNotifications || null;
  }
  async function scheduleReminder(hour, minute) {
    writeJSON(REMINDER_KEY, { on: true, hour, minute });
    const LN = localNotifications();
    if (!LN) return false;
    try {
      const perm = await LN.requestPermissions();
      if (perm && perm.display && perm.display !== "granted") return false;
      await LN.cancel({ notifications: [{ id: 1001 }] }).catch(() => {});
      await LN.schedule({
        notifications: [{
          id: 1001,
          title: c("remindNotifTitle"),
          body: c("remindNotifBody"),
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        }],
      });
      return true;
    } catch {
      return false;
    }
  }

  /* ---------------- billing (RevenueCat-ready) ---------------- */
  const PuffBilling = window.PuffBilling || {
    async purchase(planId) {
      const P = window.Capacitor?.Plugins?.Purchases; // @revenuecat/purchases-capacitor
      if (!P) return { ok: false, reason: "unavailable" };
      try {
        const offerings = await P.getOfferings();
        const pkgs = offerings?.current?.availablePackages || [];
        const pkg = pkgs.find((p) => p.product?.identifier === planId || p.identifier === planId) || pkgs[0];
        if (!pkg) return { ok: false, reason: "no-package" };
        const res = await P.purchasePackage({ aPackage: pkg });
        const active = Object.keys(res?.customerInfo?.entitlements?.active || {}).length > 0;
        return { ok: active };
      } catch (err) {
        return { ok: false, reason: err?.code === "1" || err?.userCancelled ? "cancelled" : "error" };
      }
    },
    async restore() {
      const P = window.Capacitor?.Plugins?.Purchases;
      if (!P) return { ok: false, reason: "unavailable" };
      try {
        const res = await P.restorePurchases();
        return { ok: Object.keys(res?.customerInfo?.entitlements?.active || {}).length > 0 };
      } catch {
        return { ok: false, reason: "error" };
      }
    },
  };
  window.PuffBilling = PuffBilling;

  function openPaywall(source, onClose) {
    if ($(".pz-paywall")) return;
    if (plusActive() && source !== "onboarding") {
      toast(c("plusActive"));
      return;
    }
    const plans = PUFF_CONFIG.plans[lang()];
    let sel = plans.find((p) => p.best) || plans[0];
    let trial = true;
    const el = document.createElement("div");
    el.className = "pz-paywall";
    el.setAttribute("role", "dialog");
    el.innerHTML = `${skyMarkup()}
      <div class="pz-pay-inner">
        <button type="button" class="pz-pay-close" aria-label="close">✕</button>
        <div class="pz-pay-scroll">
          <div class="pz-pay-hero">
            <div class="pz-pay-art">${puffSVG({ eyes: "squeeze", hat: true })}</div>
            <h2 class="pz-title">${esc(c("payTitle"))}</h2>
            <p class="pz-sub">${esc(c("paySub"))}</p>
          </div>
          <ul class="pz-perks">${c("perks").map((p) => `<li><span class="pz-perk-ic">${p[0]}</span><span><b>${esc(p[1])}</b><small>${esc(p[2])}</small></span></li>`).join("")}</ul>
          <div class="pz-plans">${plans.map((p) => `<button type="button" class="pz-plan${p === sel ? " is-on" : ""}" data-id="${p.id}">${p.tag ? `<span class="pz-plan-tag">${esc(p.tag)}</span>` : ""}<span class="pz-plan-radio"></span><span><b>${esc(p.name)}</b><small>${esc(p.per)}</small></span><span class="pz-plan-price"><b>${esc(p.price)}</b></span></button>`).join("")}</div>
          <div class="pz-trial-row"><span>${esc(c("trialToggle", { n: PUFF_CONFIG.trialDays }))}</span><button type="button" class="pz-switch is-on" aria-pressed="true"></button></div>
        </div>
        <div class="pz-pay-foot">
          <button type="button" class="pz-btn pz-pay-cta"></button>
          <p class="pz-fine pz-pay-note"></p>
          <div class="pz-pay-links"><button type="button" data-act="restore">${esc(c("restore"))}</button><button type="button" data-act="terms">${esc(c("terms"))}</button><button type="button" data-act="privacy">${esc(c("privacy"))}</button></div>
        </div>
      </div>`;
    fillSparkles(el.querySelector(".puff-sparkles"), 7);
    const cta = el.querySelector(".pz-pay-cta");
    const note = el.querySelector(".pz-pay-note");
    function sync() {
      el.querySelectorAll(".pz-plan").forEach((b) => b.classList.toggle("is-on", b.dataset.id === sel.id));
      const sw = el.querySelector(".pz-switch");
      sw.classList.toggle("is-on", trial);
      sw.setAttribute("aria-pressed", String(trial));
      cta.textContent = trial ? c("payCtaTrial", { n: PUFF_CONFIG.trialDays }) : c("payCta");
      note.textContent = trial ? c("payAfterTrial", { price: `${sel.price} / ${sel.id.includes("year") ? (lang() === "en" ? "year" : "年") : (lang() === "en" ? "month" : "月")}` }) : c("payRenew");
    }
    sync();
    function close() {
      el.remove();
      if (typeof onClose === "function") onClose();
    }
    el.querySelector(".pz-pay-close").addEventListener("click", close);
    el.querySelectorAll(".pz-plan").forEach((b) => b.addEventListener("click", () => { sel = plans.find((p) => p.id === b.dataset.id) || sel; sync(); }));
    el.querySelector(".pz-switch").addEventListener("click", () => { trial = !trial; sync(); });
    cta.addEventListener("click", async () => {
      cta.disabled = true;
      const res = await PuffBilling.purchase(sel.id, { trial });
      cta.disabled = false;
      if (res.ok) {
        writeJSON(PLUS_KEY, { active: true, plan: sel.id, at: Date.now() });
        toast(c("payDone"));
        close();
      } else if (res.reason === "unavailable") {
        toast(c("payNotReady"));
        close();
      }
    });
    el.querySelector(".pz-pay-links").addEventListener("click", async (e) => {
      const act = e.target?.dataset?.act;
      if (act === "restore") {
        const r = await PuffBilling.restore();
        if (r.ok) { writeJSON(PLUS_KEY, { active: true, at: Date.now() }); toast(c("payDone")); close(); }
        else toast(r.reason === "unavailable" ? c("payNotReady") : c("payRestoreNone"));
      } else if (act === "terms" || act === "privacy") {
        const url = act === "terms" ? PUFF_CONFIG.termsUrl : PUFF_CONFIG.privacyUrl;
        if (url) window.open(url, "_blank");
        else toast(c("paySoon"));
      }
    });
    document.body.appendChild(el);
  }

  /* ---------------- onboarding flow ---------------- */
  function startOnboarding() {
    if ($(".pz-flow")) return;
    const prof = Object.assign({ intents: [], mood: "", words: "", name: "", remind: { hour: 21, minute: 0 } }, readJSON(PROFILE_KEY, {}));
    const STEPS = ["welcome", "intent", "mood", "words", "name", "remind", "build", "reveal", "account"];
    const PROGRESS_STEPS = ["intent", "mood", "words", "name", "remind"];
    let idx = 0;
    const flow = document.createElement("div");
    flow.className = "pz-flow";
    flow.innerHTML = `${skyMarkup()}<div class="pz-flow-inner"><div class="pz-flow-top"><button type="button" class="pz-back" aria-label="back">←</button><div class="pz-progress"><i></i></div><button type="button" class="pz-skip"></button></div><div class="pz-stage"></div></div>`;
    fillSparkles(flow.querySelector(".puff-sparkles"), 10);
    const stage = flow.querySelector(".pz-stage");
    stage.style.cssText = "flex:1;display:flex;flex-direction:column;min-height:0";
    const backBtn = flow.querySelector(".pz-back");
    const skipBtn = flow.querySelector(".pz-skip");
    const bar = flow.querySelector(".pz-progress i");
    let heroPuff = null;

    function save() { writeJSON(PROFILE_KEY, prof); }
    function go(to) {
      idx = Math.max(0, Math.min(STEPS.length - 1, to));
      render();
    }
    function next() { go(idx + 1); }
    backBtn.addEventListener("click", () => {
      const s = STEPS[idx];
      if (s === "reveal" || s === "account") go(STEPS.indexOf("remind"));
      else go(idx - 1);
    });
    skipBtn.addEventListener("click", () => {
      const s = STEPS[idx];
      if (s === "remind") next();
      else go(STEPS.indexOf("build"));
    });

    function opt(list, multi, current) {
      return list.map(([id, ic, title, sub]) => {
        const on = multi ? current.includes(id) : current === id;
        return `<button type="button" class="pz-opt${on ? " is-on" : ""}" data-id="${id}"><span class="pz-opt-ic">${ic}</span><span><b>${esc(title)}</b><small>${esc(sub)}</small></span></button>`;
      }).join("");
    }
    function stepShell(inner, foot) {
      return `<div class="pz-step"><div class="pz-step-scroll">${inner}</div><div class="pz-foot">${foot}</div></div>`;
    }

    function render() {
      const s = STEPS[idx];
      if (heroPuff) { try { heroPuff.destroy(); } catch {} heroPuff = null; }
      const pIdx = PROGRESS_STEPS.indexOf(s);
      const topVisible = s !== "welcome" && s !== "build";
      flow.querySelector(".pz-flow-top").style.visibility = topVisible ? "visible" : "hidden";
      backBtn.hidden = s === "welcome" || s === "intent";
      bar.parentElement.style.visibility = pIdx >= 0 ? "visible" : "hidden";
      bar.style.width = pIdx >= 0 ? `${((pIdx + 1) / PROGRESS_STEPS.length) * 100}%` : "0";
      skipBtn.textContent = pIdx >= 0 ? c("skip") : "";
      skipBtn.style.visibility = pIdx >= 0 ? "visible" : "hidden";

      if (s === "welcome") {
        stage.innerHTML = `<div class="pz-step"><div class="pz-welcome"><div class="pz-brand">Puff</div><div class="pz-welcome-art"><div id="pz-hero-puff"></div></div><h1 class="pz-title">${c("welcomeTitle")}</h1><p class="pz-sub">${esc(c("welcomeSub"))}</p></div><div class="pz-foot"><button type="button" class="pz-btn" data-act="start">${esc(c("start"))}</button><button type="button" class="pz-link" data-act="login">${esc(c("haveAccount"))}</button></div></div>`;
        const host = stage.querySelector("#pz-hero-puff");
        if (window.Puff && host) {
          const size = Math.round(host.getBoundingClientRect().width || 230);
          heroPuff = window.Puff.create(host, { color: puffColor(), size, background: false, autoPlay: true });
        }
        stage.querySelector('[data-act="start"]').onclick = next;
        stage.querySelector('[data-act="login"]').onclick = () => finish({ auth: "login" });
      } else if (s === "intent") {
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("intentKicker"))}</p><h2 class="pz-title">${esc(c("intentTitle"))}</h2><p class="pz-sub">${esc(c("intentSub"))}</p><div class="pz-options grid">${opt(c("intents"), true, prof.intents)}</div>`, `<button type="button" class="pz-btn" data-act="next" ${prof.intents.length ? "" : "disabled"}>${esc(c("next"))}</button>`);
        stage.querySelectorAll(".pz-opt").forEach((b) => b.addEventListener("click", () => {
          const id = b.dataset.id;
          prof.intents = prof.intents.includes(id) ? prof.intents.filter((x) => x !== id) : [...prof.intents, id];
          b.classList.toggle("is-on");
          stage.querySelector('[data-act="next"]').disabled = !prof.intents.length;
          save();
        }));
        stage.querySelector('[data-act="next"]').onclick = next;
      } else if (s === "mood") {
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("moodKicker"))}</p><h2 class="pz-title">${esc(c("moodTitle"))}</h2><div class="pz-options" style="margin-top:14px">${opt(c("moods"), false, prof.mood)}</div>`, "");
        stage.querySelectorAll(".pz-opt").forEach((b) => b.addEventListener("click", () => {
          prof.mood = b.dataset.id;
          save();
          stage.querySelectorAll(".pz-opt").forEach((x) => x.classList.toggle("is-on", x === b));
          setTimeout(next, 220);
        }));
      } else if (s === "words") {
        const ex = c("wordsEx");
        const chips = (prof.intents.length ? prof.intents : Object.keys(ex)).slice(0, 3).map((k) => `<button type="button" class="pz-chip" data-ex="${esc(ex[k])}">${esc(ex[k])}</button>`).join("");
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("wordsKicker"))}</p><h2 class="pz-title">${esc(c("wordsTitle"))}</h2><p class="pz-sub">${esc(c("wordsSub"))}</p><textarea class="pz-field" rows="5" maxlength="300" placeholder="${esc(c("wordsPh"))}">${esc(prof.words)}</textarea><div class="pz-chips">${chips}</div><div class="pz-puff-says" style="margin-top:18px"><div class="pz-mini">${puffSVG({ eyes: "squeeze" })}</div><p>${esc(c("puffWords"))}</p></div>`, `<button type="button" class="pz-btn" data-act="next" ${prof.words.trim() ? "" : "disabled"}>${esc(c("next"))}</button>`);
        const ta = stage.querySelector("textarea");
        const btn = stage.querySelector('[data-act="next"]');
        ta.addEventListener("input", () => { prof.words = ta.value; btn.disabled = !ta.value.trim(); save(); });
        stage.querySelectorAll(".pz-chip").forEach((ch) => ch.addEventListener("click", () => {
          const sep = lang() === "en" ? ". " : "，";
          ta.value = ta.value.trim() ? `${ta.value.trim().replace(/[，,.。]$/, "")}${sep}${ch.dataset.ex}` : ch.dataset.ex;
          ta.dispatchEvent(new Event("input"));
        }));
        btn.onclick = next;
      } else if (s === "name") {
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("nameKicker"))}</p><h2 class="pz-title">${esc(c("nameTitle"))}</h2><div class="pz-puff-says"><div class="pz-mini">${puffSVG()}</div><p>${lang() === "en" ? "Hi! I'm Puff." : "你好呀，我是棉棉～"}</p></div><input class="pz-field" maxlength="24" autocomplete="nickname" placeholder="${esc(c("namePh"))}" value="${esc(prof.name)}"/>`, `<button type="button" class="pz-btn" data-act="next" ${prof.name.trim() ? "" : "disabled"}>${esc(c("next"))}</button>`);
        const inp = stage.querySelector("input");
        const btn = stage.querySelector('[data-act="next"]');
        inp.addEventListener("input", () => { prof.name = inp.value; btn.disabled = !inp.value.trim(); save(); });
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && inp.value.trim()) next(); });
        btn.onclick = next;
      } else if (s === "remind") {
        const hours = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === prof.remind.hour ? "selected" : ""}>${String(h).padStart(2, "0")}</option>`).join("");
        const mins = [0, 15, 30, 45].map((m) => `<option value="${m}" ${m === prof.remind.minute ? "selected" : ""}>${String(m).padStart(2, "0")}</option>`).join("");
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("remindKicker"))}</p><h2 class="pz-title">${esc(c("remindTitle"))}</h2><p class="pz-sub">${esc(c("remindSub"))}</p><div class="pz-time"><select data-k="hour" aria-label="hour">${hours}</select>:<select data-k="minute" aria-label="minute">${mins}</select></div><div class="pz-puff-says"><div class="pz-mini">${puffSVG({ headphones: true })}</div><p>${esc(c("remindPuff"))}</p></div>`, `<button type="button" class="pz-btn" data-act="on">${esc(c("remindOn"))}</button><button type="button" class="pz-link" data-act="later">${esc(c("remindLater"))}</button>`);
        stage.querySelectorAll("select").forEach((sel) => sel.addEventListener("change", () => { prof.remind[sel.dataset.k] = Number(sel.value); save(); }));
        stage.querySelector('[data-act="on"]').onclick = async () => {
          await scheduleReminder(prof.remind.hour, prof.remind.minute);
          next();
        };
        stage.querySelector('[data-act="later"]').onclick = next;
      } else if (s === "build") {
        const items = c("build");
        stage.innerHTML = `<div class="pz-step"><div class="pz-building"><div class="pz-loading-art">${puffSVG({ eyes: "squeeze", glasses: true })}</div><h2 class="pz-title" style="font-size:24px">${esc(c("buildTitle"))}</h2><ul class="pz-build-list">${items.map((t) => `<li><i>✓</i>${esc(t)}</li>`).join("")}</ul></div></div>`;
        const lis = stage.querySelectorAll(".pz-build-list li");
        lis.forEach((li, i) => setTimeout(() => li.classList.add("done"), 700 * (i + 1)));
        setTimeout(() => { if (STEPS[idx] === "build") next(); }, 700 * (lis.length + 1));
      } else if (s === "reveal") {
        const A = AFFIRM[lang()];
        const robotic = A.robotic[prof.intents[0]] || A.robotic.self;
        const story = prof.words.trim() ? A.story(prof.name.trim(), prof.words.trim()) : A.fallback;
        stage.innerHTML = stepShell(`<p class="pz-kicker">${esc(c("revealKicker"))}</p><h2 class="pz-title">${esc(c("revealTitle"))}</h2><p class="pz-sub">${esc(c("revealSub"))}</p><div class="pz-reveal"><small>${lang() === "en" ? "Your line" : "你的短句"}</small><blockquote>${esc(robotic)}</blockquote><ul class="pz-reveal-list">${c("revealRitual").map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>`, `<button type="button" class="pz-btn" data-act="keep">${esc(c("revealCta"))}</button>`);
        stage.querySelector('[data-act="keep"]').onclick = () => {
          prof.story = story;
          prof.robotic = robotic;
          save();
          openPaywall("onboarding", () => go(STEPS.indexOf("account")));
        };
      } else if (s === "account") {
        stage.innerHTML = `<div class="pz-step"><div class="pz-welcome"><div class="pz-welcome-art" style="width:min(190px,48vw)"><div>${puffSVG({ eyes: "squeeze" })}</div></div><h2 class="pz-title">${c("accountTitle")}</h2><p class="pz-sub">${esc(c("accountSub"))}</p></div><div class="pz-foot"><button type="button" class="pz-btn" data-act="email">${esc(c("accountEmail"))}</button><button type="button" class="pz-btn-2" data-act="login">${esc(c("accountLogin"))}</button><button type="button" class="pz-link" data-act="later">${esc(c("accountLater"))}</button><p class="pz-fine">${esc(c("fine"))}</p></div></div>`;
        stage.querySelector('[data-act="email"]').onclick = () => finish({ auth: "register" });
        stage.querySelector('[data-act="login"]').onclick = () => finish({ auth: "login" });
        stage.querySelector('[data-act="later"]').onclick = () => finish({});
      }
    }

    function finish({ auth } = {}) {
      const a = app();
      if (a) {
        a.completeOnboarding();
        if (prof.name && prof.name.trim()) a.setDisplayName(prof.name.trim());
        if (prof.story) a.setStory(prof.story);
        if (prof.robotic) a.setRobotic(prof.robotic);
      }
      if (heroPuff) { try { heroPuff.destroy(); } catch {} }
      syncWidget();
      flow.style.transition = "opacity .3s ease";
      flow.style.opacity = "0";
      setTimeout(() => flow.remove(), 300);
      if (auth && a) a.openAuth(auth);
      else if (a) a.goHome();
    }

    document.body.appendChild(flow);
    render();
  }

  /* ---------------- personal center additions ---------------- */
  function enhanceUserCenter() {
    const page = document.getElementById("page-user-center");
    const body = page?.querySelector(".user-center-body");
    const card = page?.querySelector(".user-center-profile-card");
    if (!page || !body || !card) return;
    let box = document.getElementById("pz-uc-extra");
    if (!box) {
      box = document.createElement("div");
      box.id = "pz-uc-extra";
      box.style.cssText = "display:flex;flex-direction:column;gap:12px;margin:12px 0";
      card.after(box);
    }
    const { set, diaryCount } = activityDays();
    const active = plusActive();
    const mode = skyMode();
    box.innerHTML = `
      <div class="pz-stats-row">
        <div class="pz-stat"><b>${streak(set)}</b><span>${esc(c("statStreak"))}</span></div>
        <div class="pz-stat"><b>${set.size}</b><span>${esc(c("statDays"))}</span></div>
        <div class="pz-stat"><b>${diaryCount}</b><span>${esc(c("statDiary"))}</span></div>
      </div>
      <button type="button" class="pz-plus-card" data-act="plus">
        <span class="pz-plus-art">${puffSVG({ hat: true, eyes: "squeeze" })}</span>
        <span><strong>${esc(c("plusTitle"))}</strong><small>${esc(active ? c("plusActive") : c("plusSub"))}</small></span>
        ${active ? "" : `<span class="pz-plus-go">${esc(c("plusGo"))}</span>`}
      </button>
      <div class="pz-setting-card">
        <span>${esc(c("skyTitle"))}</span>
        <div class="pz-seg" role="radiogroup">
          ${[["auto", c("skyAuto")], ["day", c("skyDay")], ["night", c("skyNight")]].map(([m, l]) => `<button type="button" data-sky="${m}" class="${m === mode ? "is-on" : ""}" role="radio" aria-checked="${m === mode}">${esc(l)}</button>`).join("")}
        </div>
      </div>`;
    box.querySelector('[data-act="plus"]').onclick = () => openPaywall("profile");
    box.querySelectorAll("[data-sky]").forEach((b) => b.addEventListener("click", () => {
      setSkyMode(b.dataset.sky);
      box.querySelectorAll("[data-sky]").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", String(x === b)); });
    }));
  }
  function watchUserCenter() {
    const page = document.getElementById("page-user-center");
    if (!page) return;
    new MutationObserver(() => { if (!page.hidden) enhanceUserCenter(); }).observe(page, { attributes: true, attributeFilter: ["hidden"] });
  }


  /* ---------------- home header ---------------- */
  function renderHomeHead() {
    const stage = document.getElementById("stage");
    if (!stage) return;
    let head = document.getElementById("pz-home-head");
    if (!head) {
      head = document.createElement("div");
      head.id = "pz-home-head";
      head.className = "pz-home-head";
      stage.appendChild(head);
    }
    const now = new Date();
    const h = now.getHours();
    const hi = h < 5 ? c("hiNight") : h < 11 ? c("hiMorning") : h < 13 ? c("hiNoon") : h < 18 ? c("hiAfternoon") : h < 23 ? c("hiEvening") : c("hiNight");
    let name = "";
    try { name = app()?.getTheme()?.displayName || ""; } catch {}
    const date = lang() === "en"
      ? now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
      : `${now.getMonth() + 1}月${now.getDate()}日 · 周${"日一二三四五六"[now.getDay()]}`;
    const n = streak(activityDays().set);
    const flame = '<svg viewBox="0 0 24 24"><path d="M12 2.5c.9 3.6 4.8 5 4.8 9.6a4.8 4.8 0 1 1-9.6 0c0-1.9.9-3 1.9-3.9 0 1.9.9 2.9 1.9 2.9 0-2.9-1-4.8 1-8.6z" fill="#f0a35e"/></svg>';
    head.innerHTML = `<div><div class="pz-home-date">${esc(date)}</div><div class="pz-home-hi">${esc(hi)}${name ? (lang() === "en" ? ", " : "，") + esc(name) : ""}</div></div><div class="pz-streak">${flame}<span>${n ? c("streakChip", { n: `<b>${n}</b>` }) : esc(c("streakZero"))}</span></div>`;
  }


  /* ---------------- home-screen widget sync (Android) ---------------- */
  function syncWidget() {
    try {
      const N = window.AffirmNative;
      if (!N || typeof N.syncWidget !== "function") return;
      const st = app()?.getState?.() || readJSON("affirm-pingu-data-v3", {}) || {};
      const line = String(st.roboticAffirmation || st.affirmation || "").trim().slice(0, 120);
      N.syncWidget(line, streak(activityDays().set));
    } catch {}
  }

  /* ---------------- nav ---------------- */
  function wireNav() {
    const me = document.getElementById("icon-me");
    if (me) me.addEventListener("click", () => app()?.openUserCenter());
  }

  /* ---------------- boot ---------------- */
  function boot() {
    applySky();
    if (darkMQ) {
      const onChange = () => { if (skyMode() === "auto") applySky(); };
      darkMQ.addEventListener ? darkMQ.addEventListener("change", onChange) : darkMQ.addListener(onChange);
    }
    fillSparkles(document.getElementById("puff-sparkles"), 10);
    watchCustomBg();
    wireNav();
    wireCelebrations();
    watchChat();
    watchUserCenter();
    renderHomeHead();
    const screen = document.getElementById("screen");
    if (screen) new MutationObserver(() => { if (screen.classList.contains("is-home")) renderHomeHead(); }).observe(screen, { attributes: true, attributeFilter: ["class"] });
    syncWidget();
    document.addEventListener("visibilitychange", () => { if (document.hidden) syncWidget(); });
    // re-schedule reminder on each launch (keeps text in current language)
    const r = readJSON(REMINDER_KEY, null);
    if (r && r.on && localNotifications()) scheduleReminder(r.hour, r.minute);
  }

  window.PuffUI = {
    startOnboarding,
    openPaywall,
    decorateEmpty,
    celebrate,
    loading,
    typewrite,
    setSkyMode,
    config: PUFF_CONFIG,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
