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
      const e = parseFloat(getComputedStyle(inner).getPropertyValue("--_e")) || 0;
      const fs = parseFloat(getComputedStyle(h).fontSize).toFixed(1);
      return `${el.offsetWidth}px · --_e ${(e * 100).toFixed(0)}% · .type-h2 ${fs}px`;
    };
    nestedOuterStat.textContent = readBox(nestedOuter);
    nestedInnerStat.textContent = readBox(nestedInner);
  }

  /* ========================================================================
     3. Espécimen vivo de tipografía, Variable Fonts y espacio
     ======================================================================== */
  const specimenRows = Array.from(document.querySelectorAll("[data-specimen-role]"));
  const spaceRows = Array.from(document.querySelectorAll("[data-space-token]"));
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
      out.innerHTML = [`${fs.toFixed(1)}px`, `lh ${lh}`, `ls ${lsEm}em`]
        .map((part) => `<span class="no-break">${part}</span>`)
        .join(" · ");
    });
  }

  function updateSpaceVisualizer() {
    spaceRows.forEach((row) => {
      const bar = row.querySelector(".space-bar");
      const out = row.querySelector(".space-px");
      if (!bar || !out) return;
      const px = parseFloat(getComputedStyle(bar).width);
      out.textContent = `${px.toFixed(1)}px`;
    });
  }

  function updateVfDemo() {
    const inner = vfDemo.firstElementChild;
    const csInner = getComputedStyle(inner);
    const csSample = getComputedStyle(vfSample);
    const e = parseFloat(csInner.getPropertyValue("--_e")) || 0;
    const wght = Math.round(parseFloat(csSample.fontWeight) || 400);
    const opsz = Math.round(Math.min(72, Math.max(6, parseFloat(csSample.fontSize)))); // eje de Newsreader: 6–72
    const fs = parseFloat(csSample.fontSize).toFixed(1);
    vfReadout.innerHTML = `
      <span>--_e <strong>${(e * 100).toFixed(0)}%</strong></span>
      <span>font-size <strong>${fs}px</strong></span>
      <span>wght <strong>${wght}</strong></span>
      <span>opsz <strong>${opsz}</strong></span>
    `;
  }

  /* ========================================================================
     4. Soporte de .type-trim y Calibrador interactivo por fuente
     ======================================================================== */
  const trimSupportBadge = document.getElementById("trim-support-badge");
  if (trimSupportBadge) {
    const supportsTrim =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("text-box-trim", "trim-both");
    trimSupportBadge.textContent = supportsTrim
      ? "Soportado en este navegador (text-box-trim activo)"
      : "Tu navegador aún no soporta text-box-trim (degrada sin romper)";
    if (supportsTrim) {
      trimSupportBadge.style.color = "var(--sage)";
    }
  }

  const CAL_PRESETS = {
    jakarta: {
      font: '"Plus Jakarta Sans", system-ui, sans-serif',
      profile: "grotesque",
    },
    newsreader: {
      font: '"Newsreader", Georgia, serif',
      profile: "serif",
    },
    georgia: {
      font: 'Georgia, "Times New Roman", serif',
      profile: "serif",
    },
    system: {
      font: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      profile: "grotesque",
    },
    condensed: {
      font: '"Arial Narrow", "Roboto Condensed", system-ui, sans-serif',
      profile: "condensed",
    },
  };

  const CAL_PROFILES = {
    grotesque: {
      bodyLh: [1.60, 1.50],
      displayLh: [1.15, 1.02],
      displayLs: ["-0.015em", "-0.04em"],
      h1Lh: [1.20, 1.08],
      h1Ls: ["-0.01em", "-0.03em"],
      xsLs: ["0.02em", "0.01em"],
    },
    humanist: {
      bodyLh: [1.62, 1.52],
      displayLh: [1.12, 1.02],
      displayLs: ["-0.01em", "-0.025em"],
      h1Lh: [1.18, 1.08],
      h1Ls: ["-0.005em", "-0.02em"],
      xsLs: ["0.025em", "0.015em"],
    },
    serif: {
      bodyLh: [1.56, 1.48],
      displayLh: [1.08, 0.98],
      displayLs: ["-0.01em", "-0.02em"],
      h1Lh: [1.14, 1.04],
      h1Ls: ["-0.005em", "-0.015em"],
      xsLs: ["0.02em", "0.01em"],
    },
    condensed: {
      bodyLh: [1.52, 1.44],
      displayLh: [0.90, 0.84],
      displayLs: ["-0.005em", "-0.01em"],
      h1Lh: [0.96, 0.88],
      h1Ls: ["0em", "-0.01em"],
      xsLs: ["0.03em", "0.02em"],
    },
  };

  const calPresetBtns = Array.from(document.querySelectorAll("[data-cal-preset]"));
  const calFontInput = document.getElementById("cal-font-input");
  const calProfileSelect = document.getElementById("cal-profile-select");
  const calPreviewHost = document.getElementById("cal-preview-host");
  const calPreview = document.getElementById("cal-preview");
  const calCompareToggle = document.getElementById("cal-compare-toggle");
  const calProbe = document.getElementById("cal-probe");
  const calXheightBadge = document.getElementById("cal-xheight-badge");
  const calMetricXh = document.getElementById("cal-metric-xh");
  const calMetricBase = document.getElementById("cal-metric-base");
  const calMetricBodyLh = document.getElementById("cal-metric-body-lh");
  const calMetricDisplay = document.getElementById("cal-metric-display");
  const calCodeOutput = document.getElementById("cal-code-output");

  let calApplied = true;

  function roundToPxRem(remVal) {
    // Redondea al múltiplo de 1px (1/16rem) más cercano dentro de un rango seguro
    const clamped = Math.min(1.25, Math.max(0.9375, remVal));
    const px = Math.round(clamped * 16);
    const rem = px / 16;
    return { px, rem, label: `${Number(rem.toFixed(4))}rem` };
  }

  function updateFontCalibrator() {
    if (!calFontInput || !calProbe || !calPreviewHost) return;

    const fontFamily = calFontInput.value.trim() || "system-ui, sans-serif";
    const profileKey = calProfileSelect.value || "grotesque";
    const profile = CAL_PROFILES[profileKey] || CAL_PROFILES.grotesque;

    // Medir 1ex / 1em real del navegador para la fuente elegida
    calProbe.style.fontFamily = fontFamily;
    const measuredEx = calProbe.getBoundingClientRect().height;
    const xHeight = measuredEx > 10 && measuredEx < 95 ? measuredEx / 100 : 0.52;

    // Fórmula óptica: compensa contra referencia neutra 0.52
    const rawBaseMin = 1 * (0.52 / xHeight);
    const baseMin = roundToPxRem(rawBaseMin);
    const baseMax = roundToPxRem(baseMin.rem + 0.125); // +2px en max-w

    // Ajuste ligero de leading en cuerpo si el x-height es muy alto (> 0.54)
    const lhBump = xHeight > 0.54 ? 0.04 : xHeight < 0.46 ? -0.02 : 0;
    const bodyLhMin = (profile.bodyLh[0] + lhBump).toFixed(2);
    const bodyLhMax = (profile.bodyLh[1] + lhBump).toFixed(2);

    calXheightBadge.textContent = `x-height medido: ${xHeight.toFixed(3)}`;
    calMetricXh.textContent = xHeight.toFixed(3);
    calMetricBase.textContent = `${baseMin.label} → ${baseMax.label} (${baseMin.px}px → ${baseMax.px}px)`;
    calMetricBodyLh.textContent = `${bodyLhMin} → ${bodyLhMax}`;
    calMetricDisplay.textContent = `${profile.displayLh[0]} → ${profile.displayLh[1]} · ${profile.displayLs[1]}`;

    // Aplicar a la vista previa en vivo
    calPreview.style.setProperty("--cal-font", fontFamily);
    if (calApplied) {
      calPreviewHost.style.setProperty("--type-base-min", baseMin.label);
      calPreviewHost.style.setProperty("--type-base-max", baseMax.label);
      calPreviewHost.style.setProperty("--type-base-lh-min", bodyLhMin);
      calPreviewHost.style.setProperty("--type-base-lh-max", bodyLhMax);
      calPreviewHost.style.setProperty("--type-2xl-lh-min", String(profile.h1Lh[0]));
      calPreviewHost.style.setProperty("--type-2xl-lh-max", String(profile.h1Lh[1]));
      calPreviewHost.style.setProperty("--type-2xl-ls-min", profile.h1Ls[0]);
      calPreviewHost.style.setProperty("--type-2xl-ls-max", profile.h1Ls[1]);
    } else {
      [
        "--type-base-min",
        "--type-base-max",
        "--type-base-lh-min",
        "--type-base-lh-max",
        "--type-2xl-lh-min",
        "--type-2xl-lh-max",
        "--type-2xl-ls-min",
        "--type-2xl-ls-max",
      ].forEach((prop) => calPreviewHost.style.removeProperty(prop));
    }

    // Generar snippet listo para copiar
    const snippet = [
      `/* Calibración óptica para ${fontFamily} (x-height ≈ ${xHeight.toFixed(2)}) */`,
      `:root {`,
      `  --type-base-min: ${baseMin.label};    /* ${baseMin.px}px */`,
      `  --type-base-max: ${baseMax.label};  /* ${baseMax.px}px */`,
      ``,
      `  --type-base-lh-min: ${bodyLhMin};`,
      `  --type-base-lh-max: ${bodyLhMax};`,
      ``,
      `  --type-3xl-lh-min: ${profile.displayLh[0].toFixed(2)};`,
      `  --type-3xl-lh-max: ${profile.displayLh[1].toFixed(2)};`,
      `  --type-3xl-ls-min: ${profile.displayLs[0]};`,
      `  --type-3xl-ls-max: ${profile.displayLs[1]};`,
      ``,
      `  --type-2xl-lh-min: ${profile.h1Lh[0].toFixed(2)};`,
      `  --type-2xl-lh-max: ${profile.h1Lh[1].toFixed(2)};`,
      `  --type-2xl-ls-min: ${profile.h1Ls[0]};`,
      `  --type-2xl-ls-max: ${profile.h1Ls[1]};`,
      ``,
      `  --type-xs-ls-min: ${profile.xsLs[0]};`,
      `  --type-xs-ls-max: ${profile.xsLs[1]};`,
      `}`,
    ].join("\n");

    calCodeOutput.textContent = snippet;
  }

  calPresetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = CAL_PRESETS[btn.dataset.calPreset];
      if (!preset) return;
      calPresetBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      calFontInput.value = preset.font;
      calProfileSelect.value = preset.profile;
      updateFontCalibrator();
    });
  });

  if (calFontInput) {
    calFontInput.addEventListener("input", () => {
      calPresetBtns.forEach((b) => b.setAttribute("aria-pressed", "false"));
      updateFontCalibrator();
    });
  }

  if (calProfileSelect) {
    calProfileSelect.addEventListener("change", updateFontCalibrator);
  }

  if (calCompareToggle) {
    calCompareToggle.addEventListener("click", () => {
      calApplied = !calApplied;
      calCompareToggle.setAttribute("aria-pressed", String(calApplied));
      calCompareToggle.textContent = calApplied
        ? "Aplicando calibración"
        : "Mostrando defaults (sin calibrar)";
      updateFontCalibrator();
    });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateFontCalibrator);
  }

  /* ========================================================================
     5. Demo en vivo de .grid-fluid y --grid-min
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
  let syncFrame = 0;
  function syncAll() {
    cancelAnimationFrame(syncFrame);
    syncFrame = requestAnimationFrame(() => {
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

  document.addEventListener("resizer:change", syncAll);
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

  /* ========================================================================
     8. Tablas: etiquetas y roles para la vista en fichas (contenedor estrecho)
     ======================================================================== */
  document.querySelectorAll(".ref-table").forEach((table) => {
    const heads = Array.from(table.querySelectorAll("th"));
    const labels = heads.map((th) => th.textContent.trim());
    table.setAttribute("role", "table");
    table.querySelectorAll("thead, tbody").forEach((el) => el.setAttribute("role", "rowgroup"));
    table.querySelectorAll("tr").forEach((el) => el.setAttribute("role", "row"));
    heads.forEach((el) => el.setAttribute("role", "columnheader"));
    table.querySelectorAll("tbody tr").forEach((row) =>
      Array.from(row.cells).forEach((td, i) => {
        td.setAttribute("role", "cell");
        td.dataset.label = labels[i] || "";
      })
    );
  });

  // Código en línea corto: no se parte por sus guiones (los largos sí pueden)
  document.querySelectorAll(":not(pre) > code").forEach((code) => {
    if (code.textContent.length <= 28) code.classList.add("no-break");
  });
  document.querySelectorAll(".ref-table td.mono").forEach((td) => {
    if (td.textContent.length <= 20) td.classList.add("no-break");
  });

  // Inicialización
  renderCurveChart();
  updateGridMin();
  updateFontCalibrator();
  syncAll();
})();
