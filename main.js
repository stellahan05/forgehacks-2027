const motion = matchMedia("(prefers-reduced-motion: reduce)");

// The background moves at a fraction of the page's speed, giving it depth.
const blueprintField = document.querySelector(".blueprint-field");
if (blueprintField) {
  let gridFrame = 0;
  function positionGrid() {
    gridFrame = 0;
    const scroll = motion.matches ? 0 : window.scrollY;
    // Both minor and major lines repeat every 200px, so wrapping is seamless.
    blueprintField.style.setProperty("--grid-travel", `${-(scroll * .3) % 200}px`);
    blueprintField.style.setProperty("--grid-side", `${(scroll * .075) % 200}px`);
  }
  function scheduleGrid() {
    if (!gridFrame) gridFrame = requestAnimationFrame(positionGrid);
  }
  window.addEventListener("scroll", scheduleGrid, { passive: true });
  motion.addEventListener("change", scheduleGrid);
  positionGrid();
}

// A short cooling trace follows the pointer and disappears when it stops.
(() => {
  const canvas = document.createElement("canvas");
  canvas.className = "cursor-laser";
  canvas.setAttribute("aria-hidden", "true");
  const pen = canvas.getContext("2d");
  if (!pen) return;

  const lifetime = 420;
  let segments = [];
  let previous = null;
  let frame = 0;

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * scale);
    canvas.height = Math.round(window.innerHeight * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.lineCap = "round";
    pen.lineJoin = "round";
  }

  function render(now) {
    frame = 0;
    pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
    segments = segments.filter(segment => now - segment.time < lifetime);
    for (const segment of segments) {
      const heat = 1 - (now - segment.time) / lifetime;
      const alpha = heat * heat;
      pen.beginPath();
      pen.moveTo(segment.from.x, segment.from.y);
      pen.lineTo(segment.to.x, segment.to.y);
      // Soft red heat around a narrow, brighter cutting line.
      pen.strokeStyle = `rgba(255, 42, 28, ${alpha * .18})`;
      pen.lineWidth = 4.5;
      pen.stroke();
      pen.strokeStyle = `rgba(255, 116, 83, ${alpha * .82})`;
      pen.lineWidth = .8 + 1.1 * heat;
      pen.stroke();
    }
    if (segments.length) frame = requestAnimationFrame(render);
  }

  function move(event) {
    if (motion.matches || event.pointerType === "touch") return;
    if (!canvas.isConnected) {
      document.body.append(canvas);
      resize();
    }
    const point = { x: event.clientX, y: event.clientY, time: performance.now() };
    if (previous && point.time - previous.time < 120) {
      segments.push({ from: previous, to: point, time: point.time });
      if (segments.length > 150) segments.shift();
      if (!frame) frame = requestAnimationFrame(render);
    }
    previous = point;
  }

  function disconnectTrace() { previous = null; }
  function clearTrace() {
    disconnectTrace();
    segments = [];
    cancelAnimationFrame(frame);
    frame = 0;
    pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", disconnectTrace);
  window.addEventListener("blur", clearTrace);
  window.addEventListener("resize", () => {
    clearTrace();
    if (canvas.isConnected) resize();
  });
  motion.addEventListener("change", clearTrace);
})();

// Track the light within the stationary link, independent of the scaling logo.

for (const link of document.querySelectorAll(".brand-link")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType === "touch") return;
    link.style.setProperty("--light-x", event.offsetX + "px");
    link.style.setProperty("--light-y", event.offsetY + "px");
  });
}

// Each divider tracks its own edge, not the section or its content height.
// A little space outside the viewport prevents trackpad jitter from replaying it.
function watchDividers() {
  const drawMs = 1200;
  const liftMs = 90;
  const holdMs = 100;
  const fadeMs = 450;
  const duration = drawMs + liftMs + holdMs + fadeMs;
  const roster = document.querySelector(".sponsor-roster");
  const lines = Array.from(
    document.querySelectorAll(
      ".resources div, .brand-link, .schedule-day li + li, .faq-list details + details",
    ),
    (line) => ({
      line,
      bottom: line.matches(".brand-link"),
      entry: 0,
      animation: null,
    }),
  );

  function reset(item) {
    item.animation?.cancel();
    item.animation = null;
    delete item.line.dataset.sweep;
  }

  function update(height, reduced) {
    // Measure first so starting an animation never forces another layout.
    const rosterBottom = roster?.getBoundingClientRect().bottom ?? Infinity;
    const positions = lines.map(({ line, bottom }) => {
      const rect = line.getBoundingClientRect();
      // Keep the outer frame fixed even when the sponsor grid wraps.
      if (!rect.width || (bottom && rect.bottom >= rosterBottom - 1))
        return null;
      return bottom ? rect.bottom - 1 : rect.top;
    });
    const inset = Math.min(48, height * 0.05);
    const band = Math.min(190, height * 0.26);
    lines.forEach((item, index) => {
      const y = positions[index];
      if (reduced || y === null || y < -8 || y > height + 8) {
        if (item.animation) reset(item);
        item.entry = reduced || y === null ? 0 : y < 0 ? -1 : 1;
        return;
      }
      if (!item.entry) return;
      const distance = item.entry < 0 ? y : height - y;
      if (distance < inset) return;
      item.entry = 0;
      // Large jumps should not light up every row in the viewport at once.
      if (distance > band) return;

      item.line.dataset.sweep = item.bottom ? "bottom" : "top";
      // After the tip clears the edge, the gradient is already the resting
      // line. Add a faint silver wash over that same pixel, then let it settle.
      const edge = item.bottom ? "borderBottomColor" : "borderTopColor";
      const settled = { backgroundPositionX: "0%", [edge]: "transparent" };
      const shimmer = { ...settled, [edge]: "rgb(215 225 230 / 18%)" };
      const animation = item.line.animate(
        [
          {
            backgroundPositionX: "100%",
            [edge]: "transparent",
            easing: "cubic-bezier(.32,.17,.35,1)",
          },
          { ...settled, offset: drawMs / duration, easing: "ease-in-out" },
          { ...shimmer, offset: (drawMs + liftMs) / duration },
          {
            ...shimmer,
            offset: (drawMs + liftMs + holdMs) / duration,
            easing: "ease-out",
          },
          settled,
        ],
        { duration, fill: "both" },
      );
      item.animation = animation;
      animation.onfinish = () => {
        if (item.animation === animation) reset(item);
      };
    });
  }
  return { update };
}

