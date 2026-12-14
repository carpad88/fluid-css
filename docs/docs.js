(() => {
  const htmlEl = document.documentElement;
  const globalCurveSelect = document.getElementById("global-curve");
  const dockStat = document.getElementById("dock-stat");
  const xrayBtn = document.getElementById("xray-toggle");

  // Curvas matemáticas exactas (espejo de fluid.engine.css para el gráfico SVG)
  const CURVES = {
    editorial: {
      formula: "1 - (1 - t)^1.65",
      fn: (t) => 1 - Math.pow(1 - t, 1.65),
    },
    linear: {
      formula: "t  (power: 1)",
      fn: (t) => t,
    },
    "ease-out": {
      formula: "1 - (1 - t)^2.4",
      fn: (t) => 1 - Math.pow(1 - t, 2.4),
    },
    "ease-in": {
      formula: "t^2.2",
      fn: (t) => Math.pow(t, 2.2),
    },
    "ease-in-out": {
      formula: "t²(3 - 2t)",
      fn: (t) => t * t * (3 - 2 * t),
    },
    dramatic: {
      formula: "t³(t(6t - 15) + 10)",
      fn: (t) => t * t * t * (t * (t * 6 - 15) + 10),
    },
  };

  /* ========================================================================
     1. Gráfico SVG interactivo de curvas
     ======================================================================== */
  const curveBtns = Array.from(document.querySelectorAll("[data-curve-pick]"));
  const curveSlider = document.getElementById("curve-t-slider");
  const curveTValue = document.getElementById("curve-t-value");
  const curveFormulaLabel = document.getElementById("curve-formula-label");
  const curvePath = document.getElementById("curve-path");
  const curveDot = document.getElementById("curve-dot");
  const curveDotLinear = document.getElementById("curve-dot-linear");
  const curveGuideX = document.getElementById("curve-guide-x");
  const curveGuideY = document.getElementById("curve-guide-y");
  const readoutCurveName = document.getElementById("readout-curve-name");
  const readoutCurvePx = document.getElementById("readout-curve-px");
  const readoutCurveT = document.getElementById("readout-curve-t");
  const readoutCurveE = document.getElementById("readout-curve-e");
  const readoutCurveDelta = document.getElementById("readout-curve-delta");

  let activeChartCurve = "editorial";

  function renderCurveChart() {
    const curve = CURVES[activeChartCurve] || CURVES.editorial;
    const t = Number(curveSlider.value) / 100;
    const e = curve.fn(t);

    // Coordenadas SVG del área de trazado
    const x0 = 42;
    const w = 296;
    const yBottom = 182;
    const h = 164;

    const pts = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const st = i / steps;
      const se = curve.fn(st);
      const sx = (x0 + st * w).toFixed(1);
      const sy = (yBottom - se * h).toFixed(1);
      pts.push(`${i === 0 ? "M" : "L"} ${sx} ${sy}`);
    }
    curvePath.setAttribute("d", pts.join(" "));

    const cx = (x0 + t * w).toFixed(1);
    const cy = (yBottom - e * h).toFixed(1);
    const cyLin = (yBottom - t * h).toFixed(1);

    curveDot.setAttribute("cx", cx);
    curveDot.setAttribute("cy", cy);
    curveDotLinear.setAttribute("cx", cx);
    curveDotLinear.setAttribute("cy", cyLin);
    curveGuideX.setAttribute("x1", cx);
    curveGuideX.setAttribute("x2", cx);
    curveGuideX.setAttribute("y2", cy);
    curveGuideY.setAttribute("x2", cx);
    curveGuideY.setAttribute("y1", cy);
    curveGuideY.setAttribute("y2", cy);

    // Lecturas numéricas
    const remW = 20 + t * 60; // 20rem -> 80rem
    const pxW = Math.round(remW * 16);
    const deltaPP = (e - t) * 100;

    curveTValue.textContent = `t = ${t.toFixed(2)}`;
    curveFormulaLabel.textContent = curve.formula;
    readoutCurveName.textContent = activeChartCurve;
    readoutCurvePx.textContent = `${pxW}px (${remW.toFixed(1)}rem)`;
    readoutCurveT.textContent = `${(t * 100).toFixed(1)}%`;
    readoutCurveE.textContent = `${(e * 100).toFixed(1)}%`;
    readoutCurveDelta.textContent = `${deltaPP >= 0 ? "+" : ""}${deltaPP.toFixed(1)} pp`;
  }

  curveBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeChartCurve = btn.dataset.curvePick;
      curveBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      renderCurveChart();
    });
  });

  curveSlider.addEventListener("input", renderCurveChart);

  /* ========================================================================
     2. Comparador interactivo [data-fluid] (Curva vs Lineal) y anidado
     ======================================================================== */
  const compSlider = document.getElementById("comp-slider");
  const compWidthLabel = document.getElementById("comp-width-label");
  const demoCurved = document.getElementById("demo-curved");
  const demoLinear = document.getElementById("demo-linear");
  const demoCurvedReadout = document.getElementById("demo-curved-readout");
  const demoLinearReadout = document.getElementById("demo-linear-readout");
  const nestedOuter = document.getElementById("nested-outer");
  const nestedInner = document.getElementById("nested-inner");
  const nestedOuterStat = document.getElementById("nested-outer-stat");
  const nestedInnerStat = document.getElementById("nested-inner-stat");

  function writeCardTelemetry(cardEl, outEl, label) {
    const inner = cardEl.firstElementChild;
    const h = inner.querySelector(".type-h2");
    const csInner = getComputedStyle(inner);
    const csH = getComputedStyle(h);
    const e = parseFloat(csInner.getPropertyValue("--_e")) || 0;
    const fs = parseFloat(csH.fontSize).toFixed(1);
    const lhRatio = (parseFloat(csH.lineHeight) / parseFloat(csH.fontSize)).toFixed(2);
    const pad = parseFloat(csInner.paddingTop).toFixed(0);

    outEl.innerHTML = `
      <span>${label}</span>
      <span>--_e <strong>${(e * 100).toFixed(0)}%</strong></span>
      <span>h2 <strong>${fs}px / ${lhRatio}</strong></span>
      <span>pad <strong>${pad}px</strong></span>
    `;
  }

  function updateNestedTelemetry() {
    const readBox = (el) => {
      const inner = el.firstElementChild;
      const h = inner.querySelector(".type-h2");
      const rect = el.getBoundingClientRect();
      const e = parseFloat(getComputedStyle(inner).getPropertyValue("--_e")) || 0;
      const fs = parseFloat(getComputedStyle(h).fontSize).toFixed(1);
      return `${Math.round(rect.width)}px · --_e ${(e * 100).toFixed(0)}% · .type-h2 ${fs}px`;
    };
    nestedOuterStat.textContent = readBox(nestedOuter);
    nestedInnerStat.textContent = readBox(nestedInner);
  }

  /* ========================================================================
     3. Espécimen vivo de tipografía, Variable Fonts y espacio
     ======================================================================== */
  const specimenRows = Array.from(document.querySelectorAll("[data-specimen-role]"));
  const spaceRows = Array.from(document.querySelectorAll("[data-space-token]"));
  const vfSlider = document.getElementById("vf-slider");
  const vfWidthLabel = document.getElementById("vf-width-label");
  const vfDemo = document.getElementById("vf-demo");
  const vfSample = document.getElementById("vf-sample");
  const vfReadout = document.getElementById("vf-readout");

  function updateTypeSpecimens() {
    specimenRows.forEach((row) => {
      const role = row.dataset.specimenRole;
      const sample = row.querySelector(role);
      const out = row.querySelector("[data-live-metrics]");
      if (!sample || !out) return;
      const cs = getComputedStyle(sample);
      const fs = parseFloat(cs.fontSize);
      const lh = (parseFloat(cs.lineHeight) / fs).toFixed(2);
      const lsPx = cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing);
      const lsEm = (lsPx / fs).toFixed(3).replace(/\.?0+$/, "") || "0";
      out.textContent = `${fs.toFixed(1)}px · lh ${lh} · ls ${lsEm}em`;
    });
  }

  function updateSpaceVisualizer() {
    spaceRows.forEach((row) => {
      const bar = row.querySelector(".space-bar");
      const out = row.querySelector(".space-px");
      if (!bar || !out) return;
      const px = bar.getBoundingClientRect().width;
      out.textContent = `${px.toFixed(1)}px`;
    });
  }

  function updateVfDemo() {
    const px = Number(vfSlider.value);
    vfWidthLabel.textContent = `${px}px (${(px / 16).toFixed(1)}rem)`;
    vfDemo.style.setProperty("--demo-width", `${px}px`);

    requestAnimationFrame(() => {
      const inner = vfDemo.firstElementChild;
      const csInner = getComputedStyle(inner);
      const csSample = getComputedStyle(vfSample);
      const e = parseFloat(csInner.getPropertyValue("--_e")) || 0;
      const wght = Math.round(parseFloat(csSample.fontWeight) || 400);
      const opsz = Math.round(16 + (72 - 16) * e);
      const fs = parseFloat(csSample.fontSize).toFixed(1);
      vfReadout.innerHTML = `
        <span>--_e <strong>${(e * 100).toFixed(0)}%</strong></span>
        <span>font-size <strong>${fs}px</strong></span>
        <span>wght <strong>${wght}</strong></span>
        <span>opsz <strong>${opsz}</strong></span>
      `;
    });
  }

  /* ========================================================================
     4. Demo en vivo de .grid-fluid y --grid-min
     ======================================================================== */
  const gridMinSlider = document.getElementById("grid-min-slider");
  const gridMinLabel = document.getElementById("grid-min-label");
  const gridFluidDemo = document.getElementById("grid-fluid-demo");

  function updateGridMin() {
    const rem = Number(gridMinSlider.value);
    gridMinLabel.textContent = `--grid-min: ${rem}rem (${rem * 16}px)`;
    gridFluidDemo.style.setProperty("--grid-min", `${rem}rem`);
  }

  gridMinSlider.addEventListener("input", updateGridMin);

  /* ========================================================================
     5. Sincronización global (Dock + Resize + Cambio de curva)
     ======================================================================== */
  function syncAll() {
    const px = Number(compSlider.value);
    compWidthLabel.textContent = `${px}px (${(px / 16).toFixed(1)}rem)`;
    demoCurved.style.setProperty("--demo-width", `${px}px`);
    demoLinear.style.setProperty("--demo-width", `${px}px`);

    requestAnimationFrame(() => {
      const rootCs = getComputedStyle(htmlEl);
      const rootE = parseFloat(rootCs.getPropertyValue("--_e")) || 0;
      dockStat.textContent = `${window.innerWidth}px · --_e ${(rootE * 100).toFixed(0)}%`;

      writeCardTelemetry(demoCurved, demoCurvedReadout, globalCurveSelect.value);
      writeCardTelemetry(demoLinear, demoLinearReadout, "linear");
      updateNestedTelemetry();
      updateTypeSpecimens();
      updateSpaceVisualizer();
      updateVfDemo();
    });
  }

  globalCurveSelect.addEventListener("change", () => {
    const val = globalCurveSelect.value;
    htmlEl.setAttribute("data-curve", val);

    // Sincroniza también el gráfico de curvas con la elección global
    if (CURVES[val]) {
      activeChartCurve = val;
      curveBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.curvePick === val))
      );
      renderCurveChart();
    }
    syncAll();
  });

  xrayBtn.addEventListener("click", () => {
    const active = document.body.classList.toggle("xray");
    xrayBtn.setAttribute("aria-pressed", String(active));
  });

  compSlider.addEventListener("input", syncAll);
  vfSlider.addEventListener("input", updateVfDemo);
  window.addEventListener("resize", syncAll);

  /* ========================================================================
     6. Botones de copiar código
     ======================================================================== */
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const block = btn.closest(".code-block");
      const code = block?.querySelector("pre code")?.textContent || "";
      try {
        await navigator.clipboard.writeText(code.trim());
        btn.textContent = "Copiado";
        btn.dataset.copied = "true";
        setTimeout(() => {
          btn.textContent = "Copiar";
          delete btn.dataset.copied;
        }, 1600);
      } catch {
        btn.textContent = "Selecciona manualmente";
        setTimeout(() => {
          btn.textContent = "Copiar";
        }, 1800);
      }
    });
  });

  /* ========================================================================
     7. Navegación móvil (drawer) + Scrollspy del índice
     ======================================================================== */
  const menuToggle = document.getElementById("menu-toggle");
  const sidebar = document.getElementById("docs-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const tocLinks = Array.from(document.querySelectorAll(".toc-link"));

  function setMenuOpen(open) {
    sidebar.dataset.open = String(open);
    backdrop.dataset.open = String(open);
    menuToggle.setAttribute("aria-expanded", String(open));
  }

  menuToggle.addEventListener("click", () => {
    setMenuOpen(sidebar.dataset.open !== "true");
  });

  backdrop.addEventListener("click", () => setMenuOpen(false));
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && sidebar.dataset.open === "true") {
      setMenuOpen(false);
    }
  });

  tocLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (sidebar.dataset.open === "true") setMenuOpen(false);
    });
  });

  const sections = tocLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (!visible.length) return;
        const id = `#${visible[0].target.id}`;
        tocLinks.forEach((link) => {
          if (link.getAttribute("href") === id) {
            link.setAttribute("aria-current", "location");
          } else {
            link.removeAttribute("aria-current");
          }
        });
      },
      { rootMargin: "-12% 0px -70% 0px", threshold: 0 }
    );
    sections.forEach((sec) => observer.observe(sec));
  }

  // Inicialización
  renderCurveChart();
  updateGridMin();
  syncAll();
})();
