/* Marco redimensionable para demos: <div data-resizer data-resizer-label="…">contenido</div>
   - Deslizador (accesible por teclado) y tirador lateral cambian solo el ancho de ese marco.
   - Si el ancho pedido no cabe en pantalla, el contenido se compone a su ancho real y se
     muestra a escala, así un teléfono también recorre el rango completo.
   - Emite "resizer:change" (burbujea) tras cada cambio. Sin JS, el contenido ocupa el 100%. */
(() => {
  const STEP = 0.25; // rem
  const rootPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  document.querySelectorAll("[data-resizer]").forEach((host, index) => {
    const min = Number(host.dataset.resizerMin) || 16;
    const max = Number(host.dataset.resizerMax) || 48;
    const initial = Number(host.dataset.resizerInitial) || max;
    const id = `resizer-${index + 1}`;

    const frame = document.createElement("div");
    frame.className = "resizer-frame";
    frame.append(...host.childNodes);
    host.innerHTML = `
      <div class="resizer-bar">
        <label class="type-sm" for="${id}">${host.dataset.resizerLabel || "Ancho del contenedor"}</label>
        <input id="${id}" type="range" min="${min}" max="${max}" step="${STEP}" />
        <output class="type-xs mono" for="${id}"></output>
      </div>
      <div class="resizer-viewport"><div class="resizer-handle" aria-hidden="true"></div></div>`;
    host.classList.add("is-ready");

    const input = host.querySelector("input");
    const output = host.querySelector("output");
    const viewport = host.querySelector(".resizer-viewport");
    const handle = host.querySelector(".resizer-handle");
    viewport.prepend(frame);

    let width = initial;
    let scale = 1;
    let touched = false;

    const available = () => viewport.clientWidth - handle.offsetWidth;
    const syncHeight = () => { viewport.style.height = `${Math.ceil(frame.offsetHeight * scale)}px`; };

    function render() {
      const rem = rootPx();
      const px = width * rem;
      scale = Math.min(1, available() / px);
      frame.style.width = `${px}px`;
      frame.style.transform = scale < 1 ? `scale(${scale})` : "";
      handle.style.insetInlineStart = `${px * scale}px`;
      input.value = width;
      const text = `${Math.round(px)}px · ${width}rem`;
      input.setAttribute("aria-valuetext", text);
      output.textContent = scale < 0.995 ? `${text} · vista al ${Math.round(scale * 100)}%` : text;
      syncHeight();
      host.dispatchEvent(new CustomEvent("resizer:change", { bubbles: true }));
    }

    function setWidth(rem) {
      width = Math.min(max, Math.max(min, Math.round(rem / STEP) * STEP));
      render();
    }

    // Hasta que se toque, se ajusta a lo que cabe para no empezar a escala reducida
    function fit() {
      setWidth(touched ? width : Math.min(initial, Math.floor(available() / rootPx() / STEP) * STEP));
    }

    input.addEventListener("input", () => {
      touched = true;
      setWidth(Number(input.value));
    });

    let drag = null;
    handle.addEventListener("pointerdown", (ev) => {
      touched = true;
      drag = { x: ev.clientX, width, scale };
      handle.setPointerCapture(ev.pointerId);
      host.classList.add("is-dragging");
      ev.preventDefault();
    });
    handle.addEventListener("pointermove", (ev) => {
      if (drag) setWidth(drag.width + (ev.clientX - drag.x) / drag.scale / rootPx());
    });
    const endDrag = () => {
      drag = null;
      host.classList.remove("is-dragging");
    };
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);

    let lastAvailable = 0;
    new ResizeObserver(() => {
      if (viewport.clientWidth === lastAvailable) return;
      lastAvailable = viewport.clientWidth;
      requestAnimationFrame(fit);
    }).observe(viewport);
    new ResizeObserver(() => requestAnimationFrame(syncHeight)).observe(frame);
    fit();
  });
})();
