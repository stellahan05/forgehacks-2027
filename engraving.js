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

  const cuts = [...board.querySelectorAll("[data-cut]")].map((path) => {
    const [start, duration] = path.dataset.cut.split(" ").map(Number);
    return { path, start, duration, length: path.getTotalLength() };
  });
  const details = [...board.querySelectorAll("[data-stage]")];
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  const smooth = (x) => x * x * (3 - 2 * x);
  let frame,
    current = 0;

  function finish() {
    cancelAnimationFrame(frame);
    current++;
    hero.dataset.etched = "";
    hero.removeAttribute("data-etching");
    for (const { path } of cuts) {
      path.style.strokeDasharray = "";
      path.style.strokeDashoffset = "";
    }
    for (const group of details) group.style.opacity = "";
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
    const hot = document.createElement("canvas");
    hot.width = ink.width;
    hot.height = ink.height;
    const heat = hot.getContext("2d");
    heat.drawImage(ink, 0, 0);
    heat.globalCompositeOperation = "source-in";
    heat.fillStyle = "#ff4934";
    heat.fillRect(0, 0, ink.width, ink.height);
    const sw = box.width / ink.width,
      sh = box.height / ink.height;
    const rows = Array.from({ length: 48 }, (_, i) => {
      const top = (i % 24) * 10 + (i < 24 ? 0 : 259);
      const y = Math.round((top * ink.height) / 499);
      const h = Math.round(((top + 10) * ink.height) / 499) - y;
      return {
        y,
        h,
        pass: Math.floor(i / 12),
        start: 55 + Math.floor(i / 12) * 565 + (i % 12) * 10,
      };
    });
    return (time) => {
      let point;
      for (const { y, h, pass, start } of rows) {
        const u = clamp((time - start) / 480);
        if (!u) continue;
        const forward = pass % 2 === 1;
        const width = Math.round(ink.width * (0.68 * u + 0.32 * smooth(u)));
        if (width < 1) continue;
        const left = forward ? 0 : ink.width - width;
        const strip = (image, x, w) =>
          pen.drawImage(
            image,
            x,
            y,
            w,
            h,
            box.x + x * sw,
            box.y + y * sh,
            w * sw,
            h * sh,
          );
        strip(ink, left, width);
        if (u === 1) continue;
        const edge = forward ? width - 1 : left;
        // Each stroke keeps a red tail for a few milliseconds after contact.
        const tail = Math.min(width, Math.round(ink.width * 0.034));
        pen.globalAlpha = 0.78 * clamp((1 - u) * 10);
        strip(hot, forward ? width - tail : left, tail);
        pen.globalAlpha = 1;
        const mid = y + Math.floor(h / 2);
        if (!point && pixels[4 * (ink.width * mid + edge) + 3] > 120)
          point = { x: box.x + edge * sw, y: box.y + mid * sh };
      }
      if (point) flare(point.x, point.y, 0.97, time);
    };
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
      for (const cut of cuts)
        cut.path.style.strokeDasharray = String(cut.length);
      window.addEventListener("resize", finish);
      window.addEventListener("pagehide", finish);
      reduced.addEventListener("change", finish);
      const start = performance.now();
      function draw(now) {
        if (id !== current) return;
        const time = Math.max(0, now - start);
        if (time >= 2470 || !hero.isConnected) return finish();
        pen.clearRect(0, 0, root.width, root.height);
        letters(time);
        for (const group of details) {
          const alpha = Number(group.getAttribute("opacity") || 1);
          group.style.opacity = String(
            alpha * smooth(clamp((time - Number(group.dataset.stage)) / 430)),
          );
        }
        for (const { path, length, start, duration } of cuts) {
          const t = clamp((time - start) / duration);
          const distance = length * (0.65 * t + 0.35 * smooth(t));
          path.style.strokeDashoffset = String(length - distance);
          if (t === 0 || t === 1) continue;
          const p = path.getPointAtLength(distance);
          flare(
            pcb.x + (p.x * pcb.width) / 600,
            pcb.y + (p.y * pcb.height) / 720,
            0.84,
            time,
          );
        }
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
