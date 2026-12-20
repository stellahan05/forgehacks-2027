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
  const coolingMs = 194;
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
    const start = Number(bundle.dataset.start);
    // Space the existing trace bundles out between the core and the rim.
    const onset = main ? 15 : rim ? start : 370 + (start - 370) * 2.4 + lane * 26;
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
      start: onset,
      duration,
      tipPower: main ? .77 : rim ? .64 : .33,
      tip: path.hasAttribute("data-tip"),
    };
  });
  let decodeTimer;
  let frame,
    current = 0;

  function finish() {
    clearTimeout(decodeTimer);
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
    const halo = pen.createRadialGradient(0, 0, 0, 0, 0, 16);
    halo.addColorStop(0, "#fffff8");
    halo.addColorStop(0.08, "#ffca95");
    halo.addColorStop(0.18, "#ff3828c0");
    halo.addColorStop(0.48, "#f21a132d");
    halo.addColorStop(1, "#bf171700");
    pen.fillStyle = halo;
    pen.fillRect(-22, -22, 44, 44);
    pen.save();
    pen.scale(1.75, 0.11);
    pen.fillRect(-22, -22, 44, 44);
    pen.restore();
    // A few filings from each contact. Time based, so the speed is refresh-rate independent.
    if (power < .36) return pen.restore();
    for (let i = 0; i < 3; i++) {
      const age = (time / (95 + i * 11) + 0.221 * i) % 1;
      const a = i * 2.4 + Math.floor(time / (95 + i * 11) + 0.221 * i) * 1.31;
      const radius = 3 + age * (11 + i * 3);
      pen.globalAlpha = power * (1 - age) ** 2;
      pen.lineWidth = .8;
      pen.strokeStyle = "#ff784c";
      pen.beginPath();
      pen.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      pen.lineTo(Math.cos(a) * (radius + 3), Math.sin(a) * (radius + 3));
      pen.stroke();
    }
    pen.restore();
  }

  // Locate the dashes once, in the SVG's 680 × 499 viewBox. This small
  // analysis surface is never used for display. Keep only the 364 extents.
  function findDashes() {
    const probe = document.createElement("canvas");
    probe.width = 680;
    probe.height = 499;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(mark, 0, 0, probe.width, probe.height);
    let alpha;
    try {
      alpha = ctx.getImageData(0, 0, probe.width, probe.height).data;
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
    }

    const runs = [];
    for (let word = 0; word < 2; word++) {
      for (let row = 0; row < 24; row++) {
        const y = word * 259 + row * 10;
        if (!alpha) {
          // A local file may draw normally but disallow pixel readback.
          for (let x = 0; x < 680; x += 34)
            runs.push({ x, y, width: 34 });
          continue;
        }
        const offset = (y + 5) * 680;
        let left = -1;
        for (let x = 0; x <= 680; x++) {
          if (x < 680 && alpha[(offset + x) * 4 + 3] > 32) {
            if (left < 0) left = x;
          } else if (left >= 0) {
            // Extend past the center sample to include the uneven ink edges.
            const x0 = Math.max(0, left - 2);
            runs.push({ x: x0, y, width: Math.min(680, x + 2) - x0 });
            left = -1;
          }
        }
      }
    }
    return runs;
  }

  let dashes;
  function prepareType(box, scale) {
    dashes ??= findDashes();
    // Draw the vector at the exact display pixel size, so there is no
    // resampling or change of sharpness when the resting SVG takes over.
    const ink = document.createElement("canvas");
    ink.width = Math.round(box.width * scale);
    ink.height = Math.round(box.height * scale);
    ink.getContext("2d").drawImage(mark, 0, 0, ink.width, ink.height);
    const sx = ink.width / (680 * scale);
    const sy = ink.height / (499 * scale);
    const rowHeight = 10 * sy;

    // Reproducible but irregular. Short bursts overlap across both words.
    // A dash passes once from left to right, and stays permanently cut.
    let seed = 2027;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const pulses = [30, 200, 272, 452, 579, 690, 787, 982, 1064, 1240, 1330, 1505];
    const strokes = dashes.map(({ x, y, width }) => {
      const burst = pulses[Math.floor(random() * pulses.length)];
      const start = burst + random() * 135;
      const duration = 100 + width * 1.14 + random() * 56;
      return { x: x * sx, y: y * sy, width: width * sx, start, duration };
    }).sort((a, b) => a.start - b.start);
    // Only the long strokes should draw the eye away from the chip.
    let nextContact = 0;
    for (const stroke of strokes) {
      if (stroke.start >= nextContact && stroke.width >= 65 * sx) {
        stroke.tip = true;
        nextContact = stroke.start + stroke.duration * .88;
      }
    }

    const trail = pen.createLinearGradient(0, 0, 1, 0);
    for (const [offset, color] of heatStops) trail.addColorStop(offset, color);
    const hot = [];
    return (time) => {
      hot.length = 0;
      pen.save();
      pen.translate(Math.round(box.x * scale) / scale, Math.round(box.y * scale) / scale);
      pen.beginPath();
      for (const stroke of strokes) {
        const age = time - stroke.start;
        if (age <= 0) break;
        const { x, y, width, duration } = stroke;
        stroke.cut = width * progress(age, 0, duration);
        pen.rect(x, y, stroke.cut, rowHeight);
        if (age < duration + coolingMs) hot.push(stroke);
      }
      pen.save();
      pen.clip();
      pen.drawImage(ink, 0, 0, ink.width / scale, ink.height / scale);
      pen.globalCompositeOperation = "source-atop";
      pen.globalAlpha = clamp((end - time) / 115);
      pen.fillStyle = trail;
      for (const { x, y, width, start, duration, cut } of hot) {
        // Advance the heat beyond the tip while the cut itself stays put.
        const speed = width / duration;
        const head = cut + speed * Math.max(0, time - start - duration);
        const span = speed * coolingMs;
        pen.save();
        pen.translate(x + head - span, y);
        pen.scale(span, 1);
        pen.fillRect(1 - head / span, 0, cut / span, rowHeight);
        pen.restore();
      }
      pen.restore();
      for (const { x, y, cut, tip, start, duration } of hot) {
        if (!tip) continue;
        const age = time - start;
        const power = clamp(Math.min(age, duration - age) / 32);
        flare(x + cut, y + rowHeight / 2, .71 * power, age);
      }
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
    // Read path geometry before changing SVG attributes. Interleaving the
    // two can force a fresh layout for every hot contact on the same frame.
    for (const cut of cuts) {
      const { path, length, start, duration, tip, tipPower } = cut;
      if (time <= start || time >= start + duration + coolingMs) continue;
      const t = progress(time, start, duration);
      const distance = length * t;
      heatTrace(cut, time, distance, box);
      if (!tip || t >= 1) continue;
      const p = path.getPointAtLength(distance);
      const intensity = clamp(Math.min(t, 1 - t) * 11);
      flare(
        box.x + (0.5 + p.x / boardW) * box.width,
        box.y + (0.5 + p.y / boardH) * box.height,
        tipPower * intensity,
        time + start,
      );
    }
    // Seat the pins, then expose the etched runs from the socket out.
    const reach = progress(time, 270, 265);
    pins.setAttribute("transform", `scale(${reach})`);
    field.setAttribute("r", String(200 * progress(time, 390, 1510)));
    for (const cut of cuts) {
      if (cut.done || time <= cut.start) continue;
      const t = progress(time, cut.start, cut.duration);
      cut.path.style.strokeDashoffset = String(cut.length * (1 - t));
      cut.done = t === 1;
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
      for (const cut of cuts) {
        cut.done = false;
        cut.path.style.strokeDasharray = String(cut.length);
        cut.path.style.strokeDashoffset = String(cut.length);
      }
      decodeTimer = setTimeout(finish, 1600);
      await mark.decode();
      if (id === current) clearTimeout(decodeTimer);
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
      // Restrict the backing store to the union of the art and a small glow
      // margin. A 3× phone gets 3× lines without allocating a 3× full page.
      const title = local(mark);
      const left = Math.floor(Math.min(title.x, pcb.x) - 32);
      const top = Math.floor(Math.min(title.y, pcb.y) - 32);
      const width = Math.ceil(Math.max(title.x + title.width, pcb.x + pcb.width) - left + 32);
      const height = Math.ceil(Math.max(title.y + title.height, pcb.y + pcb.height) - top + 32);
      const scale = Math.min(
        devicePixelRatio || 1, 3, 4096 / width, 4096 / height,
        Math.sqrt(6_000_000 / (width * height)),
      );
      const letters = prepareType(title, scale);
      light.width = Math.round(width * scale);
      light.height = Math.round(height * scale);
      Object.assign(light.style, {
        left: `${left}px`, top: `${top}px`,
        width: `${light.width / scale}px`, height: `${light.height / scale}px`,
      });
      pen.scale(scale, scale);
      pen.translate(-left, -top);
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
        pen.clearRect(left, top, width + 1, height + 1);
        letters(time);
        plotBoard(time, pcb);
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    } catch {
      if (id === current) finish();
    }
  }
  const mobileReplay = hero.querySelector(".touch-replay");
  mobileReplay?.addEventListener("click", () => {
    if (!reduced.matches && !hero.hasAttribute("data-etching")) play({ autoplay: true });
  });
  function syncReplay() {
    if (mobileReplay) mobileReplay.disabled = reduced.matches;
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
  const firstPaint = performance.getEntriesByType("paint").find(entry => entry.name === "first-contentful-paint");
  const missedOpening = firstPaint && performance.now() - firstPaint.startTime > 1580;
  if (!missedOpening && window.scrollY <= 8 && !reduced.matches && (isLandingPage || navigation?.type === "reload")) {
    play({ autoplay: true });
  } else {
    finish();
  }
})();
