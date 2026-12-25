// The projection is normal to the page. Only the contact points and their cooling
// trails are visible. Keep the SVGs as the resting state, including without JS.
(() => {
  const hero = document.querySelector(".hero");
  const trigger = hero?.querySelector(".replay");
  const mark = hero?.querySelector(".drawing img");
  const board = hero?.querySelector(".etch-board");
  if (!trigger || !mark || !board || trigger.dataset.bound) return;
  trigger.dataset.bound = "true";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const { width: boardW, height: boardH } = board.viewBox.baseVal;
  const light = document.createElement("canvas");
  light.className = "etch-light";
  light.setAttribute("aria-hidden", "true");
  const pen = light.getContext("2d");
  if (!pen) {
    hero.dataset.etched = "";
    return;
  }

  const sheen = board.querySelector("#chip-sheen");
  const pins = board.querySelector("#pcb-pin-window rect");
  if (!sheen || !pins) return;
  const openingMs = 300;
  const end = 2030;
  const coolingMs = 194;
  const heatStops = [
    [0, "#864a5200"],
    [.28, "#aa606449"],
    [.71, "#dc5733ba"],
    [.92, "#ff5022"],
    [1, "#fff4cf"],
  ];
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  function progress(time, start, duration) {
    const t = clamp((time - start) / duration);
    return t * (0.72 + 0.28 * t * (3 - 2 * t));
  }

  // The center and the branches use real path lengths. The adjacent wires in
  // each bundle leave the same IC side a few milliseconds apart.
  const fixedCuts = [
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
  let cuts = fixedCuts;
  const links = document.createElementNS(board.namespaceURI, "g");
  links.classList.add("pcb-links");
  const release = document.createElementNS(board.namespaceURI, "g");
  release.classList.add("pcb-release");
  board.querySelector(".board-print").after(links, release);
  const pulses = document.createElementNS(board.namespaceURI, "g");
  pulses.classList.add("pcb-pulses");
  board.append(pulses);

  const core = board.querySelector(".chip-face");
  // Show the letter whole. Only the contacts emerge from under the cap.
  const layers = [
    [board.querySelector(".pcb-pins"), 120, 210],
    [board.querySelector(".die-mark"), 230, 140],
    [board.querySelector(".pcb-details"), 960, 665],
    [board.querySelector(".board-surface"), 1190, 725],
    [board.querySelector(".datums"), 1630, 360, .54],
  ];
  const signals = [];
  const tail = 12;
  const head = 3;

  function clearSignals() {
    for (const light of signals) light.cancel();
    signals.length = 0;
  }

  function pulse(fromTitle) {
    if (reduced.matches || hero.hasAttribute("data-etching") || board.closest("[inert]") || hero.dataset.fuse)
      return;
    clearSignals();
    const travel = portrait.matches ? 620 : 530;
    const arrival = travel * 100 / (100 + tail);
    const timing = { delay: fromTitle ? arrival : 0, duration: 450 };
    signals.push(core.animate([
      { opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 },
    ], timing));
    if (!fromTitle) signals.push(mark.animate([
      { filter: "none" },
      { filter: "brightness(1.08) drop-shadow(0 0 3px #ff692044)", offset: .24 },
      { filter: "none" },
    ], { delay: arrival, duration: 455 }));

    // Both layers share a normalized path. Keep the white tip at the front
    // of the copper tail, including when current runs toward the processor.
    for (const [index, path] of Array.from(pulses.children).entries()) {
      const shift = !fromTitle && index % 2 ? head - tail : 0;
      signals.push(path.animate([
        { strokeDashoffset: String(tail + shift), opacity: 0 },
        { opacity: 1, offset: .11 },
        { opacity: 1, offset: .89 },
        { strokeDashoffset: String(-100 + shift), opacity: 0 },
      ], {
        duration: travel,
        delay: Math.floor(index / 2) * 32,
        direction: fromTitle ? "reverse" : "normal",
      }));
    }
  }

  function contact(event) {
    if (reduced.matches || event.pointerType === "touch" || hero.hasAttribute("data-etching")) return;
    mark.parentElement.style.setProperty("--probe-at", `${event.offsetX}px ${event.offsetY}px`);
  }
  mark.addEventListener("pointermove", contact);
  mark.addEventListener("pointerenter", event => {
    contact(event);
    if (event.pointerType !== "touch") pulse(true);
  });
  mark.addEventListener("pointerup", event => {
    if (event.pointerType === "touch") pulse(true);
  });
  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType !== "touch") pulse(false);
  });
  trigger.addEventListener("focus", () => {
    if (trigger.matches(":focus-visible")) pulse(false);
  });

  // Match the scan lines of stacked.svg to contacts on the shared BizBot controller.
  const bundles = [
    { row: -92, start: 1160, feed: "trace-high", ends: [[671, 5], [671, 15], [671, 25]] },
    { row: -30, start: 790, feed: "trace-upper", ends: [[654, 105], [654, 115], [654, 125]] },
    { row: 0, start: 925, feed: "trace-left", ends: [[673, 215], [671, 225], [676, 235]], signal: true },
    { row: 30, start: 1015, feed: "trace-lower", ends: [[643, 264], [658, 274], [667, 284]] },
    { row: 66, start: 1110, feed: "trace-low", ends: [[673, 434], [675, 444], [672, 454]] },
  ];
  const portrait = matchMedia("(max-width: 479px), (orientation: portrait)");

  function routeLinks() {
    const pcb = board.getBoundingClientRect();
    const title = mark.getBoundingClientRect();
    if (!pcb.width || !title.width) return;
    const scale = boardW / pcb.width;
    const right = (title.right - pcb.left) * scale - boardW / 2;
    const margin = Math.min(Math.max(32, 20 / scale), hero.clientWidth - title.right - 6);
    clearSignals();
    links.replaceChildren();
    release.replaceChildren();
    pulses.replaceChildren();
    cuts = [...fixedCuts];
    for (const { row, start, ends, feed, signal } of bundles) {
      if (portrait.matches && feed !== "trace-low") continue;
      ends.forEach(([x, y], lane) => {
        const tx = right - title.width * (680 - x) / 680 * scale;
        const ty = (title.top + title.height * y / 499 - pcb.top) * scale - boardH / 2;
        const py = row + (lane - 1) * 5;
        const path = document.createElementNS(board.namespaceURI, "path");
        // Carry each hot stripe directly into its own edge contact.
        let points;
        if (portrait.matches) {
          // Keep the contact pitch unless the focus ring needs the space.
          const step = Math.min(5, (margin - 10) * scale / 2);
          const edge = right + margin * scale - lane * step;
          const port = 53 - lane * 5;
          const bend = -156 - lane * 5;
          const outer = 13 - lane * 3;
          const inner = 7 + lane * 3;
          points = [[tx, ty], [edge - outer, ty], [edge, ty + outer], [edge, bend - outer],
            [edge - outer, bend], [port + inner, bend], [port, bend + inner], [port, -136]];
        } else {
          const edge = -145;
          const run = Math.min(Math.abs(ty - py), edge - tx - 6);
          const offset = Math.sign(py - ty) * (lane - 1) * 2.4;
          const elbow = Math.max(tx + 3, Math.min(edge - run - 3, (tx + edge - run) / 2 - offset));
          points = [[tx, ty], [elbow, ty], [elbow + run, py], [edge, py]];
        }
        const route = "M" + points.join("L");
        if (lane === 1) {
          const pulsePath = document.createElementNS(board.namespaceURI, "path");
          // Use the same route for the engraving and the returning current.
          const inner = document.getElementById(portrait.matches ? "trace-top" : feed).getAttribute("d");
          pulsePath.setAttribute("d", inner + "L" + points.reverse().join("L"));
          pulsePath.setAttribute("pathLength", "100");
          pulsePath.setAttribute("stroke-dasharray", tail + " 110");
          const tip = pulsePath.cloneNode();
          tip.setAttribute("stroke-dasharray", head + " 110");
          pulses.append(pulsePath, tip);
        }
        path.setAttribute("d", route);
        if ((signal || portrait.matches) && lane === 1) path.classList.add("signal-line");
        links.append(path);
        const length = path.getTotalLength();
        // The solder line retracts into the lettering as the PCB lifts.
        path.style.setProperty("--wire", length);
        const hot = path.cloneNode();
        hot.removeAttribute("class");
        hot.setAttribute("pathLength", "100");
        release.append(hot);
        cuts.push({
          path, route: new Path2D(route), length, origin: { x, y },
          width: .72, heat: .65, start: start + lane * 38,
          duration: portrait.matches ? 665 : Math.min(560, 330 + length * 1.45),
          tip: lane === 1, tipPower: .5,
        });
      });
    }
  }

  let frame,
    current = 0;

  let clicks = 0;
  let cooldown;

  function resetFuse() {
    clearTimeout(cooldown);
    clicks = 0;
    delete hero.dataset.fuse;
  }

  function finish(reason) {
    resetFuse();
    cancelAnimationFrame(frame);
    current++;
    document.documentElement.removeAttribute("data-opening");
    hero.dataset.etched = reason === "printed" ? "printed" : "";
    hero.removeAttribute("data-etching");
    pins.removeAttribute("transform");
    sheen.setAttribute("gradientTransform", "translate(-96)");
    for (const [layer] of layers) layer.style.opacity = "";
    for (const { path } of cuts) {
      path.style.strokeDasharray = "";
      path.style.strokeDashoffset = "";
    }
    light.remove();
    light.width = light.height = 0;
    window.removeEventListener("scroll", leavePrint);
    window.removeEventListener("keydown", skipPrint);
    window.removeEventListener("resize", finish);
    window.removeEventListener("pagehide", finish);
    reduced.removeEventListener("change", finish);
    routeLinks();
    // Test the new connections once, while the date becomes available.
    if (reason === "printed") pulse(true);
  }

  function flare(x, y, power) {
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
    pen.scale(1.75, 0.11);
    pen.fillRect(-22, -22, 44, 44);
    pen.restore();
  }

  // A hot filing leaves the exact point where it was cut. It cools in flight
  // while the laser continues across the stroke.
  function filings(stroke, y, age) {
    const { x, width, duration, start } = stroke;
    pen.save();
    pen.globalCompositeOperation = "lighter";
    pen.strokeStyle = "#ff9a53";
    pen.lineWidth = .85;
    for (let i = 1; i <= 3; i++) {
      const launch = duration * i / 4;
      const t = (age - launch) / 118;
      if (t < 0 || t >= 1) continue;
      const origin = x + width * progress(launch, 0, duration);
      const angle = start + i * 2.4;
      const dx = Math.cos(angle) * 18;
      const dy = Math.sin(angle) * 17;
      pen.globalAlpha = .86 * (1 - t) ** 2;
      pen.beginPath();
      pen.moveTo(origin + dx * t, y + dy * t);
      pen.lineTo(origin + dx * (t + .19), y + dy * (t + .19));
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
      if (location.protocol !== "file:")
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
    // Keep the fractional origin of the actual SVG inside the cached pixels.
    // Rounding each dash separately blurs the mark at 125% and 150% zoom.
    const ink = document.createElement("canvas");
    const dx = box.x * scale % 1;
    const dy = box.y * scale % 1;
    ink.width = Math.ceil(dx + box.width * scale);
    ink.height = Math.ceil(dy + box.height * scale);
    ink.getContext("2d").drawImage(mark, dx, dy, box.width * scale, box.height * scale);
    const sx = box.width / 680;
    const sy = box.height / 499;
    const rowHeight = 10 * sy;

    // Reproducible but irregular. Short bursts overlap across both words.
    // A dash passes once from left to right, and stays permanently cut.
    let seed = 2027;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const pulses = [30, 200, 272, 452, 579, 690, 787, 982, 1064, 1240, 1330, 1505];
    const outlets = new Map(cuts.filter(cut => cut.origin).map(cut => [cut.origin.y, cut]));
    const strokes = dashes.map(({ x, y, width }) => {
      // Cut every third line early so the name reads before the fill pass.
      // Offset that first set by one row per letter to avoid a uniform wipe.
      const row = (y % 259) / 10;
      const column = Math.floor(x / 136);
      const early = (row + column) % 3 === 0;
      const pass = early ? random() * 4 : 1 + random() * (pulses.length - 1);
      const burst = pulses[Math.floor(pass)];
      let start = burst + random() * 135;
      const duration = 100 + width * 1.14 + random() * 56;
      // Connect the last cut on this row to the wire without a gap in time.
      const outlet = outlets.get(y + 5);
      if (outlet && x <= outlet.origin.x && x + width >= outlet.origin.x - 2)
        start = outlet.start - duration * .96;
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
      pen.translate(box.x, box.y);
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
      // Paint the mask once so the hot strokes don't each clip against all 364 runs.
      pen.fill();
      pen.globalCompositeOperation = "source-in";
      pen.drawImage(ink, -dx / scale, -dy / scale, ink.width / scale, ink.height / scale);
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
      for (const stroke of hot) {
        if (!stroke.tip) continue;
        const age = time - stroke.start;
        const power = clamp(Math.min(age, stroke.duration - age) / 32);
        const y = stroke.y + rowHeight / 2;
        flare(stroke.x + stroke.cut, y, .76 * power);
        filings(stroke, y, age);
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

  function plotBoard(time, previous, box) {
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
      );
    }
    // A dropped frame must still paint the last position of each moving part.
    if (previous < 380) {
      const reach = 44 + 14 * progress(time, 255, 125);
      pins.setAttribute("transform", `scale(${reach / 58})`);
    }
    if (time > 245 && previous < 735) {
      const x = 192 * progress(time, 245, 490) - 96;
      sheen.setAttribute("gradientTransform", `translate(${x}) skewX(-24)`);
    }
    for (const [layer, start, duration, alpha = 1] of layers) {
      if (time > start && previous < start + duration)
        layer.style.opacity = alpha * progress(time, start, duration);
    }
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

  // Restore the normal focus order before the browser chooses a target.
  function skipPrint(event) {
    // Space on the focused button would otherwise click Replay again on keyup.
    if (event.code === "Space" && event.target === trigger) event.preventDefault();
    if (event.key === "Tab" || event.key === "Escape" || event.code === "Space") finish();
  }

  function watchInterruptions() {
    window.addEventListener("scroll", leavePrint, { passive: true });
    window.addEventListener("keydown", skipPrint);
    window.addEventListener("resize", finish);
    window.addEventListener("pagehide", finish);
    reduced.addEventListener("change", finish);
  }

  // Choose a small grid that lands on whole CSS and device pixels.
  function pixelStep(density) {
    for (let step = 1; step <= 10; step++) {
      const pixels = step * density;
      if (Math.abs(pixels - Math.round(pixels)) < .001) return step;
    }
    return 1;
  }

  function play(delay = openingMs) {
    if (reduced.matches) return finish();
    const step = pixelStep(devicePixelRatio);
    hero.style.setProperty("--print-step", `${step}px`);
    finish();
    const id = ++current;
    try {
      window.scrollTo({ top: 0, behavior: "instant" });
      watchInterruptions();
      for (const [layer] of layers) layer.style.opacity = "0";
      for (const cut of cuts) {
        cut.done = false;
        cut.path.style.strokeDasharray = String(cut.length);
        cut.path.style.strokeDashoffset = String(cut.length);
      }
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
      const floor = n => Math.floor(n / step) * step;
      const ceil = n => Math.ceil(n / step) * step;
      const left = floor(Math.min(title.x, pcb.x) - 32);
      const top = floor(Math.min(title.y, pcb.y) - 32);
      const width = ceil(Math.max(title.x + title.width, pcb.x + pcb.width) - left + 32);
      const height = ceil(Math.max(title.y + title.height, pcb.y + pcb.height) - top + 32);
      const scale = Math.min(
        devicePixelRatio || 1, 3, 4096 / width, 4096 / height,
        Math.sqrt(6_000_000 / (width * height)),
      );
      const letters = prepareType(title, scale);
      light.width = Math.round(width * scale);
      light.height = Math.round(height * scale);
      Object.assign(light.style, {
        left: `${left}px`, top: `${top}px`,
        width: `${width}px`, height: `${height}px`,
      });
      pen.scale(scale, scale);
      pen.translate(-left, -top);
      hero.append(light);
      hero.dataset.etching = "black";

      // Start the pause on the first visible frame, including when the page
      // was opened in a background tab. Keep the print timeline unchanged.
      let start, previous = 0;
      function draw(now) {
        if (id !== current) return;
        if (!hero.isConnected) return finish();
        if (start === undefined && !document.hidden)
          start = now + delay;
        if (start === undefined || now < start) {
          frame = requestAnimationFrame(draw);
          return;
        }
        if (hero.dataset.etching === "black") hero.dataset.etching = "printing";
        const time = now - start;
        if (time >= end) return finish("printed");
        pen.clearRect(left, top, width + 1, height + 1);
        letters(time);
        plotBoard(time, previous, pcb);
        previous = time;
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    } catch {
      if (id === current) finish();
    }
  }
  function syncReplay() {
    if (reduced.matches) clearSignals();
    if (reduced.matches && document.activeElement === trigger) {
      finish();
      hero.querySelector(".calendar").focus({ preventScroll: true });
    }
    trigger.disabled = reduced.matches;
  }
  const layout = new ResizeObserver(() => {
    if (!hero.hasAttribute("data-etching")) routeLinks();
  });
  layout.observe(hero);
  layout.observe(mark);
  layout.observe(board);
  // The stage can move a width-limited board when the text above it reflows.
  layout.observe(trigger.parentElement);
  // Keep the chip hit area stable even while its pins are being engraved.
  function onProcessor(event) {
    const box = board.getBoundingClientRect();
    const radius = Math.max(22, box.width * 44 / boardW);
    return Math.abs(event.clientX - box.left - box.width / 2) <= radius &&
      Math.abs(event.clientY - box.top - box.height / 2) <= radius;
  }

  function sparkBurst(overload) {
    // The final discharge replaces any warning sparks still in flight.
    cancelAnimationFrame(frame);
    const box = board.getBoundingClientRect();
    const bounds = hero.getBoundingClientRect();
    const width = hero.clientWidth;
    const height = Math.min(hero.clientHeight, innerHeight);
    const x = box.left + box.width / 2 - bounds.left;
    const y = box.top + box.height / 2 - bounds.top;
    // Limit the backing buffer on Retina and ultrawide displays.
    const scale = Math.min(1.5, Math.sqrt(1800000 / (width * height)));
    light.width = Math.ceil(width * scale);
    light.height = Math.ceil(height * scale);
    Object.assign(light.style, {
      left: "0", top: "0", width: width + "px", height: height + "px",
    });
    pen.scale(scale, scale);
    pen.translate(x, y);
    hero.append(light);
    const reach = Math.hypot(width, height);
    const gravity = overload ? height * .38 : 180;
    const duration = overload ? 1.1 : .76;
    const chip = core.getBoundingClientRect();
    const sparks = Array.from({ length: overload ? 164 : 14 }, (_, i) => {
      // Warning sparks escape in two uneven bursts from opposite pin banks.
      const side = i < 9 ? -1 : 1;
      const angle = overload ? Math.random() * Math.PI * 2
        : (side < 0 ? Math.PI : -.3) + (Math.random() - .5) * 1.35;
      const speed = overload
        ? reach * (i % 2 ? .12 + Math.random() * .4 : .65 + Math.random() * .72)
        : Math.min(440, box.width * .9) * (.45 + Math.random() * .65);
      return {
        x: overload ? 0 : side * chip.width * .52,
        y: overload ? 0 : side * chip.height * .33 + (Math.random() - .5) * chip.height * .2,
        delay: overload ? 0 : (side < 0 ? 0 : .19) + Math.random() * .09,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - gravity * .45,
        life: overload ? .48 + Math.random() * .62 : .25 + Math.random() * .22,
      };
    });

    // Cap the simulation step so a slow frame cannot skip the burst.
    let previous;
    let elapsed = 0;
    function draw(now) {
      elapsed += Math.min(40, now - (previous ?? now));
      previous = now;
      const t = elapsed / 1000;
      pen.clearRect(-x, -y, width, height);
      pen.beginPath();
      for (const spark of sparks) {
        const age = t - spark.delay;
        if (age <= 0 || age >= spark.life) continue;
        const trail = (overload ? .042 : .075) * (1 - age / spark.life);
        const tail = Math.max(0, age - trail);
        pen.moveTo(spark.x + spark.vx * tail, spark.y + spark.vy * tail + gravity * tail * tail);
        pen.lineTo(spark.x + spark.vx * age, spark.y + spark.vy * age + gravity * age * age);
      }
      // Stroke the entire bundle together instead of blurring every particle.
      pen.globalAlpha = overload
        ? Math.max(0, 1 - t / duration)
        : Math.max(0, Math.min(1, (duration - t) / .24));
      if (!overload) {
        pen.strokeStyle = "#ff351c70";
        pen.lineWidth = 5;
        pen.stroke();
      }
      pen.strokeStyle = overload ? "#ff411890" : "#ff5425";
      pen.lineWidth = overload ? 4 : 2.8;
      pen.stroke();
      pen.strokeStyle = overload ? "#ffe499" : "#fff3be";
      pen.lineWidth = overload ? 1.5 : 1.4;
      pen.stroke();
      if (overload && t < .24) flare(0, 0, 1 - t / .24);
      if (t < duration) frame = requestAnimationFrame(draw);
      else light.remove();
    }
    frame = requestAnimationFrame(draw);
  }

  // Advance only after each visible stage completes, even on slower devices.
  hero.querySelector(".fuse-status").addEventListener("animationend", event => {
    if (event.animationName === "restore-power" && hero.dataset.fuse === "tripped") {
      play(0);
    }
  });

  function primeFuse() {
    clicks = 1;
    cooldown = setTimeout(resetFuse, 800);
  }

  // Finish on an early tap without forwarding it to a link or replay.
  // Repeated taps on the processor still count toward the overload.
  hero.addEventListener("click", event => {
    if (!hero.hasAttribute("data-etching") && !document.documentElement.hasAttribute("data-opening")) return;
    const chip = onProcessor(event);
    if (chip && clicks) return;
    event.preventDefault();
    event.stopPropagation();
    finish();
    if (chip) primeFuse();
  }, true);

  function activate(event) {
    if (trigger.disabled || reduced.matches || hero.dataset.fuse === "tripped") return;
    if (!onProcessor(event)) {
      if (!hero.hasAttribute("data-etching")) play();
      return;
    }
    if (!clicks) {
      // A single click follows the original engraving timeline. Only a
      // subsequent click within the overload window heats the processor.
      play();
      primeFuse();
      return;
    }
    clearTimeout(cooldown);
    if (hero.hasAttribute("data-etching")) {
      finish();
      clicks = 1;
    }
    // The first tap may already have skipped the opening and removed its listeners.
    if (clicks === 1) watchInterruptions();
    clicks++;
    if (clicks === 4) {
      hero.dataset.fuse = "tripped";
      return sparkBurst(true);
    }
    hero.dataset.fuse = clicks === 2 ? "warm" : "hot";
    if (clicks === 3) sparkBurst(false);
    cooldown = setTimeout(finish, 800);
  }

  trigger.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.repeat) event.preventDefault();
  });
  trigger.addEventListener("click", activate);
  // On phones the board is a label. Handle the original tap coordinates
  // before the browser forwards a synthetic click to the replay icon.
  board.closest("label").addEventListener("click", event => {
    event.preventDefault();
    activate(event);
  });

  // A late wordmark can enable replay, but must never hide an already
  // visible page or pull someone back from a section link.
  function showTitle() {
    const plain = !mark.naturalWidth;
    document.body.toggleAttribute("data-plain-title", plain);
    mark.style.display = plain ? "none" : "";
    mark.nextElementSibling.hidden = !plain;
  }
  showTitle();
  mark.decode().then(() => {
    showTitle();
    syncReplay();
    reduced.addEventListener("change", syncReplay);
    if (document.documentElement.hasAttribute("data-opening") && window.scrollY <= 8)
      play();
    else finish();
  }, () => {
    showTitle();
    finish();
  });
})();
