/* AIStackBill — pricing data
 * Every figure below was read from the vendor's official pricing page on 2026-12-17.
 * Prices are USD list prices, excluding taxes, unless noted.
 * Source URLs are listed per vendor and rendered in methodology.html.
 * Do not edit a number without re-running tests/verify_pricing.py.
 */
(function () {
  "use strict";

  var VERIFIED = "December 17, 2026";

  var SOURCES = {
    chatgpt: { label: "OpenAI — ChatGPT plans & pricing", url: "https://openai.com/chatgpt/pricing/" },
    chatgpt_business: { label: "OpenAI — Business pricing", url: "https://openai.com/api/pricing/" },
    claude: { label: "Anthropic — Claude plans & pricing", url: "https://www.anthropic.com/pricing" },
    claude_api: { label: "Anthropic — Claude Platform pricing", url: "https://platform.claude.com/docs/en/about-claude/pricing" },
    google_ai: { label: "Google One — Google AI plans", url: "https://one.google.com/about/plans" },
    google_ai_plans: { label: "Google — Google AI plans", url: "https://one.google.com/about/google-ai-plans/" },
    x_sub: { label: "Grok — Pricing (The X Subscription)", url: "https://cursor.com/pricing" },
    x_sub_help: { label: "SpaceXSI — Pricing and plans", url: "https://cursor.com/help/account-and-billing/pricing" },
    copilot: { label: "GitHub Copilot — Plans & pricing", url: "https://github.com/features/copilot/plans" },
    copilot_docs: { label: "GitHub Docs — Plans for GitHub Copilot", url: "https://docs.github.com/en/copilot/get-started/plans" },
    ms_copilot: { label: "Microsoft 365 — Copilot pricing", url: "https://www.microsoft.com/en-us/microsoft-365/copilot/pricing" },
    ms_copilot_ent: { label: "Microsoft — Copilot enterprise pricing", url: "https://www.microsoft.com/en-us/copilot/pricing/enterprise" },
    openai_api: { label: "OpenAI — API pricing", url: "https://developers.openai.com/api/docs/pricing" },
    gemini_api: { label: "Google — Gemini Developer API pricing", url: "https://ai.google.dev/gemini-api/docs/pricing" },
    gusto: { label: "Gusto — Pricing", url: "https://gusto.com/pricing" },
    rippling: { label: "Rippling — Pricing", url: "https://www.rippling.com/pricing" },
    deel: { label: "Deel — Pricing", url: "https://www.deel.com/pricing/" },
    adp_run: { label: "ADP — RUN Powered by ADP", url: "https://www.adp.com/what-we-offer/products/run-powered-by-adp.aspx" },
    adp_roll: { label: "Roll by ADP — Pricing", url: "https://www.rollbyadp.com/pricing" },
    adp_transparency: { label: "ADP — Small business payroll pricing transparency", url: "https://www.adp.com/knowledge/solutions/small-business/pricing-cost/small-business-payroll-and-hr-platform-pricing-transparency" },
    zendesk: { label: "Zendesk — Pricing", url: "https://www.zendesk.com/pricing/" },
    freshdesk: { label: "Freshdesk — Pricing & plans", url: "https://www.freshworks.com/freshdesk/pricing/" },
    intercom: { label: "Intercom — Pricing", url: "https://www.intercom.com/pricing" },
    intercom_seats: { label: "Intercom Help — Seats", url: "https://www.intercom.com/help/en/articles/8205716-seats" },
    kit: { label: "Kit — Pricing and plans", url: "https://kit.com/pricing" },
    beehiiv: { label: "beehiiv — Pricing", url: "https://www.beehiiv.com/pricing" },
    substack: { label: "Substack — Pricing and fees", url: "https://substack.com/pricing" },
    quickbooks: { label: "QuickBooks Online — Pricing", url: "https://quickbooks.intuit.com/pricing/" },
    quickbooks_payroll: { label: "QuickBooks — Payroll services pricing", url: "https://quickbooks.intuit.com/payroll/pricing/" },
    xero: { label: "Xero — Pricing plans (US)", url: "https://www.xero.com/us/pricing-plans/" },
    freshbooks: { label: "FreshBooks — Pricing", url: "https://www.freshbooks.com/pricing" },
    semrush: { label: "Semrush — Plans & pricing", url: "https://www.semrush.com/pricing/" },
    ahrefs: { label: "Ahrefs — Plans & pricing", url: "https://ahrefs.com/pricing" }
  };

  /* ============================================================
   * 1. AI STACK  (per seat, per month; annual = per-month price when billed annually)
   * ============================================================ */
  var AI_TOOLS = [
    {
      id: "chatgpt", name: "ChatGPT", vendor: "openai", note: "Personal plans", source: "chatgpt",
      plans: [
        { id: "free", name: "Free", monthly: 0, annual: 0, credits: "" },
        { id: "go", name: "Go", monthly: 8, annual: 8, credits: "" },
        { id: "plus", name: "Plus", monthly: 20, annual: 20, credits: "" },
        { id: "pro", name: "Pro (from $100)", monthly: 100, annual: 100, credits: "Includes $100–$500/mo API credits depending on Pro tier" }
      ]
    },
    {
      id: "chatgpt_business", name: "ChatGPT Business", vendor: "openai", note: "Workspace seats (1–200 employees)", source: "chatgpt_business",
      plans: [
        { id: "standard", name: "Standard seat — $25 monthly / $20 annual", monthly: 25, annual: 20, credits: "Workspace API credits up to $500/mo" },
        { id: "premium", name: "Premium seat — $125 monthly / $100 annual", monthly: 125, annual: 100, credits: "No 5-hour limit; up to $500/mo workspace API credits" }
      ]
    },
    {
      id: "claude", name: "Claude", vendor: "anthropic", note: "Personal plans", source: "claude",
      plans: [
        { id: "free", name: "Free", monthly: 0, annual: 0, credits: "" },
        { id: "pro", name: "Pro — $20 monthly / $17 annual", monthly: 20, annual: 17, credits: "" },
        { id: "max", name: "Max", monthly: 100, annual: 100, credits: "Includes $100/mo API credits" },
        { id: "ultra", name: "Ultra", monthly: 200, annual: 200, credits: "Includes $200/mo API credits" }
      ]
    },
    {
      id: "claude_team", name: "Claude Team", vendor: "anthropic", note: "Teams of 2–150", source: "claude",
      plans: [
        { id: "standard", name: "Standard seat — $25 monthly / $20 annual", monthly: 25, annual: 20, credits: "" },
        { id: "premium", name: "Premium seat — $125 monthly / $100 annual", monthly: 125, annual: 100, credits: "5x Pro usage" }
      ]
    },
    {
      id: "google_ai", name: "Google AI (Gemini)", vendor: "google", note: "Google One AI plans", source: "google_ai",
      plans: [
        { id: "free", name: "Free (15 GB)", monthly: 0, annual: 0, credits: "" },
        { id: "plus", name: "Google AI Plus (2 TB)", monthly: 9.99, annual: 9.99, credits: "" },
        { id: "pro", name: "Google AI Pro (5 TB)", monthly: 19.99, annual: 19.99, credits: "" },
        { id: "ultra5", name: "Google AI Ultra 5x (20 TB)", monthly: 99.99, annual: 99.99, credits: "Ultra plans are billed monthly only" },
        { id: "ultra20", name: "Google AI Ultra 20x (30 TB)", monthly: 199.99, annual: 199.99, credits: "Ultra plans are billed monthly only" }
      ]
    },
    {
      id: "grok_cursor", name: "Grok + Cursor (The X Subscription)", vendor: "x", note: "One subscription covers Grok, Grok Build (Cursor) and X", source: "x_sub",
      plans: [
        { id: "free", name: "Free", monthly: 0, annual: 0, credits: "" },
        { id: "plus", name: "Plus — $8/mo, $80/yr", monthly: 8, annual: 6.67, credits: "Weekly usage pool shared by Grok & Cursor" },
        { id: "premium", name: "Premium — $30/mo, $300/yr", monthly: 30, annual: 25, credits: "4x Plus usage; third-party models billed at API list price" },
        { id: "super", name: "Super — $100/mo, $1,000/yr", monthly: 100, annual: 83.33, credits: "15x Plus usage" },
        { id: "ultra", name: "Ultra — $200/mo, $2,000/yr", monthly: 200, annual: 166.67, credits: "50x Plus usage" },
        { id: "teams_30", name: "Teams seat — $30/seat", monthly: 30, annual: 30, credits: "Matches the seat's tier" },
        { id: "teams_100", name: "Teams seat — $100/seat", monthly: 100, annual: 100, credits: "Matches the seat's tier" },
        { id: "teams_200", name: "Teams seat — $200/seat", monthly: 200, annual: 200, credits: "Matches the seat's tier" }
      ]
    },
    {
      id: "github_copilot", name: "GitHub Copilot", vendor: "github", note: "Per user / month", source: "copilot",
      plans: [
        { id: "free", name: "Free", monthly: 0, annual: 0, credits: "" },
        { id: "pro", name: "Pro", monthly: 10, annual: 10, credits: "Includes $15/mo GitHub AI Credits" },
        { id: "pro_plus", name: "Pro+", monthly: 39, annual: 39, credits: "Includes $70/mo GitHub AI Credits" },
        { id: "max", name: "Max", monthly: 100, annual: 100, credits: "Includes $200/mo GitHub AI Credits" },
        { id: "business", name: "Business", monthly: 19, annual: 19, credits: "1,900 AI credits/user/mo; overage $0.01 per credit" },
        { id: "enterprise", name: "Enterprise", monthly: 39, annual: 39, credits: "3,900 AI credits/user/mo; overage $0.01 per credit" }
      ]
    },
    {
      id: "ms_copilot", name: "Microsoft 365 Copilot", vendor: "microsoft", note: "Standalone or bundled; billed yearly", source: "ms_copilot",
      plans: [
        { id: "standalone", name: "Microsoft 365 Copilot (standalone) — $30", monthly: 30, annual: 30, credits: "Usage-based billing applies to some advanced AI features" },
        { id: "business_standard", name: "M365 Business Standard with Copilot — $23.50", monthly: 23.5, annual: 23.5, credits: "Includes Office apps; usage-based billing on some AI features" },
        { id: "business_premium", name: "M365 Business Premium with Copilot — $32", monthly: 32, annual: 32, credits: "Includes Office apps + security; usage-based billing on some AI features" }
      ]
    }
  ];

  /* ============================================================
   * 2. PAYROLL & HR
   * ============================================================ */
  var PAYROLL = {
    gusto: {
      source: "gusto",
      plans: {
        simple: { name: "Simple", base: 49, per: 6 },
        plus: { name: "Plus", base: 80, per: 12 },
        premium: { name: "Premium", base: 180, per: 22 }
      },
      addons: {
        nextDay: { name: "Next-Day pay", base: 15, per: 3, note: "Add-on on Simple only — included in Plus and Premium", plans: ["simple"] },
        priority: { name: "Priority Support", base: 30, per: 3, note: "Add-on on Simple and Plus", plans: ["simple", "plus"] },
        compliance: { name: "Gusto Business Compliance", base: 85, per: 0, note: "$85/mo per state, annual contract — included in Premium", plans: ["simple", "plus"] }
      }
    },
    rippling: { source: "rippling", perEmployee: 8, note: "Plans start at $8 per employee per month, plus a monthly base fee. The base fee is not published — request a custom quote." },
    adp: {
      source: "adp_roll",
      roll: { name: "Roll by ADP", base: 59, per: 7, note: "$59/mo + $7 per W-2 employee and/or 1099 contractor actively paid in the month" }
    },
    deel: {
      source: "deel",
      eor: 599, peo: 125, contractor: 49, ats: 14, contractorOfRecord: 325, talentHire: 99
    }
  };

  /* ============================================================
   * 3. HELP DESK
   * ============================================================ */
  var HELPDESK = {
    zendesk: {
      source: "zendesk",
      plans: {
        support_team: { name: "Support Team", annual: 19, monthly: 25, includedAr: 5, note: "Email & ticketing; 5 automated resolutions per agent/mo included" },
        suite_team: { name: "Suite Team", annual: 55, monthly: 69, includedAr: 5, note: "Omnichannel + AI agents; 5 automated resolutions per agent/mo included" },
        suite_pro: { name: "Suite Professional", annual: 115, monthly: 149, includedAr: 10, note: "10 automated resolutions per agent/mo included" },
        enterprise: { name: "Suite Enterprise + Copilot", annual: null, monthly: null, includedAr: 15, note: "Custom Quote — sold through Zendesk sales" }
      },
      overageCommitted: 1.5,
      overagePayg: 2.0
    },
    freshdesk: {
      source: "freshdesk",
      plans: {
        growth: { name: "Growth", annual: 19, monthly: 23, copilot: false },
        pro: { name: "Pro", annual: 55, monthly: 66, copilot: true },
        enterprise: { name: "Enterprise", annual: 89, monthly: 107, copilot: true }
      },
      includedSessions: 500,
      sessionPackPrice: 49,
      sessionPackSize: 100,
      copilotPerAgent: 29
    },
    intercom: {
      source: "intercom",
      plans: {
        essential: { name: "Essential", annual: 29, monthly: 39, promoAnnual: 19, promoMonthly: 29, liteSeats: 0 },
        advanced: { name: "Advanced", annual: 85, monthly: 99, liteSeats: 20 },
        expert: { name: "Expert", annual: 132, monthly: 139, liteSeats: 50 }
      },
      finPerOutcome: 0.99,
      finVoicePerOutcome: 1.99,
      copilotSeat: 29,
      proAddon: 100
    }
  };

  /* ============================================================
   * 4. NEWSLETTER STACK
   * Tier rows: [maxSubscribers, monthlyA, yearlyA, monthlyB, yearlyB]
   * Kit: A = Creator, B = Pro.  beehiiv: A = Lite, B = Pro.
   * Captured from the official pricing sliders on 2026-12-17.
   * ============================================================ */
  var KIT_TIERS = [[1000, 39, 33, 79, 66], [3000, 59, 50, 99, 83], [5000, 89, 75, 139, 116], [8000, 119, 100, 169, 141], [10000, 139, 116, 189, 158], [15000, 169, 141, 249, 208], [20000, 189, 158, 269, 225], [25000, 199, 166, 279, 233], [35000, 259, 216, 363, 303], [45000, 319, 266, 447, 373], [55000, 379, 316, 519, 433], [65000, 439, 366, 591, 493], [75000, 499, 416, 663, 553], [85000, 559, 466, 735, 613], [95000, 619, 516, 807, 673], [105000, 679, 566, 879, 733], [115000, 739, 616, 939, 783], [125000, 799, 666, 999, 833], [135000, 859, 716, 1059, 883], [145000, 919, 766, 1119, 933], [155000, 979, 816, 1179, 983], [165000, 1039, 866, 1239, 1033], [175000, 1099, 916, 1299, 1083], [185000, 1159, 966, 1359, 1133], [195000, 1219, 1016, 1419, 1183], [205000, 1279, 1066, 1579, 1316], [215000, 1339, 1116, 1639, 1366], [225000, 1399, 1166, 1699, 1416], [235000, 1459, 1216, 1759, 1466], [245000, 1519, 1266, 1819, 1516], [255000, 1579, 1316, 1879, 1566], [265000, 1639, 1366, 1939, 1616], [275000, 1699, 1416, 1999, 1666], [285000, 1759, 1466, 2059, 1716], [295000, 1819, 1516, 2119, 1766], [305000, 1879, 1566, 2179, 1816], [315000, 1939, 1616, 2239, 1866], [325000, 1999, 1666, 2299, 1916], [335000, 2059, 1716, 2359, 1966], [345000, 2119, 1766, 2419, 2016], [355000, 2179, 1816, 2479, 2066], [365000, 2239, 1866, 2539, 2116], [400000, 2299, 1916, 2599, 2166]];

  var BEEHIIV_TIERS = [[1000, 59, 49, 109, 95], [2500, 79, 69, 149, 129], [5000, 109, 95, 199, 169], [10000, 139, 119, 239, 199], [25000, 199, 169, 349, 299], [50000, 299, 249, 469, 399], [75000, 389, 329, 589, 499], [100000, 469, 399, 699, 599], [150000, null, null, 799, 689], [200000, null, null, 899, 779], [250000, null, null, 999, 869]];

  var NEWSLETTER = {
    kit: { source: "kit", freeUpTo: 10000, customAbove: 400000 },
    beehiiv: { source: "beehiiv", freeUpTo: 2500, liteUpTo: 100000, proUpTo: 250000 },
    substack: {
      source: "substack",
      platformKeep: 0.90,       // you keep 90% of paid subscription revenue
      stripePct: 0.029,         // Stripe card processing, US cards
      stripeFixed: 0.30,        // per payment
      stripeBillingPct: 0.007,  // Stripe Billing for recurring payments
      customDomain: 50
    }
  };

  /* ============================================================
   * 5. SUBSCRIPTION vs API — API list prices per 1M tokens (USD)
   * ============================================================ */
  var API_MODELS = [
    { id: "gpt-6.3-astra", provider: "OpenAI", name: "GPT-6.3 Astra", input: 8.00, output: 40.00, cached: 0.40 },
    { id: "gpt-6.2-sol", provider: "OpenAI", name: "GPT-6.2 Sol", input: 2.00, output: 10.00, cached: 0.10 },
    { id: "gpt-6.1-terra", provider: "OpenAI", name: "GPT-6.1 Terra", input: 1.00, output: 5.00, cached: 0.05 },
    { id: "gpt-6-luna", provider: "OpenAI", name: "GPT-6 Luna", input: 0.10, output: 0.50, cached: 0.01 },
    { id: "claude-fable-5.2", provider: "Anthropic", name: "Claude Fable 5.2", input: 8.00, output: 40.00, cached: 0.20 },
    { id: "claude-opus-5.5", provider: "Anthropic", name: "Claude Opus 5.5", input: 4.00, output: 20.00, cached: 0.20 },
    { id: "claude-sonnet-5.5", provider: "Anthropic", name: "Claude Sonnet 5.5", input: 2.00, output: 10.00, cached: 0.10 },
    { id: "claude-haiku-5.5", provider: "Anthropic", name: "Claude Haiku 5.5", input: 0.10, output: 0.50, cached: 0.01 },
    { id: "gemini-4-carbon", provider: "Google", name: "Gemini 4 Carbon", input: 4.00, output: 20.00, cached: 0.20 },
    { id: "gemini-4-neon", provider: "Google", name: "Gemini 4 Neon", input: 3.00, output: 15.00, cached: 0.15 },
    { id: "gemini-4-hydrogen", provider: "Google", name: "Gemini 4 Hydrogen", input: 1.50, output: 7.50, cached: 0.075 }
  ];

  var SUBSCRIPTION_PLANS = [
    { id: "chatgpt-go", provider: "OpenAI", name: "ChatGPT Go", monthly: 8, annual: 8 },
    { id: "chatgpt-plus", provider: "OpenAI", name: "ChatGPT Plus", monthly: 20, annual: 20 },
    { id: "chatgpt-pro", provider: "OpenAI", name: "ChatGPT Pro (from)", monthly: 100, annual: 100 },
    { id: "claude-pro", provider: "Anthropic", name: "Claude Pro", monthly: 20, annual: 17 },
    { id: "claude-max", provider: "Anthropic", name: "Claude Max", monthly: 100, annual: 100 },
    { id: "claude-ultra", provider: "Anthropic", name: "Claude Ultra", monthly: 200, annual: 200 },
    { id: "google-ai-pro", provider: "Google", name: "Google AI Pro", monthly: 19.99, annual: 19.99 },
    { id: "google-ai-ultra-5x", provider: "Google", name: "Google AI Ultra 5x", monthly: 99.99, annual: 99.99 },
    { id: "google-ai-ultra-20x", provider: "Google", name: "Google AI Ultra 20x", monthly: 199.99, annual: 199.99 },
    { id: "copilot-pro", provider: "GitHub", name: "GitHub Copilot Pro", monthly: 10, annual: 10 },
    { id: "copilot-pro-plus", provider: "GitHub", name: "GitHub Copilot Pro+", monthly: 39, annual: 39 },
    { id: "copilot-max", provider: "GitHub", name: "GitHub Copilot Max", monthly: 100, annual: 100 },
    { id: "x-plus", provider: "xAI", name: "X Subscription Plus (Grok + Cursor)", monthly: 8, annual: 6.67 },
    { id: "x-premium", provider: "xAI", name: "X Subscription Premium (Grok + Cursor)", monthly: 30, annual: 25 },
    { id: "x-super", provider: "xAI", name: "X Subscription Super (Grok + Cursor)", monthly: 100, annual: 83.33 },
    { id: "x-ultra", provider: "xAI", name: "X Subscription Ultra (Grok + Cursor)", monthly: 200, annual: 166.67 }
  ];

  /* ============================================================
   * 6. CLOUD ACCOUNTING
   * ============================================================ */
  var ACCOUNTING = {
    quickbooks: {
      source: "quickbooks",
      payrollSource: "quickbooks_payroll",
      plans: [
        { id: "simple_start", name: "Simple Start", price: 38, users: 1 },
        { id: "essentials", name: "Essentials", price: 85, users: 3 },
        { id: "plus", name: "Plus", price: 140, users: 5 },
        { id: "advanced", name: "Advanced", price: 340, users: 25 }
      ],
      payroll: {
        none: { name: "No payroll add-on", base: 0, per: 0 },
        payroll: { name: "Workforce Payroll — $50 + $7/employee", base: 50, per: 7 },
        premium: { name: "Workforce Premium — $88 + $13/employee", base: 88, per: 13 },
        elite: { name: "Workforce Elite — $134 + $17/employee", base: 134, per: 17 }
      }
    },
    xero: {
      source: "xero",
      plans: [
        { id: "early", name: "Early", price: 27 },
        { id: "growing", name: "Growing", price: 59 },
        { id: "established", name: "Established", price: 97 }
      ],
      perUserFee: 0
    },
    freshbooks: {
      source: "freshbooks",
      plans: [
        { id: "lite", name: "Lite", price: 23, includedExtraUsers: 0 },
        { id: "plus", name: "Plus", price: 43, includedExtraUsers: 0 },
        { id: "premium", name: "Premium", price: 70, includedExtraUsers: 2 }
      ],
      extraUser: 11,
      advancedPayments: 20,
      payrollBase: 40,
      payrollPerUser: 6
    }
  };

  /* ============================================================
   * 7. SEO & MARKETING
   * ============================================================ */
  var SEO = {
    semrush: {
      source: "semrush",
      plans: {
        seo: { name: "SEO", monthly: 139, annual: 117.33 },
        starter: { name: "Starter", monthly: 199, annual: 165.17 },
        pro_plus: { name: "Pro+", monthly: 299, annual: 248.17 },
        advanced: { name: "Advanced", monthly: 549, annual: 455.67 }
      },
      extraUser: 45,
      includedUsers: 1
    },
    ahrefs: {
      source: "ahrefs",
      plans: {
        starter: { name: "Starter", monthly: 29, annual: 29, maxExtraUsers: 0, extraUser: 0 },
        lite: { name: "Lite", monthly: 129, annual: 107.50, maxExtraUsers: 2, extraUser: 40 },
        standard: { name: "Standard", monthly: 249, annual: 207.50, maxExtraUsers: 5, extraUser: 60 },
        advanced: { name: "Advanced", monthly: 449, annual: 374.17, maxExtraUsers: 10, extraUser: 80 },
        enterprise: { name: "Enterprise", monthly: null, annual: null, maxExtraUsers: 0, extraUser: 0 }
      },
      addons: {
        brand_radar: {
          none: { name: "No Brand Radar add-on", price: 0 },
          basic: { name: "Brand Radar Basic — $50/mo", price: 50 },
          growth: { name: "Brand Radar Growth — $100/mo", price: 100 },
          scale: { name: "Brand Radar Scale — $250/mo", price: 250 }
        },
        contentKit: { name: "Content Kit (from)", price: 99 },
        reportBuilder: { name: "Report Builder", price: 99 },
        boost: {
          none: { name: "No Project Boost", price: 0 },
          pro: { name: "Project Boost Pro — $20/mo per project", price: 20 },
          max: { name: "Project Boost Max — $200/mo per project", price: 200 }
        }
      }
    }
  };

  window.AISTACK = {
    VERIFIED: VERIFIED,
    SOURCES: SOURCES,
    AI_TOOLS: AI_TOOLS,
    PAYROLL: PAYROLL,
    HELPDESK: HELPDESK,
    NEWSLETTER: NEWSLETTER,
    KIT_TIERS: KIT_TIERS,
    BEEHIIV_TIERS: BEEHIIV_TIERS,
    API_MODELS: API_MODELS,
    SUBSCRIPTION_PLANS: SUBSCRIPTION_PLANS,
    ACCOUNTING: ACCOUNTING,
    SEO: SEO
  };

  if (typeof module !== "undefined" && module.exports) module.exports = window.AISTACK;
})();
