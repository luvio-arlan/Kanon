(() => {
  const findings = [];
  const coarse = () => window.matchMedia("(pointer: coarse)").matches;
  const labelOf = (el) => {
    const text = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
    return `${el.tagName.toLowerCase()}${text ? ` "${text}"` : ""}`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const add = (rule, severity, el, note = "") =>
    findings.push({ rule, severity, target: el ? `${labelOf(el)}${note}` : note });

  function auditHeadings() {
    if (document.querySelectorAll("h1").length === 0) add("page-has-h1", "P1", null, "no <h1>");
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible);
    headings.forEach((h, i) => {
      const prev = i > 0 ? Number(headings[i - 1].tagName[1]) : 0;
      const level = Number(h.tagName[1]);
      if (prev && level > prev + 1) add("heading-order", "P2", h, ` h${prev}→h${level}`);
    });
  }

  const hasInputName = (el) =>
    Boolean(
      el.getAttribute("aria-label") ||
        el.getAttribute("aria-labelledby") ||
        (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) ||
        el.closest("label"),
    );

  function auditInput(el) {
    if (!hasInputName(el)) add("input-accessible-name", "P1", el);
    const typed = !["checkbox", "radio", "range", "color"].includes(el.type);
    if (typed && coarse() && Number.parseFloat(getComputedStyle(el).fontSize) < 16) {
      add("input-font-16-on-touch", "P2", el);
    }
  }

  function auditInputs() {
    for (const el of document.querySelectorAll("input,textarea,[contenteditable=true]")) {
      if (visible(el) && el.type !== "hidden") auditInput(el);
    }
  }

  function hitBox(el) {
    const r = el.getBoundingClientRect();
    const after = getComputedStyle(el, "::after");
    if (after.content === "none" || after.position !== "absolute") return r;
    const stretched = {
      width: Number.parseFloat(after.width),
      height: Number.parseFloat(after.height),
    };
    return {
      width: Math.max(r.width, stretched.width || 0),
      height: Math.max(r.height, stretched.height || 0),
    };
  }

  function auditControl(el, min) {
    const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
    if (!name && !el.getAttribute("aria-labelledby")) add("control-accessible-name", "P1", el);
    const box = hitBox(el);
    const r = { width: Math.round(box.width), height: Math.round(box.height) };
    const inline = getComputedStyle(el).display === "inline";
    if (!inline && (r.height < min || r.width < min)) {
      add("target-size", "P1", el, ` ${r.width}×${r.height}`);
    }
  }

  function auditControls() {
    const min = coarse() ? 40 : 24;
    for (const el of document.querySelectorAll("button,a[href],[role=button],[role=tab]")) {
      if (visible(el)) auditControl(el, min);
    }
  }

  const TEXT_RULES = [
    ["odds-not-formatted", /0\.00×|赔率\s*∞/],
    ["empty-sample-as-full", /100%[^\n]{0,20}(?:0 笔|样本 0)/],
    ["raw-float-visible", /\d+\.\d{5,}/],
    ["undefined-or-nan-visible", /\bundefined\b|\bNaN\b|\[object Object\]/],
  ];

  function auditTextAndLayout() {
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      add("page-horizontal-overflow", "P0", null, `${document.documentElement.scrollWidth}px`);
    }
    // biome-ignore lint/performance/useDomNodeTextContent: only rendered text counts
    const text = document.body.innerText;
    for (const [rule, re] of TEXT_RULES) {
      const m = text.match(re);
      if (m) add(rule, "P0", null, `"${m[0]}"`);
    }
  }

  auditHeadings();
  auditInputs();
  auditControls();
  auditTextAndLayout();
  return findings;
})();
