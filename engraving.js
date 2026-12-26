// Keep the board and lettering in SVG at rest. The laser, heat and motion
// share those shapes and use a temporary canvas only while they're active.
(() => {
  const hero = document.querySelector(".hero");
  const trigger = hero?.querySelector(".replay");
  const mark = hero?.querySelector(".drawing img");
  const board = hero?.querySelector(".etch-board");
  if (!trigger || !mark || !board || trigger.dataset.bound) return;
  const socket = board.closest(".hero-pcb");
  const moving = board.querySelector(".board-print");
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
  let returnTimer;
  const tail = 12;
  const head = 3;
  const laneDelay = 32;

  function clearSignals() {
    clearTimeout(returnTimer);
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
    if (!fromTitle) returnTimer = setTimeout(sendCurrent, arrival);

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
        delay: Math.floor(index / 2) * laneDelay,
        direction: fromTitle ? "reverse" : "normal",
      }));
    }
  }

  // Each printed line acts like a short spring. Stretch it between the
  // letters, keeping the outer edges fixed where the copper is soldered.
  const contrast = matchMedia("(forced-colors: active)");
  const stripeY = Array.from({ length: 48 }, (_, i) => i * 10 + (i >= 24 ? 19 : 0));
  let touchTimer, ripple, typeFrame, cursorX, cursorY;
  function canLightType() {
    return mark.naturalWidth && !reduced.matches && !contrast.matches &&
      !hero.hasAttribute("data-etching") && !hero.dataset.fuse;
  }
  function restType() {
    clearTimeout(returnTimer);
    if (!ripple) return;
    cancelAnimationFrame(typeFrame);
    clearTimeout(touchTimer);
    typeFrame = 0;
    ripple.image.remove();
    ripple = null;
  }
  function typeSurface(box) {
    const scale = Math.min(devicePixelRatio, 3, 2580 / box.width);
    const image = document.createElement("canvas");
    image.setAttribute("aria-hidden", "true");
    image.width = Math.round(box.width * scale);
    image.height = Math.round(box.height * scale);
    const ink = image.cloneNode();
    const ctx = image.getContext("2d");
    const base = ink.getContext("2d");
    if (!ctx || !base) return;
    base.drawImage(mark, 0, 0, image.width, image.height);
    return { ink, image, ctx };
  }
  function drawRows({ ctx, ink, image, wave }, x, y = 0, level = 0, drag = 0) {
    const { width, height } = image;
    ctx.clearRect(0, 0, width, height);
    for (const [row, start] of stripeY.entries()) {
      const upper = Math.round(start * height / 499);
      const size = Math.round((start + 10) * height / 499) - upper;
      const distance = start + 5 - y;
      const reach = level && level * Math.exp(-((distance / 98) ** 2));
      const center = wave ? x + wave[row] : x;
      let left = 0;
      let source = 0;
      for (let col = 1; col <= 5; col++) {
        const edge = Math.round(col * width / 5);
        const dx = col * 136 - center;
        const offset = wave ? -14 : (dx * .48 + drag) * reach;
        const bend = offset * Math.exp(-((dx / 128) ** 2));
        const right = col === 5 ? width : edge + bend * width / 680;
        ctx.drawImage(ink, source, upper, edge - source, size, left, upper, right - left, size);
        left = right;
        source = edge;
      }
    }
  }

  // The current arrives at each bundle 32ms apart, then spreads along
  // the rows of that letter. Use the closest live trace for each row.
  function sendCurrent() {
    if (!canLightType() || ripple?.active || socket.inert) return;
    restType();
    const s = typeSurface(mark.getBoundingClientRect());
    if (!s) return;
    ripple = s;
    const { image, ctx } = s;
    const { width, height } = image;
    const feeds = portrait.matches ? bundles.slice(-1) : bundles;
    const speed = 1.82;
    s.wave = stripeY.map(y => Math.min(...feeds.map(({ ends }, i) =>
      Math.abs(ends[1][1] - y - 5) * .81 + i * laneDelay * speed
    )));
    const stop = -218 - Math.max(...s.wave);
    const heat = ctx.createLinearGradient(0, 0, 1, 0);
    heat.addColorStop(0, "#fffbe500");
    heat.addColorStop(.12, "#fff8c9");
    heat.addColorStop(.3, "#ff6226");
    heat.addColorStop(.53, "#ff3615cf");
    heat.addColorStop(1, "#fa391200");
    const start = performance.now();
    function flash(now) {
      const x = 697 - (now - start) * speed;
      if (x < stop) return restType();
      drawRows(s, x);
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      ctx.scale(width / 680, height / 499);
      ctx.fillStyle = heat;
      s.wave.forEach((delay, row) => {
        ctx.save();
        ctx.translate(x + delay - 18, stripeY[row]);
        ctx.scale(164, 1);
        ctx.fillRect(0, 0, 1, 10);
        ctx.restore();
      });
      ctx.restore();
      if (!image.isConnected) mark.after(image);
      typeFrame = requestAnimationFrame(flash);
    }
    typeFrame = requestAnimationFrame(flash);
  }

  function moveType(now) {
    typeFrame = 0;
    const s = ripple;
    const dt = Math.min(50, Math.max(1, now - s.last));
    s.last = now;
    const follow = 1 - Math.exp(-dt / 62);
    s.x += (s.targetX - s.x) * follow;
    s.y += (s.targetY - s.y) * follow;
    s.level += (s.active - s.level) * (1 - Math.exp(-dt / (s.active ? 70 : 114)));
    if (!s.active && s.level < .009) return restType();

    const { image, ctx, x, y, level } = s;
    const { width, height } = image;
    const drag = 30 * Math.tanh((s.targetX - x) / 61);
    drawRows(s, x, y, level, drag);
    ctx.save();
    ctx.scale(width / 680, height / 499);
    ctx.translate(x, y);
    ctx.globalAlpha = level;
    ctx.globalCompositeOperation = "source-atop";
    const lit = ctx.createRadialGradient(0, 0, 0, 0, 0, 124);
    lit.addColorStop(0, "#ffffe7");
    lit.addColorStop(.11, "#ffae60");
    lit.addColorStop(.31, "#ff4820");
    lit.addColorStop(.55, "#fb330d8f");
    lit.addColorStop(1, "#fd441400");
    ctx.fillStyle = lit;
    ctx.fillRect(-124, -124, 248, 248);
    // Cool the spill near the boundary without dimming the ink itself.
    ctx.globalAlpha = level * clamp(Math.min(x, 680 - x, y, 499 - y) / 88);
    ctx.globalCompositeOperation = "destination-over";
    ctx.drawImage(spill, -142, -120, 284, 240);
    ctx.restore();
    if (!image.isConnected) mark.after(image);
    if (!s.active || level < .998 || Math.abs(s.targetX - x) + Math.abs(s.targetY - y) > .15)
      typeFrame = requestAnimationFrame(moveType);
  }

  function contact(event) {
    if (!canLightType()) return;
    const box = mark.getBoundingClientRect();
    const targetX = (event.clientX - box.left) * 680 / box.width;
    const targetY = (event.clientY - box.top) * 499 / box.height;
    if (ripple?.wave) restType();
    if (!ripple) {
      ripple = typeSurface(box);
      if (!ripple) return;
      Object.assign(ripple, { x: targetX, y: targetY, last: performance.now() - 12, level: 0 });
    }
    Object.assign(ripple, { targetX, targetY, active: 1 });
    if (!typeFrame) typeFrame = requestAnimationFrame(moveType);
  }
  function coolType() {
    if (!ripple || ripple.wave) return;
    ripple.active = 0;
    if (!typeFrame) typeFrame = requestAnimationFrame(moveType);
  }
  mark.addEventListener("pointerenter", event => {
    if (event.pointerType !== "touch") pulse(true);
  });
  mark.addEventListener("pointermove", event => {
    // WebKit can dispatch another move at the same point after a scroll.
    if (event.pointerType === "touch" ||
        (event.clientX === cursorX && event.clientY === cursorY)) return;
    cursorX = event.clientX;
    cursorY = event.clientY;
    contact(event);
  });
  mark.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch") return;
    pulse(true);
    contact(event);
    clearTimeout(touchTimer);
    touchTimer = setTimeout(coolType, 175);
  });
  mark.addEventListener("pointerleave", event => {
    if (event.pointerType === "touch") return;
    cursorX = cursorY = null;
    coolType();
  });
  mark.addEventListener("pointercancel", restType);
  contrast.addEventListener("change", restType);
  window.addEventListener("blur", restType);
  window.addEventListener("scroll", restType, { passive: true });
  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType !== "touch") pulse(false);
  });
  trigger.addEventListener("focus", () => {
    if (trigger.matches(":focus-visible")) pulse(false);
  });
  // The pins pick up the point light. Its reflection travels more slowly
  // across the brushed cap and stays on the same axis as the opening sweep.
  const copperLight = board.querySelector("#copper-heat");
  const capLight = board.querySelector("#cap-reflection");
  trigger.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || !canLightType() || socket.inert) return;
    const box = trigger.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width - .5) * boardW;
    const y = ((event.clientY - box.top) / box.height - .5) * boardH;
    copperLight.setAttribute("gradientTransform", `translate(${x} ${y})`);
    capLight.setAttribute("gradientTransform", `translate(${.72 * (x + y * .45)}) skewX(-24)`);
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
    restType();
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
        const length = path.getTotalLength();
        links.append(path);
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
    moving.removeAttribute("transform");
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

  // One soft pool, a very narrow reflection, and the white cutting point.
  // Stamp the same three soft edges at every scale instead of shading an
  // entire close-up with a new radial gradient on every frame.
  function pool(stops) {
    const stamp = document.createElement("canvas");
    stamp.width = stamp.height = 256;
    const ctx = stamp.getContext("2d");
    const tint = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [i, t] of [0, .11, .34, 1].entries()) tint.addColorStop(t, stops[i]);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 256, 256);
    return stamp;
  }
  const ember = pool(["#ff9951e6", "#ff341983", "#ed190d35", "#a1110600"]);
  const white = pool(["#ffffff", "#fff6cd", "#ff4918cc", "#ff230500"]);
  const spill = pool(["#ff461e66", "#fd300c4f", "#e7150926", "#d00f0800"]);

  function glow(x, y, width, height, intensity, ink = ember) {
    if (intensity < .012) return;
    pen.save();
    if (ink !== spill) pen.globalCompositeOperation = "lighter";
    pen.globalAlpha = clamp(intensity);
    pen.drawImage(ink, x - width, y - height, 2 * width, 2 * height);
    pen.restore();
  }

  // Continuous rays are reserved for the die outline and the long type cuts.
  function flare(x, y, power, focus = 1, angle) {
    if (power <= 0) return;
    if (angle !== undefined) {
      pen.save();
      pen.translate(x, y);
      pen.rotate(angle);
      pen.scale(focus, focus);
      pen.globalCompositeOperation = "lighter";
      pen.globalAlpha = power;
      const ray = pen.createLinearGradient(0, 0, 78, 0);
      ray.addColorStop(0, "#fff1db");
      ray.addColorStop(.05, "#ff7b36");
      ray.addColorStop(.3, "#fe2c1280");
      ray.addColorStop(1, "#f3140a00");
      pen.fillStyle = ray;
      pen.fillRect(0, -.72, 78, 1.44);
      pen.restore();
    }
    glow(x, y, 101 * focus, 84 * focus, power, spill);
    glow(x, y, 35 * focus, 32 * focus, power);
    glow(x, y, 94 * focus, 2 * focus, power);
    glow(x, y, 11 * focus, 9 * focus, power, white);
  }

  // Follow the same cut corners as the finished board. The wave leaves the
  // processor as its first pins make contact, then dies at the edge.
  const boardShape = new Path2D(board.querySelector("#outline").getAttribute("d"));
  function wake(time, box) {
    const k = box.width / boardW;
    pen.save();
    pen.translate(box.x + box.width / 2, box.y + box.height / 2);
    pen.scale(k, k);
    const strike = Math.exp(-(((time - 331) / 100) ** 2));
    if (strike > .01) {
      glow(0, 0, 76, 70, .42 * strike, spill);
      for (const [x, y] of [[-37, -43], [41, -43], [37, 43], [-41, 43]]) {
        glow(x, y, 28, 32, .65 * strike);
        glow(x, y, 35, 1.12, .67 * strike);
      }
    }
    const t = clamp((time - 355) / 770);
    if (t > 0 && t < 1) {
      const front = 46 + 108 * (1 - (1 - t) ** 1.6);
      const power = .485 * clamp(t * 6) * (1 - t * t);
      for (let r = 55; r <= 163; r += 6) {
        const strength = power * Math.exp(-(((r - front) / 23) ** 2));
        if (strength < .01) continue;
        pen.save();
        pen.scale(r / 145, r / 145);
        pen.lineWidth = .57 * 145 / r;
        pen.strokeStyle = `rgba(255,58,17,${strength})`;
        pen.stroke(boardShape);
        pen.restore();
      }
    }
    const led = Math.exp(-(((time - 1625) / 181) ** 2));
    glow(0, -135, 102, 28, led);
    glow(0, -135, 125, 2, led);
    glow(0, -135, 14, 13, led, white);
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
    for (let i = 1; i <= 11; i++) {
      const launch = duration * i / 12;
      const t = (age - launch) / 192;
      if (t < 0 || t >= 1) continue;
      const origin = x + width * progress(launch, 0, duration);
      const angle = start + i * 2.4;
      const reach = 22 + 32 * (.5 + .5 * Math.sin(start + i * 73)) ** 3;
      const dx = (Math.cos(angle) - .4) * reach;
      const dy = Math.sin(angle) * reach;
      const a = t * (1.7 - .7 * t);
      const b = a + .13 * (1 - t);
      pen.globalAlpha = .86 * (1 - t) ** 2;
      pen.beginPath();
      pen.moveTo(origin + dx * a, y + dy * a);
      pen.lineTo(origin + dx * b, y + dy * b);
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
      let start = 425 + column * 39 + burst * .607 + random() * 132;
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
    return (time, focus) => {
      if (time <= strokes[0].start) return;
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
        const age = time - stroke.start;
        const power = clamp(Math.min(age, stroke.duration - age) / 32);
        const y = stroke.y + rowHeight / 2;
        const x = stroke.x + stroke.cut;
        if (!stroke.tip) {
          if (stroke.width < 65 * sx) glow(x, y, 21 * focus, 23 * focus, .42 * power);
          continue;
        }
        flare(x, y, power, focus, Math.atan2(y - box.height / 2, x - box.width / 2));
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

  function plotBoard(time, previous, box, focus) {
    // Read path geometry before changing SVG attributes. Interleaving the
    // two can force a fresh layout for every hot contact on the same frame.
    for (const cut of cuts) {
      const { path, length, start, duration, tip, tipPower } = cut;
      if (time <= start || time >= start + duration + coolingMs) continue;
      const t = progress(time, start, duration);
      const distance = length * t;
      heatTrace(cut, time, distance, box);
      if (!tip || t >= 1) continue;
      // Measure a detached copy so reading the tip leaves pending SVG changes alone.
      cut.guide ??= path.cloneNode();
      const p = cut.guide.getPointAtLength(distance);
      const intensity = clamp(Math.min(t, 1 - t) * 11);
      flare(
        box.x + (0.5 + p.x / boardW) * box.width,
        box.y + (0.5 + p.y / boardH) * box.height,
        Math.min(1, tipPower * 1.25) * intensity,
        focus * (tipPower > .5 ? .86 : .6),
        tipPower > .6 ? Math.atan2(p.y, p.x) : undefined,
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
      // Frame the die first. Move its vector artwork and light together,
      // leaving the socket, hit area and page layout in their final positions.
      const cx = pcb.x + pcb.width / 2, cy = pcb.y + pcb.height / 2;
      const viewHeight = Math.min(root.height, innerHeight);
      const closeUp = Math.min(518, .54 * root.width, .56 * viewHeight);
      const zoom = Math.min(4.5, closeUp / (88 * pcb.width / boardW));
      const shiftX = root.width / 2 - cx, shiftY = viewHeight / 2 - cy;
      const lens = Math.min(1.1, Math.max(.61, pcb.width / 540));
      // In close-up the red light can reach any edge of the first screen.
      // Snap it to the device grid and cap the bitmap on dense displays.
      const ceil = n => Math.ceil(n / step) * step;
      const width = ceil(root.width);
      const height = ceil(root.height);
      const scale = Math.min(
        devicePixelRatio || 1, 3, 4096 / width, 4096 / height,
        Math.sqrt(6_000_000 / (width * height)),
      );
      const letters = prepareType(local(mark), scale);
      light.width = Math.round(width * scale);
      light.height = Math.round(height * scale);
      Object.assign(light.style, {
        left: "0", top: "0",
        width: `${width}px`, height: `${height}px`,
      });
      pen.scale(scale, scale);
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
        pen.clearRect(0, 0, width + 1, height + 1);
        const t = clamp((time - 207) / 583);
        const near = 1 - t * t * (3 - 2 * t);
        const size = 1 + (zoom - 1) * near;
        letters(time, lens);
        pen.save();
        if (near > 0) {
          const dx = shiftX * near, dy = shiftY * near;
          const toUnit = boardW / pcb.width;
          moving.setAttribute("transform", `translate(${dx * toUnit} ${dy * toUnit}) scale(${size})`);
          pen.translate(cx + dx, cy + dy);
          pen.scale(size, size);
          pen.translate(-cx, -cy);
        } else if (previous < 790) moving.removeAttribute("transform");
        const focus = lens / Math.sqrt(size);
        plotBoard(time, previous, pcb, focus);
        wake(time, pcb);
        pen.restore();
        previous = time;
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    } catch {
      if (id === current) finish();
    }
  }
  function syncReplay() {
    if (reduced.matches) {
      clearSignals();
      restType();
    }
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
    const box = socket.getBoundingClientRect();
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

  // Let a visible link work on its first tap while the print finishes.
  hero.addEventListener("click", event => {
    if (!hero.hasAttribute("data-etching") && !document.documentElement.hasAttribute("data-opening")) return;
    if (event.target.closest("a")) return finish();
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
      if (!hero.hasAttribute("data-etching")) play(0);
      return;
    }
    if (!clicks) {
      // Skip the first visit’s dark pause but keep the overload window.
      play(0);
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
