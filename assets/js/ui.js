/* AIStackBill — UI bindings
 * Reads/writes the DOM for each calculator page and renders results from CALC.*.
 * No network calls: every calculation runs in this browser tab.
 */
(function () {
  "use strict";

  var D = window.AISTACK;
  var C = window.CALC;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function num(v, d) { var x = Number(v); return isFinite(x) ? x : (d || 0); }

  function usd(x, forceCents) {
    if (x === null || x === undefined || !isFinite(x)) return "—";
    var neg = x < 0 ? "-" : "";
    var a = Math.abs(x);
    var cents = forceCents || Math.abs(a - Math.round(a)) > 0.004;
    return neg + "$" + a.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  }
  function usd2(x) { return usd(x, true); }
  function int(x) { return Math.round(x).toLocaleString("en-US"); }

  /* ---------- theme ---------- */
  function initTheme() {
    var btn = $("#theme-toggle");
    var saved = null;
    try { saved = localStorage.getItem("aistack-theme"); } catch (e) {}
    var theme = saved || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
    if (!btn) return;
    btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    btn.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
    btn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      var next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
      btn.setAttribute("aria-label", next === "dark" ? "Switch to light mode" : "Switch to dark mode");
      try { localStorage.setItem("aistack-theme", next); } catch (e) {}
    });
  }

  /* ---------- segmented controls ---------- */
  function segValue(id) {
    var b = $("#" + id + " [aria-selected='true']");
    return b ? b.getAttribute("data-v") : null;
  }
  function bindSeg(id, onChange) {
    var root = $("#" + id);
    if (!root) return;
    $$("button", root).forEach(function (b) {
      b.addEventListener("click", function () {
        $$("button", root).forEach(function (x) { x.setAttribute("aria-selected", "false"); });
        b.setAttribute("aria-selected", "true");
        if (onChange) onChange(b.getAttribute("data-v"));
      });
    });
  }
  function setSeg(id, value) {
    var root = $("#" + id);
    if (!root) return;
    $$("button", root).forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-v") === value ? "true" : "false"); });
  }

  function bindRange(rangeId, numId, cb) {
    var r = $("#" + rangeId), nEl = $("#" + numId);
    if (!r || !nEl) return;
    function fromRange() { nEl.value = r.value; if (cb) cb(); }
    function fromNum() {
      var v = num(nEl.value, 0);
      var min = num(r.min, 0), max = num(r.max, 100000);
      if (v < min) v = min;
      r.value = Math.min(max, v);
      if (cb) cb();
    }
    r.addEventListener("input", fromRange);
    nEl.addEventListener("input", fromNum);
    nEl.addEventListener("blur", function () { fromNum(); nEl.value = Math.round(num(nEl.value, 0)); });
  }
  function setPair(rangeId, numId, value) {
    var r = $("#" + rangeId), nEl = $("#" + numId);
    if (r) r.value = value;
    if (nEl) nEl.value = value;
  }

  function pick(id) { var e = $("#" + id); return e ? e.value : null; }
  function checked(id) { var e = $("#" + id); return !!(e && e.checked); }

  /* copy summary helper */
  function bindCopy(btnId, getText) {
    var b = $("#" + btnId);
    if (!b) return;
    b.addEventListener("click", function () {
      var text = getText();
      function done(ok) {
        var old = b.getAttribute("data-label") || b.textContent;
        b.setAttribute("data-label", old);
        b.textContent = ok ? "Copied ✓" : "Copy failed";
        setTimeout(function () { b.textContent = old; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      } else {
        try {
          var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
          document.execCommand("copy"); document.body.removeChild(ta); done(true);
        } catch (e) { done(false); }
      }
    });
  }

  /* ============================================================
   * 1) AI STACK — index.html
   * ============================================================ */
  var AI_PRESETS = {
    solo: {
      billing: "monthly", apiSpend: 0,
      selections: { chatgpt: { planId: "plus", seats: 1 }, claude: { planId: "pro", seats: 1 }, github_copilot: { planId: "pro", seats: 1 }, grok_cursor: { planId: "plus", seats: 1 } }
    },
    startup: {
      billing: "monthly", apiSpend: 0,
      selections: { chatgpt_business: { planId: "standard", seats: 5 }, claude_team: { planId: "standard", seats: 5 }, github_copilot: { planId: "business", seats: 5 }, ms_copilot: { planId: "business_standard", seats: 5 } }
    },
    agency: {
      billing: "annual", apiSpend: 800,
      selections: { chatgpt_business: { planId: "premium", seats: 4 }, chatgpt: { planId: "plus", seats: 10 }, claude_team: { planId: "standard", seats: 15 }, google_ai: { planId: "pro", seats: 15 }, github_copilot: { planId: "business", seats: 15 }, grok_cursor: { planId: "teams_30", seats: 5 }, ms_copilot: { planId: "standalone", seats: 15 } }
    }
  };

  function initAistack() {
    var root = $("[data-calc='aistack']");
    if (!root) return;
    var list = $("#ai-tools");
    var html = "";
    D.AI_TOOLS.forEach(function (tool) {
      var opts = tool.plans.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + "</option>"; }).join("");
      html += '<div class="tool" data-tool="' + esc(tool.id) + '">' +
        '<div><div class="tool-name">' + esc(tool.name) + '</div><div class="tool-note">' + esc(tool.note) + '</div>' +
        '<select class="ctl" id="ai-plan-' + esc(tool.id) + '" aria-label="' + esc(tool.name) + ' plan">' + opts + "</select></div>" +
        '<div class="tool-seat"><label for="ai-seats-' + esc(tool.id) + '">Seats</label>' +
        '<input class="ctl num" id="ai-seats-' + esc(tool.id) + '" type="number" inputmode="numeric" min="0" max="500" step="1" value="0" style="padding:0 10px"></div>' +
        "</div>";
    });
    list.innerHTML = html;

    function applyPreset(name) {
      var p = AI_PRESETS[name];
      if (!p) return;
      setSeg("ai-billing", p.billing);
      $("#ai-api").value = p.apiSpend;
      D.AI_TOOLS.forEach(function (tool) {
        var sel = p.selections[tool.id];
        $("#ai-plan-" + tool.id).value = sel ? sel.planId : tool.plans[0].id;
        $("#ai-seats-" + tool.id).value = sel ? sel.seats : 0;
      });
      render();
    }

    function collect() {
      var selections = {};
      D.AI_TOOLS.forEach(function (tool) {
        var seats = Math.max(0, Math.floor(num($("#ai-seats-" + tool.id).value, 0)));
        selections[tool.id] = { planId: $("#ai-plan-" + tool.id).value, seats: seats };
      });
      return { billing: segValue("ai-billing") || "monthly", apiSpend: Math.max(0, num($("#ai-api").value, 0)), selections: selections };
    }

    function render() {
      var r = C.aiStack(collect());
      var label = r.billing === "annual" ? "Total per month · annual billing" : "Total per month · monthly billing";
      $("#ai-total-label").textContent = label;
      $("#ai-total").innerHTML = usd(r.monthly) + "<small>/mo</small>";
      $("#ai-total-sub").innerHTML = "= <b>" + usd(r.annual) + " / year</b> including " + usd(r.apiSpend) + "/mo API usage · " + r.seats + " paid seat" + (r.seats === 1 ? "" : "s");

      $("#ai-stat-annual").textContent = usd(r.annual);
      $("#ai-stat-seat").textContent = usd(r.perSeat);
      $("#ai-stat-tools").textContent = usd(r.toolsMonthly);
      var sav = $("#ai-stat-saving");
      if (r.billing === "annual") { sav.textContent = "Annual"; sav.className = "stat-value good"; }
      else { sav.textContent = usd(r.annualSavings); sav.className = "stat-value " + (r.annualSavings > 0.004 ? "good" : ""); }
      $("#ai-stat-saving-label").textContent = r.billing === "annual" ? "Billing cycle" : "Annual-billing savings";

      // breakdown rows
      var rows = "";
      if (!r.rows.length && !r.apiSpend) rows = '<p class="muted small">Set at least one seat to see your stack.</p>';
      r.rows.forEach(function (x) {
        rows += '<div class="b-row"><div class="b-label"><b>' + esc(x.name) + "</b> · " + esc(x.plan) +
          '<span class="b-sub">' + x.seats + " seat" + (x.seats === 1 ? "" : "s") + " × " + usd(x.unit) + "/seat/mo</span></div>" +
          '<div class="b-val">' + usd(x.monthly) + "</div></div>";
      });
      if (r.apiSpend > 0) {
        rows += '<div class="b-row"><div class="b-label"><b>Extra API usage</b><span class="b-sub">pay-as-you-go tokens</span></div><div class="b-val">' + usd(r.apiSpend) + "</div></div>";
      }
      $("#ai-breakdown").innerHTML = rows;

      // bar chart
      var all = r.rows.map(function (x) { return { name: x.name, value: x.monthly }; });
      if (r.apiSpend > 0) all.push({ name: "API usage", value: r.apiSpend });
      all.sort(function (a, b) { return b.value - a.value; });
      var max = all.reduce(function (m, x) { return Math.max(m, x.value); }, 0) || 1;
      var bars = all.slice(0, 8).map(function (x) {
        var w = Math.max(2, Math.round(x.value / max * 100));
        return '<div class="bar-row"><div class="bar-name">' + esc(x.name) + '</div><div class="bar-track"><div class="bar-fill" style="width:' + w + '%"></div></div><div class="bar-val">' + usd(x.value) + "</div></div>";
      }).join("");
      $("#ai-bars").innerHTML = bars;

      // warnings
      var warn = "";
      r.warnings.forEach(function (w) {
        var cls = w.type === "saving" ? "warn-box good-box" : "warn-box";
        warn += '<div class="' + cls + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg><span>' + esc(w.text) + "</span></div>";
      });
      $("#ai-warnings").innerHTML = warn;

      // included credits
      var credits = r.rows.filter(function (x) { return x.credits; });
      var chtml = "";
      if (credits.length) {
        chtml = '<div class="callout"><b>Included credits to check before you pay twice:</b><ul class="stack-sm mt-8" style="list-style:disc;padding-left:18px">' +
          credits.map(function (x) { return "<li>" + esc(x.name) + " (" + esc(x.plan.split(" — ")[0]) + "): " + esc(x.credits) + "</li>"; }).join("") + "</ul></div>";
      }
      $("#ai-credits").innerHTML = chtml;
    }

    bindSeg("ai-billing", render);
    $$("#ai-tools input, #ai-tools select").forEach(function (el) { el.addEventListener("input", render); el.addEventListener("change", render); });
    $("#ai-api").addEventListener("input", render);
    $$("[data-preset]").forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-preset")); }); });
    bindCopy("ai-copy", function () {
      var r = C.aiStack(collect());
      var lines = ["AIStackBill — AI stack cost", "Monthly: " + usd2(r.monthly) + " | Annual: " + usd2(r.annual) + " | Seats: " + r.seats];
      r.rows.forEach(function (x) { lines.push("- " + x.name + " (" + x.plan + ") × " + x.seats + " = " + usd2(x.monthly) + "/mo"); });
      if (r.apiSpend) lines.push("- Extra API usage = " + usd2(r.apiSpend) + "/mo");
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    applyPreset("solo");
  }

  /* ============================================================
   * 2) PAYROLL & HR — payroll-calculator.html
   * ============================================================ */
  function vendorCard(v, bestId, meta) {
    var isBest = v.id === bestId;
    var cls = "vcard" + (isBest ? " is-best" : "") + (v.quote ? " is-quote" : "");
    var badge = isBest ? '<span class="badge badge-best">Lowest total</span>' : (v.quote ? '<span class="badge badge-quote">' + esc(v.quoteText === "Plan limit exceeded" ? "Plan limit exceeded" : "Custom Quote") + "</span>" : "");
    var priceHtml = v.quote
      ? '<div class="vcard-price quote">' + esc(v.quoteText || "Custom Quote") + "</div>"
      : '<div class="vcard-price">' + usd(v.monthly) + "<small>/mo</small></div>" +
        '<div class="vcard-annual">' + usd(v.annual) + " / year" + (meta ? " · " + meta : "") + "</div>";
    var items = (v.items || []).map(function (it) {
      return '<div class="v-item"><span class="v-item-label">' + esc(it.label) + '</span><span class="v-item-val">' + (it.amount === null ? "—" : usd(it.amount)) + "</span></div>";
    }).join("");
    return '<div class="' + cls + '" data-vendor="' + esc(v.id) + '">' +
      '<div class="vcard-head"><div class="vcard-name">' + esc(v.name) + '<span>' + esc(v.plan || "") + "</span></div>" + badge + "</div>" +
      priceHtml +
      (items ? '<div class="vcard-items">' + items + "</div>" : "") +
      (v.note ? '<div class="vcard-note">' + esc(v.note) + "</div>" : "") +
      "</div>";
  }

  function initPayroll() {
    var root = $("[data-calc='payroll']");
    if (!root) return;
    bindRange("pay-employees-r", "pay-employees", render);
    bindRange("pay-contractors-r", "pay-contractors", render);
    bindRange("pay-intl-r", "pay-intl", render);
    ["pay-gusto-plan", "pay-g-nextday", "pay-g-priority", "pay-g-compliance", "pay-g-states", "pay-adp-mode", "pay-deel-peo", "pay-deel-ats"].forEach(function (id) {
      var e = $("#" + id); if (e) { e.addEventListener("input", render); e.addEventListener("change", render); }
    });

    function collect() {
      return {
        employees: num($("#pay-employees").value, 0),
        contractors: num($("#pay-contractors").value, 0),
        intl: num($("#pay-intl").value, 0),
        gusto: { plan: pick("pay-gusto-plan"), nextDay: checked("pay-g-nextday"), priority: checked("pay-g-priority"), compliance: checked("pay-g-compliance"), states: num($("#pay-g-states").value, 1) },
        adp: { mode: pick("pay-adp-mode") },
        deel: { peo: checked("pay-deel-peo"), ats: checked("pay-deel-ats") }
      };
    }

    function render() {
      var s = collect();
      var r = C.payroll(s);
      var best = null;
      r.vendors.forEach(function (v) { if (v.id === r.cheapest) best = v; });
      $("#pay-total").innerHTML = best ? usd(best.monthly) + "<small>/mo</small>" : "—";
      $("#pay-total-sub").innerHTML = best
        ? "Lowest publicly priced option: <b>" + esc(best.name) + " (" + esc(best.plan) + ")</b> for " + r.headcount + " worker" + (r.headcount === 1 ? "" : "s") + " · " + usd(best.annual) + "/yr"
        : "Add at least one employee or contractor to compare.";
      $("#pay-stat-head").textContent = r.headcount;
      $("#pay-stat-per").textContent = best ? usd(best.monthly / Math.max(1, r.headcount)) : "—";
      $("#pay-stat-year").textContent = best ? usd(best.annual) : "—";
      var quotes = r.vendors.filter(function (v) { return v.quote; }).map(function (v) { return v.id === "rippling" ? "Rippling (base fee)" : (v.id === "adp" ? "ADP RUN" : v.name); });
      $("#pay-stat-quote").textContent = quotes.length ? quotes.join(", ") : "None";
      var html = "";
      r.vendors.forEach(function (v) { html += vendorCard(v, r.cheapest, r.headcount ? usd(v.monthly === null ? 0 : v.monthly / Math.max(1, r.headcount)) + "/worker" : ""); });
      $("#pay-vendors").innerHTML = html;

      var note = "";
      if (!s.employees) note = '<div class="warn-box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg><span>Set at least one W-2 employee to compare Gusto and payroll plans fairly.</span></div>';
      else if (s.gusto.plan === "premium" && (s.gusto.nextDay || s.gusto.priority || s.gusto.compliance)) note = '<div class="callout">On Gusto Premium, Next-Day pay, Priority Support and Business Compliance are already included — those add-ons are not charged again.</div>';
      $("#pay-note").innerHTML = note;
    }

    bindCopy("pay-copy", function () {
      var r = C.payroll(collect());
      var lines = ["AIStackBill — Payroll & HR cost", r.headcount + " workers: " + r.employees + " W-2, " + r.contractors + " contractors, " + r.intl + " international (EOR)"];
      r.vendors.forEach(function (v) { lines.push("- " + v.name + " (" + v.plan + "): " + (v.quote ? (v.quoteText || "Custom Quote") : usd2(v.monthly) + "/mo, " + usd2(v.annual) + "/yr")); });
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    setPair("pay-employees-r", "pay-employees", 8);
    setPair("pay-contractors-r", "pay-contractors", 2);
    setPair("pay-intl-r", "pay-intl", 0);
    render();
  }

  /* ============================================================
   * 3) HELP DESK — helpdesk-calculator.html
   * ============================================================ */
  function initHelpdesk() {
    var root = $("[data-calc='helpdesk']");
    if (!root) return;
    bindRange("hd-agents-r", "hd-agents", render);
    bindRange("hd-conversations-r", "hd-conversations", render);
    bindRange("hd-airate-r", "hd-airate", render);
    ["hd-zendesk-plan", "hd-zendesk-over", "hd-freshdesk-plan", "hd-fd-copilot", "hd-intercom-plan", "hd-intercom-copilot", "hd-intercom-pro"].forEach(function (id) {
      var e = $("#" + id); if (e) { e.addEventListener("input", render); e.addEventListener("change", render); }
    });
    bindSeg("hd-billing", render);

    function collect() {
      return {
        agents: num($("#hd-agents").value, 1),
        conversations: num($("#hd-conversations").value, 0),
        aiRate: num($("#hd-airate").value, 0),
        billing: segValue("hd-billing") || "annual",
        zendeskPlan: pick("hd-zendesk-plan"),
        zendeskOver: pick("hd-zendesk-over"),
        freshdeskPlan: pick("hd-freshdesk-plan"),
        freshdeskCopilot: checked("hd-fd-copilot"),
        intercomPlan: pick("hd-intercom-plan"),
        intercomCopilot: checked("hd-intercom-copilot"),
        intercomPro: checked("hd-intercom-pro")
      };
    }

    function render() {
      var s = collect();
      var r = C.helpdesk(s);
      var priced = r.vendors.filter(function (v) { return !v.quote; }).sort(function (a, b) { return a.monthly - b.monthly; });
      var quoted = r.vendors.filter(function (v) { return v.quote; });
      var best = priced[0];

      $("#hd-total").innerHTML = best ? usd(best.monthly) + "<small>/mo</small>" : "—";
      $("#hd-total-sub").innerHTML = best
        ? "Lowest all-in total: <b>" + esc(best.name) + " " + esc(best.plan) + "</b> · AI resolves " + int(r.aiRes) + " of " + int(r.conversations) + " conversations/mo (" + r.aiRate + "%) · " + usd(best.annual) + "/yr"
        : "";
      $("#hd-stat-agents").textContent = r.agents;
      $("#hd-stat-ai").textContent = int(r.aiRes) + " resolved";
      $("#hd-stat-cost").textContent = best && r.conversations ? usd2(best.monthly / r.conversations) : "—";
      $("#hd-stat-year").textContent = best ? usd(best.annual) : "—";

      var html = "";
      priced.concat(quoted).forEach(function (v) { html += vendorCard(v, r.cheapest, ""); });
      $("#hd-vendors").innerHTML = html;

      var extra = "";
      if (r.cheapest === "intercom" && s.intercomPlan === "essential") {
        extra = '<div class="callout">Intercom shows its new-customer price of $19/seat/mo on annual Essential billing — that promotion is not included here. Regular annual Essential is $29/seat/mo.</div>';
      } else if (s.zendeskPlan === "support_team" && r.aiRes > 0) {
        extra = '<div class="callout">Zendesk Support Team covers email ticketing; AI agents for web messaging require Suite Team or higher.</div>';
      }
      $("#hd-note").innerHTML = extra;
    }

    bindCopy("hd-copy", function () {
      var r = C.helpdesk(collect());
      var lines = ["AIStackBill — Help desk cost", r.agents + " agents, " + r.conversations + " conversations/mo, " + r.aiRate + "% AI resolution (" + r.aiRes + " AI resolutions)"];
      r.vendors.forEach(function (v) { lines.push("- " + v.name + " " + v.plan + ": " + (v.quote ? "Custom Quote" : usd2(v.monthly) + "/mo, " + usd2(v.annual) + "/yr")); });
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    setPair("hd-agents-r", "hd-agents", 5);
    setPair("hd-conversations-r", "hd-conversations", 1500);
    setPair("hd-airate-r", "hd-airate", 35);
    render();
  }

  /* ============================================================
   * 4) NEWSLETTER — newsletter-calculator.html
   * ============================================================ */
  function initNewsletter() {
    var root = $("[data-calc='newsletter']");
    if (!root) return;
    bindRange("nl-subs-r", "nl-subs", render);
    bindRange("nl-paid-r", "nl-paid", render);
    $("#nl-price").addEventListener("input", render);
    bindSeg("nl-billing", render);
    $$("[data-subs]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = num(b.getAttribute("data-subs"), 0);
        setPair("nl-subs-r", "nl-subs", v);
        render();
      });
    });

    function collect() {
      return {
        subs: num($("#nl-subs").value, 0),
        billing: segValue("nl-billing") || "annual",
        paidSubs: num($("#nl-paid").value, 0),
        paidPrice: num($("#nl-price").value, 0)
      };
    }

    function render() {
      var s = collect();
      var r = C.newsletter(s);
      var best = null;
      r.platforms.forEach(function (p) { if (p.id === r.cheapest) best = p; });
      $("#nl-total").innerHTML = best ? usd(best.monthly) + "<small>/mo</small>" : "—";
      $("#nl-total-sub").innerHTML = best
        ? "Cheapest at <b>" + int(r.subs) + " subscribers</b>: " + esc(best.name) + " · " + usd(best.annual) + "/yr equivalent"
        : "";
      $("#nl-stat-subs").textContent = int(r.subs);
      $("#nl-stat-net").textContent = s.paidSubs > 0 && s.paidPrice > 0 ? usd2(r.netPerPaidSub) : "—";
      $("#nl-stat-fee").textContent = s.paidSubs > 0 ? usd(r.feePerPaidSub) : "—";
      $("#nl-stat-be").textContent = r.breakEvenPaid !== null ? "~" + int(r.breakEvenPaid) + " paid" : "—";

      var html = "";
      var ordered = r.platforms.filter(function (p) { return p.available !== false; }).sort(function (a, b) {
        if (a.quote && !b.quote) return 1; if (!a.quote && b.quote) return -1;
        return (a.monthly === null ? 1e12 : a.monthly) - (b.monthly === null ? 1e12 : b.monthly);
      });
      ordered.forEach(function (p) {
        var isBest = p.id === r.cheapest && !p.quote;
        var cls = "vcard" + (isBest ? " is-best" : "") + (p.quote ? " is-quote" : "");
        var badge = isBest ? '<span class="badge badge-best">Lowest cost</span>' : (p.quote ? '<span class="badge badge-quote">' + (p.monthly === null ? "Custom Quote" : "Not available") + "</span>" : '<span class="badge badge-soft">' + esc(p.vendor) + "</span>");
        var price = p.quote ? '<div class="vcard-price quote">' + (p.monthly === null ? "Custom Quote" : "Not available at this size") + "</div>" : '<div class="vcard-price">' + usd(p.monthly) + '<small>/mo</small></div><div class="vcard-annual">' + usd(p.annual) + " / year</div>";
        var items = (p.breakdown || []).map(function (it) { return '<div class="v-item"><span class="v-item-label">' + esc(it.label) + '</span><span class="v-item-val">' + (it.amount === null ? "—" : usd(it.amount)) + "</span></div>"; }).join("");
        html += '<div class="' + cls + '"><div class="vcard-head"><div class="vcard-name">' + esc(p.name) + "</div>" + badge + "</div>" + price + (items ? '<div class="vcard-items">' + items + "</div>" : "") + '<div class="vcard-note">' + esc(p.note) + "</div></div>";
      });
      $("#nl-platforms").innerHTML = html;

      var note = "";
      if (s.paidSubs > 0 && s.paidPrice > 0 && r.breakEvenPaid !== null) {
        var feePlat = null; r.platforms.forEach(function (p) { if (p.id === r.cheapestFeePlatform) feePlat = p; });
        note = '<div class="callout"><b>Break-even:</b> Substack charges no monthly fee but keeps 10% plus card fees (' + usd2(r.feePerPaidSub) + " per $" + s.paidPrice + ' paid subscriber/mo). At about <b>' + int(r.breakEvenPaid) + " paid subscribers</b>, Substack's fees exceed " + esc(feePlat ? feePlat.name : "the cheapest paid platform") + " at " + usd(feePlat ? feePlat.monthly : 0) + "/mo — above that, a flat-fee platform keeps you more.</div>";
      } else if (s.paidSubs === 0) {
        note = '<div class="callout">Add paid subscribers and a monthly price above to see Substack\'s 10% + card fees and the break-even point against flat-fee platforms.</div>';
      }
      $("#nl-note").innerHTML = note;
    }

    bindCopy("nl-copy", function () {
      var r = C.newsletter(collect());
      var lines = ["AIStackBill — Newsletter stack cost", r.subs + " subscribers, " + r.paidSubs + " paid at $" + r.paidPrice + "/mo"];
      r.platforms.forEach(function (p) { if (p.available === false) return; lines.push("- " + p.name + ": " + (p.quote ? "Custom Quote" : usd2(p.monthly) + "/mo, " + usd2(p.annual) + "/yr")); });
      if (r.breakEvenPaid !== null) lines.push("Substack break-even vs cheapest flat-fee platform: ~" + r.breakEvenPaid + " paid subscribers");
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    setPair("nl-subs-r", "nl-subs", 12000);
    setPair("nl-paid-r", "nl-paid", 200);
    $("#nl-price").value = 8;
    render();
  }

  /* ============================================================
   * 5) SUBSCRIPTION vs API — api-vs-subscription-calculator.html
   * ============================================================ */
  function initApiVsSub() {
    var root = $("[data-calc='api-vs-sub']");
    if (!root) return;

    // populate selects
    var modelSel = $("#api-model");
    var groups = {};
    D.API_MODELS.forEach(function (m) { (groups[m.provider] = groups[m.provider] || []).push(m); });
    modelSel.innerHTML = Object.keys(groups).map(function (prov) {
      return '<optgroup label="' + esc(prov) + '">' + groups[prov].map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.name) + " — $" + m.input.toFixed(2) + " in / $" + m.output.toFixed(2) + " out per 1M tokens</option>";
      }).join("") + "</optgroup>";
    }).join("");
    var planSel = $("#api-plan");
    var pgroups = {};
    D.SUBSCRIPTION_PLANS.forEach(function (p) { (pgroups[p.provider] = pgroups[p.provider] || []).push(p); });
    planSel.innerHTML = Object.keys(pgroups).map(function (prov) {
      return '<optgroup label="' + esc(prov) + '">' + pgroups[prov].map(function (p) {
        return '<option value="' + esc(p.id) + '">' + esc(p.name) + " — $" + p.monthly + "/mo" + (p.annual !== p.monthly ? " ($" + p.annual + "/mo annual)" : "") + "</option>";
      }).join("") + "</optgroup>";
    }).join("");

    modelSel.value = "claude-sonnet-5.5";
    planSel.value = "claude-pro";

    bindRange("api-messages-r", "api-messages", render);
    bindRange("api-cache-r", "api-cache", render);
    $("#api-in").addEventListener("input", render);
    $("#api-out").addEventListener("input", render);
    modelSel.addEventListener("change", render);
    planSel.addEventListener("change", render);
    bindSeg("api-billing", render);

    function collect() {
      return {
        modelId: modelSel.value, planId: planSel.value,
        messages: num($("#api-messages").value, 0),
        inputTokens: num($("#api-in").value, 0),
        outputTokens: num($("#api-out").value, 0),
        cacheHit: num($("#api-cache").value, 0),
        billing: segValue("api-billing") || "monthly"
      };
    }

    function chartSvg(r) {
      var W = 520, H = 230, padL = 52, padR = 14, padT = 14, padB = 34;
      var maxX = Math.max(1, r.chartMax);
      var apiAtMax = maxX * r.perMessage;
      var maxY = Math.max(r.subMonthly, apiAtMax) * 1.12;
      if (maxY <= 0) maxY = 1;
      function X(v) { return padL + (v / maxX) * (W - padL - padR); }
      function Y(v) { return H - padB - (v / maxY) * (H - padT - padB); }
      var lines = "";
      // horizontal gridlines
      for (var g = 0; g <= 4; g++) {
        var yv = maxY * g / 4;
        var yy = Y(yv);
        lines += '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) + '" stroke="currentColor" stroke-opacity=".12" stroke-width="1"/>';
        lines += '<text x="' + (padL - 7) + '" y="' + (yy + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".55">' + usd(Math.round(yv)) + "</text>";
      }
      // x labels
      for (var k = 0; k <= 4; k++) {
        var xv = maxX * k / 4;
        lines += '<text x="' + X(xv).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity=".55">' + int(xv) + "</text>";
      }
      // subscription horizontal line
      lines += '<line x1="' + padL + '" y1="' + Y(r.subMonthly).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + Y(r.subMonthly).toFixed(1) + '" stroke="#0ea5a4" stroke-width="2.2" stroke-dasharray="6 5"/>';
      // API line
      lines += '<line x1="' + X(0) + '" y1="' + Y(0).toFixed(1) + '" x2="' + X(maxX) + '" y2="' + Y(apiAtMax).toFixed(1) + '" stroke="#3355f5" stroke-width="2.4"/>';
      // break-even marker
      if (r.breakEvenMessages !== null && r.breakEvenMessages > 0 && r.breakEvenMessages < maxX) {
        var bx = X(r.breakEvenMessages), by = Y(r.subMonthly);
        lines += '<line x1="' + bx.toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + (H - padB) + '" stroke="currentColor" stroke-opacity=".25" stroke-width="1" stroke-dasharray="3 3"/>';
        lines += '<circle cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="4.5" fill="#f59e0b" stroke="var(--surface)" stroke-width="2"/>';
        lines += '<text x="' + Math.min(bx + 7, W - padR - 70).toFixed(1) + '" y="' + Math.max(by - 7, padT + 9).toFixed(1) + '" font-size="10.5" font-weight="700" fill="currentColor">' + int(r.breakEvenMessages) + " msgs</text>";
      }
      return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="API cost versus subscription cost by monthly message volume">' + lines + "</svg>" +
        '<div class="chart-legend"><span><i style="background:#3355f5"></i>API usage (pay per token)</span><span><i style="background:#0ea5a4"></i>' + esc(r.plan.name) + " subscription (" + usd(r.subMonthly) + "/mo)</span><span>x-axis: messages / month</span></div>";
    }

    function render() {
      var s = collect();
      var r = C.apiVsSub(s);
      var cheapLabel = r.cheaper === "api" ? "API is cheaper" : "Subscription is cheaper";
      $("#api-verdict").textContent = cheapLabel + " by " + usd(r.cheaperAmount, false) + "/mo at " + int(r.messages) + " messages";
      $("#api-total").innerHTML = usd(r.cheaper === "api" ? r.apiMonthly : r.subMonthly) + "<small>/mo</small>";
      $("#api-total-sub").innerHTML = "API <b>" + usd(r.apiMonthly) + "/mo</b> vs <b>" + esc(r.plan.name) + "</b> " + usd(r.subMonthly) + "/mo · break-even at <b>" + (r.breakEvenMessages === null ? "—" : int(r.breakEvenMessages) + " messages/mo") + "</b>";
      $("#api-stat-api").textContent = usd(r.apiMonthly);
      $("#api-stat-sub").textContent = usd(r.subMonthly);
      $("#api-stat-per").textContent = "$" + r.perMessage.toFixed(5);
      $("#api-stat-be").textContent = r.breakEvenMessages === null ? "—" : int(r.breakEvenMessages);

      var rows = r.table.map(function (t) {
        return '<div class="b-row"><div class="b-label"><b>' + int(t.messages) + " messages</b><span class=\"b-sub\">API " + usd2(t.api) + " vs subscription " + usd2(t.sub) + "</span></div><div class=\"b-val\">" + (t.cheaper === "api" ? "API −" : "Sub −") + usd2(Math.abs(t.sub - t.api)) + "</div></div>";
      }).join("");
      $("#api-table").innerHTML = rows;
      $("#api-chart").innerHTML = chartSvg(r);

      var note = '<div class="callout">Per message: ' + int(s.inputTokens) + " input tokens + " + int(s.outputTokens) + " output tokens" + (s.cacheHit > 0 ? " (" + s.cacheHit + "% cached input)" : "") +
        " on " + esc(r.model.name) + " = <b>" + "$" + r.perMessage.toFixed(5) + "</b>. Subscription plans include usage limits and apps; API usage has no message cap but bills every token. " +
        "API credits bundled with a plan (e.g. Claude Max includes $100/mo, Claude Ultra $200/mo, ChatGPT Pro up to $500/mo) reduce the real gap.</div>";
      $("#api-note").innerHTML = note;
    }

    bindCopy("api-copy", function () {
      var s = collect(); var r = C.apiVsSub(s);
      return ["AIStackBill — Subscription vs API break-even",
        r.model.name + " at " + s.messages + " messages/mo (" + s.inputTokens + " in + " + s.outputTokens + " out tokens per message, " + s.cacheHit + "% cached)",
        "API: " + usd2(r.apiMonthly) + "/mo | " + r.plan.name + ": " + usd2(r.subMonthly) + "/mo",
        "Cheaper: " + (r.cheaper === "api" ? "API" : "Subscription") + " by " + usd2(r.cheaperAmount) + "/mo | break-even " + r.breakEvenMessages + " messages/mo",
        "Pricing verified " + D.VERIFIED + " from official vendor pages."].join("\n");
    });
    render();
  }

  /* ============================================================
   * 6) CLOUD ACCOUNTING — accounting-calculator.html
   * ============================================================ */
  function initAccounting() {
    var root = $("[data-calc='accounting']");
    if (!root) return;
    bindRange("acc-users-r", "acc-users", render);
    ["acc-employees", "acc-xero-plan", "acc-fb-plan", "acc-fb-adv", "acc-fb-payroll", "acc-qb-payroll"].forEach(function (id) {
      var e = $("#" + id); if (e) { e.addEventListener("input", render); e.addEventListener("change", render); }
    });

    function collect() {
      return {
        users: num($("#acc-users").value, 1),
        employees: num($("#acc-employees").value, 0),
        xeroPlan: pick("acc-xero-plan"),
        freshbooks: { plan: pick("acc-fb-plan"), advancedPayments: checked("acc-fb-adv"), payroll: checked("acc-fb-payroll") },
        quickbooks: { payroll: pick("acc-qb-payroll") }
      };
    }

    function render() {
      var s = collect();
      var r = C.accounting(s);
      var priced = r.vendors.filter(function (v) { return !v.quote; }).sort(function (a, b) { return a.monthly - b.monthly; });
      var quoted = r.vendors.filter(function (v) { return v.quote; });
      var best = priced[0];
      $("#acc-total").innerHTML = best ? usd(best.monthly) + "<small>/mo</small>" : "—";
      $("#acc-total-sub").innerHTML = best
        ? "Lowest all-in total for <b>" + r.users + " user" + (r.users === 1 ? "" : "s") + "</b>: " + esc(best.name) + " " + esc(best.plan) + " · " + usd(best.annual) + "/yr"
        : "";
      $("#acc-stat-users").textContent = r.users;
      $("#acc-stat-cheap").textContent = best ? esc(best.name) : "—";
      $("#acc-stat-peruser").textContent = best ? usd(best.monthly / r.users) : "—";
      $("#acc-stat-diff").textContent = priced.length > 1 ? usd(priced[priced.length - 1].monthly - priced[0].monthly) : "—";

      var html = "";
      priced.concat(quoted).forEach(function (v) {
        html += vendorCard(v, r.cheapest, r.users ? usd(v.monthly === null ? 0 : v.monthly / r.users) + "/user" : "");
      });
      $("#acc-vendors").innerHTML = html;

      var note = '<div class="callout">QuickBooks Online prices are monthly list prices with no annual discount shown on its pricing page; Xero includes unlimited users; FreshBooks charges $11/mo per extra team member beyond the plan. QuickBooks promotional "50% off for 3 months" offers are not included.</div>';
      $("#acc-note").innerHTML = note;
    }

    bindCopy("acc-copy", function () {
      var r = C.accounting(collect());
      var lines = ["AIStackBill — Cloud accounting cost", r.users + " users, " + r.employees + " employees (payroll add-ons)"];
      r.vendors.forEach(function (v) { lines.push("- " + v.name + " " + v.plan + ": " + (v.quote ? "Custom Quote" : usd2(v.monthly) + "/mo, " + usd2(v.annual) + "/yr")); });
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    setPair("acc-users-r", "acc-users", 3);
    $("#acc-employees").value = 5;
    render();
  }

  /* ============================================================
   * 7) SEO & MARKETING — seo-calculator.html
   * ============================================================ */
  function initSeo() {
    var root = $("[data-calc='seo']");
    if (!root) return;
    bindRange("seo-users-r", "seo-users", render);
    bindRange("seo-projects-r", "seo-projects", render);
    ["seo-semrush-plan", "seo-ahrefs-plan", "seo-brand-radar", "seo-content-kit", "seo-report-builder", "seo-boost"].forEach(function (id) {
      var e = $("#" + id); if (e) { e.addEventListener("input", render); e.addEventListener("change", render); }
    });
    bindSeg("seo-billing", render);

    function collect() {
      return {
        users: num($("#seo-users").value, 1),
        billing: segValue("seo-billing") || "annual",
        semrushPlan: pick("seo-semrush-plan"),
        ahrefsPlan: pick("seo-ahrefs-plan"),
        ahrefsBrandRadar: pick("seo-brand-radar"),
        ahrefsContentKit: checked("seo-content-kit"),
        ahrefsReportBuilder: checked("seo-report-builder"),
        ahrefsBoost: pick("seo-boost"),
        ahrefsProjects: num($("#seo-projects").value, 1)
      };
    }

    function render() {
      var s = collect();
      var r = C.seo(s);
      var priced = r.vendors.filter(function (v) { return !v.quote; }).sort(function (a, b) { return a.monthly - b.monthly; });
      var quoted = r.vendors.filter(function (v) { return v.quote; });
      var best = priced[0];
      $("#seo-total").innerHTML = best ? usd(best.monthly) + "<small>/mo</small>" : "—";
      $("#seo-total-sub").innerHTML = best
        ? "Lowest total for <b>" + r.users + " user" + (r.users === 1 ? "" : "s") + "</b>: " + esc(best.name) + " " + esc(best.plan) + " (" + r.billing + ") · " + usd(best.annual) + "/yr"
        : "Adjust the plan or seats to compare.";
      $("#seo-stat-users").textContent = r.users;
      $("#seo-stat-cheap").textContent = best ? esc(best.name) : "—";
      $("#seo-stat-peruser").textContent = best ? usd(best.monthly / r.users) : "—";
      $("#seo-stat-diff").textContent = priced.length > 1 ? usd(priced[priced.length - 1].monthly - priced[0].monthly) : "—";

      var html = "";
      priced.concat(quoted).forEach(function (v) { html += vendorCard(v, r.cheapest, ""); });
      $("#seo-vendors").innerHTML = html;

      var note = '<div class="callout">Hidden cost to watch: both tools charge <b>per additional user</b> — Semrush $45/mo each; Ahrefs $40 (Lite), $60 (Standard) or $80 (Advanced) per user/mo. Ahrefs additional features (Brand Radar, Content Kit, Report Builder, Project Boost) are separate add-ons. Semrush annual saves up to 17%; Ahrefs annual is 10 months for 12 (~17%).</div>';
      $("#seo-note").innerHTML = note;
    }

    bindCopy("seo-copy", function () {
      var r = C.seo(collect());
      var lines = ["AIStackBill — SEO & marketing stack cost", r.users + " users, " + r.billing + " billing"];
      r.vendors.forEach(function (v) { lines.push("- " + v.name + " " + v.plan + ": " + (v.quote ? (v.quoteText || "Custom Quote") : usd2(v.monthly) + "/mo, " + usd2(v.annual) + "/yr")); });
      lines.push("Pricing verified " + D.VERIFIED + " from official vendor pages.");
      return lines.join("\n");
    });
    setPair("seo-users-r", "seo-users", 2);
    setPair("seo-projects-r", "seo-projects", 1);
    render();
  }

  /* ---------- boot ---------- */
  function boot() {
    initTheme();
    initAistack();
    initPayroll();
    initHelpdesk();
    initNewsletter();
    initApiVsSub();
    initAccounting();
    initSeo();
    window.AISTACK_READY = true;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
