(() => {
  const layer = document.querySelector("main > .laser-trail");
  if (!layer) return;
  const main = layer.parentElement;
  const path = layer.querySelector("#laser-groove");
  const head = layer.querySelector(".laser-tip");
  const spark = head.querySelector(".laser-light");
  const origin = layer.querySelector(".laser-origin");
  const light = layer.querySelector(".laser-beam");
  let road = main.querySelector(".line-99");
  road?.setAttribute("data-waiting", "");
  const gradient = layer.querySelector("#laser-heat");
  // Each straight run and each crossing has its own scroll interval. A long
  // horizontal cut should stay in view even on very wide displays.
  function measureRoute(main) {
    const [hero, ...sections] = main.querySelectorAll(":scope > section");
    const reminder = sections.pop();
    const box = main.getBoundingClientRect();
    const cue = hero.querySelector(".scroll")?.getBoundingClientRect();
    const rulerStyle = getComputedStyle(reminder);
    // The reminder can be narrower than the route on short screens.
    const gutter = parseFloat(getComputedStyle(sections[0]).paddingLeft);
    const edge = Math.max(13, gutter - Math.min(56, gutter * 0.6));
    const bend = Math.min(32, gutter * 0.5);
    const top = (el) => el.getBoundingClientRect().top - box.top;
    const first = top(sections[0]);
    const rule = parseFloat(getComputedStyle(hero, "::after").left);
    const startX = Number.isFinite(rule)
      ? rule
      : cue
        ? cue.right - box.left + 16
        : gutter;
    const startY = cue ? cue.top + cue.height / 2 - box.top : first;
    const last = top(reminder);
    const height = window.innerHeight;
    // Reach the ruler before the gripper can close the circuit, even if
    // a tall screen already fits both the FAQ and the entire print.
    const crossing = height * 0.6;
    const maxScroll = document.documentElement.scrollHeight - height;
    const print = reminder.querySelector(".signature").getBoundingClientRect();
    const arrival = print.height ? print.bottom - box.top - height - 12 : maxScroll;
    const bottom = Math.max(1, Math.min(last - crossing, maxScroll, arrival));
    const start = Math.max(0, startY - height + 16);
    const enter = Math.min(first - crossing, start + (bottom - start) / 4);
    const stops = [start];
    const lengths = [0];
    let x = startX,
      y = startY,
      length = 0;
    const points = [{ x, y, length }];
    function line(nextX, nextY) {
      length += Math.hypot(nextX - x, nextY - y);
      x = nextX;
      y = nextY;
      points.push({ x, y, length });
    }
    function stop(scroll) {
      stops.push(scroll);
      lengths.push(length);
    }
    line(box.width - edge - bend, startY);
    line(box.width - edge, startY + bend);
    const step = bend * 0.36;
    sections.slice(1).forEach((section, index) => {
      const seam = top(section);
      const center =
        enter + (bottom - enter) * ((seam - first) / (last - first));
      const sweep = Math.min(
        height * 0.17,
        box.width * 0.2,
        (center - stops.at(-1)) / 3,
        (bottom - center) / 3,
      );
      const direction = index % 2 === 0 ? -1 : 1;
      const across = direction < 0 ? edge : box.width - edge;
      const elbow = box.width * ([0.36, 0.68, 0.55][index] ?? 0.5);
      line(x, seam - bend - step);
      if (index) stop(center - sweep);
      line(x + direction * bend, seam - step);
      line(elbow - direction * step, seam - step);
      // Cut one continuous path to the bus stop as it enters view.
      // The turn on the far side still follows the Sponsors heading.
      if (!index) stop(Math.min(center, Math.max(enter, seam - step - height - 24)));
      line(elbow + direction * step, seam + step);
      line(across - direction * bend, seam + step);
      line(across, seam + bend + step);
      stop(center + sweep);
    });
    // The ruler repeats its red ticks from the same gutter on every screen.
    // Choose the tick nearest the last crossing, then approach vertically.
    const rulerBox = reminder.getBoundingClientRect();
    const tickPitch = parseFloat(rulerStyle.getPropertyValue("--ruler-red-pitch")) || 480;
    const tickWidth = parseFloat(rulerStyle.getPropertyValue("--ruler-red-width")) || 2;
    const rulerLeft = rulerBox.left - box.left;
    const firstTick = rulerLeft + gutter + tickWidth / 2;
    const minTick = Math.ceil((rulerLeft + tickWidth / 2 - firstTick) / tickPitch);
    const maxTick = Math.floor((rulerLeft + rulerBox.width - tickWidth / 2 - firstTick) / tickPitch);
    const nearestTick = Math.max(minTick, Math.min(maxTick, Math.round((x - firstTick) / tickPitch)));
    const endX = firstTick + nearestTick * tickPitch;
    const endY = last + (parseFloat(rulerStyle.borderTopWidth) || 0) + 0.5;
    const direction = Math.sign(endX - x);
    const turn = Math.min(bend, Math.abs(endX - x) / 2);
    const lane = last - turn - 8;
    line(x, lane - turn);
    line(x + direction * turn, lane);
    line(endX - direction * turn, lane);
    line(endX, last - 8);
    line(endX, endY);
    stop(bottom);
    // The hero and the body have different maximum widths. Trim the
    // hairline at the first bend, and align the ruler's tiles at the last.
    hero.style.setProperty("--trace-inset", edge + bend + "px");
    sections[0].style.setProperty("--stop-inset", step + "px");
    reminder.style.setProperty("--tick-offset", gutter + "px");
    const d = "M" + points.map(({ x, y }) => `${x} ${y}`).join(" L");
    const tailLength = Math.min(172, Math.max(84, box.width * 0.14));
    return { d, points, stops, lengths, length, startX, startY, tailLength };
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let route;
  let furthest = 0;
  let drawn = 0;
  let frame = 0;
  let previous = 0;
  let lastAdvance = 0;
  let tailStart = 0;
  let heat = 0;
  // Remember the furthest leg and fraction of that leg, so even a reflow
  // (opening an FAQ or rotating a phone) keeps the completed cuts.
  function progressAt(steps, value) {
    const i = steps.findIndex((s) => s > value);
    if (i === 0) return 0;
    if (i < 0) return steps.length - 1;
    return i - 1 + (value - steps[i - 1]) / (steps[i] - steps[i - 1]);
  }
  function advance() {
    const { stops } = route;
    const bottom = stops.at(-1);
    const scroll = window.scrollY >= bottom - 1 ? bottom : window.scrollY;
    furthest = Math.max(furthest, progressAt(stops, scroll));
  }
  function distance(progress = furthest) {
    const { lengths } = route;
    const i = Math.floor(progress);
    const a = lengths[i];
    return a + ((lengths[i + 1] ?? a) - a) * (progress - i);
  }
  function paint(energy) {
    const p = path.getPointAtLength(drawn);
    // Only the short, freshly cut stretch gets a glow. Never reheat a
    // cooled section, even when scrolling starts again mid-fade.
    tailStart = Math.max(tailStart, drawn - route.tailLength * energy);
    const start = path.getPointAtLength(tailStart);
    // A flick can put the stop on screen before the beam finishes its cut.
    if (road && drawn >= route.lengths[1]) {
      road.removeAttribute("data-waiting");
      road = null;
    }
    path.style.strokeDashoffset = String(route.length - drawn);
    head.setAttribute("transform", `translate(${p.x} ${p.y})`);
    head.classList.toggle("landed", drawn === route.length);
    spark.style.opacity = String(heat);
    if (energy <= 0 || drawn - tailStart < 0.1) {
      light.removeAttribute("d");
      return;
    }
    // Include every bend between the ends so the beam hugs the groove.
    let segment = `M${start.x} ${start.y}`;
    for (const point of route.points) {
      if (point.length > tailStart && point.length < drawn)
        segment += ` L${point.x} ${point.y}`;
    }
    light.setAttribute("d", `${segment} L${p.x} ${p.y}`);
    light.style.opacity = String(energy);
    gradient.setAttribute("x1", String(start.x));
    gradient.setAttribute("y1", String(start.y));
    gradient.setAttribute("x2", String(p.x));
    gradient.setAttribute("y2", String(p.y));
  }
  function tick(now) {
    const dt = previous ? now - previous : 16;
    previous = now;
    const target = distance();
    // Let the speed of the cut set the heat. A one-pixel nudge as a
    // trackpad coasts to rest shouldn't fire the laser at full power.
    const gap = target - drawn;
    const power = Math.min(1, gap / 12);
    heat += (power - heat) * (1 - Math.exp(-dt / (power > heat ? 34 : 114)));
    drawn += gap * (1 - Math.exp(-dt / 46));
    // Complete the cut as soon as the tip covers the ruler mark.
    const tolerance = target === route.length ? 2 : 0.35;
    if (target - drawn < tolerance) drawn = target;
    const idle = Math.max(0, now - lastAdvance - 120);
    const energy = Math.max(0, 1 - idle / 580);
    if (energy === 0) heat = 0;
    paint(energy);
    if (energy > 0 || drawn < target) frame = requestAnimationFrame(tick);
    else frame = previous = 0;
  }
  function onScroll() {
    const before = furthest;
    advance();
    if (reduced.matches || furthest <= before) return;
    lastAdvance = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function resetMotion() {
    cancelAnimationFrame(frame);
    frame = previous = heat = 0;
  }
  function layout() {
    const previousRoute = route;
    route = measureRoute(main);
    path.setAttribute("d", route.d);
    path.style.strokeDasharray = String(route.length);
    origin.setAttribute("cx", String(route.startX));
    origin.setAttribute("cy", String(route.startY));
    // Each leg can change length independently. Move the tip and cooling
    // tail with the resized path before the next animation frame.
    if (frame && !reduced.matches) {
      drawn = distance(progressAt(previousRoute.lengths, drawn));
      tailStart = distance(progressAt(previousRoute.lengths, tailStart));
      paint(Number(light.style.opacity));
      onScroll();
      return;
    }
    resetMotion();
    advance();
    drawn = reduced.matches ? route.length : distance();
    tailStart = drawn;
    paint(0);
    layer.style.visibility = "visible";
  }
  layout();
  const observer = new ResizeObserver(layout);
  for (const section of main.querySelectorAll(":scope > section"))
    observer.observe(section);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", layout);
  reduced.addEventListener("change", layout);
})();
