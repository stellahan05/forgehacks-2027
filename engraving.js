// Trace the conductors and lettering on a temporary canvas during replay.
(() => {
  const hero = document.querySelector(".hero");
  const trigger = hero?.querySelector(".replay");
  const mark = hero?.querySelector(".drawing img");
  const board = hero?.querySelector(".etch-board");
  if (!trigger || !mark || !board || trigger.dataset.bound) return;
  const socket = board.closest(".hero-pcb");
  const lean = Number(getComputedStyle(socket).getPropertyValue("--lean")) * Math.PI / 180 || 0;
  const sin = Math.sin(lean), cos = Math.cos(lean);
  // Route the leads on the flat desk, then use the board's coordinate
  // system for both the stationary wires and the moving pulse.
  const toDesk = (x, y) => [x * cos - y * sin, y * cos + x * sin];
  const toBoard = ([x, y]) => [x * cos + y * sin, y * cos - x * sin];
  trigger.dataset.bound = "true";
  const nav = document.querySelector(".site-nav");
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
  if (!sheen) return;
  // Keep one clock for the chip, the contacts and all 48 lines of type.
  const end = 2030;
  const openingMs = 1560;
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

  // Cache geometry once. Only conductors feeding the lettering heat up,
  // so the eye can follow the current from the chip to the first cut.
  function trace(path) {
    return {
      path, route: new Path2D(path.getAttribute("d")),
      width: parseFloat(getComputedStyle(path).strokeWidth),
      length: path.getTotalLength(),
    };
  }
  const coreCuts = [...board.querySelectorAll(".pcb-core path")].map(path => ({
    ...trace(path), start: 0, duration: 302, heat: .48,
  }));
  const leads = new Map(
    [...board.querySelectorAll('path[id^="trace-"]')].map(path => [path.id, trace(path)])
  );
  let cuts;
  const links = document.createElementNS(board.namespaceURI, "g");
  links.classList.add("pcb-links");
  const release = document.createElementNS(board.namespaceURI, "g");
  release.classList.add("pcb-release");
  board.querySelector(".board-print").after(links, release);
  const pulses = document.createElementNS(board.namespaceURI, "g");
  pulses.classList.add("pcb-pulses");
  board.append(pulses);

  const core = board.querySelector(".chip-face");
  const signals = [];
  let returnTimer;
  const tail = 12;
  const head = 3;
  // Fan out from the center contact, with no delay for a single phone cable.
  const laneDelay = (index, count) => Math.abs(index - (count - 1) / 2) * 42;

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
        delay: laneDelay(Math.floor(index / 2), pulses.childElementCount / 2),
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

  // The print picks up the pulse as it reaches each bundle.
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
      Math.abs(ends[1][1] - y - 5) * .81 + laneDelay(i, feeds.length) * speed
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
    if (hero.hasAttribute("data-etching")) finish();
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
  window.addEventListener("scroll", () => {
    restType();
    // Once the controller has left the screen, Space should scroll the page.
    if (document.activeElement === trigger && socket.getBoundingClientRect().bottom <= 0) trigger.blur();
  }, { passive: true });
  // Load the second exposure only for pointers that can use it.
  const exposure = board.querySelector(".board-glint");
  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType === "touch") return;
    if (exposure.dataset.src && !reduced.matches && !contrast.matches && board.querySelector(".controller-photo")) {
      exposure.setAttribute("href", exposure.dataset.src);
      delete exposure.dataset.src;
    }
    pulse(false);
  });
  trigger.addEventListener("focus", () => {
    if (trigger.matches(":focus-visible")) pulse(false);
  });
  // Reveal the same board lit from the opposite side at the pointer.
  const lamp = board.querySelector("#work-light");
  trigger.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || !canLightType() || socket.inert) return;
    const box = trigger.getBoundingClientRect();
    const [x, y] = toBoard([
      ((event.clientX - box.left) / box.width - .5) * boardW,
      ((event.clientY - box.top) / box.height - .5) * boardH,
    ]);
    lamp.setAttribute("gradientTransform", `translate(${x} ${y})`);
  });

  // Match the scan lines of stacked.svg to contacts on the shared BizBot controller.
  const bundles = [
    { row: -92, feed: "trace-high", ends: [[675, 5], [675, 15], [675, 25]] },
    { row: -30, feed: "trace-upper", ends: [[658, 105], [658, 115], [658, 125]] },
    { row: 0, feed: "trace-left", ends: [[677, 215], [675, 225], [679, 235]], signal: true },
    { row: 30, feed: "trace-lower", ends: [[647, 264], [661, 274], [671, 284]] },
    { row: 66, feed: "trace-low", ends: [[678, 434], [679, 444], [676, 454]] },
  ];
  const portrait = matchMedia("(max-width: 479px), (orientation: portrait)");

  // Keep a straight lead-in at each contact. Round only the bends in
  // between, using the same path for ink, current and retraction.
  function wire(points) {
    const nudge = ([x, y], [u, v]) => {
      const f = Math.min(.5, 9 / Math.hypot(u - x, v - y));
      return [x + (u - x) * f, y + (v - y) * f];
    };
    let d = String(points[0]);
    for (let i = 1; i < points.length - 1; i++) {
      const pt = points[i];
      d += "L" + nudge(pt, points[i - 1]) + "Q" + pt + " " + nudge(pt, points[i + 1]);
    }
    return d + "L" + points.at(-1);
  }

  function routeLinks() {
    restType();
    const pcb = socket.getBoundingClientRect();
    const title = mark.getBoundingClientRect();
    if (!pcb.width || !title.width) return;
    const scale = boardW / pcb.width;
    const right = (title.right - pcb.left) * scale - boardW / 2;
    const margin = Math.min(Math.max(32, 20 / scale), hero.clientWidth - title.right - 6);
    clearSignals();
    links.replaceChildren();
    release.replaceChildren();
    pulses.replaceChildren();
    cuts = [...coreCuts];
    for (const { row, ends, feed, signal } of bundles) {
      if (portrait.matches && feed !== "trace-low") continue;
      const terminal = portrait.matches ? "trace-top" : feed;
      const primary = signal || portrait.matches;
      const lead = leads.get(terminal);
      lead.start = primary ? 193 : 278 + Math.abs(row) * 1.67;
      lead.duration = 193 + lead.length * 1.95;
      lead.heat = primary ? .92 : .52;
      lead.tip = primary ? .72 : 0;
      cuts.push(lead);
      ends.forEach(([x, y], lane) => {
        const tx = right - title.width * (680 - x) / 680 * scale;
        const ty = (title.top + title.height * y / 499 - pcb.top) * scale - boardH / 2;
        const rowY = row + (lane - 1) * 5;
        const path = document.createElementNS(board.namespaceURI, "path");
        // Lay the wire from the letters so it retracts there on scroll.
        let points;
        if (portrait.matches) {
          // Keep the contact pitch unless the focus ring needs the space.
          const step = Math.min(5, (margin - 10) * scale / 2);
          const edge = right + margin * scale - lane * step;
          const contact = 53 - lane * 5;
          const [port, entry] = toDesk(contact, -140);
          const bend = -156 - lane * 5;
          const outer = Math.max(1, Math.min(13 - lane * 3, edge - tx - 2));
          const inner = 7 + lane * 3;
          points = [[tx, ty], [edge - outer, ty], [edge, ty + outer], [edge, bend - outer],
            [edge - outer, bend], [port + inner, bend], [port, bend + inner], [port, entry], toDesk(contact, -133)];
        } else {
          // Leave a straight length normal to the pad, and use a common
          // elbow across the uneven tips of the S to keep leads apart.
          const [edge, py] = toDesk(-149, rowY);
          const run = Math.min(Math.abs(ty - py), edge - tx - 12);
          const offset = Math.sign(py - ty) * (lane - 1) * 2.4;
          const elbow = Math.max(tx + 6, Math.min(edge - run - 6, (right + edge - run) / 2 - offset));
          points = [[tx, ty], [elbow, ty], [elbow + run, py], [edge, py], toDesk(-142, rowY)];
        }
        points = points.map(toBoard);
        const route = "M" + wire(points);
        const outward = wire(points.reverse());
        if (lane === 1) {
          const pulsePath = document.createElementNS(board.namespaceURI, "path");
          // Use the same route for the engraving and the returning current.
          const inner = lead.path.getAttribute("d");
          pulsePath.setAttribute("d", inner + "L" + outward);
          pulsePath.setAttribute("pathLength", "100");
          pulsePath.setAttribute("stroke-dasharray", tail + " 110");
          const tip = pulsePath.cloneNode();
          tip.setAttribute("stroke-dasharray", head + " 110");
          pulses.append(pulsePath, tip);
        }
        path.setAttribute("d", route);
        if (primary && lane === 1) path.classList.add("signal-line");
        const length = path.getTotalLength();
        links.append(path);
        // The solder line retracts into the lettering as the PCB lifts.
        path.style.setProperty("--wire", length);
        if (lane === 1) {
          const hot = path.cloneNode();
          hot.removeAttribute("class");
          hot.setAttribute("pathLength", "100");
          release.append(hot);
        }
        cuts.push({
          path, route: new Path2D("M" + outward), length, origin: { x, y },
          width: .8, heat: lane === 1 ? .9 : .42,
          start: lead.start + lead.duration + (lane - 1) * 22,
          duration: Math.min(390, 118 + length * 1.55),
          tip: lane === 1 ? (primary ? .72 : .26) : 0,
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
    core.style.opacity = "";
    sheen.setAttribute("gradientTransform", "translate(-96)");
    light.remove();
    light.width = light.height = 0;
    nav?.removeEventListener("click", finish, true);
    window.removeEventListener("scroll", leavePrint);
    window.removeEventListener("keydown", skipPrint);
    window.removeEventListener("resize", finish);
    window.removeEventListener("pagehide", finish);
    reduced.removeEventListener("change", finish);
    routeLinks();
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

  function flare(x, y, power, focus = 1) {
    if (power <= 0) return;
    glow(x, y, 101 * focus, 84 * focus, power, spill);
    glow(x, y, 35 * focus, 32 * focus, power);
    glow(x, y, 94 * focus, 2 * focus, power);
    glow(x, y, 11 * focus, 9 * focus, power, white);
  }

  // Let the status light peak with the processor, before the lettering starts.
  function wake(time, box) {
    const k = box.width / boardW;
    pen.save();
    pen.translate(box.x + box.width / 2, box.y + box.height / 2);
    pen.scale(k, k);
    const strike = Math.exp(-(((time - 214) / 100) ** 2));
    core.style.opacity = strike < .01 ? "" : strike * .88;
    if (strike > .01) {
      glow(0, 0, 76, 70, .42 * strike, spill);
      for (const [x, y] of [[-37, -43], [41, -43], [37, 43], [-41, 43]]) {
        glow(x, y, 28, 32, .65 * strike);
        glow(x, y, 35, 1.12, .67 * strike);
      }
    }
    const led = .36 * strike;
    glow(0, -135, 102, 28, led);
    glow(0, -135, 125, 2, led);
    glow(0, -135, 14, 13, led, white);
    pen.restore();
  }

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

    // Keep the slight variation in the print identical on replay.
    let seed = 2027;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    // Each stripe lights from right to left as the closest contact arrives.
    // On phones the single bundle feeds all 48 stripes from the lower S.
    const feeds = cuts.filter(cut => cut.origin);
    const travel = .91;
    const strokes = dashes.map(({ x, y, width }) => {
      const nearest = feeds.reduce((a, b) =>
        Math.abs(a.origin.y - y - 5) <= Math.abs(b.origin.y - y - 5) ? a : b
      );
      const gap = Math.abs(nearest.origin.y - y - 5);
      const start = nearest.start + nearest.duration
        + (gap * .5 + Math.max(0, nearest.origin.x - x - width)) * travel + (gap ? random() * 34 : 0);
      const duration = 78 + width * travel + random() * 26;
      return { x: x * sx, y: y * sy, width: width * sx, start, duration };
    }).sort((a, b) => a.start - b.start);
    // Leave a single bright tip among the long strokes.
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
        pen.rect(x + width - stroke.cut, y, stroke.cut, rowHeight);
        if (age < duration + coolingMs) hot.push(stroke);
      }
      pen.save();
      // Paint the mask once so the hot strokes don't each clip against all 364 runs.
      pen.fill();
      pen.globalCompositeOperation = "source-in";
      pen.drawImage(ink, -dx / scale, -dy / scale, ink.width / scale, ink.height / scale);
      pen.globalCompositeOperation = "source-atop";
      const fade = clamp((end - time) / coolingMs);
      pen.globalAlpha = fade;
      pen.fillStyle = trail;
      for (const { x, y, width, start, duration, cut } of hot) {
        // Advance the heat beyond the tip while the cut itself stays put.
        const speed = width / duration;
        const head = cut + speed * Math.max(0, time - start - duration);
        const span = speed * coolingMs;
        pen.save();
        pen.translate(x + width - head + span, y);
        pen.scale(-span, 1);
        pen.fillRect(1 - head / span, 0, cut / span, rowHeight);
        pen.restore();
      }
      pen.restore();
      for (const stroke of hot) {
        const age = time - stroke.start;
        const power = fade * clamp(Math.min(age, stroke.duration - age) / 32);
        const y = stroke.y + rowHeight / 2;
        const x = stroke.x + stroke.width - stroke.cut;
        if (!stroke.tip) {
          if (stroke.width < 65 * sx) glow(x, y, 17 * focus, 16 * focus, .27 * power);
          continue;
        }
        flare(x, y, power * .45, focus * .75);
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
    for (const cut of cuts) {
      const { path, length, start, duration, tip } = cut;
      if (time <= start || time >= start + duration + coolingMs) continue;
      const t = progress(time, start, duration);
      const distance = length * t;
      heatTrace(cut, time, distance, box);
      if (!tip || t >= 1) continue;
      // Trace a detached path so moving the glint never forces a layout.
      cut.guide ??= path.cloneNode();
      const p = cut.guide.getPointAtLength(cut.origin ? length - distance : distance);
      // Fade at the processor and lettering, never at the shared solder pad.
      const intensity = clamp((cut.origin ? 1 - t : t) * 11);
      flare(
        box.x + (0.5 + p.x / boardW) * box.width,
        box.y + (0.5 + p.y / boardH) * box.height,
        intensity * tip, focus * .59,
      );
    }
    if (time > 245 && previous < 735) {
      const x = 192 * progress(time, 245, 490) - 96;
      sheen.setAttribute("gradientTransform", `translate(${x}) skewX(-24)`);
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
    // Finish before an About jump moves the controller into BizBot.
    nav?.addEventListener("click", finish, true);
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

  function play() {
    if (reduced.matches) return finish();
    const step = pixelStep(devicePixelRatio);
    hero.style.setProperty("--print-step", `${step}px`);
    finish();
    const id = ++current;
    try {
      window.scrollTo({ top: 0, behavior: "instant" });
      watchInterruptions();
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
      const pcb = local(socket);
      const lens = Math.min(1.1, Math.max(.61, pcb.width / 540));
      // Snap it to the device grid and cap the bitmap on dense displays.
      const ceil = n => Math.ceil(n / step) * step;
      const width = ceil(root.width);
      const height = ceil(root.height);
      const scale = Math.min(
        devicePixelRatio || 1, 2, 4096 / width, 4096 / height,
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
      hero.dataset.etching = "printing";

      const cx = pcb.x + pcb.width / 2, cy = pcb.y + pcb.height / 2;
      // Only run the clock once the first frame is visible.
      let start, previous = 0;
      function draw() {
        const now = performance.now();
        if (id !== current) return;
        if (!hero.isConnected) return finish();
        if (start === undefined && document.hidden) {
          frame = requestAnimationFrame(draw);
          return;
        }
        start ??= now;
        const time = (now - start) * end / openingMs;
        if (time >= end) return finish("printed");
        pen.clearRect(0, 0, width + 1, height + 1);
        letters(time, lens);
        pen.save();
        pen.translate(cx, cy);
        pen.rotate(lean);
        pen.translate(-cx, -cy);
        plotBoard(time, previous, pcb, lens);
        wake(time, pcb);
        pen.restore();
        previous = time;
        frame = requestAnimationFrame(draw);
      }
      // Paint the seated board before the first pulse, even on a cold canvas.
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(draw); });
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
  // Keep the processor target at least 44 pixels wide.
  function onProcessor(event) {
    const box = socket.getBoundingClientRect();
    const radius = Math.max(22, box.width * 44 / boardW);
    const [x, y] = toBoard([event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2]);
    return Math.abs(x) <= radius && Math.abs(y) <= radius;
  }

  function sparkBurst(overload) {
    // The final discharge replaces any warning sparks still in flight.
    cancelAnimationFrame(frame);
    const box = socket.getBoundingClientRect();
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
      play();
    }
  });

  function primeFuse() {
    clicks = 1;
    cooldown = setTimeout(resetFuse, 800);
  }

  // A visible link or replay key should work on the first tap, even mid-print.
  hero.addEventListener("click", event => {
    // Touch users can dismiss the fuse outage just as Escape does.
    if (hero.dataset.fuse === "tripped") {
      event.preventDefault();
      event.stopPropagation();
      return finish();
    }
    if (!hero.hasAttribute("data-etching") && !document.documentElement.hasAttribute("data-opening")) return;
    const chip = onProcessor(event);
    if (event.target.closest("a") || (!chip && event.target.closest(".hero-pcb, .replay"))) return finish();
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
    if (event.code === "Space" && !event.repeat) trigger.dataset.held = "";
  });
  const releaseKey = () => { delete trigger.dataset.held; };
  trigger.addEventListener("keyup", releaseKey);
  trigger.addEventListener("blur", releaseKey);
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
