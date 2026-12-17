/* AIStackBill — pure calculation functions (window.CALC)
 * No DOM access here: every function takes a plain state object and returns numbers.
 * tests/test_math.py re-derives every result independently from the vendor formulas.
 */
(function () {
  "use strict";

  var D = window.AISTACK;

  function n(v, d) {
    var x = Number(v);
    return isFinite(x) ? x : (d || 0);
  }
  function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }

  /* ============================================================
   * 1) AI STACK COST
   * ============================================================ */
  function aiStack(state) {
    state = state || {};
    var billing = state.billing === "annual" ? "annual" : "monthly";
    var sel = state.selections || {};
    var apiSpend = Math.max(0, n(state.apiSpend, 0));
    var rows = [];
    var monthlyTotal = 0;
    var monthlyIfMonthly = 0;
    var monthlyIfAnnual = 0;
    var warnings = [];
    var seenByVendor = {};

    D.AI_TOOLS.forEach(function (tool) {
      var s = sel[tool.id] || {};
      var seats = Math.max(0, Math.floor(n(s.seats, 0)));
      if (seats <= 0) return;
      var plan = null;
      for (var i = 0; i < tool.plans.length; i++) { if (tool.plans[i].id === s.planId) plan = tool.plans[i]; }
      if (!plan) plan = tool.plans[0];
      var price = billing === "annual" ? plan.annual : plan.monthly;
      var m = seats * price;
      monthlyTotal += m;
      monthlyIfMonthly += seats * plan.monthly;
      monthlyIfAnnual += seats * plan.annual;
      rows.push({
        id: tool.id, name: tool.name, plan: plan.name, planId: plan.id,
        seats: seats, unit: price, monthly: round2(m), credits: plan.credits || ""
      });
      (seenByVendor[tool.vendor] = seenByVendor[tool.vendor] || []).push(tool.name);
    });

    // Overlap detection inside the same vendor (e.g. ChatGPT + ChatGPT Business)
    Object.keys(seenByVendor).forEach(function (vendor) {
      if (seenByVendor[vendor].length > 1) {
        warnings.push({
          type: "overlap",
          text: "Possible duplicate: you are paying for both " + seenByVendor[vendor].join(" and ") + ". Pick one per person unless you truly need both accounts."
        });
      }
    });

    var hasCopilot = rows.some(function (r) { return r.id === "github_copilot"; });
    var hasGrokCursor = rows.some(function (r) { return r.id === "grok_cursor"; });
    if (hasCopilot && hasGrokCursor) {
      warnings.push({
        type: "tip",
        text: "Two coding agents selected (GitHub Copilot and Grok + Cursor). This is not double billing, but check whether every seat needs both — one coding agent per developer is usually enough."
      });
    }

    var annual = round2(monthlyTotal * 12 + apiSpend * 12);
    var annualSavings = round2(Math.max(0, (monthlyIfMonthly - monthlyIfAnnual) * 12));
    if (billing === "monthly" && annualSavings > 0.004) {
      warnings.push({
        type: "saving",
        text: "Switching to annual billing would save about $" + annualSavings.toFixed(2) + " per year on this exact stack."
      });
    }

    var seatsTotal = rows.reduce(function (a, r) { return a + r.seats; }, 0);
    var totalWithApi = monthlyTotal + apiSpend;

    return {
      billing: billing,
      monthly: round2(totalWithApi),
      annual: annual,
      toolsMonthly: round2(monthlyTotal),
      apiSpend: round2(apiSpend),
      seats: seatsTotal,
      perSeat: seatsTotal ? round2(totalWithApi / seatsTotal) : 0,
      annualSavings: annualSavings,
      rows: rows,
      warnings: warnings
    };
  }

  /* ============================================================
   * 2) PAYROLL & HR COST
   * ============================================================ */
  function payroll(state) {
    state = state || {};
    var employees = Math.max(0, Math.floor(n(state.employees, 0)));
    var contractors = Math.max(0, Math.floor(n(state.contractors, 0)));
    var intl = Math.max(0, Math.floor(n(state.intl, 0)));
    var g = state.gusto || {};
    var P = D.PAYROLL;
    var vendors = [];

    /* --- Gusto --- */
    (function () {
      var planId = P.gusto.plans[g.plan] ? g.plan : "simple";
      var plan = P.gusto.plans[planId];
      var items = [];
      var base = plan.base;
      var people = employees * plan.per;
      items.push({ label: plan.name + " base fee", amount: plan.base });
      items.push({ label: plan.per + " × " + employees + " employees", amount: people });
      var monthly = base + people;

      if (g.nextDay && planId === "simple") {
        var a = P.gusto.addons.nextDay.base + P.gusto.addons.nextDay.per * employees;
        monthly += a; items.push({ label: "Next-Day pay (add-on)", amount: a });
      }
      if (g.priority && (planId === "simple" || planId === "plus")) {
        var b = P.gusto.addons.priority.base + P.gusto.addons.priority.per * employees;
        monthly += b; items.push({ label: "Priority Support (add-on)", amount: b });
      }
      var states = Math.max(1, Math.floor(n(g.states, 1)));
      if (g.compliance && (planId === "simple" || planId === "plus")) {
        var c = P.gusto.addons.compliance.base * states;
        monthly += c; items.push({ label: "Business Compliance (" + states + " state" + (states > 1 ? "s" : "") + ")", amount: c });
      }
      vendors.push({
        id: "gusto", name: "Gusto", plan: plan.name,
        monthly: round2(employees + contractors > 0 ? monthly : 0),
        annual: round2((employees + contractors > 0 ? monthly : 0) * 12),
        quote: false, rankable: employees > 0,
        note: "Contractor payments are not priced on Gusto's public pricing page — shown cost covers W-2 employees only.",
        items: items
      });
    })();

    /* --- Rippling --- */
    (function () {
      var m = P.rippling.perEmployee * (employees + intl);
      vendors.push({
        id: "rippling", name: "Rippling", plan: "From $8/employee/mo + base fee",
        monthly: round2(m), annual: round2(m * 12),
        quote: true, rankable: false,
        quoteText: "From $" + m.toFixed(2) + "/mo + unpublished base fee — Custom Quote",
        note: P.rippling.note,
        items: [
          { label: "$" + P.rippling.perEmployee + " × " + (employees + intl) + " employees (floor)", amount: m },
          { label: "Monthly base fee (not published)", amount: null }
        ]
      });
    })();

    /* --- ADP --- */
    (function () {
      var mode = state.adp && state.adp.mode === "run" ? "run" : "roll";
      if (mode === "roll") {
        var workers = employees + contractors;
        var m = P.adp.roll.base + P.adp.roll.per * workers;
        vendors.push({
          id: "adp", name: "ADP", plan: "Roll by ADP",
          monthly: round2(workers > 0 ? m : 0), annual: round2((workers > 0 ? m : 0) * 12),
          quote: false, rankable: workers > 0,
          note: P.adp.roll.note,
          items: [
            { label: "Roll by ADP base fee", amount: P.adp.roll.base },
            { label: "$" + P.adp.roll.per + " × " + workers + " workers (W-2 + 1099)", amount: P.adp.roll.per * workers }
          ]
        });
      } else {
        vendors.push({
          id: "adp", name: "ADP", plan: "RUN Powered by ADP",
          monthly: null, annual: null,
          quote: true, rankable: false,
          quoteText: "Custom Quote",
          note: "ADP does not publish prices for RUN Powered by ADP packages (Essential, Enhanced, Complete, HR Pro). ADP states pricing is tailored per business.",
          items: [{ label: "RUN Powered by ADP (all packages)", amount: null }]
        });
      }
    })();

    /* --- Deel --- */
    (function () {
      var dl = state.deel || {};
      var items = [];
      var eor = intl * P.deel.eor;
      var peo = dl.peo ? employees * P.deel.peo : 0;
      var con = contractors * P.deel.contractor;
      var workersPaid = intl + (dl.peo ? employees : 0) + contractors;
      var ats = dl.ats ? workersPaid * P.deel.ats : 0;
      items.push({ label: "EOR: $599 × " + intl + " international employees", amount: eor });
      if (dl.peo) items.push({ label: "PEO: $125 × " + employees + " US employees", amount: peo });
      items.push({ label: "Contractor: $49 × " + contractors + " contractors", amount: con });
      if (dl.ats) items.push({ label: "ATS: $14 × " + workersPaid + " workers", amount: ats });
      var monthly = eor + peo + con + ats;
      vendors.push({
        id: "deel", name: "Deel", plan: (dl.peo ? "PEO + " : "") + "EOR / Contractor",
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: monthly > 0,
        note: "EOR $599/employee/mo, PEO $125/employee/mo, Contractor $49/contractor/mo; ATS from $14/worker/mo.",
        items: items
      });
    })();

    var candidates = vendors.filter(function (v) { return v.rankable && !v.quote && v.monthly !== null; });
    var cheapest = null;
    candidates.forEach(function (v) { if (!cheapest || v.monthly < cheapest.monthly) cheapest = v; });

    return {
      employees: employees, contractors: contractors, intl: intl,
      headcount: employees + contractors + intl,
      vendors: vendors,
      cheapest: cheapest ? cheapest.id : null
    };
  }

  /* ============================================================
   * 3) HELP DESK COST
   * ============================================================ */
  function helpdesk(state) {
    state = state || {};
    var agents = Math.max(1, Math.floor(n(state.agents, 1)));
    var conversations = Math.max(0, Math.floor(n(state.conversations, 0)));
    var aiRate = clamp(n(state.aiRate, 0), 0, 100);
    var aiRes = Math.round(conversations * aiRate / 100);
    var billing = state.billing === "annual" ? "annual" : "monthly";
    var H = D.HELPDESK;
    var vendors = [];

    /* --- Zendesk --- */
    (function () {
      var planId = H.zendesk.plans[state.zendeskPlan] ? state.zendeskPlan : "suite_team";
      var plan = H.zendesk.plans[planId];
      if (plan.annual === null) {
        vendors.push({
          id: "zendesk", name: "Zendesk", plan: plan.name,
          monthly: null, annual: null, quote: true, rankable: false,
          quoteText: "Custom Quote",
          note: "Suite Enterprise + Copilot is sold through Zendesk sales (no public price).",
          items: [{ label: plan.name, amount: null }]
        });
        return;
      }
      var seat = billing === "annual" ? plan.annual : plan.monthly;
      var seatsCost = agents * seat;
      var included = plan.includedAr * agents;
      var over = Math.max(0, aiRes - included);
      var rate = state.zendeskOver === "committed" ? H.zendesk.overageCommitted : H.zendesk.overagePayg;
      var overCost = over * rate;
      var monthly = seatsCost + overCost;
      vendors.push({
        id: "zendesk", name: "Zendesk", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true,
        note: plan.note + ". Extra automated resolutions: $" + rate.toFixed(2) + " each (" + (state.zendeskOver === "committed" ? "committed" : "pay-as-you-go") + ").",
        items: [
          { label: "$" + seat + " × " + agents + " agents (" + billing + ")", amount: seatsCost },
          { label: "AI automated resolutions: " + aiRes + " total − " + included + " included = " + over + " extra × $" + rate.toFixed(2), amount: overCost }
        ]
      });
    })();

    /* --- Freshdesk --- */
    (function () {
      var planId = H.freshdesk.plans[state.freshdeskPlan] ? state.freshdeskPlan : "pro";
      var plan = H.freshdesk.plans[planId];
      var seat = billing === "annual" ? plan.annual : plan.monthly;
      var seatsCost = agents * seat;
      var extra = Math.max(0, aiRes - H.freshdesk.includedSessions);
      var packs = Math.ceil(extra / H.freshdesk.sessionPackSize);
      var packsCost = packs * H.freshdesk.sessionPackPrice;
      var copilotCost = (state.freshdeskCopilot && plan.copilot) ? agents * H.freshdesk.copilotPerAgent : 0;
      var monthly = seatsCost + packsCost + copilotCost;
      var items = [
        { label: "$" + seat + " × " + agents + " agents (" + billing + ")", amount: seatsCost },
        { label: "Freddy AI Agent sessions: " + aiRes + " total − 500 included (one-time) = " + extra + " → " + packs + " pack(s) × $49", amount: packsCost }
      ];
      if (copilotCost) items.push({ label: "Freddy AI Copilot: $29 × " + agents + " agents", amount: copilotCost });
      vendors.push({
        id: "freshdesk", name: "Freshdesk", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true,
        note: "Each plan includes 500 Freddy AI Agent sessions once per account, then $49 per 100 sessions. Freddy AI Copilot is $29/agent/mo on Pro and Enterprise.",
        items: items
      });
    })();

    /* --- Intercom --- */
    (function () {
      var planId = H.intercom.plans[state.intercomPlan] ? state.intercomPlan : "advanced";
      var plan = H.intercom.plans[planId];
      var seat = billing === "annual" ? plan.annual : plan.monthly;
      var seatsCost = agents * seat;
      var finCost = aiRes * H.intercom.finPerOutcome;
      var copilotCost = state.intercomCopilot ? agents * H.intercom.copilotSeat : 0;
      var proCost = state.intercomPro ? H.intercom.proAddon : 0;
      var monthly = seatsCost + finCost + copilotCost + proCost;
      var items = [
        { label: "$" + seat + " × " + agents + " seats (" + billing + ")", amount: seatsCost },
        { label: "Fin AI Agent: " + aiRes + " outcomes × $0.99", amount: finCost }
      ];
      if (copilotCost) items.push({ label: "Copilot add-on: $29 × " + agents + " teammates", amount: copilotCost });
      if (proCost) items.push({ label: "Pro add-on (from)", amount: proCost });
      vendors.push({
        id: "intercom", name: "Intercom", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true,
        note: "Fin AI Agent is $0.99 per outcome (only charged when Fin resolves the conversation). Monthly seats are $" + plan.monthly + "; annual saves up to 35%.",
        items: items
      });
    })();

    var candidates = vendors.filter(function (v) { return v.rankable && !v.quote; });
    var cheapest = null;
    candidates.forEach(function (v) { if (!cheapest || v.monthly < cheapest.monthly) cheapest = v; });

    return {
      agents: agents, conversations: conversations, aiRate: aiRate, aiRes: aiRes,
      billing: billing, vendors: vendors,
      cheapest: cheapest ? cheapest.id : null,
      perConversation: candidates.map(function (v) { return { id: v.id, value: conversations ? round2(v.monthly / conversations * 100) / 100 : 0 }; })
    };
  }

  /* ============================================================
   * 4) NEWSLETTER STACK
   * ============================================================ */
  function findTier(tiers, subs) {
    for (var i = 0; i < tiers.length; i++) { if (subs <= tiers[i][0]) return tiers[i]; }
    return null;
  }

  function newsletter(state) {
    state = state || {};
    var subs = Math.max(0, Math.floor(n(state.subs, 0)));
    var billing = state.billing === "annual" ? "annual" : "monthly";
    var paidSubs = Math.max(0, Math.floor(n(state.paidSubs, 0)));
    var paidPrice = Math.max(0, n(state.paidPrice, 0));
    var N = D.NEWSLETTER;
    var platforms = [];

    /* --- Kit --- */
    var kt = findTier(D.KIT_TIERS, subs);
    var kitFree = subs <= N.kit.freeUpTo;
    platforms.push({
      id: "kit_free", vendor: "Kit", name: "Kit Free", monthly: kitFree ? 0 : null, annual: kitFree ? 0 : null,
      quote: !kitFree, available: kitFree,
      note: kitFree ? "Free up to 10,000 subscribers (broadcasts, forms, landing pages; no visual automations)." : "Free plan ends at 10,000 subscribers.",
      breakdown: [{ label: "Platform fee", amount: kitFree ? 0 : null }]
    });
    if (subs > N.kit.customAbove) {
      platforms.push({ id: "kit_creator", vendor: "Kit", name: "Kit Creator", monthly: null, annual: null, quote: true, available: true, note: "Above 400,000 subscribers Kit quotes a custom plan.", breakdown: [{ label: "Custom plan", amount: null }] });
      platforms.push({ id: "kit_pro", vendor: "Kit", name: "Kit Pro", monthly: null, annual: null, quote: true, available: true, note: "Above 400,000 subscribers Kit quotes a custom plan.", breakdown: [{ label: "Custom plan", amount: null }] });
    } else if (kt) {
      var cM = kt[1], cY = kt[2], pM = kt[3], pY = kt[4];
      platforms.push({
        id: "kit_creator", vendor: "Kit", name: "Kit Creator", monthly: round2(billing === "annual" ? cY : cM), annual: round2(billing === "annual" ? cY * 12 : cM * 12), quote: false, available: true,
        note: "Tier: up to " + kt[0].toLocaleString("en-US") + " subscribers. Annual billing shown as $/mo equivalent.",
        breakdown: [{ label: "Creator (up to " + kt[0].toLocaleString("en-US") + " subs)", amount: billing === "annual" ? cY : cM }]
      });
      platforms.push({
        id: "kit_pro", vendor: "Kit", name: "Kit Pro", monthly: round2(billing === "annual" ? pY : pM), annual: round2(billing === "annual" ? pY * 12 : pM * 12), quote: false, available: true,
        note: "Tier: up to " + kt[0].toLocaleString("en-US") + " subscribers. Adds unlimited users, engagement analytics and priority support.",
        breakdown: [{ label: "Pro (up to " + kt[0].toLocaleString("en-US") + " subs)", amount: billing === "annual" ? pY : pM }]
      });
    }

    /* --- beehiiv --- */
    var bFree = subs <= N.beehiiv.freeUpTo;
    platforms.push({
      id: "beehiiv_free", vendor: "beehiiv", name: "beehiiv Free", monthly: bFree ? 0 : null, annual: bFree ? 0 : null,
      quote: !bFree, available: bFree,
      note: bFree ? "Free up to 2,500 subscribers (unlimited sends, website, recommendation network)." : "Free plan ends at 2,500 subscribers.",
      breakdown: [{ label: "Platform fee", amount: bFree ? 0 : null }]
    });
    var bt = findTier(D.BEEHIIV_TIERS, subs);
    if (bt && bt[1] !== null && subs <= N.beehiiv.liteUpTo) {
      var lM = bt[1], lY = bt[2];
      platforms.push({
        id: "beehiiv_lite", vendor: "beehiiv", name: "beehiiv Lite", monthly: round2(billing === "annual" ? lY : lM), annual: round2(billing === "annual" ? lY * 12 : lM * 12), quote: false, available: true,
        note: "Tier: up to " + bt[0].toLocaleString("en-US") + " subscribers. Paid subscriptions at a 0% platform take rate (per pricing page).",
        breakdown: [{ label: "Lite (up to " + bt[0].toLocaleString("en-US") + " subs)", amount: billing === "annual" ? lY : lM }]
      });
    } else if (subs > N.beehiiv.liteUpTo) {
      platforms.push({ id: "beehiiv_lite", vendor: "beehiiv", name: "beehiiv Lite", monthly: null, annual: null, quote: true, available: false, note: "Lite stops at 100,000 subscribers.", breakdown: [{ label: "Not offered", amount: null }] });
    }
    if (bt && bt[3] !== null && subs <= N.beehiiv.proUpTo) {
      var prM = bt[3], prY = bt[4];
      platforms.push({
        id: "beehiiv_pro", vendor: "beehiiv", name: "beehiiv Pro", monthly: round2(billing === "annual" ? prY : prM), annual: round2(billing === "annual" ? prY * 12 : prM * 12), quote: false, available: true,
        note: "Tier: up to " + bt[0].toLocaleString("en-US") + " subscribers. Adds branding removal, Send API, 10 team seats.",
        breakdown: [{ label: "Pro (up to " + bt[0].toLocaleString("en-US") + " subs)", amount: billing === "annual" ? prY : prM }]
      });
    } else if (subs > N.beehiiv.proUpTo) {
      platforms.push({ id: "beehiiv_pro", vendor: "beehiiv", name: "beehiiv Pro", monthly: null, annual: null, quote: true, available: true, note: "Above 250,000 subscribers beehiiv Enterprise is custom priced.", breakdown: [{ label: "Enterprise — custom", amount: null }] });
    }

    /* --- Substack --- */
    (function () {
      var S = N.substack;
      var feePer = paidSubs > 0 ? (paidPrice * (1 - S.platformKeep) + paidPrice * S.stripePct + S.stripeFixed + paidPrice * S.stripeBillingPct) : 0;
      var monthly = paidSubs * feePer;
      platforms.push({
        id: "substack", vendor: "Substack", name: "Substack", monthly: round2(monthly), annual: round2(monthly * 12), quote: false, available: true,
        note: "Free to publish with no subscriber limit. Substack keeps 10% of paid subscription revenue, plus Stripe fees (2.9% + $0.30 per payment, 0.7% Stripe Billing).",
        breakdown: [
          { label: "Platform fee", amount: 0 },
          { label: "Fees on " + paidSubs + " paid subscribers at $" + paidPrice + "/mo", amount: monthly }
        ]
      });
    })();

    var paidPlatforms = platforms.filter(function (p) { return !p.quote && p.monthly !== null && p.id !== "kit_free" && p.id !== "beehiiv_free" && p.monthly > 0; });
    var cheapest = null;
    platforms.forEach(function (p) {
      if (p.quote || p.monthly === null) return;
      if (!cheapest || p.monthly < cheapest.monthly) cheapest = p;
    });

    // Cheapest paid platform (excluding Substack) for break-even math
    var cheapestFeePlatform = null;
    platforms.forEach(function (p) {
      if (p.quote || p.monthly === null) return;
      if (p.id === "kit_free" || p.id === "beehiiv_free" || p.id === "substack") return;
      if (!cheapestFeePlatform || p.monthly < cheapestFeePlatform.monthly) cheapestFeePlatform = p;
    });
    var S = N.substack;
    var feePerSub = paidPrice > 0 ? (paidPrice * (1 - S.platformKeep) + paidPrice * S.stripePct + S.stripeFixed + paidPrice * S.stripeBillingPct) : 0;
    var breakEvenPaid = null;
    if (cheapestFeePlatform && feePerSub > 0) {
      breakEvenPaid = Math.ceil(cheapestFeePlatform.monthly / feePerSub - 1e-9);
    }

    return {
      subs: subs, billing: billing, paidSubs: paidSubs, paidPrice: paidPrice,
      platforms: platforms,
      cheapest: cheapest ? cheapest.id : null,
      cheapestFeePlatform: cheapestFeePlatform ? cheapestFeePlatform.id : null,
      feePerPaidSub: round2(feePerSub * 100) / 100,
      netPerPaidSub: round2((paidPrice - feePerSub) * 100) / 100,
      breakEvenPaid: breakEvenPaid
    };
  }

  /* ============================================================
   * 5) SUBSCRIPTION vs API BREAK-EVEN
   * ============================================================ */
  function apiVsSub(state) {
    state = state || {};
    var billing = state.billing === "annual" ? "annual" : "monthly";
    var model = null, plan = null, i;
    for (i = 0; i < D.API_MODELS.length; i++) { if (D.API_MODELS[i].id === state.modelId) model = D.API_MODELS[i]; }
    if (!model) model = D.API_MODELS[6];
    for (i = 0; i < D.SUBSCRIPTION_PLANS.length; i++) { if (D.SUBSCRIPTION_PLANS[i].id === state.planId) plan = D.SUBSCRIPTION_PLANS[i]; }
    if (!plan) plan = D.SUBSCRIPTION_PLANS[3];

    var messages = Math.max(0, Math.round(n(state.messages, 0)));
    var inTok = Math.max(0, n(state.inputTokens, 0));
    var outTok = Math.max(0, n(state.outputTokens, 0));
    var cacheHit = clamp(n(state.cacheHit, 0), 0, 100) / 100;

    var inCost = (inTok * (1 - cacheHit) * model.input + inTok * cacheHit * model.cached) / 1e6;
    var outCost = (outTok * model.output) / 1e6;
    var perMessage = inCost + outCost;
    var apiMonthly = messages * perMessage;
    var subMonthly = billing === "annual" ? plan.annual : plan.monthly;
    var breakEven = perMessage > 0 ? subMonthly / perMessage : Infinity;

    var baseVol = messages > 0 ? messages : Math.max(1, Math.round(breakEven));
    var vols = [0.25, 0.5, 1, 2, 4].map(function (k) { return Math.max(0, Math.round(baseVol * k)); });
    var seen = {};
    vols = vols.filter(function (v) { if (seen[v]) return false; seen[v] = true; return true; });
    var table = vols.map(function (v) {
      var api = v * perMessage;
      return { messages: v, api: round2(api), sub: round2(subMonthly), cheaper: api < subMonthly ? "api" : "subscription" };
    });
    var maxVolForChart = Math.max(baseVol * 2, isFinite(breakEven) ? breakEven * 2 : baseVol * 2);

    return {
      model: model, plan: plan, billing: billing,
      messages: messages, inputTokens: inTok, outputTokens: outTok, cacheHitPct: cacheHit * 100,
      perMessage: perMessage,
      inCostPerMessage: inCost, outCostPerMessage: outCost,
      apiMonthly: round2(apiMonthly), apiAnnual: round2(apiMonthly * 12),
      subMonthly: round2(subMonthly), subAnnual: round2(subMonthly * 12),
      breakEvenMessages: isFinite(breakEven) ? Math.max(0, Math.ceil(breakEven - 1e-9)) : null,
      cheaper: apiMonthly < subMonthly ? "api" : "subscription",
      cheaperAmount: round2(Math.abs(subMonthly - apiMonthly)),
      table: table,
      chartMax: maxVolForChart
    };
  }

  /* ============================================================
   * 6) CLOUD ACCOUNTING
   * ============================================================ */
  function accounting(state) {
    state = state || {};
    var users = Math.max(1, Math.floor(n(state.users, 1)));
    var employees = Math.max(0, Math.floor(n(state.employees, 0)));
    var A = D.ACCOUNTING;
    var vendors = [];

    /* --- QuickBooks Online --- */
    (function () {
      var qb = state.quickbooks || {};
      var plan = null;
      for (var i = 0; i < A.quickbooks.plans.length; i++) {
        if (users <= A.quickbooks.plans[i].users) { plan = A.quickbooks.plans[i]; break; }
      }
      if (!plan) {
        vendors.push({ id: "quickbooks", name: "QuickBooks Online", plan: "Advanced exceeded", monthly: null, annual: null, quote: true, rankable: false, quoteText: "Custom Quote", note: "QuickBooks Online Advanced supports up to 25 users. Above that, Intuit quotes custom pricing.", items: [{ label: "Above 25 users", amount: null }] });
        return;
      }
      var payId = A.quickbooks.payroll[qb.payroll] ? qb.payroll : "none";
      var pay = A.quickbooks.payroll[payId];
      var items = [{ label: plan.name + " (up to " + plan.users + " user" + (plan.users > 1 ? "s" : "") + ")", amount: plan.price }];
      var monthly = plan.price;
      if (payId !== "none") {
        var pc = pay.base + pay.per * employees;
        monthly += pc;
        items.push({ label: pay.name + " (" + employees + " employees)", amount: pc });
      }
      items.push({ label: "Additional user fees", amount: 0 });
      vendors.push({
        id: "quickbooks", name: "QuickBooks Online", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true,
        note: "Auto-selected the smallest plan that includes " + users + " user" + (users > 1 ? "s" : "") + ". QuickBooks Online list prices are monthly; no annual discount is shown on the pricing page.",
        items: items
      });
    })();

    /* --- Xero --- */
    (function () {
      var planId = state.xeroPlan && A.xero.plans.some(function (p) { return p.id === state.xeroPlan; }) ? state.xeroPlan : "growing";
      var plan = A.xero.plans.filter(function (p) { return p.id === planId; })[0];
      vendors.push({
        id: "xero", name: "Xero", plan: plan.name,
        monthly: round2(plan.price), annual: round2(plan.price * 12),
        quote: false, rankable: true,
        note: "Xero US plans include unlimited users at no per-user license fee.",
        items: [{ label: plan.name + " plan (unlimited users)", amount: plan.price }, { label: "Per-user license fees", amount: 0 }]
      });
    })();

    /* --- FreshBooks --- */
    (function () {
      var fb = state.freshbooks || {};
      var planId = fb.plan && A.freshbooks.plans.some(function (p) { return p.id === fb.plan; }) ? fb.plan : "plus";
      var plan = A.freshbooks.plans.filter(function (p) { return p.id === planId; })[0];
      var extraUsers = Math.max(0, users - 1 - plan.includedExtraUsers);
      var extraCost = extraUsers * A.freshbooks.extraUser;
      var adv = fb.advancedPayments ? A.freshbooks.advancedPayments : 0;
      var payroll = fb.payroll ? A.freshbooks.payrollBase + A.freshbooks.payrollPerUser * users : 0;
      var monthly = plan.price + extraCost + adv + payroll;
      var items = [{ label: plan.name + " plan", amount: plan.price }];
      if (plan.includedExtraUsers) items.push({ label: "Included team members: up to " + plan.includedExtraUsers + " free", amount: 0 });
      if (extraUsers > 0) items.push({ label: "Team members: $11 × " + extraUsers + " extra users", amount: extraCost });
      if (adv) items.push({ label: "Advanced Payments add-on", amount: adv });
      if (payroll) items.push({ label: "FreshBooks Payroll: $40 + $6 × " + users + " users", amount: payroll });
      vendors.push({
        id: "freshbooks", name: "FreshBooks", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true,
        note: "Lite includes 5 billable clients, Plus 50, Premium unlimited. Extra team members cost $11/user/mo; Premium includes 2 free team member accounts.",
        items: items
      });
    })();

    var candidates = vendors.filter(function (v) { return v.rankable && !v.quote; });
    var cheapest = null;
    candidates.forEach(function (v) { if (!cheapest || v.monthly < cheapest.monthly) cheapest = v; });

    return {
      users: users, employees: employees, vendors: vendors,
      cheapest: cheapest ? cheapest.id : null,
      perUser: candidates.map(function (v) { return { id: v.id, value: round2(v.monthly / users) }; })
    };
  }

  /* ============================================================
   * 7) SEO & MARKETING STACK
   * ============================================================ */
  function seo(state) {
    state = state || {};
    var users = Math.max(1, Math.floor(n(state.users, 1)));
    var billing = state.billing === "annual" ? "annual" : "monthly";
    var S = D.SEO;
    var vendors = [];

    /* --- Semrush --- */
    (function () {
      var planId = S.semrush.plans[state.semrushPlan] ? state.semrushPlan : "seo";
      var plan = S.semrush.plans[planId];
      var price = billing === "annual" ? plan.annual : plan.monthly;
      var extra = Math.max(0, users - S.semrush.includedUsers);
      var extraCost = extra * S.semrush.extraUser;
      var monthly = price + extraCost;
      var items = [{ label: plan.name + " (" + billing + ")", amount: price }];
      if (extra > 0) items.push({ label: "Additional users: $45 × " + extra, amount: extraCost });
      vendors.push({
        id: "semrush", name: "Semrush", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true, seats: users,
        note: "Plan includes " + S.semrush.includedUsers + " user. Additional users are $45/mo each. Annual billing saves up to 17%.",
        items: items
      });
    })();

    /* --- Ahrefs --- */
    (function () {
      var planId = S.ahrefs.plans[state.ahrefsPlan] ? state.ahrefsPlan : "lite";
      var plan = S.ahrefs.plans[planId];
      if (plan.monthly === null) {
        vendors.push({ id: "ahrefs", name: "Ahrefs", plan: plan.name, monthly: null, annual: null, quote: true, rankable: false, quoteText: "Custom Quote", note: "Ahrefs Enterprise is tailored through sales (from 3 users, unlimited additional users).", items: [{ label: "Enterprise", amount: null }] });
        return;
      }
      var extra = Math.max(0, users - 1);
      var overSeat = extra > plan.maxExtraUsers;
      if (overSeat) {
        vendors.push({
          id: "ahrefs", name: "Ahrefs", plan: plan.name, monthly: null, annual: null, quote: true, rankable: false,
          quoteText: "Plan limit exceeded",
          note: plan.name + " allows " + plan.maxExtraUsers + " additional user" + (plan.maxExtraUsers === 1 ? "" : "s") + " (" + (1 + plan.maxExtraUsers) + " total). Choose a higher plan for " + users + " users.",
          items: [{ label: plan.name + " seat limit: " + (1 + plan.maxExtraUsers) + " users", amount: null }]
        });
        return;
      }
      var price = billing === "annual" ? plan.annual : plan.monthly;
      var extraCost = extra * plan.extraUser;
      var addons = S.ahrefs.addons;
      var br = addons.brand_radar[state.ahrefsBrandRadar] || addons.brand_radar.none;
      var boost = addons.boost[state.ahrefsBoost] || addons.boost.none;
      var projects = Math.max(1, Math.floor(n(state.ahrefsProjects, 1)));
      var items = [{ label: plan.name + " (" + billing + ")", amount: price }];
      if (extra > 0) items.push({ label: "Additional users: $" + plan.extraUser + " × " + extra, amount: extraCost });
      var addonCost = 0;
      if (br.price) { addonCost += br.price; items.push({ label: br.name, amount: br.price }); }
      if (state.ahrefsContentKit) { addonCost += addons.contentKit.price; items.push({ label: "Content Kit (from)", amount: addons.contentKit.price }); }
      if (state.ahrefsReportBuilder) { addonCost += addons.reportBuilder.price; items.push({ label: "Report Builder", amount: addons.reportBuilder.price }); }
      if (boost.price) { var bc = boost.price * projects; addonCost += bc; items.push({ label: boost.name + " × " + projects + " project(s)", amount: bc }); }
      var monthly = price + extraCost + addonCost;
      vendors.push({
        id: "ahrefs", name: "Ahrefs", plan: plan.name,
        monthly: round2(monthly), annual: round2(monthly * 12),
        quote: false, rankable: true, seats: users,
        note: plan.name + " includes 1 user" + (plan.maxExtraUsers ? " + up to " + plan.maxExtraUsers + " extra at $" + plan.extraUser + "/mo each" : " (no extra users on Starter)") + ". Annual billing is 10 months for 12 (about 17% off).",
        items: items
      });
    })();

    var candidates = vendors.filter(function (v) { return v.rankable && !v.quote; });
    var cheapest = null;
    candidates.forEach(function (v) { if (!cheapest || v.monthly < cheapest.monthly) cheapest = v; });

    return {
      users: users, billing: billing, vendors: vendors,
      cheapest: cheapest ? cheapest.id : null,
      perUser: candidates.map(function (v) { return { id: v.id, value: round2(v.monthly / users) }; })
    };
  }

  window.CALC = {
    aiStack: aiStack,
    payroll: payroll,
    helpdesk: helpdesk,
    newsletter: newsletter,
    apiVsSub: apiVsSub,
    accounting: accounting,
    seo: seo,
    _round2: round2
  };
})();
