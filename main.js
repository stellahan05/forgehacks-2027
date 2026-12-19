const motion = matchMedia("(prefers-reduced-motion: reduce)");

// Track the light within the stationary link, independent of the scaling logo.

for (const link of document.querySelectorAll(".brand-link")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType === "touch") return;
    link.style.setProperty("--light-x", event.offsetX + "px");
    link.style.setProperty("--light-y", event.offsetY + "px");
  });
}

// Plot the actual panel edges when they enter the viewport. Content stays readable
// during the drawing, and the original borders take over after the last stroke.
if (!motion.matches && "IntersectionObserver" in window) {
  const drawingObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.dataset.draft = "drawing";
      drawingObserver.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -9% 0px", threshold: 0 });

  const edges = [
    [".sponsor-roster, .prize-grid", "M0 100 V0 H100"],
    [".brand-link, .prize-grid article", "M100 0 V100 H0"],
    [".timetable", "M0 0 H100 V100 H0 Z"],
    [".resources div, .schedule-day li + li, .faq-list details + details, #partners", "M0 0 H100"],
    [".faq-list", "M0 0 H100 M0 100 H100"]
  ];
  const svgNamespace = "http://www.w3.org/2000/svg";

  for (const [selector, outline] of edges) {
    for (const [index, panel] of [...document.querySelectorAll(selector)].entries()) {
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
      panel.style.setProperty("--draft-delay", `${index % 4 * 85}ms`);
      panel.dataset.draft = "pending";
      path.addEventListener("animationend", event => {
        if (event.animationName !== "plot-outline") return;
        panel.dataset.draft = "complete";
        drawing.remove();
      });
      drawingObserver.observe(panel);
    }
  }

  for (const illustration of document.querySelectorAll(".assembly, .event-reminder")) {
    illustration.dataset.draft = "pending";
    illustration.addEventListener("animationend", event => {
      if (["plot-assembly", "plot-beam", "plot-mark"].includes(event.animationName)) {
        illustration.dataset.draft = "complete";
      }
    });
    drawingObserver.observe(illustration);
  }

  function revealAll() {
    if (!motion.matches) return;
    drawingObserver.disconnect();
    for (const element of document.querySelectorAll("[data-draft]")) {
      element.dataset.draft = "complete";
    }
    document.querySelectorAll(".draft-outline").forEach(drawing => drawing.remove());
  }
  motion.addEventListener("change", revealAll);
}
