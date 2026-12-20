// The projection is normal to the page. Only the contact points and their cooling
// trails are visible. Keep the SVGs as the resting state, including without JS.
(() => {
  const hero = document.querySelector(".hero");
  const trigger = hero?.querySelector(".hero-pcb");
  const mark = hero?.querySelector(".drawing img");
  if (!trigger || !mark || trigger.dataset.bound) return;
  trigger.dataset.bound = "true";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const board = trigger.querySelector("svg");
  const { width: boardW, height: boardH } = board.viewBox.baseVal;
  const light = document.createElement("canvas");
  light.className = "etch-light";
  light.setAttribute("aria-hidden", "true");
  const pen = light.getContext("2d");
  if (!pen) {
    hero.dataset.etched = "";
    return;
  }

  const field = board.querySelector("#pcb-field circle");
  const pins = board.querySelector("#pcb-pin-window rect");
  if (!field || !pins) return;
  const openingMs = 300;
  const end = 2030;
  const coolingMs = 240;
  const heatStops = [
    [0, "rgba(174,73,44,0)"],
    [0.55, "rgba(211,87,50,.24)"],
    [0.83, "rgba(245,81,41,.6)"],
    [0.96, "#ff492c"],
    [1, "#fff4cf"],
  ];
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  function progress(time, start, duration) {
    const t = clamp((time - start) / duration);
    return t * (0.72 + 0.28 * t * (3 - 2 * t));
  }

  // The center and the branches use real path lengths. The adjacent wires in
  // each bundle leave the same IC side a few milliseconds apart.
  const cuts = [
    ...board.querySelectorAll(".pcb-core path, [data-start] path"),
  ].map((path) => {
    const main = path.closest(".pcb-core");
    const rim = path.closest(".pcb-rim");
    const length = path.getTotalLength();
    const bundle = path.parentElement;
    const lane = Array.prototype.indexOf.call(bundle.children, path);
    const start = main
      ? 15
      : Number(bundle.dataset.start) + (rim ? 0 : lane * 32);
    const duration = main
      ? 365
      : rim
        ? 625
        : Math.min(640, 265 + length * 2.7);
    return {
      path,
      route: new Path2D(path.getAttribute("d")),
      width: parseFloat(getComputedStyle(path).strokeWidth),
      heat: path.closest(".pcb-traces") ? 0.42 : 0.8,
      length,
      start,
      duration,
      tip: path.hasAttribute("data-tip"),
    };
  });
  let frame,
    current = 0;

  function finish() {
    cancelAnimationFrame(frame);
    current++;
    hero.dataset.etched = "";
    hero.removeAttribute("data-etching");
    pins.removeAttribute("transform");
    field.setAttribute("r", "200");
    for (const { path } of cuts) {
      path.style.strokeDasharray = "";
      path.style.strokeDashoffset = "";
    }
    light.remove();
    light.width = light.height = 0;
    window.removeEventListener("scroll", leavePrint);
    window.removeEventListener("resize", finish);
    window.removeEventListener("pagehide", finish);
    reduced.removeEventListener("change", finish);
  }

  function flare(x, y, power, time) {
    if (power <= 0) return;
    pen.save();
    pen.translate(x, y);
    pen.globalCompositeOperation = "lighter";
    pen.globalAlpha = power;
    const halo = pen.createRadialGradient(0, 0, 0, 0, 0, 22);
    halo.addColorStop(0, "#fffff8");
    halo.addColorStop(0.085, "#ffae8a");
    halo.addColorStop(0.18, "#ff3828c0");
    halo.addColorStop(0.48, "#f21a133e");
    halo.addColorStop(1, "#bf171700");
    pen.fillStyle = halo;
    pen.fillRect(-22, -22, 44, 44);
    pen.save();
    pen.scale(1.75, 0.11);
    pen.fillRect(-22, -22, 44, 44);
    pen.restore();
    // A few filings from each contact. Time based, so the speed is refresh-rate independent.
    for (let i = 0; i < 5; i++) {
      const age = (time / (95 + i * 11) + 0.221 * i) % 1;
      const a = i * 2.4 + Math.floor(time / (95 + i * 11) + 0.221 * i) * 1.31;
      const radius = 4 + age * (14 + i * 4);
      pen.globalAlpha = power * (1 - age) ** 2;
      pen.strokeStyle = "#ff784c";
      pen.beginPath();
      pen.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      pen.lineTo(Math.cos(a) * (radius + 5), Math.sin(a) * (radius + 5));
      pen.stroke();
    }
    pen.restore();
  }

  function prepareType(box) {
    // Read the actual engraved dashes at 2x. The two words have 24 horizontal
    // rows each, but an individual dash is the unit of motion.
    const ink = document.createElement("canvas");
    ink.width = 1360;
    ink.height = 998;
    const ctx = ink.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(mark, 0, 0, ink.width, ink.height);
    // A file:// preview may disallow reading pixels even though drawing the
    // image is permitted. The fallback still clips the actual artwork.
    let pixels = null;
    try {
      pixels = ctx.getImageData(0, 0, ink.width, ink.height).data;
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
    }
    // Share uneven bursts across the entire wordmark. Only the motion of
    // each dash has a direction. Its position never determines its start.
    const bursts = Array.from(
      { length: 12 },
      (_, i) => 30 + (i + Math.random() * 0.85) * 130,
    );
    const strokes = [];
    function scheduleDash(x, y, width) {
      const burst = bursts[Math.floor(Math.random() * bursts.length)];
      const start = burst + Math.random() * 120;
      const duration = Math.min(
        70 + width * 0.36 + Math.random() * 110,
        end - start - 40,
      );
      strokes.push({ x, y, width, start, duration, tip: pixels && Math.random() < 0.06 });

      // A few early passes clear from the left before the permanent cut.
      if (start > 900 && Math.random() < 0.09) {
        strokes.push({
          x,
          y,
          width,
          start: 50 + Math.random() * 430,
          duration: 125,
          temporary: true,
        });
      }
    }

    for (let word = 0; word < 2; word++) {
      for (let row = 0; row < 24; row++) {
        const y = word * 518 + row * 20;
        if (!pixels) {
          for (let x = 0; x < ink.width; x += 48) {
            scheduleDash(x, y, Math.min(48, ink.width - x));
          }
          continue;
        }
        const offset = (y + 10) * ink.width;
        let left = -1;
        for (let x = 0; x <= ink.width; x++) {
          if (x < ink.width && pixels[(offset + x) * 4 + 3] > 32) {
            if (left === -1) left = x;
          } else if (left !== -1) {
            const x0 = Math.max(0, left - 5);
            scheduleDash(x0, y, Math.min(x + 5, ink.width) - x0);
            left = -1;
          }
        }
      }
    }

    const sx = box.width / ink.width,
      sy = box.height / ink.height;
    return (time) => {
      const hot = [];
      pen.save();
      pen.translate(box.x, box.y);
      pen.beginPath();
      for (const stroke of strokes) {
        const { x, y, width, start, duration, temporary, tip } = stroke;
        const age = time - start;
        if (age <= 0 || (temporary && age >= 3 * duration)) continue;
        const t = progress(age, 0, duration);
        const cleared = temporary ? progress(age, 2 * duration, duration) : 0;
        const left = (x + width * cleared) * sx;
        const right = (x + width * t) * sx;
        pen.rect(left, y * sy, right - left, 20 * sy);
        // Carry the heat gradient past the cut while the ink stays put.
        // Each point cools in the same time, even on a short dash.
        const elapsed = Math.max(0, age - duration);
        if (elapsed < coolingMs) {
          const speed = (width * sx) / duration;
          hot.push({
            left,
            right,
            head: right + speed * elapsed,
            y: y * sy,
            tip: tip && t < 1,
            age,
            span: speed * coolingMs,
          });
        }
      }
      pen.save();
      pen.clip();
      pen.drawImage(ink, 0, 0, box.width, box.height);
      pen.globalCompositeOperation = "source-atop";
      pen.globalAlpha = clamp((end - time) / 115);
      for (const { left, right, head, y, span } of hot) {
        const trail = pen.createLinearGradient(head - span, 0, head, 0);
        for (const [offset, color] of heatStops)
          trail.addColorStop(offset, color);
        pen.fillStyle = trail;
        pen.fillRect(left, y, right - left, 20 * sy);
      }
      pen.restore();
      for (const { tip, right, y, age } of hot)
        if (tip) flare(right, y + 10 * sy, 0.53, age);
      pen.restore();
    };
  }

  function heatTrace(cut, time, distance, box) {
    const { route, width, heat, start, duration, length } = cut;
    if (!distance || time >= start + duration + coolingMs) return;
    pen.save();
    pen.translate(box.x + box.width / 2, box.y + box.height / 2);
    pen.scale(box.width / boardW, box.height / boardH);
    pen.lineWidth = width;
    pen.globalAlpha = heat * clamp((end - time) / 115);
    // Layer shorter sections of the same path so heat follows corners and
    // cools behind the tip without changing the underlying trace color.
    for (let i = 1; i < heatStops.length; i++) {
      const age = (1 - heatStops[i - 1][0]) * coolingMs;
      const from = length * progress(time - age, start, duration);
      if (from >= distance) break;
      pen.setLineDash([distance - from, length + 1]);
      pen.lineDashOffset = -from;
      pen.strokeStyle = heatStops[i][1];
      pen.stroke(route);
    }
    pen.restore();
  }

  function plotBoard(time, box) {
    // Seat the pins as the core closes, then cut the components and pads
    // progressively from the socket out. Never fade in a group of hardware.
    const reach = progress(time, 270, 265);
    pins.setAttribute("transform", `scale(${reach})`);
    field.setAttribute("r", String(200 * progress(time, 390, 1510)));
    for (const cut of cuts) {
      const { path, length, start, duration, tip } = cut;
      const t = progress(time, start, duration);
      const distance = length * t;
      path.style.strokeDashoffset = String(length - distance);
      heatTrace(cut, time, distance, box);
      if (!tip || t <= 0 || t >= 1) continue;
      const p = path.getPointAtLength(distance);
      const intensity = clamp(Math.min(t, 1 - t) * 11);
      flare(
        box.x + (0.5 + p.x / boardW) * box.width,
        box.y + (0.5 + p.y / boardH) * box.height,
        0.88 * intensity,
        time + start,
      );
    }
  }

  // If the visitor starts scrolling, leave the finished copper in the
  // assembly. Do not keep painting heat at the board's original coordinates.
  function leavePrint() {
    if (window.scrollY > 8) finish();
  }

  async function play({ autoplay = false } = {}) {
    if (autoplay && reduced.matches) return finish();
    finish();
    const id = ++current;
    try {
      if (autoplay) window.scrollTo({ top: 0, behavior: "instant" });
      window.addEventListener("scroll", leavePrint, { passive: true });
      hero.dataset.etching = "";
      pins.setAttribute("transform", "scale(0)");
      field.setAttribute("r", "0");
      for (const { path, length } of cuts) {
        path.style.strokeDasharray = String(length);
        path.style.strokeDashoffset = String(length);
      }
      await mark.decode();
      if (id !== current || !hero.isConnected) return;
      if (autoplay && reduced.matches) return finish();
      const root = hero.getBoundingClientRect();
      if (root.bottom <= 0 || window.scrollY > 8) return finish();
      const local = (el) => {
        const b = el.getBoundingClientRect();
        return {
          x: b.left - root.left,
          y: b.top - root.top,
          width: b.width,
          height: b.height,
        };
      };
      const pcb = local(board);
      const scale = Math.min(devicePixelRatio || 1, 2, 3200 / root.width);
      const letters = prepareType(local(mark));
      light.width = Math.round(root.width * scale);
      light.height = Math.round(root.height * scale);
      pen.scale(scale, scale);
      hero.append(light);
      hero.dataset.etched = "";
      hero.dataset.etching = "black";
      window.addEventListener("resize", finish);
      window.addEventListener("pagehide", finish);
      reduced.addEventListener("change", finish);
      // Start the pause on the first visible frame, including when the page
      // was opened in a background tab. Keep the print timeline unchanged.
      let start;
      function draw(now) {
        if (id !== current) return;
        if (!hero.isConnected) return finish();
        if (start === undefined && !document.hidden)
          start = now + (reduced.matches ? 0 : openingMs);
        if (start === undefined || now < start) {
          frame = requestAnimationFrame(draw);
          return;
        }
        if (hero.dataset.etching === "black") hero.dataset.etching = "printing";
        const time = now - start;
        if (time >= end) return finish();
        pen.clearRect(0, 0, root.width, root.height);
        letters(time);
        plotBoard(time, pcb);
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    } catch {
      if (id === current) finish();
    }
  }
  function syncReplay() {
    trigger.disabled = reduced.matches;
  }
  syncReplay();
  reduced.addEventListener("change", syncReplay);
  trigger.addEventListener("click", () => {
    if (!trigger.disabled && !trigger.inert && !hero.hasAttribute("data-etching")) play();
  });

  // The root page always plays on a new visit or a refresh, even if the
  // browser was about to restore a previous scroll position.
  const isLandingPage = !location.hash || location.hash === "#top";
  const navigation = performance.getEntriesByType("navigation")[0];
  if (!reduced.matches && (isLandingPage || navigation?.type === "reload")) {
    play({ autoplay: true });
  } else {
    finish();
  }
})();