{
  const dividers = watchDividers();
  const assembly = document.querySelector(".assembly");

  const anchor = document.querySelector(".hero-pcb");
  const about = document.querySelector("#about");
  const bot = assembly?.querySelector(".bizbot");
  const plate = bot?.querySelector(".board-placement");
  const drawing = anchor?.querySelector("svg");
  const seated = plate?.getAttribute("transform");

  function ease(value) {
    const t = Math.max(0, Math.min(value, 1));
    return t * t * (3 - 2 * t);
  }

  // The replay button is the top-down registration mark. Its drawing and
  // BizBot's middle layer both reference #controller. As soon as we scroll,
  // render only the middle layer so the shell can pass behind it and the face
  // can pass in front. All distances come from layout, never elapsed time.
  function placeBoard(bounds) {
    if (!drawing || !about || !plate || !bounds.width) return;
    // Leave all transform and custom properties untouched below the scene.
    if (
      !motion.matches && bounds.bottom < 0 &&
      assembly.style.getPropertyValue("--power") === "1.0000"
    ) return;
    const y = Math.max(0, window.scrollY);
    const travelling = !motion.matches && y > 8;
    if (anchor.inert !== travelling) anchor.inert = travelling;
    if (!travelling) {
      plate.setAttribute("transform", seated);
      plate.style.opacity = motion.matches ? "1" : "0";
      for (const name of ["--seat", "--fasten", "--power"])
        assembly.style.removeProperty(name);
      return;
    }

    const vh = window.innerHeight;
    const unit = bounds.width / bot.viewBox.baseVal.width;
    // Open position in the 760 × 570 drawing, including the board group's
    // (-21.5, 10) displacement along its mounting axis.
    const center = bounds.top + y + 276.4 * unit;
    // A jump to #about must reach the smile, even on a short display.
    // Leave a little space for fractional scroll positions and anchor snapping.
    const landing = about.getBoundingClientRect().top + y;
    const finish = Math.min(landing - 12, center - .395 * vh);
    const meet = Math.max(9, Math.min(center - .65 * vh, finish - .175 * vh));
    const phase = (y - meet) / (finish - meet);
    const seat = ease((phase - .10) / .60);
    const screw = ease((phase - .61) / .21);
    const power = ease((phase - .82) / .18);
    if (y < meet) {
      const from = anchor.getBoundingClientRect();
      const t = (y - 8) / (meet - 8);
      const turn = ease(t);
      const start = from.width / drawing.viewBox.baseVal.width / unit;
      const scale = start + (1 - start) * turn;
      const x = (from.left + from.width / 2 - bounds.left) / unit + 21.5;
      const top = (from.top + from.height / 2 - bounds.top) / unit - 10;
      // Ease scale and rotation, but track scroll directly on the vertical
      // axis. Easing the entire translation would make the part bob twice.
      const tx = x + (424 - x) * turn;
      const ty = top + (266.4 - top) * t;
      const a = scale * (1 - .14 * turn);
      const b = scale * .30 * turn;
      plate.setAttribute("transform", `matrix(${a} ${b} 0 ${scale} ${tx} ${ty})`);
    } else if (plate.getAttribute("transform") !== seated) {
      plate.setAttribute("transform", seated);
    }
    plate.style.opacity = "1";
    assembly.style.setProperty("--seat", seat.toFixed(4));
    assembly.style.setProperty("--fasten", screw.toFixed(4));
    assembly.style.setProperty("--power", power.toFixed(4));
  }

  // Draw the real vector geometry, sequencing the components and their strokes.
  // Existing patterned strokes retain their original dash patterns.
  const components = document.querySelectorAll(".bizbot > g:not(.board)");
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

  let frame = 0;
  function updateDrawings() {
    frame = 0;
    const bounds = bot?.getBoundingClientRect();
    const top = bounds?.top;
    dividers.update(window.innerHeight, motion.matches);
    if (!assembly || top === undefined) return;
    placeBoard(bounds);
    const value = motion.matches
      ? 1
      : Math.max(0, Math.min(1, (1.08 - top / window.innerHeight) / 0.57));
    const next = value.toFixed(4);
    if (assembly.style.getPropertyValue("--draft-progress") === next) return;
    assembly.style.setProperty("--draft-progress", next);
    assembly.dataset.draftComplete = String(value >= 1);
  }
  function scheduleDrawings() {
    if (!frame) frame = requestAnimationFrame(updateDrawings);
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
