(() => {
  const header = document.getElementById("siteHeader");
  const progressLine = document.getElementById("progressLine");
  const heroImg = document.getElementById("heroImg");
  const sanctuaryImg = document.getElementById("sanctuaryImg");
  const stLines = Array.from(document.querySelectorAll(".st-line"));
  const statementWrap = document.getElementById("statementLines");

  const KanonAudio = (() => {
    let ctx = null;
    let enabled = false;
    let lastPluck = 0;

    function ensure() {
      if (!enabled) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }

    function tick(freq = 1850, vol = 0.045, decay = 0.032) {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + decay);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + decay + 0.01);
    }

    function chime(freq = 587.33, vol = 0.045, dur = 0.42) {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc2.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2.002, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      const g2 = ac.createGain();
      g2.gain.value = 0.22;
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + dur + 0.02);
      osc2.stop(now + dur + 0.02);
    }

    function lockSnap() {
      const ac = ensure();
      if (!ac) return;

      tick(1420, 0.055, 0.035);

      setTimeout(() => {
        const c = ensure();
        if (!c) return;
        const now = c.currentTime;

        const o1 = c.createOscillator();
        const g1 = c.createGain();
        o1.type = "triangle";
        o1.frequency.setValueAtTime(2200, now);
        o1.frequency.exponentialRampToValueAtTime(420, now + 0.055);
        g1.gain.setValueAtTime(0.095, now);
        g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        o1.connect(g1); g1.connect(c.destination);
        o1.start(now); o1.stop(now + 0.07);

        const o2 = c.createOscillator();
        const g2 = c.createGain();
        o2.type = "sine";
        o2.frequency.setValueAtTime(175, now);
        o2.frequency.exponentialRampToValueAtTime(58, now + 0.11);
        g2.gain.setValueAtTime(0.14, now);
        g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        o2.connect(g2); g2.connect(c.destination);
        o2.start(now); o2.stop(now + 0.13);
      }, 165);
    }

    function pluckString(idx) {
      const nowMs = performance.now();
      if (nowMs - lastPluck < 160) return;
      lastPluck = nowMs;

      const notes = [293.66, 369.99, 440.0, 587.33, 659.25];
      chime(notes[idx % notes.length], 0.022, 0.55);
    }

    return {
      tick, chime, lockSnap, pluckString,
      toggle() { enabled = !enabled; return enabled; },
    };
  })();

  const soundToggle = document.getElementById("soundToggle");
  soundToggle.addEventListener("click", () => {
    const on = KanonAudio.toggle();
    soundToggle.style.opacity = on ? "1" : "0.42";
    soundToggle.setAttribute("aria-pressed", String(on));
    if (on) KanonAudio.chime(587.33, 0.04, 0.30);
    notify(on ? "交互音效已开启" : "交互音效已静音");
  });

  const canvas = document.getElementById("silkCanvas");
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  const ptr = { x: 0.62, y: 0.44, tx: 0.62, ty: 0.44 };
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motionPreference.matches;
  let silkActive = false;
  let silkRaf = 0, previousFrame = 0;

  function scheduleSilk() {
    if (reduced || silkActive || document.hidden || window.scrollY > window.innerHeight * 1.15) return;
    silkActive = true;
    silkRaf = requestAnimationFrame(drawSilk);
  }

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduced) drawSilk(performance.now());
    syncTabBar();
  }
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", (e) => {
    ptr.tx = e.clientX / Math.max(1, window.innerWidth);
    ptr.ty = e.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });

  const t0 = performance.now();
  function drawSilk(now) {
    if (!ctx) return;
    if (!reduced && now - previousFrame < 1000 / 32 && !document.hidden) {
      silkRaf = requestAnimationFrame(drawSilk);
      return;
    }
    previousFrame = now;
    const t = (now - t0) * 0.00042;
    ptr.x += (ptr.tx - ptr.x) * 0.032;
    ptr.y += (ptr.ty - ptr.y) * 0.032;
    ctx.clearRect(0, 0, w, h);
    const light = document.documentElement.getAttribute("data-theme") === "light";

    ctx.save();
    ctx.globalCompositeOperation = light ? "multiply" : "screen";

    const lx1 = w * (0.28 + ptr.x * 0.46) + Math.sin(t * 0.9) * w * 0.06;
    const ly1 = h * (0.24 + ptr.y * 0.42) + Math.cos(t * 0.7) * h * 0.05;
    const r1 = Math.max(w, h) * 0.46;
    const g1 = ctx.createRadialGradient(lx1, ly1, 0, lx1, ly1, r1);
    if (light) {

      g1.addColorStop(0, "rgba(234, 107, 74, 0.115)");
      g1.addColorStop(0.42, "rgba(218, 198, 174, 0.075)");
      g1.addColorStop(1, "rgba(246, 245, 241, 0)");
    } else {
      g1.addColorStop(0, "rgba(234, 107, 74, 0.14)");
      g1.addColorStop(0.45, "rgba(229, 227, 221, 0.045)");
      g1.addColorStop(1, "rgba(7, 8, 10, 0)");
    }
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const lx2 = w * (0.76 - ptr.x * 0.22) + Math.cos(t * 0.65) * w * 0.08;
    const ly2 = h * (0.62 - ptr.y * 0.18) + Math.sin(t * 0.82) * h * 0.06;
    const r2 = Math.max(w, h) * 0.42;
    const g2 = ctx.createRadialGradient(lx2, ly2, 0, lx2, ly2, r2);
    if (light) {
      g2.addColorStop(0, "rgba(196, 189, 176, 0.14)");
      g2.addColorStop(0.5, "rgba(215, 210, 200, 0.05)");
      g2.addColorStop(1, "rgba(246, 245, 241, 0)");
    } else {
      g2.addColorStop(0, "rgba(229, 227, 221, 0.09)");
      g2.addColorStop(0.5, "rgba(229, 227, 221, 0.025)");
      g2.addColorStop(1, "rgba(7, 8, 10, 0)");
    }
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = light ? "source-over" : "screen";
    for (let i = 0; i < 2; i++) {
      const sx = w * (0.36 + i * 0.30 + Math.sin(t * (0.45 + i * 0.18) + i * 2.1) * 0.09 + (ptr.x - 0.5) * (0.08 - i * 0.03));
      ctx.save();
      ctx.translate(sx, h * 0.48);
      ctx.rotate(-0.34 + i * 0.08);
      const sw = 180 + i * 95;
      const sg = ctx.createLinearGradient(-sw, 0, sw, 0);
      if (light) {
        sg.addColorStop(0, "rgba(255, 255, 255, 0)");
        sg.addColorStop(0.5, i === 0 ? "rgba(255, 252, 246, 0.42)" : "rgba(234, 107, 74, 0.055)");
        sg.addColorStop(1, "rgba(255, 255, 255, 0)");
      } else {
        sg.addColorStop(0, "rgba(243, 241, 235, 0)");
        sg.addColorStop(0.5, i === 0 ? "rgba(243, 241, 235, 0.052)" : "rgba(234, 107, 74, 0.048)");
        sg.addColorStop(1, "rgba(243, 241, 235, 0)");
      }
      ctx.fillStyle = sg;
      ctx.fillRect(-sw, -h, sw * 2, h * 2);
      ctx.restore();
    }

    ctx.restore();
    if (!reduced && !document.hidden && window.scrollY <= window.innerHeight * 1.15) {
      silkRaf = requestAnimationFrame(drawSilk);
    } else {
      silkActive = false;
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(silkRaf);
      silkActive = false;
    } else scheduleSilk();
  });

  const sanctuaryEl = document.querySelector(".fullbleed-photo");
  const prismHero = document.getElementById("prismHero");
  const heroContent = document.querySelector(".hero-content");
  const chapters = [...header.querySelectorAll("nav a")].map(link => ({link,section:document.querySelector(link.hash)}));
  let activeChapter;
  let scrollTicking = false;
  function onScroll() {
    scrollTicking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    if (y <= vh * 1.15) scheduleSilk();
    const current = chapters.filter(({section}) => section.getBoundingClientRect().top <= vh * .35).pop();
    if (current !== activeChapter) {
      activeChapter?.link.removeAttribute("aria-current");
      current?.link.setAttribute("aria-current", "location");
      activeChapter = current;
    }
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    progressLine.style.width = `${(y / max) * 100}%`;
    header.classList.toggle("scrolled", y > 40);

    if (!reduced && heroImg && y < vh * 1.3) {
      heroImg.style.transform = `scale(${(1.04 + y * 0.00006).toFixed(4)}) translateY(${(y * 0.11).toFixed(1)}px)`;
      if (heroContent) {
        const hp = Math.max(0, Math.min(1, y / (vh * 0.72)));
        heroContent.style.transform = `translateY(${(-hp * 32).toFixed(1)}px)`;
        heroContent.style.opacity = `${(1 - hp * 0.72).toFixed(3)}`;
      }
    }

    if (!reduced && sanctuaryEl && sanctuaryImg) {
      const r = sanctuaryEl.getBoundingClientRect();
      const p = Math.max(-1, Math.min(1, (r.top + r.height * 0.5 - vh * 0.5) / (vh * 0.85)));
      const open = Math.max(0, 1 - Math.abs(p));
      const ease = open * (2 - open);
      sanctuaryEl.style.setProperty("--shutter-x", `${((1 - ease) * 7.5).toFixed(2)}%`);
      sanctuaryEl.style.setProperty("--shutter-r", `${((1 - ease) * 16).toFixed(1)}px`);
      sanctuaryEl.style.setProperty("--img-py", `${(-6 + p * 7).toFixed(2)}%`);
      sanctuaryEl.style.setProperty("--cap-py", `${(p * -18).toFixed(1)}px`);
    }

    if (!reduced && prismHero) {
      const r = prismHero.getBoundingClientRect();
      const p = Math.max(-1, Math.min(1, (r.top + r.height * 0.5 - vh * 0.5) / (vh * 0.9)));
      prismHero.style.setProperty("--prism-py", `${(-4 + p * 6).toFixed(2)}%`);
      prismHero.style.setProperty("--prism-beam", `${(-p * 55).toFixed(1)}%`);
      prismHero.style.setProperty("--split-l", `${(-p * 24).toFixed(1)}px`);
      prismHero.style.setProperty("--split-r", `${(p * 24).toFixed(1)}px`);
    }
    if (statementWrap) {
      const r = statementWrap.getBoundingClientRect();
      const prog = Math.max(0, Math.min(1, (vh * 0.78 - r.top) / (r.height + vh * 0.16)));
      const lit = Math.ceil(prog * stLines.length);
      stLines.forEach((line, idx) => line.classList.toggle("lit", idx < lit));
    }
  }
  window.addEventListener("scroll", () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  onScroll();

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  const tabs = Array.from(document.querySelectorAll(".inst-tab"));
  const panels = Array.from(document.querySelectorAll(".inst-panel"));
  const tabInkBar = document.getElementById("tabInkBar");

  function syncTabBar() {
    const active = document.querySelector(".inst-tab.active");
    if (!active || !tabInkBar) return;
    tabInkBar.style.width = `${active.offsetWidth}px`;
    tabInkBar.style.transform = `translateX(${active.offsetLeft}px)`;
  }
  function replayVpChart() {
    if (reduced) return;
    const pairs = [
      ["vpAreaPath", "vp-area-reveal"],
      ["vpCurvePath", "vp-curve-draw"],
      ["vpEndpointDot", "vp-dot"],
      ["vpBeaconRing", "vp-beacon"],
    ];
    pairs.forEach(([id, cls]) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove(cls);
    });
    void document.getElementById("vpCurvePath")?.getBoundingClientRect();
    pairs.forEach(([id, cls]) => {
      const el = document.getElementById(id);
      if (el) el.classList.add(cls);
    });
  }
  function activateTab(tb, focusTab = false) {
    KanonAudio.tick(1880, 0.04, 0.026);
    tabs.forEach((t) => {
      const isAct = t === tb;
      t.classList.toggle("active", isAct);
      t.setAttribute("aria-selected", String(isAct));
      t.tabIndex = isAct ? 0 : -1;
    });
    panels.forEach((p) => p.classList.toggle("active", p.dataset.panel === tb.dataset.tab));
    syncTabBar();
    if (tb.dataset.tab === "vp") replayVpChart();
    if (focusTab) tb.focus();
  }
  tabs.forEach((tb, idx) => {
    tb.addEventListener("click", () => activateTab(tb));
    tb.addEventListener("keydown", (e) => {
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        activateTab(tabs[nextIdx], true);
      }
    });
  });

  const PRESETS = {
    NVDA: {
      price: 138, bear: 102, eps: 6.8, pe: 31,
      cons: "市场担忧云厂资本开支面临 ROIC 消化周期，且自研 ASIC 与推理降本将压低 75% 峰值毛利。",
      ours: "推理算力（Test-time Compute）与主权基础设施正重塑单位算力需求曲线，CUDA 与 NVLink 全栈协同持续巩固系统级迭代溢价。",
      bears: [
        [
          "当算力需求重心由大规模训练转向高性价比推理，单位 Token 降本压力会否打破 75% 峰值毛利与系统溢价？",
          "四大云厂正将自研 ASIC（TPU / Trainium / Maia）从固定推理向更广负载延伸，通用 GPU 的边际份额上限位于何处？",
          "Blackwell 向 Rubin 架构跃迁叠加液冷良率与 HBM 成本抬升，若毛利率中枢回落至 70% 以下，估值倍数将如何重构？"
        ],
        [
          "若北美四大云厂 AI 变现回报滞后于折旧曲线，触发 2–4 季度的资本开支消化窗口，订单斜率回落如何传导至盈利？",
          "面向云厂的生态投资、算力租约担保与循环融资安排，在需求放缓周期中会否对资产负债表形成反身性压力？",
          "剔除大客户提前锁单与生态补贴后，内生数据中心自由现金流增速相对当前市值隐含预期究竟还有多大预期差？"
        ]
      ]
    },
    MU: {
      price: 106, bear: 74, eps: 9.4, pe: 16,
      cons: "市场仍按重资产存储周期股在盈利高点给予低倍数折价，担忧 HBM 供给追赶与高强度资本开支侵蚀现金流。",
      ours: "HBM 消耗 3× 晶圆面积形成结构性供给挤出，长约锁单与高阶封装壁垒正系统性抬升跨周期盈利中枢。",
      bears: [
        [
          "竞争对手正全力推进 HBM3E / HBM4 12-Hi 良率爬坡与扩产，一旦供需缺口收敛，先发定价权还能维持几个季度？",
          "新建晶圆厂叠加先进制程节点推高资本开支强度，为何营收高增长下所有者自由现金流（Owner FCF）转化仍承压？",
          "一旦传统消费级 DRAM / NAND 现货转弱，AI 长期供货协议在周期下行阶段会否遭遇重新议价或递延提货？"
        ],
        [
          "存储行业历次超级周期最终均以供给过剩收官——在盈利景气高位以低表观市盈率介入，如何规避周期高点估值陷阱？",
          "当新厂集中转固叠加需求边际放缓，固定折旧摊销反向杠杆会让毛利率从高位以多快的速度压缩？",
          "若 HBM 溢价逐步向标准 DRAM 均值回归，剔除短期景气红利后的跨周期 ROIC 是否足以支撑当前估值锚点？"
        ]
      ]
    },
    TSM: {
      price: 192, bear: 145, eps: 10.6, pe: 25,
      cons: "市场担忧海外晶圆厂毛利稀释、N2 节点初期折旧攀升与地缘风险折价将长期压制估值倍数上限。",
      ours: "无论通用 GPU 或自研 ASIC 路线如何演进，2nm 先进制程与 CoWoS 封装垄断决定了全行业最终皆须支付制程溢价。",
      bears: [
        [
          "海外晶圆厂运营已带来约 2% 毛利稀释并可能扩大至 3–4%，年度晶圆提价权能否长期对冲结构性成本抬升？",
          "N2 先进节点爬坡期的初期良率损耗、高额研发摊销与海外建厂资本开支重叠，会否永久压低全周期毛利率中枢？",
          "年化资本开支迈向 600 亿美元量级并大举扩建 CoWoS，一旦云厂步入算力消化期，产能利用率与现金流转化如何承压？"
        ],
        [
          "核心研发与尖端产能高度集中，结构性地缘风险折价是否会长期制约相对北美半导体同业的估值倍数扩张？",
          "为响应海外本土化诉求而承接低回报海外产能投资，是否正在缓慢稀释长期投入资本回报率（ROIC）？",
          "随着每代先进制程晶圆报价持续上行，除头部超大规模客户之外，还有多少客户能够持续消化 N2 / A16 成本传导？"
        ]
      ]
    }
  };
  let activeTk = "NVDA";
  const sEps = document.getElementById("sEps");
  const sPe = document.getElementById("sPe");
  const lightMatrix = document.getElementById("lightMatrix");
  let dispPrice = 211, dispOdds = 2.02, animId = 0;

  function animateNumbers(targetP, targetO, cagrVal) {
    cancelAnimationFrame(animId);
    const startP = dispPrice, startO = dispOdds, tStart = performance.now(), dur = 320;
    function step(now) {
      const u = Math.min(1, (now - tStart) / dur);
      const e = 1 - Math.pow(1 - u, 3);
      dispPrice = startP + (targetP - startP) * e;
      dispOdds = startO + (targetO - startO) * e;
      document.getElementById("gPrice").textContent = `$${Math.round(dispPrice)}`;
      document.getElementById("gOdds").textContent = `${dispOdds.toFixed(2)}×`;
      if (u < 1) animId = requestAnimationFrame(step);
    }
    document.getElementById("gCagr").textContent = `年化复合回报 ${cagrVal >= 0 ? "+" : ""}${cagrVal.toFixed(1)}%`;
    animId = requestAnimationFrame(step);
  }

  function showFormula(cell) {
    document.getElementById("matrixDetail").textContent = cell.dataset.formula;
  }
  for (const event of ["focusin", "pointerover", "click"]) {
    lightMatrix.addEventListener(event, ({target}) => {
      if (target.dataset.formula) showFormula(target);
    });
  }
  lightMatrix.addEventListener("pointerleave", () => showFormula(lightMatrix.contains(document.activeElement) ? document.activeElement : lightMatrix.children[12]));
  lightMatrix.addEventListener("keydown", (event) => {
    const offset = {ArrowUp:-5, ArrowDown:5, ArrowLeft:-1, ArrowRight:1}[event.key];
    if (!offset) return;
    event.preventDefault();
    const index = [...lightMatrix.children].indexOf(event.target);
    if (index % 5 === 0 && offset === -1) return;
    if (index % 5 === 4 && offset === 1) return;
    lightMatrix.children[index + offset]?.focus();
  });
  function renderVal(instant = false) {
    const cur = PRESETS[activeTk];
    const eps = parseFloat(sEps.value);
    const pe = parseFloat(sPe.value);
    document.getElementById("vEpsLbl").textContent = `$${eps.toFixed(2)}`;
    document.getElementById("vPeLbl").textContent = `${pe.toFixed(0)}×`;

    const target = eps * pe;
    const upside = (target - cur.price) / cur.price;
    const downside = Math.max(0.05, (cur.price - cur.bear) / cur.price);
    const odds = Math.max(0, upside / downside);
    const cagr = (Math.pow(Math.max(0.1, target / cur.price), 1 / 3) - 1) * 100;

    if (instant || reduced) {
      cancelAnimationFrame(animId);
      dispPrice = target;
      dispOdds = odds;
      document.getElementById("gPrice").textContent = `$${Math.round(target)}`;
      document.getElementById("gOdds").textContent = `${odds.toFixed(2)}×`;
      document.getElementById("gCagr").textContent = `年化复合回报 ${cagr >= 0 ? "+" : ""}${cagr.toFixed(1)}%`;
    } else {
      animateNumbers(target, odds, cagr);
    }

    const eList = [-0.2, -0.1, 0, 0.1, 0.2].map((d) => eps * (1 + d));
    const pList = [-6, -3, 0, 3, 6].map((d) => Math.max(8, pe + d));
    eList.forEach((ev, row) => pList.forEach((pv, column) => {
      const i = row * 5 + column;
      const cell = lightMatrix.children[i] ?? lightMatrix.appendChild(document.createElement("button"));
      const price = ev * pv;
      cell.className = i === 12 ? "lm-cell center" : "lm-cell";
      cell.textContent = `$${Math.round(price)}`;
      cell.dataset.formula = `$${ev.toFixed(2)} × ${pv} = $${price.toFixed(2)}`;
      cell.setAttribute("aria-label", `每股收益 ${ev.toFixed(2)} 美元，市盈率 ${pv} 倍，目标价 ${price.toFixed(2)} 美元`);
      cell.tabIndex = i === 12 ? 0 : -1;
    }));
    showFormula(lightMatrix.children[12]);
  }

  const isFinePointer = window.matchMedia("(pointer: fine)").matches;
  if (isFinePointer) {
    lightMatrix.addEventListener("pointermove", (e) => {
      if (reduced) return;
      const r = lightMatrix.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      lightMatrix.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      lightMatrix.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      const rx = (0.5 - y) * 9;
      const ry = (x - 0.5) * 11;
      lightMatrix.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
    lightMatrix.addEventListener("pointerleave", () => {
      lightMatrix.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  }

  let lastSliderTick = 0;
  function sliderDetent() {
    const now = performance.now();
    if (now - lastSliderTick > 42) {
      lastSliderTick = now;
      KanonAudio.tick(2400, 0.022, 0.016);
    }
  }
  sEps.addEventListener("input", () => { sliderDetent(); renderVal(true); });
  sPe.addEventListener("input", () => { sliderDetent(); renderVal(true); });
  const TK_NOTES = { NVDA: 587.33, MU: 739.99, TSM: 880.0 };
  let bearIdx = 0;
  function renderRedTeam() {
    const sets = PRESETS[activeTk].bears;
    const list = sets[bearIdx % sets.length];
    const rows = document.querySelectorAll("#redList .red-row p");
    list.forEach((txt, i) => { if (rows[i]) rows[i].textContent = txt; });
  }
  document.querySelectorAll(".ticker-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTk = btn.dataset.tk;
      bearIdx = 0;
      KanonAudio.chime(TK_NOTES[activeTk] || 587.33, 0.036, 0.34);
      document.querySelectorAll(".ticker-opt").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      sEps.value = PRESETS[activeTk].eps;
      sPe.value = PRESETS[activeTk].pe;
      document.getElementById("vpCons").textContent = PRESETS[activeTk].cons;
      document.getElementById("vpOurs").textContent = PRESETS[activeTk].ours;
      renderRedTeam();
      replayVpChart();
      renderVal(false);
    });
  });
  document.getElementById("vpCons").textContent = PRESETS[activeTk].cons;
  document.getElementById("vpOurs").textContent = PRESETS[activeTk].ours;
  renderVal(true);
  renderRedTeam();

  document.getElementById("shuffleBearBtn").addEventListener("click", () => {
    KanonAudio.tick(1620, 0.04, 0.03);
    bearIdx = (bearIdx + 1) % PRESETS[activeTk].bears.length;
    renderRedTeam();
  });

  const mechSwitch = document.getElementById("mechSwitch");
  const mechPulse = document.getElementById("mechPulse");
  const vaultRingsSvg = document.getElementById("vaultRingsSvg");
  const lockCaption = document.getElementById("lockCaption");
  mechSwitch.addEventListener("click", () => {
    KanonAudio.lockSnap();
    mechSwitch.classList.remove("snapped");
    mechSwitch.classList.add("resist");
    if (vaultRingsSvg) vaultRingsSvg.classList.add("recoil");
    lockCaption.style.color = "var(--coral)";
    lockCaption.textContent = "已拦截 · 当前台账不允许借入资金。";
    setTimeout(() => {
      mechSwitch.classList.remove("resist");
      mechSwitch.classList.add("snapped");
      if (vaultRingsSvg) vaultRingsSvg.classList.remove("recoil");
      mechPulse.classList.remove("fire");
      void mechPulse.offsetWidth;
      mechPulse.classList.add("fire");
    }, 165);
  });

  document.querySelectorAll(".acc-list").forEach((list) => {
    const items = Array.from(list.querySelectorAll(".acc-item"));
    items.forEach((item) => {
      item.addEventListener("pointermove", (e) => {
        const r = item.getBoundingClientRect();
        item.style.setProperty("--mx", `${e.clientX - r.left}px`);
        item.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
      const trigger = item.querySelector(".acc-trigger");
      trigger.addEventListener("click", () => {
        const willOpen = !item.classList.contains("open");
        item.classList.toggle("open", willOpen);
        trigger.setAttribute("aria-expanded", String(willOpen));
        if (willOpen) KanonAudio.chime(659.25, 0.032, 0.28);
        else KanonAudio.tick(1120, 0.032, 0.025);
      });
    });
  });

  document.querySelectorAll(".btn-hero-primary, .btn-hero-secondary").forEach((btn) => {
    btn.addEventListener("click", () => KanonAudio.tick(1720, 0.038, 0.026));
  });

  const film = document.getElementById("launchFilm");
  const cinemaBox = document.getElementById("cinemaBox");
  const cinemaVeil = document.getElementById("cinemaVeil");
  const filmClock = document.getElementById("filmClock");
  const muteBtn = document.getElementById("muteBtn");

  film.controls = false;
  function togglePlay() {
    if (film.paused) film.play().catch(() => notify("影片暂时无法播放，请重试"));
    else film.pause();
  }
  cinemaBox.addEventListener("click", (e) => {
    if (e.target === film && film.controls) return;
    togglePlay();
  });
  document.getElementById("heroPlayJump").addEventListener("click", () => {
    if (film.paused) togglePlay();
  });
  film.addEventListener("play", () => {
    film.controls = true;
    cinemaVeil.classList.add("hidden");
  });
  film.addEventListener("pause", () => { if (!film.currentTime) cinemaVeil.classList.remove("hidden"); });
  film.addEventListener("ended", () => {
    film.controls = false;
    cinemaVeil.classList.remove("hidden");
  });
  function formatClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }
  function updateFilmClock() {
    const s = Math.floor(film.currentTime || 0);
    const d = isFinite(film.duration) && film.duration > 0 ? Math.round(film.duration) : 72;
    filmClock.textContent = `${formatClock(s)} / ${formatClock(d)}`;
  }
  film.addEventListener("loadedmetadata", updateFilmClock);
  film.addEventListener("timeupdate", updateFilmClock);
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    film.muted = !film.muted;
  });
  film.addEventListener("volumechange", () => {
    muteBtn.textContent = film.muted ? "已静音" : "声音已开启";
    muteBtn.setAttribute("aria-pressed", String(film.muted));
  });

  document.getElementById("themeToggle").addEventListener("click", () => {
    KanonAudio.tick(1520, 0.04, 0.03);
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    if (reduced) drawSilk(performance.now());
    const meta = document.getElementById("themeColorMeta");
    if (meta) meta.setAttribute("content", next === "dark" ? "#07080A" : "#F6F5F1");
    try { localStorage.setItem("kanon-marketing-theme", next); } catch {}
  });

  const toast = document.getElementById("toast");
  let tmr;
  function notify(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(tmr);
    tmr = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  document.getElementById("copyMailBtn").addEventListener("click", () => {
    KanonAudio.chime(880, 0.032, 0.24);
    if (!navigator.clipboard) return notify("jensencuda@gmail.com");
    navigator.clipboard.writeText("jensencuda@gmail.com").then(() => notify("已复制 jensencuda@gmail.com"), () => notify("jensencuda@gmail.com"));
  });

  const modal = document.getElementById("accessModal");
  const accessForm = document.getElementById("accessForm");
  const accessTitle = document.getElementById("accessTitle");
  const accessDesc = document.getElementById("accessDesc");
  const accessConfirm = document.getElementById("accessConfirm");
  const accessMailLink = document.getElementById("accessMailLink");
  const mobileDrawer = document.getElementById("mobileDrawer");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const menuIconSvg = document.getElementById("menuIconSvg");

  function setDrawer(open) {
    mobileDrawer.classList.toggle("open", open);
    mobileDrawer.setAttribute("aria-hidden", String(!open));
    mobileDrawer.inert = !open;
    document.querySelector("main").inert = open;
    document.querySelector("footer").inert = open;
    mobileMenuBtn.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    mobileMenuBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    menuIconSvg.innerHTML = open
      ? '<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" />'
      : '<path d="M2.5 5.2h11M2.5 10.8h11" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" />';
  }
  matchMedia("(min-width: 961px)").addEventListener("change", () => setDrawer(false));
  header.querySelector(".brand").addEventListener("click", () => setDrawer(false));
  mobileMenuBtn.addEventListener("click", () => {
    KanonAudio.tick(1720, 0.036, 0.025);
    setDrawer(!mobileDrawer.classList.contains("open"));
  });
  mobileDrawer.querySelectorAll(".mobile-nav-link").forEach((lnk) => {
    lnk.addEventListener("click", () => {
      KanonAudio.tick(1620, 0.032, 0.024);
      setDrawer(false);
    });
  });

  const resetModal = () => {
    accessTitle.textContent = "Institutional Access.";
    accessDesc.textContent = "面向独立价值投资者、家族办公室与买方投研团队开放私有化部署与专属支持。";
    accessForm.style.display = "";
    accessConfirm.style.display = "none";
  };
  const openM = () => { resetModal(); setDrawer(false); modal.showModal(); };
  const closeM = () => { setDrawer(false); modal.close(); };
  document.getElementById("closingAccess")?.addEventListener("click", openM);
  document.getElementById("closeModal")?.addEventListener("click", closeM);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeM(); });
  document.getElementById("doneMail").addEventListener("click", closeM);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mobileDrawer.classList.contains("open")) {
      setDrawer(false);
      mobileMenuBtn.focus();
    }
  });

  accessForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("fName").value.trim();
    const email = document.getElementById("fEmail").value.trim();
    const href = `mailto:jensencuda@gmail.com?subject=${encodeURIComponent("[KANON Private Access] " + name)}&body=${encodeURIComponent("Name: " + name + "\nEmail: " + email)}`;
    accessTitle.textContent = "Ready to send.";
    accessDesc.textContent = `${name}，请在邮件应用中确认并发送，预约尚未提交。`;
    accessMailLink.setAttribute("href", href);
    accessForm.style.display = "none";
    accessConfirm.style.display = "block";
    accessMailLink.focus();
  });

  const preview = document.getElementById("preview");
  document.getElementById("previewLink").addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || !preview.showModal) return;
    event.preventDefault();
    preview.querySelector("img").src = event.currentTarget.href;
    preview.showModal();
    preview.scrollTo(0,0);
  });
  preview.addEventListener("click", event => {
    if (event.target === preview) preview.close();
  });
  motionPreference.addEventListener("change", () => {
    reduced = motionPreference.matches;
    cancelAnimationFrame(silkRaf);
    silkActive = false;
    heroImg.style.transform = "";
    heroContent.style.transform = "";
    heroContent.style.opacity = "";
    lightMatrix.style.transform = "";
    resize();
    onScroll();
  });
  resize();
  scheduleSilk();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncTabBar);
  }
})();
