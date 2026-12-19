const motion = matchMedia("(prefers-reduced-motion: reduce)");

// Track the light within the stationary link, independent of the scaling logo.

for (const link of document.querySelectorAll(".brand-link")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType === "touch") return;
    link.style.setProperty("--light-x", event.offsetX + "px");
    link.style.setProperty("--light-y", event.offsetY + "px");
  });
}

// One scroll position corresponds to one drafting state, in either direction.
// Finish borders within the bottom fifth of the viewport. BizBot keeps its longer draw.
if (!motion.matches) {
  const drawings = [];

  const edges = [
    [".sponsor-roster", "M0 100 V0 H100"],
    [".brand-link", "M100 0 V100 H0"],
    [".timetable", "M0 0 H100 V100 H0 Z"],
    [".resources div, .schedule-day li + li, .faq-list details + details", "M0 0 H100"],
    [".faq-list", "M0 0 H100 M0 100 H100"]
  ];
  const svgNamespace = "http://www.w3.org/2000/svg";

  for (const [selector, outline] of edges) {
    for (const panel of document.querySelectorAll(selector)) {
      const drawing = document.createElementNS(svgNamespace, "svg");
      drawing.setAttribute("viewBox", "0 0 100 100");
      drawing.setAttribute("preserveAspectRatio", "none");
      drawing.setAttribute("aria-hidden", "true");
      drawing.classList.add("draft-outline");

      const path = document.createElementNS(svgNamespace, "path");
      path.setAttribute("d", outline);
      path.setAttribute("pathLength", "1");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      drawing.append(path);
      // A closed FAQ only renders its summary, including its drafting line.
      const drawingHost = panel.matches("details") ? panel.querySelector("summary") : panel;
      drawingHost.append(drawing);
      panel.dataset.draft = "scrub";
      drawings.push(panel);
    }
  }

  for (const illustration of document.querySelectorAll(".assembly, .event-reminder")) {
    illustration.dataset.draft = "scrub";
    drawings.push(illustration);
  }

  // Draw the real vector geometry, sequencing the components and their strokes.
  // Existing patterned strokes retain their original dash patterns.
  const components = document.querySelectorAll(".bizbot > g");
  for (const [componentIndex, component] of [...components].entries()) {
    const lines = component.querySelectorAll("path, circle, rect, line, polyline, polygon, use");
    for (const [lineIndex, line] of [...lines].entries()) {
      const start = componentIndex * .095 + lineIndex / Math.max(1, lines.length) * .30;
      line.style.setProperty("--line-start", start.toFixed(3));
      if (line.localName === "use" || line.closest("[stroke-dasharray]")) {
        line.classList.add("draft-detail");
      } else {
        if (!line.hasAttribute("pathLength")) line.setAttribute("pathLength", "1");
        line.classList.add("draft-stroke");
      }
    }
  }

  let scheduled = false;
  function updateDrawings() {
    scheduled = false;
    const height = window.innerHeight;
    const atEnd = window.scrollY + height >= document.documentElement.scrollHeight - 2;
    const progress = drawings.map(element => {
      const top = element.getBoundingClientRect().top;
      const start = height * 1.18;
      const finish = height * (element.classList.contains("assembly") ? 0.43 : 0.8);
      return motion.matches || (atEnd && top < height) ? 1 : Math.max(0, Math.min(1, (start - top) / (start - finish)));
    });
    drawings.forEach((element, index) => {
      const value = progress[index];
      element.style.setProperty("--draft-progress", value.toFixed(4));
      element.dataset.draftComplete = String(value >= 1);
    });
  }
  function scheduleDrawings() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(updateDrawings);
  }
  window.addEventListener("scroll", scheduleDrawings, { passive: true });
  window.addEventListener("resize", scheduleDrawings, { passive: true });
  window.addEventListener("load", scheduleDrawings);
  const layout = new ResizeObserver(scheduleDrawings);
  layout.observe(document.body);
  document.fonts?.ready.then(scheduleDrawings);
  motion.addEventListener("change", scheduleDrawings);
  updateDrawings();
}
