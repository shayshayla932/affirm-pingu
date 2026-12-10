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

  /* ---------------- config: edit prices / product ids here ---------------- */
  const PUFF_CONFIG = {
    trialDays: 3,
    freeDailyChats: 20,
    // Google Play product ids (create these as subscriptions; map them to RevenueCat entitlements "plus" / "pro")
    products: {
      plus: { monthly: "puff_plus_monthly", quarterly: "puff_plus_quarterly", yearly: "puff_plus_yearly" },
      pro: { monthly: "puff_pro_monthly", quarterly: "puff_pro_quarterly", yearly: "puff_pro_yearly" },
    },
    // Benchmarked against competitors (US App Store, Dec 2026):
    //   Stella   $9.99/mo · $59.99/yr (voice included)   Vixana  $12.99–19.99/mo · $29.99–99.99/yr
    //   FRQNCY   $39.99/mo · $300/yr
    // Puff has a free tier, so Plus sits below Stella; Pro (with voice) matches Stella's yearly price.
    // No weekly plan — weekly billing drives refund complaints in competitors' reviews.
    // Free trial only on yearly plans.
    trialYearlyOnly: true,
    prices: {
      zh: {
        plus: { monthly: "¥25", quarterly: "¥58", yearly: "¥128", quarterlyPerMonth: "约 ¥19.3 / 月", yearlyPerMonth: "约 ¥10.7 / 月", saveQ: "省 23%", save: "省 57%" },
        pro: { monthly: "¥45", quarterly: "¥108", yearly: "¥228", quarterlyPerMonth: "约 ¥36 / 月", yearlyPerMonth: "约 ¥19 / 月", saveQ: "省 20%", save: "省 58%" },
      },
      en: {
        plus: { monthly: "$6.99", quarterly: "$16.99", yearly: "$34.99", quarterlyPerMonth: "$5.66 / month", yearlyPerMonth: "$2.92 / month", saveQ: "SAVE 19%", save: "SAVE 58%" },
        pro: { monthly: "$11.99", quarterly: "$29.99", yearly: "$59.99", quarterlyPerMonth: "$10.00 / month", yearlyPerMonth: "$5.00 / month", saveQ: "SAVE 17%", save: "SAVE 58%" },
      },
    },
    // bundled with the app (works offline); for Play Console use the public URL of the same files
    termsUrl: "legal/terms.html",
    privacyUrl: "legal/privacy.html",
    deleteAccountUrl: "legal/delete-account.html",
  };

  const SKY_MODE_KEY = "puff-sky-mode-v1"; // auto | day | night
  const REMINDER_KEY = "puff-reminder-v1";
  const PROFILE_KEY = "puff-onboarding-profile-v1";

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


  /* ---------------- copy (v2 additions) ---------------- */
  Object.assign(COPY.zh, {
    sgLabel: "✦ 棉棉帮你写好了一句",
    sgSave: "存为今日肯定语",
    sgSaved: "已存好 ✓",
    sgAnother: "换一句",
    sgAnotherAsk: "换一句类似的肯定语，更贴近我现在的状态",
    sgAnotherShow: "换一句",
    sgToast: "已存为今日肯定语，首页的练习会用这一句",
    quick: ["今天有点焦虑", "帮我改写肯定语", "回顾这一周", "我做到了一件小事"],
    micStart: "开始语音输入",
    micListening: "正在听…再点一下结束",
    micUnsupported: "这台设备暂时不支持语音输入",
    micDenied: "需要麦克风权限才能语音输入",
    // onboarding chat
    obHi1: "嗨，我是棉棉 ☁️",
    obHi2: "我会陪你把想要的生活，一点点练成每天的小习惯。",
    obStart: "好呀，开始吧",
    obHave: "我已经有账号",
    obAskName: "先认识一下～我该怎么称呼你？",
    obNamePh: "输入你的昵称",
    obAskIntent: "{name}，很高兴认识你！最近你最想改变的是哪方面？可以多选哦。",
    obIntentDone: "选好了",
    obAskMood: "嗯嗯，我记下啦。那最近的你，更像哪一种？",
    obMoodReply: {
      anxious: "辛苦啦，脑子停不下来的时候真的很累。没关系，我们慢慢来。",
      lost: "迷茫也没关系，我们一起把方向一点点写清楚。",
      hopeful: "我也感觉到了！好事正在路上～",
      steady: "很棒的状态，正适合往前走一小步。",
    },
    obAskWords: "现在，用你自己的话写下想要的生活吧。像它已经发生了一样去写，写得越具体，越像你。",
    obWordsPh: "比如：我在喜欢的城市，做着有成就感的工作……",
    obWordsReply: "写得真好，我已经把它放进你的「显化档案」了。以后聊天时，我都会记得。",
    obAskRemind: "我想每天提醒你练习几分钟。什么时间比较合适？",
    obRemindOk: "就这个时间",
    obRemindNo: "先不用提醒",
    obRemindYes: "每天 {t} 提醒我",
    obRemindSkip: "先不用啦",
    obBuilding: "我在为你准备第一套练习……",
    obReveal: "准备好啦！这是专门写给你的第一句肯定语：",
    obKeep: "收下啦",
    obAskAccount: "最后一步：登录一下，这样你的愿望、日记和档案就会安全保存在云端，换手机也不会丢。",
    obGoogle: "使用 Google 继续",
    obApple: "通过 Apple 继续",
    appleFailed: "Apple 登录没有成功，请再试一次",
    obEmail: "用邮箱注册",
    obLater: "先逛逛",
    obSend: "发送",
    // tiers / paywall
    payFreeNote: "免费版：每天 {n} 轮对话",
    payLimitBanner: "今天的 {n} 轮免费对话用完啦",
    payMonthly: "月付",
    payQuarterly: "季付",
    payYearly: "年付",
    tierPlus: "Plus",
    tierPro: "Pro",
    tierPlusTag: "最受欢迎",
    tierPlusDesc: "和棉棉无限畅聊",
    tierProDesc: "Plus 全部功能 + 语音陪伴",
    tierPlusPerks: ["无限次和棉棉对话", "每日自动复盘 + AI 周报", "全部棉棉配件与主题"],
    tierProPerks: ["包含 Plus 全部功能", "语音陪伴：和棉棉语音聊天（即将上线）", "用你喜欢的声音朗读肯定语（即将上线）"],
    payCtaFor: "免费试用 {n} 天",
    payCtaNoTrial: "订阅 {tier}",
    payThen: "试用结束后 {price}，可随时在 Google Play 中取消。",
    payRenewNote: "{price}，自动续费，可随时在 Google Play 中取消。",
    perMonth: "/ 月",
    perYear: "/ 年",
    perQuarter: "/ 季",
    paySignInFirst: "先登录一下，订阅才能绑定到你的账号～",
    payHaveAccount: "已经订阅过？登录账号",
    paySwitchAccount: "换个账号登录",
    // quota
    quotaLeft: "今日还剩 {n} 轮",
    quotaNone: "今日免费次数已用完",
    quotaPaid: "{tier} · 不限次数",
    // personal center / account
    plusSubFree: "免费版 · 每天 {n} 轮对话",
    plusSubActive: "{tier} 会员 · 感谢支持",
    upgrade: "升级",
    manage: "管理",
    syncOk: "已同步到云端",
    syncing: "正在同步…",
    syncErr: "同步失败，稍后会自动重试",
    syncLocal: "未登录 · 数据只保存在本机",
    syncLoginCta: "登录并同步",
    deleteAccount: "删除账号",
    deleteAccountSub: "永久删除账号和云端数据",
    deleteConfirm: "确定要永久删除账号吗？云端的日记、档案和对话都会被删除，无法恢复。",
    deleteDone: "账号已删除",
    signOut: "退出登录",
    googleOr: "或使用邮箱",
    googleNotConfigured: "Google 登录还没配置好（需要填 Client ID）",
    googleFailed: "Google 登录没有成功，请再试一次",
    googleOk: "登录成功，正在同步你的数据…",
    // profile
    pfHeroTitle: "棉棉眼中的你",
    pfHeroSub: "这里的每一句，都会让棉棉更懂你。聊天时提到的新细节，也会自动补充进来。",
    pfDone: "已完成 {n}/{total}",
    pfEmptyHint: "还没写，点这里补充",
    pfMemoryTitle: "棉棉记住的小事",
    pfMemoryEmpty: "和棉棉多聊聊，它会把重要的小事记在这里。",
    pfAuto: "每天第一次打开对话时，让棉棉主动帮你复盘",
    pfChatCta: "和棉棉聊聊，让它帮你补充",
    pfFields: {
      "profile-goal": ["✦", "终点目标", "当愿望实现时，你的生活是什么样子？"],
      "profile-old-story": ["☁", "旧故事", "那些反复出现、想要放下的旧想法"],
      "profile-effective": ["♡", "有效肯定语", "说出来会让你心里一松的句子"],
      "profile-crash": ["≈", "容易动摇的时刻", "什么情况下你最容易怀疑、想放弃？"],
      "profile-boundaries": ["◇", "边界", "你不希望棉棉怎么说、怎么做"],
      "profile-notes": ["✎", "其他想让棉棉知道的", "任何细节都可以：作息、喜好、正在经历的事……"],
    },
  });
  Object.assign(COPY.en, {
    sgLabel: "✦ Puff wrote this for you",
    sgSave: "Save as today's affirmation",
    sgSaved: "Saved ✓",
    sgAnother: "Try another",
    sgAnotherAsk: "Give me another affirmation like that, closer to how I feel right now",
    sgAnotherShow: "Try another",
    sgToast: "Saved — today's practice will use this line",
    quick: ["I'm a bit anxious today", "Rewrite my affirmation", "Review my week", "I did a small thing today"],
    micStart: "Start voice input",
    micListening: "Listening… tap again to stop",
    micUnsupported: "Voice input isn't available on this device yet",
    micDenied: "Microphone permission is needed for voice input",
    obHi1: "Hi, I'm Puff ☁️",
    obHi2: "I'll help you turn the life you want into a small daily ritual.",
    obStart: "Sounds good",
    obHave: "I already have an account",
    obAskName: "First things first — what should I call you?",
    obNamePh: "Your name",
    obAskIntent: "Lovely to meet you, {name}! What would you most like to change? Pick as many as you like.",
    obIntentDone: "That's it",
    obAskMood: "Got it. And lately, you feel more…",
    obMoodReply: {
      anxious: "That sounds tiring. It's okay — we'll take it slow.",
      lost: "Feeling lost is okay. We'll find the direction together.",
      hopeful: "I can feel it too — something good is coming.",
      steady: "That's a great place to take the next small step from.",
    },
    obAskWords: "Now describe the life you want, in your own words. Write it as if it's already happened — the more specific, the more it feels like you.",
    obWordsPh: "e.g. I live in a city I love, doing work that matters…",
    obWordsReply: "Beautiful. I've saved it to your Manifestation profile — I'll remember it every time we talk.",
    obAskRemind: "I'd love to nudge you for a few minutes each day. What time works?",
    obRemindOk: "This time works",
    obRemindNo: "No reminders for now",
    obRemindYes: "Remind me daily at {t}",
    obRemindSkip: "Not now",
    obBuilding: "Putting together your first practice…",
    obReveal: "All set! Here's your first affirmation, written just for you:",
    obKeep: "Keep it",
    obAskAccount: "One last thing: sign in so your wishes, journal and profile are safely backed up — even if you switch phones.",
    obGoogle: "Continue with Google",
    obApple: "Continue with Apple",
    appleFailed: "Sign in with Apple didn't work — please try again",
    obEmail: "Sign up with email",
    obLater: "Look around first",
    obSend: "Send",
    payFreeNote: "Free: {n} chats a day",
    payLimitBanner: "You've used today's {n} free chats",
    payMonthly: "Monthly",
    payQuarterly: "Quarterly",
    payYearly: "Yearly",
    tierPlus: "Plus",
    tierPro: "Pro",
    tierPlusTag: "MOST POPULAR",
    tierPlusDesc: "Unlimited chats with Puff",
    tierProDesc: "Everything in Plus + voice",
    tierPlusPerks: ["Unlimited chats with Puff", "Daily reflections + weekly report", "Every Puff outfit and theme"],
    tierProPerks: ["Everything in Plus", "Voice chats with Puff (coming soon)", "Affirmations read in a voice you love (coming soon)"],
    payCtaFor: "Try free for {n} days",
    payCtaNoTrial: "Subscribe to {tier}",
    payThen: "Then {price}. Cancel anytime in Google Play.",
    payRenewNote: "{price}, renews automatically. Cancel anytime in Google Play.",
    perMonth: "/ month",
    perYear: "/ year",
    perQuarter: "/ quarter",
    paySignInFirst: "Please sign in first so your subscription is linked to your account.",
    payHaveAccount: "Already subscribed? Sign in",
    paySwitchAccount: "Sign in with another account",
    quotaLeft: "{n} chats left today",
    quotaNone: "No free chats left today",
    quotaPaid: "{tier} · unlimited",
    plusSubFree: "Free · {n} chats a day",
    plusSubActive: "{tier} member · thank you",
    upgrade: "Upgrade",
    manage: "Manage",
    syncOk: "Backed up to the cloud",
    syncing: "Syncing…",
    syncErr: "Sync failed — will retry automatically",
    syncLocal: "Not signed in · data is only on this phone",
    syncLoginCta: "Sign in & sync",
    deleteAccount: "Delete account",
    deleteAccountSub: "Permanently delete your account and cloud data",
    deleteConfirm: "Permanently delete your account? Your journal, profile and chats in the cloud will be erased. This can't be undone.",
    deleteDone: "Account deleted",
    signOut: "Sign out",
    googleOr: "or use email",
    googleNotConfigured: "Google sign-in isn't configured yet (Client ID missing)",
    googleFailed: "Google sign-in didn't work — please try again",
    googleOk: "Signed in — syncing your data…",
    pfHeroTitle: "You, through Puff's eyes",
    pfHeroSub: "Every line here helps Puff understand you. New details from your chats are added automatically.",
    pfDone: "{n}/{total} done",
    pfEmptyHint: "Not filled yet — tap to add",
    pfMemoryTitle: "Little things Puff remembers",
    pfMemoryEmpty: "Chat with Puff and it'll keep the little things that matter here.",
    pfAuto: "Let Puff start a daily reflection the first time you open chat each day",
    pfChatCta: "Chat with Puff to fill this in",
    pfFields: {
      "profile-goal": ["✦", "Your end goal", "When your wish comes true, what does life look like?"],
      "profile-old-story": ["☁", "Old story", "Recurring thoughts you're ready to let go of"],
      "profile-effective": ["♡", "Affirmations that work", "Lines that make you feel lighter when you say them"],
      "profile-crash": ["≈", "When you waver", "When are you most likely to doubt or give up?"],
      "profile-boundaries": ["◇", "Boundaries", "Things you don't want Puff to say or do"],
      "profile-notes": ["✎", "Anything else", "Routines, likes, what you're going through…"],
    },
  });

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
  function isIOS() {
    try { return window.Capacitor?.getPlatform?.() === "ios"; } catch { return false; }
  }
  function c(key, vars) {
    const L = COPY[lang()];
    let s = L[key] != null ? L[key] : COPY.zh[key];
    if (typeof s === "string" && vars) Object.entries(vars).forEach(([k, v]) => (s = s.replace(`{${k}}`, v)));
    if (typeof s === "string" && isIOS()) s = s.replace(/in Google Play/g, "in the App Store").replace(/Google Play/g, "App Store");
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


  /* ---------------- chat: suggestion card, quick replies, voice input ---------------- */
  function guessSuggestion(bubble, raw) {
    // fallback when the model didn't use [[SUGGEST]]: a short bold or quoted first-person line
    const strong = bubble ? [...bubble.querySelectorAll("strong, b")].map((n) => n.textContent.trim()) : [];
    const quoted = [...String(raw || "").matchAll(/[“"「]([^”"」\n]{4,40})[”"」]/g)].map((m) => m[1].trim());
    const pick = [...strong, ...quoted].find((t) => t.length >= 4 && t.length <= 40 && /(我|I |I'm|My |my )/.test(t));
    return pick || "";
  }
  function attachSuggest(bubble, suggest, raw, { history = false } = {}) {
    if (!bubble) return;
    const row = bubble.closest(".chat-row") || bubble;
    if (row.nextElementSibling?.classList?.contains("pz-suggest")) return;
    let text = String(suggest || "").trim();
    if (!text && /肯定语|affirmation/i.test(String(raw || ""))) text = guessSuggestion(bubble, raw);
    if (!text) return;
    const current = String(app()?.getState?.()?.roboticAffirmation || "").trim();
    const saved = current === text;
    const card = document.createElement("div");
    card.className = "pz-suggest";
    card.innerHTML = `<small>${esc(c("sgLabel"))}</small><b>${esc(lang() === "en" ? `“${text}”` : `「${text}」`)}</b><div class="pz-suggest-btns"><button type="button" class="pz-sg-save${saved ? " is-done" : ""}" ${saved ? "disabled" : ""}>${esc(saved ? c("sgSaved") : c("sgSave"))}</button>${history ? "" : `<button type="button" class="pz-sg-more">${esc(c("sgAnother"))}</button>`}</div>`;
    row.after(card);
    card.querySelector(".pz-sg-save").addEventListener("click", (e) => {
      app()?.setRobotic?.(text);
      e.currentTarget.textContent = c("sgSaved");
      e.currentTarget.classList.add("is-done");
      e.currentTarget.disabled = true;
      toast(c("sgToast"));
      syncWidget();
      try { navigator.vibrate?.(12); } catch {}
    });
    card.querySelector(".pz-sg-more")?.addEventListener("click", (e) => {
      if (app()?.isChatBusy?.()) return;
      e.currentTarget.remove();
      app()?.ask?.(c("sgAnotherAsk"), { display: c("sgAnotherShow") });
    });
  }

  function enhanceComposer() {
    const form = document.getElementById("chat-form");
    const shell = form?.querySelector(".chat-input-shell");
    const input = document.getElementById("chat-input");
    if (!form || !shell || !input || form.dataset.pz) return;
    form.dataset.pz = "1";
    // quick replies
    const quick = document.createElement("div");
    quick.className = "pz-quick";
    const paintQuick = () => {
      quick.innerHTML = c("quick").map((q) => `<button type="button" class="pz-quick-chip">${esc(q)}</button>`).join("");
      quick.querySelectorAll(".pz-quick-chip").forEach((b) => b.addEventListener("click", () => {
        if (app()?.isChatBusy?.()) return;
        quick.scrollTo({ left: 0, behavior: "smooth" });
        app()?.ask?.(b.textContent);
      }));
    };
    paintQuick();
    form.insertBefore(quick, shell);
    const syncQuick = () => quick.classList.toggle("is-hidden", !!input.value.trim() || document.activeElement === input);
    input.addEventListener("input", syncQuick);
    input.addEventListener("focus", syncQuick);
    input.addEventListener("blur", () => setTimeout(syncQuick, 150));
    // mic
    const mic = document.createElement("button");
    mic.type = "button";
    mic.className = "pz-mic";
    mic.setAttribute("aria-label", c("micStart"));
    mic.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    const send = shell.querySelector(".chat-send");
    shell.insertBefore(mic, send);
    let listening = false;
    let stopFn = null;
    let base = "";
    const setText = (t) => {
      input.value = (base ? base + (lang() === "en" ? " " : "") : "") + t;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const finish = () => {
      listening = false;
      mic.classList.remove("is-on");
      mic.setAttribute("aria-label", c("micStart"));
      stopFn = null;
      syncQuick();
    };
    mic.addEventListener("click", async () => {
      if (listening) { try { await stopFn?.(); } catch {} finish(); return; }
      base = input.value.trim();
      const langCode = lang() === "en" ? "en-US" : "zh-CN";
      const SR = window.Capacitor?.Plugins?.SpeechRecognition; // @capacitor-community/speech-recognition
      try {
        if (SR && window.Capacitor?.isNativePlatform?.()) {
          const avail = await SR.available();
          if (!avail?.available) { toast(c("micUnsupported")); return; }
          const perm = await SR.requestPermissions();
          if (perm && perm.speechRecognition && perm.speechRecognition !== "granted") { toast(c("micDenied")); return; }
          const handle = await SR.addListener("partialResults", (d) => { if (d?.matches?.[0]) setText(d.matches[0]); });
          listening = true;
          mic.classList.add("is-on");
          mic.setAttribute("aria-label", c("micListening"));
          stopFn = async () => { await SR.stop(); handle?.remove?.(); };
          SR.start({ language: langCode, partialResults: true, popup: false, maxResults: 1 })
            .then((r) => { if (r?.matches?.[0]) setText(r.matches[0]); })
            .catch(() => {})
            .finally(() => { if (listening) { handle?.remove?.(); finish(); } });
          return;
        }
        const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!WebSR) { toast(c("micUnsupported")); return; }
        const rec = new WebSR();
        rec.lang = langCode;
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (ev) => setText([...ev.results].map((r) => r[0].transcript).join(""));
        rec.onerror = (ev) => { if (ev?.error === "not-allowed") toast(c("micDenied")); finish(); };
        rec.onend = finish;
        listening = true;
        mic.classList.add("is-on");
        mic.setAttribute("aria-label", c("micListening"));
        stopFn = async () => rec.stop();
        rec.start();
      } catch {
        toast(c("micUnsupported"));
        finish();
      }
    });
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

  /* ---------------- tier helpers ---------------- */
  function currentTier() {
    try {
      const t = app()?.getAi?.()?.cloudTier;
      return t === "plus" || t === "pro" ? t : "free";
    } catch {
      return "free";
    }
  }
  function plusActive() {
    return currentTier() !== "free";
  }
  function tierLabel(t) {
    return t === "pro" ? c("tierPro") : c("tierPlus");
  }

  /* ---------------- legal pages in an in-app sheet ---------------- */
  function openLegal(url) {
    if (!url) { toast(c("paySoon")); return; }
    if (/^https?:/i.test(url)) { window.open(url, "_blank"); return; }
    const sheet = document.createElement("div");
    sheet.className = "pz-legal";
    sheet.innerHTML = `<div class="pz-legal-bar"><button type="button" aria-label="close">✕</button></div><iframe src="${esc(url)}?lang=${lang()}" title="legal"></iframe>`;
    sheet.querySelector("button").addEventListener("click", () => { sheet.classList.add("is-leaving"); setTimeout(() => sheet.remove(), 220); });
    document.body.appendChild(sheet);
  }

  /* ---------------- remote paywall mode (freemium | hard) ---------------- */
  const REMOTE_CFG_KEY = "puff-remote-config-v1";
  function remoteConfig() {
    return readJSON(REMOTE_CFG_KEY, null) || { paywallMode: "freemium", freeDailyChats: PUFF_CONFIG.freeDailyChats };
  }
  function isHard() {
    return remoteConfig().paywallMode === "hard";
  }
  function applyRemoteConfig(cfg) {
    if (!cfg) return;
    PUFF_CONFIG.freeDailyChats = Number(cfg.freeDailyChats) || 0;
    document.body.classList.toggle("puff-hard-paywall", cfg.paywallMode === "hard");
  }
  async function refreshRemoteConfig() {
    try {
      const a = app();
      if (!a?.cloudFetch) return;
      const { res, data } = await a.cloudFetch("/v1/config", { method: "GET", timeoutMs: 8000 });
      if (!res.ok || !data) return;
      writeJSON(REMOTE_CFG_KEY, { paywallMode: data.paywallMode === "hard" ? "hard" : "freemium", freeDailyChats: Number(data.freeDailyChats) || 0 });
      applyRemoteConfig(remoteConfig());
      enforceGate();
    } catch {}
  }
  // hard mode: anyone without Plus/Pro sees a paywall they can't dismiss (sign-in and restore stay available)
  function enforceGate() {
    if (!isHard()) return;
    const gate = document.querySelector('.pz-paywall[data-source="gate"]');
    if (plusActive()) { gate?.remove(); return; }
    if (gate || $(".pz-flow") || $(".pz-paywall")) return;
    if (app()?.shouldOnboard?.()) return;
    const auth = document.getElementById("page-auth");
    if (auth && !auth.hidden) return;
    openPaywall("gate", null, { hard: true });
  }

  /* ---------------- paywall: Free / Plus / Pro, monthly / yearly ---------------- */
  function openPaywall(source, onClose, opts = {}) {
    if ($(".pz-paywall")) return;
    const hard = opts.hard ?? (isHard() && !plusActive());
    const L = lang();
    const P = PUFF_CONFIG.prices[L];
    let tier = currentTier() === "plus" ? "pro" : "plus";
    let period = "yearly";
    let trial = true;
    const el = document.createElement("div");
    el.className = "pz-paywall";
    el.setAttribute("role", "dialog");
    el.dataset.source = source || "";
    if (hard) el.classList.add("is-hard");
    const n = PUFF_CONFIG.freeDailyChats;
    const tierCard = (t) => `
      <button type="button" class="pz-tier" data-tier="${t}">
        ${t === "plus" ? `<span class="pz-plan-tag">${esc(c("tierPlusTag"))}</span>` : ""}
        <span class="pz-tier-head">
          <span class="pz-plan-radio"></span>
          <span class="pz-tier-name"><b>Puff ${esc(tierLabel(t))}</b><small>${esc(t === "plus" ? c("tierPlusDesc") : c("tierProDesc"))}</small></span>
          <span class="pz-plan-price"><b data-price="${t}"></b><small data-per="${t}"></small></span>
        </span>
        <ul class="pz-tier-perks">${(t === "plus" ? c("tierPlusPerks") : c("tierProPerks")).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      </button>`;
    el.innerHTML = `${skyMarkup()}
      <div class="pz-pay-inner">
        ${hard ? "" : `<button type="button" class="pz-pay-close" aria-label="close">✕</button>`}
        <div class="pz-pay-scroll">
          ${source === "limit" ? `<div class="pz-limit-banner">${esc(c("payLimitBanner", { n }))}</div>` : ""}
          <div class="pz-pay-hero">
            <div class="pz-pay-art">${puffSVG({ eyes: "squeeze", hat: true })}</div>
            <h2 class="pz-title">${esc(c("payTitle"))}</h2>
            <p class="pz-sub">${esc(c("paySub"))}</p>
          </div>
          <div class="pz-period" role="radiogroup">
            <button type="button" data-period="monthly">${esc(c("payMonthly"))}</button>
            <button type="button" data-period="quarterly">${esc(c("payQuarterly"))} <span class="pz-save" data-save-q></span></button>
            <button type="button" data-period="yearly">${esc(c("payYearly"))} <span class="pz-save" data-save></span></button>
          </div>
          <div class="pz-tiers">${tierCard("plus")}${tierCard("pro")}</div>
          ${hard || !n ? "" : `<p class="pz-free-note">${esc(c("payFreeNote", { n }))}</p>`}
          <div class="pz-trial-row"><span>${esc(c("trialToggle", { n: PUFF_CONFIG.trialDays }))}</span><button type="button" class="pz-switch is-on" aria-pressed="true"></button></div>
        </div>
        <div class="pz-pay-foot">
          <button type="button" class="pz-btn pz-pay-cta"></button>
          <p class="pz-fine pz-pay-note"></p>
          ${hard ? `<button type="button" class="pz-link pz-hard-login" data-act="login">${esc(app()?.hasSession?.() ? c("paySwitchAccount") : c("payHaveAccount"))}</button>` : ""}
          <div class="pz-pay-links"><button type="button" data-act="restore">${esc(c("restore"))}</button><button type="button" data-act="terms">${esc(c("terms"))}</button><button type="button" data-act="privacy">${esc(c("privacy"))}</button></div>
        </div>
      </div>`;
    fillSparkles(el.querySelector(".puff-sparkles"), 7);
    const cta = el.querySelector(".pz-pay-cta");
    const note = el.querySelector(".pz-pay-note");
    function priceText(t) {
      return `${P[t][period]} ${period === "yearly" ? c("perYear") : period === "quarterly" ? c("perQuarter") : c("perMonth")}`;
    }
    function sync() {
      el.querySelectorAll(".pz-tier").forEach((b) => b.classList.toggle("is-on", b.dataset.tier === tier));
      el.querySelectorAll("[data-period]").forEach((b) => b.classList.toggle("is-on", b.dataset.period === period));
      el.querySelectorAll("[data-price]").forEach((b) => (b.textContent = P[b.dataset.price][period]));
      el.querySelectorAll("[data-per]").forEach((b) => (b.textContent = period === "yearly" ? P[b.dataset.per].yearlyPerMonth : period === "quarterly" ? P[b.dataset.per].quarterlyPerMonth : c("perMonth")));
      el.querySelector("[data-save]").textContent = P[tier].save;
      el.querySelector("[data-save-q]").textContent = P[tier].saveQ;
      const trialAllowed = !PUFF_CONFIG.trialYearlyOnly || period === "yearly";
      el.querySelector(".pz-trial-row").hidden = !trialAllowed;
      if (!trialAllowed) trial = false;
      const sw = el.querySelector(".pz-switch");
      sw.classList.toggle("is-on", trial);
      sw.setAttribute("aria-pressed", String(trial));
      cta.textContent = trial ? c("payCtaFor", { n: PUFF_CONFIG.trialDays }) : c("payCtaNoTrial", { tier: `Puff ${tierLabel(tier)}` });
      note.textContent = trial ? c("payThen", { price: priceText(tier) }) : c("payRenewNote", { price: priceText(tier) });
    }
    sync();
    function close() {
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 220);
      if (typeof onClose === "function") onClose();
    }
    el.querySelector(".pz-pay-close")?.addEventListener("click", close);
    el.querySelectorAll(".pz-tier").forEach((b) => b.addEventListener("click", () => { tier = b.dataset.tier; sync(); }));
    el.querySelectorAll("[data-period]").forEach((b) => b.addEventListener("click", () => {
      period = b.dataset.period;
      if (period === "yearly") trial = true;
      sync();
    }));
    el.querySelector(".pz-switch").addEventListener("click", () => { trial = !trial; sync(); });
    cta.addEventListener("click", async () => {
      cta.disabled = true;
      const res = await (window.PuffBilling?.purchase?.(PUFF_CONFIG.products[tier][period], { trial }) || Promise.resolve({ ok: false, reason: "unavailable" }));
      cta.disabled = false;
      if (res.ok) {
        toast(c("payDone"));
        close();
      } else if (res.reason === "signin_required") {
        toast(c("paySignInFirst"));
        close();
        promptSignIn();
      } else if (res.reason === "unavailable") {
        toast(c("payNotReady"));
      }
    });
    el.querySelector(".pz-hard-login")?.addEventListener("click", () => {
      close();
      if (source !== "onboarding") promptSignIn();
    });
    el.querySelector(".pz-pay-links").addEventListener("click", async (e) => {
      const act = e.target?.dataset?.act;
      if (act === "restore") {
        const r = await (window.PuffBilling?.restore?.() || Promise.resolve({ ok: false, reason: "unavailable" }));
        if (r.ok) { toast(c("payDone")); close(); }
        else toast(r.reason === "unavailable" ? c("payNotReady") : c("payRestoreNone"));
      } else if (act === "terms" || act === "privacy") {
        openLegal(act === "terms" ? PUFF_CONFIG.termsUrl : PUFF_CONFIG.privacyUrl);
      }
    });
    document.body.appendChild(el);
  }

  /* ---------------- sign-in helpers ---------------- */
  async function googleSignIn(btn) {
    const cloud = window.PuffCloud;
    if (!cloud) return false;
    if (btn) btn.disabled = true;
    try {
      await cloud.signInWithGoogle();
      toast(c("googleOk"));
      app()?.completeOnboarding?.();
      app()?.closeAuth?.();
      return true;
    } catch (err) {
      const msg = String(err?.message || "");
      if (!/cancel/i.test(msg)) toast(msg === "google_not_configured" ? c("googleNotConfigured") : c("googleFailed"));
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  const APPLE_LOGO = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="currentColor" d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.19-1.73-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.11 8.79.73 1.06 1.6 2.25 2.74 2.21 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.88.69 1.19-.02 1.94-1.08 2.66-2.15.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.32-.89-2.34-3.54zM14.2 6.13c.6-.74 1.01-1.76.9-2.78-.87.04-1.93.58-2.55 1.31-.56.65-1.05 1.69-.92 2.69.97.08 1.97-.49 2.57-1.22z"/></svg>';
  function appleAvailable() {
    return Boolean(window.PuffCloud?.appleAvailable?.());
  }
  async function appleSignIn(btn) {
    const cloud = window.PuffCloud;
    if (!cloud) return false;
    if (btn) btn.disabled = true;
    try {
      await cloud.signInWithApple();
      toast(c("googleOk"));
      app()?.completeOnboarding?.();
      app()?.closeAuth?.();
      return true;
    } catch (err) {
      if (!/cancel|1001/i.test(String(err?.message || err?.code || ""))) toast(c("appleFailed"));
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function promptSignIn() {
    app()?.openAuth?.("register");
  }
  const GOOGLE_G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function enhanceAuthPage() {
    const form = document.getElementById("auth-form");
    if (!form || document.getElementById("pz-google-btn")) return;
    const title = form.querySelector(".auth-form-title");
    const wrap = document.createElement("div");
    wrap.className = "pz-auth-social";
    wrap.innerHTML = `${appleAvailable() ? `<button type="button" class="pz-apple" id="pz-apple-btn">${APPLE_LOGO}<span>${esc(c("obApple"))}</span></button>` : ""}<button type="button" class="pz-google" id="pz-google-btn">${GOOGLE_G}<span>${esc(c("obGoogle"))}</span></button><div class="pz-or"><span>${esc(c("googleOr"))}</span></div>`;
    (title || form.firstElementChild)?.after(wrap);
    wrap.querySelector("#pz-google-btn").addEventListener("click", (e) => googleSignIn(e.currentTarget));
    wrap.querySelector("#pz-apple-btn")?.addEventListener("click", (e) => appleSignIn(e.currentTarget));
  }

  /* ---------------- account: sync status, sign out, delete ---------------- */
  function enhanceAccount() {
    const group = document.querySelector(".account-settings-group");
    if (!group || document.getElementById("pz-delete-account")) return;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "account-settings-row is-danger";
    del.id = "pz-delete-account";
    del.innerHTML = `<span class="account-settings-row-icon">✕</span><span class="account-settings-row-copy"><strong>${esc(c("deleteAccount"))}</strong><small>${esc(c("deleteAccountSub"))}</small></span>`;
    del.addEventListener("click", async () => {
      if (!window.confirm(c("deleteConfirm"))) return;
      try {
        await window.PuffCloud?.deleteAccount();
        toast(c("deleteDone"));
        app()?.openUserCenter?.();
      } catch {
        toast(c("syncErr"));
      }
    });
    group.appendChild(del);
  }
  function syncStatusText() {
    if (!app()?.hasSession?.()) return c("syncLocal");
    const s = window.PuffCloud?.status?.() || {};
    if (s.state === "syncing") return c("syncing");
    if (s.state === "error") return c("syncErr");
    return c("syncOk");
  }

  /* ---------------- chat quota pill ---------------- */
  function paintQuota() {
    const sub = document.querySelector(".chat-puff-name small");
    if (!sub) return;
    const a = app()?.getAi?.() || {};
    if (!app()?.hasSession?.()) {
      sub.textContent = c("chatPuffSub") || "";
      sub.classList.remove("is-out");
      return;
    }
    const t = currentTier();
    if (t !== "free") {
      sub.textContent = c("quotaPaid", { tier: tierLabel(t) });
      sub.classList.remove("is-out");
      return;
    }
    const left = a.cloudRemainingToday;
    if (left == null) { sub.textContent = c("quotaLeft", { n: PUFF_CONFIG.freeDailyChats }); return; }
    sub.textContent = left > 0 ? c("quotaLeft", { n: left }) : c("quotaNone");
    sub.classList.toggle("is-out", left <= 0);
  }

  /* ---------------- onboarding: a conversation that flows downward ---------------- */
  function startOnboarding() {
    if ($(".pz-flow")) return;
    const prof = Object.assign({ intents: [], mood: "", words: "", name: "", remind: { hour: 21, minute: 0 } }, readJSON(PROFILE_KEY, {}));
    const flow = document.createElement("div");
    flow.className = "pz-flow pz-chatflow";
    flow.innerHTML = `${skyMarkup()}
      <div class="pz-cf-inner">
        <header class="pz-cf-head"><span class="pz-cf-avatar">${puffSVG()}</span><span class="pz-cf-title"><b>${esc(lang() === "en" ? "Puff" : "棉棉")}</b><small>${esc(c("chatPuffSub") || "")}</small></span><button type="button" class="pz-skip">${esc(c("skip"))}</button></header>
        <div class="pz-cf-thread" role="log" aria-live="polite"><div class="pz-cf-hero"><div class="pz-cf-hero-art"></div></div></div>
        <div class="pz-cf-dock"></div>
      </div>`;
    fillSparkles(flow.querySelector(".puff-sparkles"), 9);
    const thread = flow.querySelector(".pz-cf-thread");
    const dock = flow.querySelector(".pz-cf-dock");
    const save = () => writeJSON(PROFILE_KEY, prof);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let hero = null;
    let alive = true;

    function scrollDown() {
      requestAnimationFrame(() => thread.scrollTo({ top: thread.scrollHeight, behavior: "smooth" }));
    }
    async function puffSays(html, { delay } = {}) {
      if (!alive) return;
      const row = document.createElement("div");
      row.className = "pz-cf-row puff";
      row.innerHTML = `<span class="pz-cf-mini">${puffSVG({ eyes: "squeeze" })}</span><div class="pz-cf-bubble is-typing"><span class="pz-dots"><i></i><i></i><i></i></span></div>`;
      thread.appendChild(row);
      scrollDown();
      const text = String(html).replace(/<[^>]+>/g, "");
      await wait(delay != null ? delay : Math.min(1300, 420 + text.length * 18));
      const bubble = row.querySelector(".pz-cf-bubble");
      bubble.classList.remove("is-typing");
      bubble.innerHTML = html;
      row.querySelector(".pz-cf-mini").innerHTML = puffSVG();
      scrollDown();
      await wait(180);
      return row;
    }
    function userSays(text) {
      const row = document.createElement("div");
      row.className = "pz-cf-row me";
      row.innerHTML = `<div class="pz-cf-bubble">${esc(text)}</div>`;
      thread.appendChild(row);
      scrollDown();
    }
    function setDock(html) {
      dock.classList.remove("is-in");
      dock.innerHTML = html;
      void dock.offsetWidth;
      dock.classList.add("is-in");
      return dock;
    }
    function clearDock() {
      dock.classList.remove("is-in");
      dock.innerHTML = "";
    }
    const askButtons = (buttons) => new Promise((resolve) => {
      setDock(`<div class="pz-cf-actions">${buttons.map((b, i) => `<button type="button" class="${b.primary ? "pz-btn" : b.link ? "pz-link" : "pz-btn-2"}" data-i="${i}">${b.html || esc(b.label)}</button>`).join("")}</div>`);
      dock.querySelectorAll("[data-i]").forEach((el) => el.addEventListener("click", () => {
        const b = buttons[Number(el.dataset.i)];
        clearDock();
        resolve(b);
      }));
    });
    const askText = ({ placeholder, multiline, value = "", chips = [] }) => new Promise((resolve) => {
      setDock(`${chips.length ? `<div class="pz-cf-chips">${chips.map((x) => `<button type="button" class="pz-chip">${esc(x)}</button>`).join("")}</div>` : ""}
        <div class="pz-cf-input">${multiline ? `<textarea rows="2" maxlength="300" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input maxlength="24" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="nickname"/>`}<button type="button" class="pz-cf-send" aria-label="${esc(c("obSend"))}" disabled><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>`);
      const field = dock.querySelector("textarea, input");
      const send = dock.querySelector(".pz-cf-send");
      const sync = () => { send.disabled = !field.value.trim(); if (multiline) { field.style.height = "auto"; field.style.height = Math.min(140, field.scrollHeight) + "px"; } };
      field.addEventListener("input", sync);
      field.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && field.value.trim()) { e.preventDefault(); send.click(); } });
      dock.querySelectorAll(".pz-chip").forEach((ch) => ch.addEventListener("click", () => {
        const sep = lang() === "en" ? ". " : "，";
        field.value = field.value.trim() ? `${field.value.trim().replace(/[，,.。]$/, "")}${sep}${ch.textContent}` : ch.textContent;
        sync();
        field.focus();
      }));
      send.addEventListener("click", () => { const v = field.value.trim(); clearDock(); resolve(v); });
      sync();
      setTimeout(() => field.focus({ preventScroll: true }), 250);
    });
    const askChoice = (list, { multi, current }) => new Promise((resolve) => {
      let picked = multi ? [...(current || [])] : null;
      setDock(`<div class="pz-cf-options ${multi ? "multi" : ""}">${list.map(([id, ic, title]) => `<button type="button" class="pz-cf-opt${multi && picked.includes(id) ? " is-on" : ""}" data-id="${id}"><span>${ic}</span>${esc(title)}</button>`).join("")}</div>${multi ? `<div class="pz-cf-actions"><button type="button" class="pz-btn" data-done ${picked.length ? "" : "disabled"}>${esc(c("obIntentDone"))}</button></div>` : ""}`);
      dock.querySelectorAll(".pz-cf-opt").forEach((b) => b.addEventListener("click", () => {
        const id = b.dataset.id;
        if (!multi) { clearDock(); resolve(id); return; }
        picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
        b.classList.toggle("is-on");
        dock.querySelector("[data-done]").disabled = !picked.length;
      }));
      if (multi) dock.querySelector("[data-done]").addEventListener("click", () => { clearDock(); resolve(picked); });
    });

    function finish({ auth } = {}) {
      if (!alive) return;
      alive = false;
      const a = app();
      if (a) {
        a.completeOnboarding();
        if (prof.name && prof.name.trim()) a.setDisplayName(prof.name.trim());
        if (prof.story) a.setStory(prof.story);
        if (prof.robotic) a.setRobotic(prof.robotic);
        // onboarding answers feed the manifestation profile → AI personalisation
        const intents = c("intents").filter(([id]) => prof.intents.includes(id)).map((x) => x[2]);
        const mood = (c("moods").find(([id]) => id === prof.mood) || [])[2];
        const notesLine = [intents.length ? (lang() === "en" ? `Focus: ${intents.join(", ")}` : `想改变：${intents.join("、")}`) : "", mood ? (lang() === "en" ? `Lately: ${mood}` : `最近的状态：${mood}`) : ""].filter(Boolean).join("\n");
        a.updateCoachProfile?.({ goal: prof.words || "", notes: notesLine, effectiveAffirms: prof.robotic || "" });
      }
      if (hero) { try { hero.destroy(); } catch {} }
      syncWidget();
      flow.classList.add("is-leaving");
      setTimeout(() => { flow.remove(); setTimeout(enforceGate, 400); }, 380);
      if (auth === "google") googleSignIn();
      else if (auth === "apple") appleSignIn();
      else if (auth && a) a.openAuth(auth);
      else if (a) a.goHome();
    }
    flow.querySelector(".pz-skip").addEventListener("click", () => {
      if (!prof.robotic) {
        const A = AFFIRM[lang()];
        prof.robotic = A.robotic[prof.intents[0]] || A.robotic.self;
        prof.story = prof.words.trim() ? A.story(prof.name.trim(), prof.words.trim()) : "";
      }
      finish({});
    });

    async function run() {
      const heroHost = thread.querySelector(".pz-cf-hero-art");
      if (window.Puff && heroHost) hero = window.Puff.create(heroHost, { color: puffColor(), size: 150, background: false, autoPlay: true });
      await wait(350);
      await puffSays(esc(c("obHi1")), { delay: 600 });
      await puffSays(esc(c("obHi2")));
      const start = await askButtons([{ id: "go", label: c("obStart"), primary: true }, { id: "login", label: c("obHave"), link: true }]);
      if (start.id === "login") { userSays(c("obHave")); await wait(250); finish({ auth: "login" }); return; }
      userSays(c("obStart"));

      await puffSays(esc(c("obAskName")));
      prof.name = await askText({ placeholder: c("obNamePh"), value: prof.name });
      userSays(prof.name); save();

      await puffSays(esc(c("obAskIntent", { name: prof.name })));
      prof.intents = await askChoice(c("intents"), { multi: true, current: prof.intents });
      userSays(c("intents").filter(([id]) => prof.intents.includes(id)).map((x) => x[2]).join(lang() === "en" ? ", " : "、")); save();

      await puffSays(esc(c("obAskMood")));
      prof.mood = await askChoice(c("moods"), { multi: false });
      userSays((c("moods").find(([id]) => id === prof.mood) || [])[2] || ""); save();
      await puffSays(esc(c("obMoodReply")[prof.mood] || ""));

      await puffSays(esc(c("obAskWords")));
      const ex = c("wordsEx");
      prof.words = await askText({ placeholder: c("obWordsPh"), multiline: true, value: prof.words, chips: prof.intents.slice(0, 3).map((k) => ex[k]).filter(Boolean) });
      userSays(prof.words); save();
      await puffSays(esc(c("obWordsReply")));

      await puffSays(esc(c("obAskRemind")));
      const hours = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === prof.remind.hour ? "selected" : ""}>${String(h).padStart(2, "0")}</option>`).join("");
      const mins = [0, 15, 30, 45].map((m) => `<option value="${m}" ${m === prof.remind.minute ? "selected" : ""}>${String(m).padStart(2, "0")}</option>`).join("");
      const remind = await new Promise((resolve) => {
        setDock(`<div class="pz-time pz-cf-time"><select data-k="hour" aria-label="hour">${hours}</select>:<select data-k="minute" aria-label="minute">${mins}</select></div><div class="pz-cf-actions"><button type="button" class="pz-btn" data-ok>${esc(c("obRemindOk"))}</button><button type="button" class="pz-link" data-no>${esc(c("obRemindNo"))}</button></div>`);
        dock.querySelectorAll("select").forEach((s) => s.addEventListener("change", () => { prof.remind[s.dataset.k] = Number(s.value); }));
        dock.querySelector("[data-ok]").addEventListener("click", () => { clearDock(); resolve(true); });
        dock.querySelector("[data-no]").addEventListener("click", () => { clearDock(); resolve(false); });
      });
      const tStr = `${String(prof.remind.hour).padStart(2, "0")}:${String(prof.remind.minute).padStart(2, "0")}`;
      userSays(remind ? c("obRemindYes", { t: tStr }) : c("obRemindSkip"));
      save();
      if (remind) scheduleReminder(prof.remind.hour, prof.remind.minute);

      const building = await puffSays(`${esc(c("obBuilding"))}<ul class="pz-build-list">${c("build").map((t) => `<li><i>✓</i>${esc(t)}</li>`).join("")}</ul>`, { delay: 700 });
      const lis = building ? building.querySelectorAll(".pz-build-list li") : [];
      for (const li of lis) { await wait(650); li.classList.add("done"); }
      await wait(400);

      const A = AFFIRM[lang()];
      prof.robotic = A.robotic[prof.intents[0]] || A.robotic.self;
      prof.story = prof.words.trim() ? A.story(prof.name.trim(), prof.words.trim()) : A.fallback;
      save();
      await puffSays(esc(c("obReveal")));
      const card = document.createElement("div");
      card.className = "pz-cf-row card";
      card.innerHTML = `<div class="pz-reveal"><small>${lang() === "en" ? "Your line" : "你的短句"}</small><blockquote>${esc(prof.robotic)}</blockquote><ul class="pz-reveal-list">${c("revealRitual").map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>`;
      thread.appendChild(card);
      scrollDown();
      await wait(500);
      await askButtons([{ id: "keep", label: c("obKeep"), primary: true }]);
      userSays(c("obKeep"));
      await wait(300);
      await new Promise((resolve) => openPaywall("onboarding", resolve));

      await puffSays(esc(c("obAskAccount")));
      const acc = await askButtons([
        ...(appleAvailable() ? [{ id: "apple", html: `${APPLE_LOGO}<span>${esc(c("obApple"))}</span>`, primary: true }] : []),
        { id: "google", html: `${GOOGLE_G}<span>${esc(c("obGoogle"))}</span>`, primary: !appleAvailable() },
        { id: "register", label: c("obEmail") },
        ...(isHard() ? [{ id: "login", label: c("obHave"), link: true }] : [{ id: "later", label: c("obLater"), link: true }]),
      ]);
      finish({ auth: acc.id === "later" ? null : acc.id });
    }

    document.body.appendChild(flow);
    requestAnimationFrame(() => flow.classList.add("is-in"));
    run();
  }

  /* ---------------- manifestation profile page ---------------- */
  function enhanceProfile() {
    const page = document.getElementById("page-profile");
    const body = page?.querySelector(".profile-body");
    if (!page || !body) return;
    const fields = c("pfFields");
    if (!body.dataset.pz) {
      body.dataset.pz = "1";
      body.classList.add("pz-profile");
      // hero
      const hero = document.createElement("section");
      hero.className = "pz-pf-hero";
      hero.innerHTML = `<div class="pz-pf-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" class="pz-ring-track"/><circle cx="60" cy="60" r="54" class="pz-ring-fill"/></svg><div class="pz-pf-puff">${puffSVG({ eyes: "squeeze" })}</div></div><div class="pz-pf-hero-copy"><h2></h2><p class="pz-pf-done"></p><p class="pz-pf-hero-sub"></p></div>`;
      body.prepend(hero);
      // field cards
      body.querySelectorAll("label.profile-field").forEach((label) => {
        const ta = label.querySelector("textarea");
        if (!ta) return;
        label.classList.add("pz-pf-card");
        label.dataset.field = ta.id;
        const span = label.querySelector(":scope > span");
        if (span) span.classList.add("pz-pf-orig");
        const head = document.createElement("span");
        head.className = "pz-pf-head";
        head.innerHTML = `<span class="pz-pf-ic"></span><span class="pz-pf-titles"><b></b><small></small></span><span class="pz-pf-check" aria-hidden="true">✓</span>`;
        label.insertBefore(head, ta);
        const grow = () => { ta.style.height = "auto"; ta.style.height = Math.max(56, ta.scrollHeight) + "px"; label.classList.toggle("is-filled", !!ta.value.trim()); updateRing(); };
        ta.addEventListener("input", grow);
        ta.addEventListener("focus", () => label.classList.add("is-focus"));
        ta.addEventListener("blur", () => label.classList.remove("is-focus"));
        ta._pzGrow = grow;
      });
      // auto-analyze row
      const auto = body.querySelector(".profile-auto-analyze");
      if (auto) auto.classList.add("pz-pf-toggle");
      // memory + CTA
      const mem = document.createElement("section");
      mem.className = "pz-pf-memory";
      mem.innerHTML = `<h3></h3><div class="pz-pf-chips"></div><button type="button" class="pz-btn-2 pz-pf-chat"></button>`;
      body.appendChild(mem);
      mem.querySelector(".pz-pf-chat").addEventListener("click", () => app()?.openChat?.());
      // move intro + auto toggle below hero
      const intro = body.querySelector(".profile-intro");
      if (intro) hero.after(intro);
    }
    // (re)paint copy for current language
    body.querySelector(".pz-pf-hero h2").textContent = c("pfHeroTitle");
    body.querySelector(".pz-pf-hero-sub").textContent = c("pfHeroSub");
    const auto = body.querySelector(".profile-auto-analyze > span");
    if (auto) auto.textContent = c("pfAuto");
    body.querySelectorAll(".pz-pf-card").forEach((label) => {
      const f = fields[label.dataset.field];
      if (!f) return;
      label.querySelector(".pz-pf-ic").textContent = f[0];
      label.querySelector(".pz-pf-titles b").textContent = f[1];
      label.querySelector(".pz-pf-titles small").textContent = f[2];
      const ta = label.querySelector("textarea");
      ta.placeholder = c("pfEmptyHint");
      ta._pzGrow && ta._pzGrow();
    });
    body.querySelector(".pz-pf-memory h3").textContent = c("pfMemoryTitle");
    body.querySelector(".pz-pf-chat").textContent = c("pfChatCta");
    paintMemory();
    updateRing();
    function updateRing() {
      const cards = [...body.querySelectorAll(".pz-pf-card")];
      const total = cards.length || 6;
      const n = cards.filter((l) => l.querySelector("textarea")?.value.trim()).length;
      const fill = body.querySelector(".pz-ring-fill");
      if (fill) fill.style.strokeDashoffset = String(339.3 * (1 - n / total));
      const done = body.querySelector(".pz-pf-done");
      if (done) done.textContent = c("pfDone", { n, total });
    }
  }
  function paintMemory() {
    const box = document.querySelector(".pz-pf-chips");
    if (!box) return;
    const a = app()?.getAi?.();
    const list = Array.isArray(a?.coachMemory) ? a.coachMemory : [];
    if (!list.length) {
      box.innerHTML = `<p class="pz-pf-mem-empty">${esc(c("pfMemoryEmpty"))}</p>`;
      return;
    }
    box.innerHTML = list.slice(-24).reverse().map((m) => `<span class="pz-pf-mem">${esc(m)}<button type="button" aria-label="remove" data-m="${esc(m)}">×</button></span>`).join("");
    box.querySelectorAll("button[data-m]").forEach((b) => b.addEventListener("click", () => {
      app()?.removeCoachMemory?.(b.dataset.m);
      paintMemory();
    }));
  }
  function watchProfile() {
    const page = document.getElementById("page-profile");
    if (!page) return;
    new MutationObserver(() => { if (!page.hidden) setTimeout(enhanceProfile, 30); }).observe(page, { attributes: true, attributeFilter: ["hidden"] });
  }

  /* ---------------- personal center additions ---------------- */
  function enhanceUserCenter() {
    const page = document.getElementById("page-user-center");
    const card = page?.querySelector(".user-center-profile-card");
    if (!page || !card) return;
    let box = document.getElementById("pz-uc-extra");
    if (!box) {
      box = document.createElement("div");
      box.id = "pz-uc-extra";
      box.style.cssText = "display:flex;flex-direction:column;gap:12px;margin:12px 0";
      card.after(box);
    }
    const { set, diaryCount } = activityDays();
    const tier = currentTier();
    const signed = !!app()?.hasSession?.();
    const mode = skyMode();
    box.innerHTML = `
      <div class="pz-stats-row">
        <div class="pz-stat"><b>${streak(set)}</b><span>${esc(c("statStreak"))}</span></div>
        <div class="pz-stat"><b>${set.size}</b><span>${esc(c("statDays"))}</span></div>
        <div class="pz-stat"><b>${diaryCount}</b><span>${esc(c("statDiary"))}</span></div>
      </div>
      <button type="button" class="pz-plus-card" data-act="plus">
        <span class="pz-plus-art">${puffSVG({ hat: true, eyes: "squeeze" })}</span>
        <span><strong>Puff ${tier === "free" ? "Plus" : esc(tierLabel(tier))}</strong><small>${esc(tier === "free" ? c("plusSubFree", { n: PUFF_CONFIG.freeDailyChats }) : c("plusSubActive", { tier: tierLabel(tier) }))}</small></span>
        <span class="pz-plus-go">${esc(tier === "free" ? c("upgrade") : tier === "plus" ? "Pro" : c("manage"))}</span>
      </button>
      <button type="button" class="pz-sync-row ${signed ? "" : "is-local"}" data-act="sync">
        <span class="pz-sync-dot"></span><span class="pz-sync-text">${esc(syncStatusText())}</span>${signed ? "" : `<span class="pz-sync-cta">${esc(c("syncLoginCta"))}</span>`}
      </button>
      <div class="pz-legal-links"><button type="button" data-legal="privacy">${esc(c("privacy"))}</button><span>·</span><button type="button" data-legal="terms">${esc(c("terms"))}</button></div>
      <div class="pz-setting-card">
        <span>${esc(c("skyTitle"))}</span>
        <div class="pz-seg" role="radiogroup">
          ${[["auto", c("skyAuto")], ["day", c("skyDay")], ["night", c("skyNight")]].map(([m, l]) => `<button type="button" data-sky="${m}" class="${m === mode ? "is-on" : ""}" role="radio" aria-checked="${m === mode}">${esc(l)}</button>`).join("")}
        </div>
      </div>`;
    box.querySelector('[data-act="plus"]').onclick = () => openPaywall("profile");
    box.querySelectorAll("[data-legal]").forEach((b) => b.addEventListener("click", () => openLegal(b.dataset.legal === "terms" ? PUFF_CONFIG.termsUrl : PUFF_CONFIG.privacyUrl)));
    box.querySelector('[data-act="sync"]').onclick = () => {
      if (!app()?.hasSession?.()) promptSignIn();
      else window.PuffCloud?.sync({ reason: "manual" }).then(() => enhanceUserCenter());
    };
    box.querySelectorAll("[data-sky]").forEach((b) => b.addEventListener("click", () => {
      setSkyMode(b.dataset.sky);
      box.querySelectorAll("[data-sky]").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", String(x === b)); });
    }));
  }
  function watchUserCenter() {
    const page = document.getElementById("page-user-center");
    if (!page) return;
    new MutationObserver(() => { if (!page.hidden) enhanceUserCenter(); }).observe(page, { attributes: true, attributeFilter: ["hidden"] });
    const auth = document.getElementById("page-auth");
    if (auth) new MutationObserver(() => { if (!auth.hidden) { enhanceAuthPage(); enhanceAccount(); } }).observe(auth, { attributes: true, attributeFilter: ["hidden"] });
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
    watchProfile();
    enhanceAuthPage();
    enhanceComposer();
    renderHomeHead();
    window.PuffCloud?.onStatus?.(() => {
      const t = document.querySelector(".pz-sync-text");
      if (t) t.textContent = syncStatusText();
    });
    if (app()?.hasSession?.()) window.PuffCloud?.startAutoSync?.();
    applyRemoteConfig(remoteConfig());
    refreshRemoteConfig();
    setTimeout(enforceGate, 600);
    const authPage = document.getElementById("page-auth");
    if (authPage) new MutationObserver(() => { if (authPage.hidden) setTimeout(enforceGate, 300); }).observe(authPage, { attributes: true, attributeFilter: ["hidden"] });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshRemoteConfig(); enforceGate(); } });
    paintQuota();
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
    promptSignIn,
    googleSignIn,
    attachSuggest,
    enforceGate,
    isHardPaywall: isHard,
    openLegal,
    onCloudUser: () => { setTimeout(enforceGate, 50); paintQuota(); if (!document.getElementById("page-user-center")?.hidden) enhanceUserCenter(); window.PuffCloud?.billingLogin?.(); },
    onSignedIn: () => { window.PuffCloud?.afterSignIn?.(); window.PuffCloud?.startAutoSync?.(); paintQuota(); },
    onLogout: () => { paintQuota(); },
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
