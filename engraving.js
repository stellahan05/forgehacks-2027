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
  const light = document.createElement("canvas");
  light.className = "etch-light";
  light.setAttribute("aria-hidden", "true");
  const pen = light.getContext("2d");
  if (!pen) {
    hero.dataset.etched = "";
    return;
  }

  const gate = board.querySelector("#pcb-window path");
  const heat = board.querySelector("#pcb-tail");
  if (!gate || !heat) return;
  const wordDuration = 1080;
  const handoff = 70;
  const first = 40;
  const second = first + wordDuration + handoff;
  const end = second + wordDuration;
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  // Constant cutting speed through most of a pass, with a gentle start and stop.
  function travel(t) {
    const u = clamp(t);
    return u * (0.72 + 0.28 * u * (3 - 2 * u));
  }
  let frame,
    current = 0;

  function finish() {
    cancelAnimationFrame(frame);
    current++;
    hero.dataset.etched = "";
    hero.removeAttribute("data-etching");
    gate.removeAttribute("transform");
    heat.removeAttribute("gradientTransform");
    light.remove();
    light.width = light.height = 0;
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

  function prepareType(box, scale) {
    const ink = document.createElement("canvas");
    // Cache at the target resolution, aligned to the 680 by 499 SVG's scan lines.
    ink.width = Math.max(680, Math.round(box.width * scale));
    ink.height = Math.max(499, Math.round(box.height * scale));
    const ctx = ink.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(mark, 0, 0, ink.width, ink.height);
    const pixels = ctx.getImageData(0, 0, ink.width, ink.height).data;
    const sw = box.width / ink.width;
    // The source has two 240-unit words, with a 19-unit gap. Both passes start
    // at the left edge. A slight rake exposes tall vertical stems progressively.
    const words = [
      { start: first, top: 0 },
      { start: second, top: 259 },
    ];
    return (time) => {
      for (const { start, top } of words) {
        if (time <= start) continue;
        const y = box.y + (top * box.height) / 499;
        const height = (240 * box.height) / 499;
        const t = travel((time - start) / wordDuration);
        const slant = height * 0.12;
        const edge = t * (box.width + slant + 30);
        pen.save();
        pen.translate(box.x, y);
        pen.save();
        pen.beginPath();
        pen.moveTo(-slant, 0);
        pen.lineTo(edge, 0);
        pen.lineTo(edge - slant, height);
        pen.lineTo(-slant, height);
        pen.closePath();
        pen.clip();
        pen.drawImage(
          ink,
          0,
          (top * ink.height) / 499,
          ink.width,
          (240 * ink.height) / 499,
          0,
          0,
          box.width,
          height,
        );
        if (t < 1) {
          // Heat only the ink that has just been cut, never the counter of a letter.
          const trail = pen.createLinearGradient(edge - 30, 0, edge, 3.6);
          trail.addColorStop(0, "rgba(245,38,21,0)");
          trail.addColorStop(0.75, "#ff4430");
          trail.addColorStop(0.91, "#ff9871");
          trail.addColorStop(1, "#fff8ee");
          pen.globalCompositeOperation = "source-atop";
          pen.fillStyle = trail;
          pen.fillRect(edge - slant - 32, 0, slant + 32, height);
        }
        pen.restore();
        if (t < 1) {
          // Fixed scan lines keep the contact points from jumping up and down.
          for (const line of [15, 115, 225]) {
            const v = (line * height) / 240;
            const x = edge - 0.12 * v;
            if (x < 0 || x >= box.width) continue;
            const col = Math.floor(x / sw);
            const row = Math.floor(((top + line) * ink.height) / 499);
            const alpha = pixels[(row * ink.width + col) * 4 + 3] / 255;
            if (!alpha) continue;
            pen.save();
            pen.translate(x, v);
            pen.scale(0.72, 0.72);
            flare(0, 0, alpha * 0.88, time + line);
            pen.restore();
          }
        }
        pen.restore();
      }
    };
  }

  function plotBoard(time, box) {
    // One continuous pass. Only the routing layer is clipped, so the processor
    // and five IC packages are visible throughout, including before hydration.
    const x = -18 + 706 * travel((time - first) / (end - first));
    gate.setAttribute("transform", `translate(${x} 0)`);
    heat.setAttribute("gradientTransform", `matrix(1 0 -.06 1 ${x} 0)`);
    // Follow the horizontal copper runs. The angled edge also cuts vertical traces.
    for (const [y, from, to] of [
      [44, 39, 529],
      [688, 39, 510],
      [350, 141, 168],
      [117, 313, 382],
      [537, 468, 496],
    ]) {
      const tip = x - y * 0.06;
      if (tip <= from || tip >= to) continue;
      const glow = clamp(Math.min(tip - from, to - tip) / 14);
      flare(
        box.x + (tip * box.width) / 600,
        box.y + (y * box.height) / 720,
        glow * 0.74,
        time + y,
      );
    }
  }

  async function play(event) {
    if (light.isConnected) finish();
    const id = ++current;
    try {
      await mark.decode();
      if (id !== current || !hero.isConnected) return;
      if (!event && (reduced.matches || scrollY > 0)) return finish();
      const root = hero.getBoundingClientRect();
      if (root.bottom <= 0) return finish();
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
      const letters = prepareType(local(mark), scale);
      light.width = Math.round(root.width * scale);
      light.height = Math.round(root.height * scale);
      pen.scale(scale, scale);
      hero.append(light);
      hero.dataset.etched = "";
      hero.dataset.etching = "";
      window.addEventListener("resize", finish);
      window.addEventListener("pagehide", finish);
      reduced.addEventListener("change", finish);
      const start = performance.now();
      function draw(now) {
        if (id !== current) return;
        const time = Math.max(0, now - start);
        if (time >= end + 20 || !hero.isConnected) return finish();
        pen.clearRect(0, 0, root.width, root.height);
        letters(time);
        plotBoard(time, pcb);
        frame = requestAnimationFrame(draw);
      }
      draw(start);
    } catch {
      if (id === current) finish();
    }
  }
  trigger.disabled = false;
  trigger.addEventListener("click", play);
  if (!location.hash && scrollY < 1 && !reduced.matches) play();
  else finish();
})();
