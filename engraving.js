// The opening runs on entry. The board sends a pulse through the printed title.
(() => {
  const hero = document.querySelector(".hero");
  const trigger = hero?.querySelector(".board-switch");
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
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  const { width: boardW, height: boardH } = board.viewBox.baseVal;
  const light = document.createElement("canvas");
  light.className = "etch-light";
  light.setAttribute("aria-hidden", "true");
  const pen = light.getContext("2d");
  if (!pen) {
    delete document.documentElement.dataset.opening;
    hero.dataset.etched = "";
    return;
  }

  const cover = hero.querySelector(".opening-cover");
  const initials = cover.querySelector("svg");
  const arm = initials.querySelector(".arm");
  const leftJaw = initials.querySelector(".fixed-jaw");
  const rightJaw = initials.querySelector(".swing-jaw");
  const drawing = mark.closest(".drawing");
  const clamp = x => Math.max(0, Math.min(x, 1));

  const links = document.createElementNS(board.namespaceURI, "g");
  links.classList.add("pcb-links");
  const release = document.createElementNS(board.namespaceURI, "g");
  release.classList.add("pcb-release");
  const boardPrint = board.querySelector(".board-print");
  boardPrint.after(links, release);
  const pulses = document.createElementNS(board.namespaceURI, "g");
  pulses.classList.add("pcb-pulses");
  board.append(pulses);

  const core = board.querySelector(".chip-face");
  const signals = [];
  let returnTimer;
  const tail = 12;
  const head = 3;
  const arrivalTime = travel => travel * 100 / (100 + tail);
  // Fan out from the center contact, with no delay for a single phone cable.
  const laneDelay = (index, count) => Math.abs(index - (count - 1) / 2) * 42;

  function clearSignals() {
    clearTimeout(returnTimer);
    for (const light of signals) light.cancel();
    signals.length = 0;
  }

  function pulse(fromTitle) {
    if (reduced.matches || hero.hasAttribute("data-etching") || document.documentElement.hasAttribute("data-opening") || socket.inert || hero.dataset.fuse)
      return;
    clearSignals();
    const travel = portrait.matches ? 620 : 530;
    const timing = { delay: fromTitle ? arrivalTime(travel) : 0, duration: 450 };
    signals.push(core.animate([
      { opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 },
    ], timing));
    if (!fromTitle) returnTimer = setTimeout(sendCurrent, arrivalTime(travel));
    lightWires(fromTitle, travel);
  }

  function lightWires(fromTitle, travel, opening = false) {
    const count = pulses.childElementCount / 2;
    // Both layers share a normalized path. Keep the white tip at the front
    // of the copper tail, including when current runs toward the processor.
    for (const [index, path] of Array.from(pulses.children).entries()) {
      const bundle = Math.floor(index / 2);
      const delay = laneDelay(bundle, count) * (opening ? .5 : 1);
      const shift = !fromTitle && index % 2 ? head - tail : 0;
      signals.push(path.animate([
        { strokeDashoffset: String(tail + shift), opacity: 0 },
        { opacity: 1, offset: .11 },
        { opacity: 1, offset: .89 },
        { strokeDashoffset: String(-100 + shift), opacity: 0 },
      ], {
        duration: travel,
        delay,
        direction: fromTitle ? "reverse" : "normal",
      }));
      // The pulse starts at the chip. Draw the three wires only once its
      // tip reaches the edge of the board, using the center wire for timing.
      if (!opening || index % 2) continue;
      const first = bundle * 3;
      const arrival = arrivalTime(travel);
      const duration = arrival * links.children[first + 1].getTotalLength() / path.getTotalLength();
      for (let lane = first; lane < first + 3; lane++) {
        const wire = links.children[lane];
        signals.push(wire.animate({
          strokeDashoffset: [-wire.style.getPropertyValue("--wire") + "px", "0px"],
        }, { duration, delay: delay + arrival - duration, fill: "backwards" }));
      }
    }
  }

  // Each printed line acts like a short spring. Stretch it between the
  // letters, keeping the outer edges fixed where the copper is soldered.
  const stripeY = Array.from({ length: 48 }, (_, i) => i * 10 + (i >= 24 ? 19 : 0));
  let touchTimer, ripple, typeFrame, cursorX, cursorY;
  function canLightType() {
    return mark.naturalWidth && !reduced.matches && !document.documentElement.hasAttribute("data-opening") &&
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
  // Removing the cover can fire pointerenter under a stationary cursor.
  mark.addEventListener("pointermove", event => {
    // WebKit can dispatch another move at the same point after a scroll.
    if (event.pointerType === "touch" ||
        (event.clientX === cursorX && event.clientY === cursorY)) return;
    if (cursorX == null) pulse(true);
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
  window.addEventListener("blur", restType);
  window.addEventListener("scroll", () => {
    restType();
    // Once the controller has left the screen, Space should scroll the page.
    if (document.activeElement === trigger && socket.getBoundingClientRect().bottom <= 0) trigger.blur();
  }, { passive: true });
  // Hover, focus and click can arrive together. Let an existing pulse finish.
  function signalBoard() {
    if (ripple?.wave || signals.some(signal => signal.playState === "running")) return;
    pulse(false);
  }
  let overBoard = false;
  trigger.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || overBoard) return;
    overBoard = true;
    signalBoard();
  });
  trigger.addEventListener("pointerleave", () => { overBoard = false; });
  trigger.addEventListener("focus", () => {
    if (trigger.matches(":focus-visible")) signalBoard();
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
    const title = drawing.getBoundingClientRect();
    if (!pcb.width || !title.width) return;
    const scale = boardW / pcb.width;
    const right = (title.right - pcb.left) * scale - boardW / 2;
    const margin = Math.min(Math.max(32, 20 / scale), hero.clientWidth - title.right - 6);
    clearSignals();
    links.replaceChildren();
    release.replaceChildren();
    pulses.replaceChildren();
    for (const { row, ends, feed, signal } of bundles) {
      if (portrait.matches && feed !== "trace-low") continue;
      const terminal = portrait.matches ? "trace-top" : feed;
      const primary = signal || portrait.matches;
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
          const inner = board.querySelector("#" + terminal).getAttribute("d");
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
      });
    }
    if (hero.hasAttribute("data-etching")) {
      lightWires(false, portrait.matches ? 490 : 420, true);
      for (const signal of signals) signal.pause();
    }
  }

  let frame, resizePrint, current = 0;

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
    resizePrint = null;
    document.documentElement.removeAttribute("data-opening");
    hero.dataset.etched = reason === "printed" ? "printed" : "";
    hero.removeAttribute("data-etching");
    cover.style.opacity = "";
    cover.style.pointerEvents = "";
    initials.style.opacity = "";
    socket.style.opacity = "";
    boardPrint.style.opacity = "";
    mark.style.maskPosition = "";
    for (const el of [arm, leftJaw, rightJaw, mark]) el.style.transform = "";
    mark.style.clipPath = "";
    light.remove();
    light.width = light.height = 0;
    nav?.removeEventListener("click", finish, true);
    window.removeEventListener("scroll", leavePrint);
    window.removeEventListener("keydown", skipPrint);
    window.removeEventListener("resize", handleResize);
    window.removeEventListener("pagehide", finish);
    window.removeEventListener("beforeprint", finish);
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

  // Ease in and out with a short hold on each initial.
  function ease(t) {
    const x = clamp(t);
    return x * x * x * (10 + x * (6 * x - 15));
  }

  function measureOpening() {
    const box = drawing.getBoundingClientRect();
    const icon = initials.getBoundingClientRect();
    if (!icon.height || !box.width || !box.height) return null;
    return {
      dx: icon.left + icon.width / 2 - box.left - box.width / 2,
      dy: icon.top + icon.height / 2 - box.top - box.height / 2,
      sx: icon.height * 680 / 499 / box.width,
      sy: icon.height / box.height,
    };
  }

  let pinsReady = false;
  function powerOn(time) {
    socket.style.opacity = ease((time - 1360) / 205);
    if (pinsReady) boardPrint.style.opacity = ease((time - 1460) / 580);

    // Drive both the light and the copper from the opening clock after any resize.
    const elapsed = Math.max(0, time - (portrait.matches ? 1490 : 1530));
    for (const signal of signals) signal.currentTime = elapsed;

    const dim = clamp((time - 1325) / 300);
    const lit = clamp((time - 1840) / 340);
    mark.style.maskPosition = 50 * (dim + lit) + "% 0";
    const reveal = (time - 1720) / 480;
    cover.style.opacity = 1 - ease(reveal);
    if (reveal > .19) cover.style.pointerEvents = "none";
  }

  function openName(time, { dx, dy, sx, sy }) {
    if (time >= 1325 && hero.dataset.etching === "printing") hero.dataset.etching = "landing";
    const turn = ease((time - 285) / 371);
    const travel = clamp((time - 803) / 536);
    const open = travel * travel * (3 - 2 * travel);
    arm.style.transform = "rotate(" + (-90 * turn) + "deg)";
    const shift = 77 * open;
    const squeeze = 1 - open * .89;
    leftJaw.style.transform = "translateX(" + -shift + "px) scaleX(" + squeeze + ")";
    rightJaw.style.transform = "translateX(" + shift + "px) scaleX(" + squeeze + ")";
    initials.style.opacity = 1 - ease((open - .68) / .32);

    // Keep F and H at the left edge as the jaws open. Carry the same
    // lettering to its final position so it stays readable throughout.
    mark.style.clipPath = open === 1 ? "none" : "inset(0 " + (1 - open) * 100 + "% 0 0)";
    const t = clamp((time - 1320) / 575);
    const offset = (1 - t) ** 4 * (1 + 4 * t);
    mark.style.transform = "translate(" + dx * offset + "px, " + dy * offset + "px) " +
      "scale(" + (1 + (sx - 1) * offset) + "," + (1 + (sy - 1) * offset) + ") translateX(" + (1 - open) * 50 + "%)";
    if (time >= 1325) powerOn(time);
  }

  function leavePrint() {
    if (window.scrollY > 8) finish();
  }

  // Restore the normal focus order before the browser chooses a target.
  function skipPrint(event) {
    // Skip with Space without also pressing the board switch on keyup.
    if (event.code === "Space" && event.target === trigger) event.preventDefault();
    if (event.key === "Tab" || event.key === "Escape" || event.code === "Space") finish();
  }

  function handleResize() {
    if (resizePrint) resizePrint();
    else finish();
  }

  function watchInterruptions() {
    // Finish before an About jump moves the controller into BizBot.
    nav?.addEventListener("click", finish, true);
    window.addEventListener("scroll", leavePrint, { passive: true });
    window.addEventListener("keydown", skipPrint);
    window.addEventListener("resize", handleResize);
    window.addEventListener("pagehide", finish);
    window.addEventListener("beforeprint", finish);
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

  function playOpening() {
    if (reduced.matches || window.scrollY > 8) return finish();
    const id = ++current;
    watchInterruptions();
    hero.style.setProperty("--print-step", pixelStep(devicePixelRatio) + "px");
    hero.dataset.etching = "printing";
    delete document.documentElement.dataset.opening;
    // A slow or missing lighting pass should leave the regular board visible.
    board.querySelector(".pin-light")?.decode?.().then(() => {
      pinsReady = hero.dataset.etching === "printing";
    }, () => {});
    let layout, last, time = 0;
    resizePrint = () => { layout = null; };

    function draw(now) {
      if (id !== current) return;
      if (!hero.isConnected || window.scrollY > 8) return finish();
      if (document.hidden) {
        last = undefined;
      } else {
        if (last != null) time += Math.min(56, now - last);
        last = now;
        if (time >= 2250) return finish("printed");
        try {
          if (!layout) {
            layout = measureOpening();
            if (!layout) return finish();
            routeLinks();
          }
          openName(time, layout);
        } catch {
          return finish();
        }
      }
      frame = requestAnimationFrame(draw);
    }
    draw();
  }

  function syncSwitch() {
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
    if (resizePrint) resizePrint();
    else routeLinks();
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

  hero.querySelector(".fuse-status").addEventListener("animationend", event => {
    if (event.animationName === "restore-power" && hero.dataset.fuse === "tripped") finish();
  });

  // A tap can skip the opening. Leave links usable on that same tap.
  hero.addEventListener("click", event => {
    const outage = hero.dataset.fuse === "tripped";
    if (!outage && !hero.hasAttribute("data-etching") && !document.documentElement.hasAttribute("data-opening")) return;
    if (outage || !event.target.closest("a")) {
      event.preventDefault();
      event.stopPropagation();
    }
    // Extra taps must not cancel the sparks. Afterward, tap off the board to skip recovery.
    if (outage && (light.isConnected || event.target === trigger || socket.contains(event.target))) return;
    finish();
  }, true);

  function activate(event) {
    if (trigger.disabled || socket.inert || hero.dataset.fuse === "tripped") return;
    if (!onProcessor(event)) {
      if (clicks) finish();
      return signalBoard();
    }

    // Only consecutive presses on the processor count toward the fuse.
    clearTimeout(cooldown);
    clicks++;
    if (clicks === 1) {
      signalBoard();
      cooldown = setTimeout(resetFuse, 800);
      return;
    }
    if (clicks === 2) {
      clearSignals();
      restType();
      watchInterruptions();
    }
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
  // Use the original tap coordinates and suppress the label’s forwarded click.
  socket.addEventListener("click", event => {
    event.preventDefault();
    activate(event);
  });

  // A late wordmark must never cover a page that is already visible.
  function showTitle() {
    const plain = !mark.naturalWidth;
    document.body.toggleAttribute("data-plain-title", plain);
    mark.style.display = plain ? "none" : "";
    mark.nextElementSibling.hidden = !plain;
  }
  // Leave a readable title if the cover is dismissed before the image arrives.
  if (!mark.complete) showTitle();
  mark.decode().then(() => {
    showTitle();
    syncSwitch();
    reduced.addEventListener("change", syncSwitch);
    if (document.documentElement.hasAttribute("data-opening") && (!location.hash || location.hash === "#top")) playOpening();
    else finish();
  }, () => {
    showTitle();
    finish();
  });
})();
