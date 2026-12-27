const motion = matchMedia("(prefers-reduced-motion: reduce)");
const answers = [...document.querySelectorAll("#answers details")];

// Holding Enter should download one copy or move a switch once.
for (const control of document.querySelectorAll("a[download], .save-program, .save-image, .print-preview, .share-event, .assembly, .line-99, .faq-switch, #answers summary")) {
  control.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.repeat) event.preventDefault();
  });
}

// Very short taps and keyboard activation can finish before :active paints.
const calendar = document.querySelector(".hero .calendar");
if (calendar) {
  let release;
  let down = 0;
  calendar.addEventListener("pointerdown", () => { down = performance.now(); });
  calendar.addEventListener("click", event => {
    if (motion.matches || event.defaultPrevented) return;
    const held = event.pointerType === "mouse" ? performance.now() - down : 0;
    if (held >= 80) return;
    clearTimeout(release);
    calendar.dataset.press = "";
    release = setTimeout(() => { delete calendar.dataset.press; }, 80 - held);
  });
}

// Local previews and links into the schedule should still share the public homepage.
const invite = document.querySelector(".share-event");
if (invite) {
  const url = document.querySelector('meta[property="og:url"]').content;
  const details = { title: document.title, url };
  let native = navigator.share && (!navigator.canShare || navigator.canShare(details));
  const caption = invite.querySelector("span");
  const icon = invite.querySelector("path");
  const copy = icon.getAttribute("d");
  const share = "M6 9H3v12h18V9h-3M12 15V2m-5 5 5-5 5 5";
  let reset;
  function label(copied) {
    caption.textContent = copied ? "Copied" : native ? "Share" : "Copy link";
    icon.setAttribute("d", copied ? "m3 12 6 6L21 5" : native ? share : copy);
  }
  label(false);
  invite.hidden = !native && !navigator.clipboard?.writeText;
  invite.addEventListener("click", async () => {
    if (native) {
      try {
        await navigator.share(details);
      } catch (error) {
        // Cancellation is final. Offer an explicit copy on other failures.
        if (error.name === "AbortError" || error.name === "InvalidStateError") return;
        native = false;
        label(false);
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      label(true);
      clearTimeout(reset);
      reset = setTimeout(() => label(false), 1800);
    } catch {
      window.prompt("Copy the ForgeHacks link", url);
    }
  });
}

// Coast to a stop over the last grid tile. Opening answers can now move
// the sticky column without dragging the drafting plane along with it.
const blueprintField = document.querySelector(".blueprint-field");
function positionGrid(faqTop) {
  if (!blueprintField) return;
  const tile = 200;
  const brake = 1 - Math.max(0, Math.min(1, faqTop / tile));
  const top = window.scrollY + Math.min(0, faqTop);
  const scroll = motion.matches ? 0 : top - tile / 2 * brake ** 2;
  function wrap(value) { return ((value % tile + 1.5 * tile) % tile) - tile / 2; }
  blueprintField.style.setProperty("--grid-travel", `${wrap(-scroll * .3)}px`);
  blueprintField.style.setProperty("--grid-side", `${wrap(scroll * .075)}px`);
}

// Keep native fragment navigation and browser history. The marker also
// follows people who move between the same sections by scrolling.
const navigation = document.querySelector(".site-nav");
const bar = navigation.querySelector(".nav-bar");
const jumps = [...navigation.querySelectorAll(".nav-links a")];
const destinations = jumps.map(link => document.getElementById(link.hash.slice(1)));
// Remember which section links are still at their original landing point.
const anchored = new Map();
// WebKit can leave :target on the previous fragment after a manual history return.
function fragmentTarget() {
  return document.getElementById(location.hash.slice(1));
}
// The hero and section offsets depend on viewport height as well as width.
const viewportChanged = size => size.width !== innerWidth || size.height !== innerHeight;
// A previous scrollend can arrive after the next jump. Track its destination instead.
let pendingJump, jumpTimer;
function endJump() {
  if (pendingJump == null) return;
  pendingJump = null;
  clearTimeout(jumpTimer);
  window.removeEventListener("wheel", releaseAnchor, true);
}
function trackJump(hash) {
  if (motion.matches) return;
  pendingJump = hash;
  // Only the first wheel input during a smooth jump needs to run before native scrolling.
  window.addEventListener("wheel", releaseAnchor, { capture: true, passive: false });
  clearTimeout(jumpTimer);
  jumpTimer = setTimeout(endJump, 1500);
}
// A real departure can land in the same frame as a mobile toolbar resize.
function releaseAnchor(event) {
  if (event.defaultPrevented) return;
  if (event.type === "pointerdown" && event.pointerType !== "touch") return;
  if (event.type === "wheel" && (!event.deltaY || event.ctrlKey)) return;
  if (event.type === "keydown" && !["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) return;
  if (!motion.matches && pendingJump === location.hash && !anchored.has(pendingJump)) {
    // Cancel the glide at the visible position and retain the first wheel movement.
    const wheel = event.type === "wheel" && event.cancelable && event.deltaMode === 0;
    if (wheel) event.preventDefault();
    window.scrollTo({ top: scrollY + (wheel ? event.deltaY : 0), behavior: "instant" });
  }
  endJump();
  if (event.type !== "pointerdown") anchored.delete(location.hash);
}
for (const type of ["pointerdown", "wheel", "touchmove", "keydown"])
  window.addEventListener(type, releaseAnchor, { passive: true });
let navOffsets;
let marked = -1;
let navFrame = 0;
function updateNav() {
  navFrame = 0;
  const hash = location.hash;
  const size = anchored.get(hash);
  if (size && viewportChanged(size)) {
    anchored.delete(hash);
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }
  const docked = bar.getBoundingClientRect().top <= .5;
  const guide = Math.min(innerHeight * .33, 206);
  const boxes = destinations.map(section => section.getBoundingClientRect());
  const last = boxes.length - 1;
  let current = boxes.findLastIndex(box => box.top <= guide);

  // On tall screens two links can land at the same bottom scroll position.
  // Honour the requested section if it is entirely visible there.
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  if (atEnd) {
    const target = fragmentTarget();
    const requested = destinations.findIndex((section, i) =>
      boxes[i].top >= 0 && section.contains(target));
    current = requested < 0 ? last : requested;
  } else if (boxes[last].top > guide) {
    // Opening an answer can move the page end without moving the FAQ.
    const faq = boxes[last];
    const reading = boxes[last - 1].top < 0 && faq.top <= innerHeight / 2 && faq.bottom <= innerHeight;
    const expanded = location.hash === jumps[last].hash && faq.top <= innerHeight * 2 / 3 &&
      answers.some(item => item.open);
    if (reading || expanded) current = last;
  }
  if (!navOffsets) {
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    navOffsets = destinations.map(section => padding + parseFloat(getComputedStyle(section).scrollMarginTop));
  }
  const distance = boxes[current]?.top - navOffsets[current];
  // A short last section can land at the page end below the usual offset.
  if (jumps[current]?.hash === hash && (Math.abs(distance) < 2 || (atEnd && distance > 0)))
    anchored.set(hash, { width: innerWidth, height: innerHeight });
  else
    anchored.delete(hash);
  if (hash === pendingJump && (anchored.has(hash) || (!scrollY && (!hash || hash === "#top")))) endJump();
  positionGrid(boxes[last].top);
  navigation.toggleAttribute("data-docked", docked);
  if (marked === current) return;
  jumps[marked]?.removeAttribute("aria-current");
  jumps[current]?.setAttribute("aria-current", "location");
  marked = current;
}
function scheduleNav() {
  if (!navFrame) navFrame = requestAnimationFrame(updateNav);
}
window.addEventListener("scroll", scheduleNav, { passive: true });
window.addEventListener("resize", () => {
  navOffsets = null;
  scheduleNav();
});
window.addEventListener("hashchange", scheduleNav);
window.addEventListener("popstate", () => trackJump(location.hash));
motion.addEventListener("change", scheduleNav);
if (window.ResizeObserver) new ResizeObserver(scheduleNav).observe(document.body);
updateNav();

// Back should return to the link someone followed, even if an earlier
// jump to About left #about in the URL.
document.addEventListener("click", event => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const link = event.target.closest("a[href]");
  if (!link) return;
  const stop = document.querySelector(".clock-input")?.valueAsNumber;
  // Firefox may report a click count of one for Enter, with no pointer type.
  const keyboard = event.detail === 0 || event.pointerType === "" || link.matches(":focus-visible");
  // Native fragment history should remember the section we leave.
  if (link.matches('[href^="#"]')) {
    trackJump(link.hash);
    history.scrollRestoration = "auto";
    anchored.delete(link.hash);
    if (link.closest("#answers")) {
      const answer = { target: link.hash, y: scrollY, stop, keyboard, answers: answers.map(item => item.open) };
      history.replaceState({ ...history.state, answer }, "");
    } else if (fragmentTarget()?.closest(".day-program")) {
      const timetable = { stop, y: window.scrollY };
      history.replaceState({ ...history.state, timetable }, "");
    } else {
      // On short screens a workshop link can be a full scroll below its heading.
      const jump = keyboard || link.closest(".resources")
        ? { link: [...document.links].indexOf(link), y: scrollY, width: innerWidth, height: innerHeight, keyboard }
        : null;
      if (jump || history.state?.jump) history.replaceState({ ...history.state, jump }, "");
    }
    return;
  }
  if (!link.matches('[href^="https://"]')) return;
  const departure = {
    y: window.scrollY,
    link: [...document.links].indexOf(link),
    keyboard,
    answers: answers.map(item => item.open),
    stop,
  };
  history.scrollRestoration = "manual";
  history.replaceState({ ...history.state, departure }, "");
});

// Reflow after a rotation can move the source link off the saved screen.
function returnToLink(link, position) {
  window.scrollTo({ top: position.y, behavior: "instant" });
  const rect = link?.getBoundingClientRect();
  if (rect && !navigation.contains(link) &&
      (rect.top < bar.getBoundingClientRect().bottom || rect.bottom > innerHeight)) {
    const faq = link.closest("#faq");
    if (faq && faq.offsetHeight <= innerHeight - bar.offsetHeight)
      faq.scrollIntoView({ behavior: "instant" });
    else
      link.scrollIntoView({ block: "center", behavior: "instant" });
  }
  if (position.keyboard) link?.focus({ preventScroll: true });
}

// A fragment traversal can restore the page while leaving focus behind.
window.addEventListener("hashchange", event => {
  const previous = new URL(event.oldURL).hash;
  if (history.state?.answer?.target === previous) return;
  const jump = history.state?.jump;
  const source = document.links[jump?.link];
  if (source?.hash === previous) {
    // Let the header dock before focusing its Home link.
    requestAnimationFrame(() => {
      if (location.href !== event.newURL) return;
      // Rotation has already realigned the section. Only restore its sticky link.
      if (navigation.contains(source) && viewportChanged(jump)) source.focus({ preventScroll: true });
      else returnToLink(source, jump);
    });
    return;
  }
  const active = document.activeElement;
  if (active === document.body && location.hash) return;
  const section = destinations.find(element => element.id === location.hash.slice(1));
  if (!section && location.hash && location.hash !== "#top") return;
  if (section?.contains(active)) return;
  // Start the next Tab at the destination without adding a tab stop.
  const target = section || document.body;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.removeAttribute("tabindex");
});

// Restore the page height before locating a link inside an answer.
function restoreLink(link, position) {
  const list = document.getElementById("answers");
  list.setAttribute("data-restoring", "");
  answers.forEach((item, i) => {
    item.open = position.answers?.[i] || item.contains(link);
  });
  returnToLink(link, position);
  list.removeAttribute("data-restoring");
}

const departure = returning && history.state?.departure;
if (departure) {
  const link = document.links[departure.link];
  restoreLink(link, departure);
  // The fallback font can make the page too short to reach the footer.
  // Settle once the text fits, unless the reader has already taken over.
  const waiting = new AbortController();
  for (const type of ["pointerdown", "wheel", "keydown"])
    window.addEventListener(type, () => waiting.abort(), { passive: true, signal: waiting.signal });
  document.fonts.ready.then(() => {
    if (!waiting.signal.aborted) returnToLink(link, departure);
    waiting.abort();
  });
} else if (location.hash && !window.scrollY) {
  const target = fragmentTarget();
  if (target?.matches("main section, #event-dates"))
    target.scrollIntoView({ behavior: "instant" });
}

// Only the mark scales. Keep the light on the stationary link, including
// when the wheel carries a different sponsor under the same pointer.
const roster = document.querySelector(".sponsor-roster");
if (roster) {
  // A failed logo can clip its own alt text. Let the company name use the cell.
  for (const logo of roster.querySelectorAll("img")) {
    const showName = () => logo.replaceWith(logo.alt);
    if (!logo.complete) logo.addEventListener("error", showName, { once: true });
    else if (!logo.naturalWidth) showName();
  }
  let pointer;
  let hold;
  function light(link, x, y) {
    const box = link.getBoundingClientRect();
    link.style.setProperty("--pointer", `${x - box.left}px ${y - box.top}px`);
  }
  function locate(event) {
    const link = event.target.closest(".brand-link");
    const touch = event.pointerType === "touch";
    if (!link || !event.isPrimary || (touch && event.type !== "pointerdown")) return;
    if (touch) {
      // Quick taps use :active. Give a vertical swipe time to cancel before
      // lighting the link for a longer press.
      clearTimeout(hold);
      hold = setTimeout(() => { link.dataset.press = ""; }, 90);
    } else if (event.type !== "pointerover" && (pointer?.x !== event.clientX || pointer?.y !== event.clientY)) {
      // WebKit can repeat a stationary pointermove as keyboard focus scrolls.
      if (roster.dataset.input === "keys" && (pointer || event.movementX || event.movementY || event.type === "pointerdown"))
        roster.dataset.input = "mouse";
      pointer = { x: event.clientX, y: event.clientY };
    }
    if (!motion.matches) light(link, event.clientX, event.clientY);
  }
  function release(event) {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    clearTimeout(hold);
    event.target.closest(".brand-link")?.removeAttribute("data-press");
  }
  function follow() {
    if (!pointer || motion.matches || roster.dataset.input === "keys") return;
    const { x, y } = pointer;
    const link = document.elementFromPoint(x, y)?.closest(".brand-link");
    if (link) light(link, x, y);
  }
  for (const type of ["pointerover", "pointermove", "pointerdown"])
    roster.addEventListener(type, locate);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    roster.addEventListener(type, release);
  // A resting pointer should not light a second company when tabbing.
  roster.addEventListener("focusin", event => {
    if (!event.target.matches(":focus-visible")) return;
    const box = event.target.getBoundingClientRect();
    if (box.bottom > innerHeight || box.top < bar.getBoundingClientRect().bottom)
      event.target.scrollIntoView({ block: "nearest", behavior: "instant" });
    roster.dataset.input = "keys";
  });
  roster.addEventListener("pointerleave", () => {
    if (roster.dataset.input !== "keys") pointer = null;
  });
  window.addEventListener("scroll", follow, { passive: true });
  window.addEventListener("resize", follow);
}

// Let the browser track how much of each row has crossed the page edge.
// Watch the lower edge of sponsor cells and the upper edge of other rows.
{
  const enabled = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
  const lines = document.querySelectorAll(
    ".resources div, .brand-link, .faq-list details + details",
  );
  const ready = new WeakSet();
  function finish(event) {
    if (event.animationName === "sweep") delete event.target.dataset.sweep;
    if (event.animationName === "seam-glint") event.target.remove();
  }
  document.addEventListener("animationend", finish);
  document.addEventListener("animationcancel", finish);
  const observer = new IntersectionObserver(records => {
    if (!enabled.matches) return;
    let frame;
    for (const { target: line, boundingClientRect: rect, isIntersecting, rootBounds } of records) {
      if (!rootBounds) continue;
      if (!isIntersecting) {
        ready.add(line);
        continue;
      }
      if (!ready.has(line)) continue;
      const bottom = line.matches(".brand-link");
      const edge = bottom ? rect.bottom - 1 : rect.top;
      const distance = Math.min(edge - rootBounds.top, rootBounds.bottom - edge);
      if (distance < -1) continue;
      ready.delete(line);
      // Skip jumps past the edge and trackpad jitter during a sweep.
      if (distance > 160 || line.dataset.sweep) continue;
      if (bottom) {
        // All logos on a row share one pass across the entire frame.
        frame ??= roster.getBoundingClientRect();
        if (rect.bottom >= frame.bottom - 1) continue;
        const y = rect.bottom - frame.top;
        const row = Math.round(y);
        if (roster.querySelector(`[data-seam="${row}"]`)) continue;
        const strip = document.createElement("span");
        strip.setAttribute("aria-hidden", "true");
        strip.dataset.seam = row;
        strip.style.setProperty("--row", `${y}px`);
        roster.append(strip);
      } else {
        line.dataset.sweep = "top";
      }
    }
  }, { rootMargin: "-36px 0px", threshold: [0, .999] });
  function watch() {
    observer.disconnect();
    for (const strip of document.querySelectorAll("[data-seam]")) strip.remove();
    for (const line of lines) {
      ready.delete(line);
      delete line.dataset.sweep;
      if (enabled.matches) observer.observe(line);
    }
  }
  enabled.addEventListener("change", watch);
  window.addEventListener("resize", watch);
  watch();
}

{
  const assembly = document.querySelector(".assembly");

  const halfway = .5;
  let manual = null;
  let closedAt = null;
  let phase;
  let displayPower;
  let refreshFace;
  let tween = null;
  let destination = null;

  function releaseParts() {
    assembly.removeAttribute("data-wired");
    manual = null;
    destination = null;
    tween = null;
  }

  // Park the 99 when its stop comes into view. On short screens the
  // copper road can still be below the fold when the case closes.
  const busStop = document.querySelector(".line-99");
  const pickup = new IntersectionObserver(entries => {
    if (entries.at(-1).intersectionRatio < .65) return;
    pickup.disconnect();
    assembly.setAttribute("data-boarded", "");
  }, { threshold: .65 });

  function enableStop() {
    if (!busStop.inert) return;
    busStop.inert = false;
    pickup.observe(busStop);
  }

  // One reversible sequence for scrolling, direct manipulation and taps.
  function assemble(value) {
    const next = Math.max(0, Math.min(1, value));
    if (phase === next) return;
    const closed = next >= halfway;
    if (phase === undefined || (phase >= halfway) !== closed) {
      assembly.toggleAttribute("data-closed", closed);
      assembly.setAttribute("aria-label", closed ? "Disassemble BizBot" : "Assemble BizBot");
    }
    const seatChanged = (phase === 1) !== (next === 1);
    const lit = displayPower === 1;
    phase = next;
    displayPower = ease((phase - .74) / .21);
    assembly.toggleAttribute("data-exposed", next === 0);
    if (seatChanged) assembly.toggleAttribute("data-powered", phase === 1);
    // Let a scrolling visitor pause when the eyes light up. Taps still seat the case.
    if (phase === 1 || (displayPower === 1 && manual === null && !visit)) enableStop();
    if (seatChanged || (lit && displayPower < 1)) refreshFace();
    const set = (key, progress) => assembly.style.setProperty(key, progress.toFixed(4));
    // The rear shell leads the faceplate, slowing as the mounts engage.
    const seat = ease(phase);
    set("--dock", 2 * seat / (1 + seat));
    set("--seat", seat);
    set("--fasten", ease((phase - .65) / .31));
    set("--power", displayPower);
    set("--smile", ease((phase - .89) / .11));
  }

  const anchor = document.querySelector(".hero-pcb");
  const about = document.querySelector("#about");
  const splitAbout = matchMedia("(min-width: 901px), (min-width: 480px) and (orientation: landscape), (min-width: 680px) and (min-aspect-ratio: 13/20)");
  const bot = assembly?.querySelector(".bizbot");
  const plate = bot?.querySelector(".board-placement");
  const reflection = bot?.querySelector("#tilt-light");
  const edgeLight = bot?.querySelector("#flight-edge");
  const glow = plate?.querySelector(".edge-glow");
  const edge = plate?.querySelector(".cut-edge");
  const laminate = plate?.querySelector(".laminate");
  const die = plate?.querySelector(".raised-die");
  const drawing = anchor?.querySelector("svg");
  const lean = anchor ? Number(getComputedStyle(anchor).getPropertyValue("--lean")) || 0 : 0;
  const seated = plate?.getAttribute("transform");
  const restingLight = reflection?.getAttribute("gradientTransform");
  let lift = 0;

  // Both ways from the top use native fragment navigation. Fast jumps
  // can otherwise skip both the turn of the board and the closing stroke.
  let visit;

  // Native scrolling can advance a full viewport between paints. Keep the
  // moving SVG in view while its button holds the same place in the layout.
  function landBoard() {
    if (!bot.style.position) return;
    Object.assign(bot.style, { position: "", left: "", top: "", width: "" });
    assembly.style.aspectRatio = "";
  }
  function releaseVisit(event) {
    if (!visit || (event?.type === "hashchange" && location.hash === "#about")) return;
    landBoard();
    visit.events.abort();
    visit = null;
    scheduleDrawings();
  }
  function startVisit(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey || event.button || motion.matches || phase > 0) return;
    releaseVisit();
    const events = new AbortController();
    visit = { start: performance.now(), from: scrollY, events };
    const options = { signal: events.signal, passive: true };
    for (const type of ["pointerdown", "wheel", "keydown", "hashchange", "pagehide"])
      window.addEventListener(type, releaseVisit, options);
    motion.addEventListener("change", releaseVisit, options);
    // Re-measure the board without restarting the turn when a mobile toolbar moves.
    window.addEventListener("resize", () => {
      landBoard();
      visit.alignAt = performance.now() - visit.start + 100;
    }, options);
    cancelAnimationFrame(frame);
    updateDrawings();
  }
  document.querySelector(".hero .scroll")?.addEventListener("click", startVisit);
  navigation.querySelector('[href="#about"]')?.addEventListener("click", event => {
    if (scrollY <= 8) startVisit(event);
  });

  // A single scroll can skip the whole descent, in either direction.
  function resetProjection() {
    if (plate.getAttribute("transform") === seated) return;
    plate.setAttribute("transform", seated);
    plate.style.removeProperty("--bank");
    for (const layer of [edge, laminate, die]) layer.removeAttribute("transform");
    edgeLight.removeAttribute("gradientTransform");
    glow.removeAttribute("cy");
    reflection.setAttribute("gradientTransform", restingLight);
  }

  function raiseCase(pixels) {
    if (lift === pixels) return;
    lift = pixels;
    assembly.style.translate = lift ? `0 ${-lift}px` : "";
  }

  function ease(value) {
    const t = Math.max(0, Math.min(value, 1));
    return t * t * (3 - 2 * t);
  }

  // The replay button is the top-down registration mark. Its drawing and
  // BizBot's middle layer both reference #controller. As soon as we scroll,
  // render only the middle layer so the shell can pass behind it and the face
  // can pass in front. Manual scrolling maps directly to these positions.
  function placeBoard(bounds) {
    // A tab can resume after the visit ends. Clear its fixed coordinates first.
    const elapsed = visit ? performance.now() - visit.start : 0;
    if (visit && (elapsed > 1500 || motion.matches || !bounds.width)) releaseVisit();
    if (!drawing || !about || !plate || !bounds.width) return 1;
    // Leave all transform and custom properties untouched below the scene.
    if (
      !motion.matches && bounds.bottom < 0 &&
      manual === null && phase === 1
    ) return 1;
    const y = Math.max(0, window.scrollY);
    const travelling = !motion.matches && (y > 8 || !!visit);
    if (anchor.inert !== travelling) {
      anchor.inert = travelling;
      if (!travelling) anchor.style.removeProperty("--unplug");
    }
    if (!travelling && !motion.matches) {
      releaseParts();
      closedAt = null;
      assemble(0);
      assembly.toggleAttribute("data-travelling", true);
      raiseCase(0);
      resetProjection();
      plate.style.opacity = "0";
      return 0;
    }

    const vh = window.innerHeight;
    const unit = bounds.width / bot.viewBox.baseVal.width;
    // Undo the previous lift to measure the open position in the 760 × 570 drawing.
    const origin = bounds.top + lift;
    const center = origin + y + 266.4 * unit;
    // Power up just before the case reaches the middle of the screen.
    // A jump to #about must also reach the smile on a short display.
    const landing = about.getBoundingClientRect().top + y;
    const finish = Math.min(landing - 12, center - .515 * vh);
    // At its final tilt allow for the edge, rounded corner and lower bevel
    // before the shell starts to close around the board.
    const visible = center + 169 * unit - .96 * vh;
    const arrival = Math.max(origin + y - .56 * vh, visible);
    const approach = Math.max(9, Math.min(arrival, center - .71 * vh, finish - .175 * vh));
    // Keep the exposed board near the middle while the housing comes up
    // around it. Release the assembly back into the page as it closes.
    const travel = (y - approach) / (finish - approach);
    const clearance = origin + y + bounds.height - approach - vh + 12;
    const rise = Math.min(finish - approach, Math.max(0, clearance, center - approach - .56 * vh));
    const offset = motion.matches ? 0 : rise * Math.max(0, Math.min(1, 1 - travel));

    // A tap can close the case halfway through its arrival. Give the parts
    // room to open again on the way up, without jumping the whole drawing.
    if (manual === 1 && destination === 1 && !tween) releaseParts();
    if (y >= finish || motion.matches) closedAt = null;
    const close = Math.min(closedAt ?? finish, finish);
    const meet = Math.max(9, Math.min(approach, close - .175 * vh));
    let t = Math.max(0, (y - 8) / (meet - 8));
    if (visit) {
      // Allow enough time to see the turn, even if the link jumps instantly.
      if (y > visit.from) visit.depart ??= elapsed;
      const initial = Math.max(0, (visit.from - 8) / (meet - 8));
      const portion = (elapsed - (visit.depart ?? elapsed)) / 400;
      // Let the toolbar settle before asking the browser to correct the landing.
      if (visit.alignAt && elapsed >= visit.alignAt) {
        visit.alignAt = 0;
        if (location.hash === "#about" && !anchored.has("#about")) about.scrollIntoView();
      }
      t = Math.min(t, initial + (1 - initial) * portion);
    }
    const travellingToCase = !motion.matches && t < 1;
    const from = travellingToCase ? anchor.getBoundingClientRect() : null;
    if (travelling) {
      const unplug = ease((y - 8) / (.14 * vh)).toFixed(4);
      if (anchor.style.getPropertyValue("--unplug") !== unplug)
        anchor.style.setProperty("--unplug", unplug);
    }
    // Once the case enters a single column, let it scroll with the heading
    // below it. A fixed board can lag behind the page and cover the type.
    if (visit && travellingToCase && (splitAbout.matches || origin > vh)) {
      raiseCase(0);
      if (!bot.style.position) {
        assembly.style.aspectRatio = "4 / 3";
        Object.assign(bot.style, {
          position: "fixed",
          left: bounds.left + "px",
          width: bounds.width + "px",
        });
      }
      bot.style.top = origin - offset + "px";
    } else {
      landBoard();
      raiseCase(offset);
    }
    if (travellingToCase) releaseParts();
    assembly.toggleAttribute("data-travelling", travellingToCase);
    let progress = motion.matches ? 1 : Math.min(1, (y - meet) / Math.max(1, close - meet));
    if (visit) {
      if (!travellingToCase && progress > 0) visit.met ??= elapsed;
      const stroke = (elapsed - (visit.met ?? elapsed)) / 370;
      if (stroke >= 1) releaseVisit();
      else {
        progress = Math.min(progress, stroke);
        scheduleDrawings();
      }
    }
    assemble((manual ?? 1) * progress);
    if (travellingToCase) {
      const turn = ease(t);
      const start = from.width / drawing.viewBox.baseVal.width / unit;
      // Lift toward the viewer, bank toward the light, then settle into
      // the housing. The angles and scale end on its (.86, .30, 0, 1) axes.
      const bank = Math.sin(Math.PI * t) ** 2;
      const near = start * (1 + (visit ? .05 : .11) * ease(t / .36));
      const scale = near + (1.10755 - near) * ease((t - .3) / .7);
      const yaw = .68172 * turn + .7 * bank;
      const pitch = .44434 * turn + .12 * bank;
      const x = (from.left + from.width / 2 - bounds.left) / unit;
      // Keep the handoff in view when the page has already reached About.
      let source = from.top + from.height / 2;
      if (visit) source = Math.min(center - y, source + y - visit.from);
      const top = (source - origin + offset) / unit;
      // Ease scale and rotation, but track scroll directly on the vertical
      // axis. Easing the entire translation would make the part bob twice.
      // Let the calendar clear the board before crossing to a centred bot.
      const across = from.left + from.width / 2 > bounds.left + bounds.width * .72;
      const lateral = across ? ease(t * t) : turn;
      const tx = x + (424 - x) * lateral + 36 * start * bank;
      const ty = top + (266.4 - top) * t;
      const a = scale * Math.cos(yaw);
      const b = scale * Math.sin(yaw) * Math.sin(pitch);
      const d = scale * Math.cos(pitch);
      plate.setAttribute("transform",
        `translate(${tx} ${ty}) rotate(${10 * bank * bank + lean * (1 - turn)}) matrix(${a} ${b} 0 ${d} 0 0)`);

      // Project the laminate and processor along the board normal.
      const depth = 9.5 * bank;
      const dx = depth * Math.tan(yaw);
      const dy = -depth * Math.tan(pitch) / Math.cos(yaw);
      edge.setAttribute("transform", `translate(${dx} ${dy})`);
      laminate.setAttribute("transform", `translate(${dx * .55} ${dy * .55})`);
      die.setAttribute("transform", `translate(${-dx * .6} ${-dy * .6})`);

      // Both reflections retrace their path on a reverse scroll.
      const sweep = t - .5;
      plate.style.setProperty("--bank", bank.toFixed(4));
      edgeLight.setAttribute("gradientTransform", `translate(0 ${310 * sweep})`);
      glow.setAttribute("cy", 156 * sweep);
      reflection.setAttribute("gradientTransform", `translate(${410 * sweep}) skewX(-32)`);
    } else {
      resetProjection();
    }
    plate.style.opacity = "1";
    // Use the actual arrival point even when a tall viewport brings the
    // board into the case early. Finish the drawing before enabling a drag.
    if (!travellingToCase) return 1;
    const begin = Math.max(8, origin + y - 1.08 * vh);
    return Math.min(visit ? t : 1, Math.max(0, (y - begin) / (meet - begin)));
  }

  // Sketch the guides first, then the rear shell and finally the faceplate.
  // Existing patterned strokes retain their original dash patterns.
  const components = document.querySelectorAll(".bizbot > g:not(.board)");
  for (const [componentIndex, component] of [...components].entries()) {
    const lines = component.querySelectorAll("path, circle, rect, line, polyline, polygon, use");
    for (const [lineIndex, line] of [...lines].entries()) {
      if (line.matches(".display-smile")) continue;
      const start = componentIndex * .21 + lineIndex / lines.length * .37;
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
  function updateDrawings(now = performance.now()) {
    frame = 0;
    // Advance and paint in the same frame, including during a reversal.
    const onArrival = tween?.(now);
    const bounds = bot && assembly.getBoundingClientRect();
    if (!assembly || !bounds) return;
    const value = placeBoard(bounds);
    onArrival?.();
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
  window.addEventListener("pageshow", event => {
    if (event.persisted) updateDrawings();
  });
  // The front panel slides along the projected mounting axis. A tap or a
  // keyboard press completes the stroke without requiring a precise drag.
  if (assembly) {
    assembly.disabled = false;
    assembly.addEventListener("focus", () => {
      if (assembly.matches(":focus-visible") && assembly.hasAttribute("data-travelling")) {
        about.scrollIntoView({ block: "start", behavior: "instant" });
        updateDrawings();
      }
    });

    let grip;
    let dragged = false;
    const face = bot.querySelector(".face");
    const eyes = bot.querySelector(".display-eyes");
    const glint = bot.querySelector(".glint");
    const mouth = bot.querySelector(".display-smile");
    const smile = mouth.getAttribute("d");
    const expressions = [
      { name: "happy", mouth: "M-23 27Q0 56 23 27", ms: 920 },
      { name: "curious", mouth: "M-12 36Q-1 42 12 32", ms: 1220 },
      { name: "surprised", mouth: "M-8 33A8 10 0 1 1 8 33A8 10 0 1 1 -8 33", ms: 650 },
      { name: "wink", mouth: "M-18 32Q0 49 18 30", ms: 370 },
    ];
    let expressionIndex = 0;
    let visible = false;
    let idleTimer;
    // The eyes can track before the housing seats. Idle reactions wait.
    const canTrack = () => visible && displayPower === 1 && !grip && !motion.matches && !document.hidden;
    const awake = () => phase === 1 && canTrack();

    function neutral() {
      clearTimeout(idleTimer);
      delete assembly.dataset.expression;
      mouth.setAttribute("d", smile);
    }
    function lookAhead() {
      delete assembly.dataset.tracking;
      eyes.style.removeProperty("translate");
      glint.style.removeProperty("translate");
    }
    function react(expression) {
      lookAhead();
      if (!awake()) return;
      if (!expression) {
        expression = expressions[expressionIndex];
        expressionIndex = (expressionIndex + 1) % expressions.length;
      }
      assembly.dataset.expression = expression.name;
      mouth.setAttribute("d", expression.mouth);
      idleTimer = setTimeout(refreshFace, expression.ms);
    }
    // The 99 and wink follow reassembly or a wave at the stop.
    function catchBus() {
      if (!awake()) return;
      neutral();
      lookAhead();
      assembly.dataset.expression = "route";
      idleTimer = setTimeout(() => react(expressions.at(-1)), 1250);
    }
    // The faceplate stays plugged in when the shell opens by hand.
    function wireDisplay() {
      if (manual !== 0) return;
      enableStop();
      if (!motion.matches) assembly.dataset.wired = "";
    }
    // An intentional wave works even when the main display is off screen.
    const reply = document.querySelector(".bus-answer");
    let waveTimer;
    function clearWave() {
      clearTimeout(waveTimer);
      delete busStop.dataset.reply;
      reply.textContent = "";
    }
    busStop.addEventListener("click", () => {
      clearTimeout(waveTimer);
      // Read before changing the display. If the face is off screen or
      // motion is reduced, show the route right beside the stop.
      const sign = bot.querySelector(".display-route").getBoundingClientRect();
      const wired = assembly.hasAttribute("data-wired") && !grip;
      const seen = (awake() || wired) && sign.height &&
        sign.top >= bar.getBoundingClientRect().bottom && sign.bottom <= innerHeight;
      if (wired && seen) {
        for (const animation of bot.getAnimations({ subtree: true })) {
          if (["send-route", "read-route"].includes(animation.animationName)) animation.currentTime = 0;
        }
      } else catchBus();
      busStop.dataset.reply = seen ? "bot" : "stop";
      reply.textContent = wired && seen ? "BizBot displays 99 UBC." : "BizBot smiles back.";
      waveTimer = setTimeout(clearWave, 1450);
    });
    // Only run one reaction at a time. Sleep when the display loses power
    // or leaves the viewport, even in the middle of a wink.
    refreshFace = () => {
      assembly.toggleAttribute("data-awake", awake());
      if (canTrack() && assembly.hasAttribute("data-tracking")) return;
      neutral();
      lookAhead();
      if (awake()) idleTimer = setTimeout(react, 4300);
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .25;
      refreshFace();
    }, { threshold: .25 }).observe(bot);
    document.addEventListener("visibilitychange", refreshFace);
    motion.addEventListener("change", refreshFace);
    window.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || !canTrack() || assembly.dataset.expression === "route") return;
      const box = bot.getBoundingClientRect();
      if (!assembly.hasAttribute("data-tracking")) {
        neutral();
        assembly.dataset.tracking = "";
      }
      const x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width * .47) / (box.width * .48)));
      const y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height * .53) / (box.height * .48)));
      eyes.style.translate = `${15 * x}px ${11 * y - 5 * x}px`;
      glint.style.translate = `${-17 * x}px ${-9 * y + 6 * x}px`;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(react, 1600);
    }, { passive: true });

    let opened = false;
    function settle(to, speed) {
      const from = manual ?? phase;
      releaseParts();
      closedAt = window.scrollY;
      destination = to;
      // Light the destination directly, without a flash of the smile.
      if (to && opened && !motion.matches) assembly.dataset.expression = "route";
      const start = performance.now();
      const strokeMs = speed === undefined ? (to ? 520 : 450) : 425;
      const duration = motion.matches ? 0 : Math.abs(to - from) * strokeMs;
      // Convert rail speed to phase speed using the derivative of ease().
      // A lead of one preserves the tap motion. Cap fast throws to avoid overshoot.
      const slope = Math.max(.1, 6 * from * (1 - from));
      const lead = speed === undefined
        ? 1
        : Math.min(2.5, Math.max(0, speed * Math.sign(to - from) * strokeMs / slope));
      tween = now => {
        const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
        manual = from + (to - from) * t * (1 + (lead - 1) * (1 - t) ** 2);
        if (t < 1) return scheduleDrawings();
        tween = null;
        const ride = to && opened;
        opened = !to;
        clearWave();
        if (!to) return wireDisplay;
        if (ride) return catchBus;
      };
      scheduleDrawings();
    }

    assembly.addEventListener("click", event => {
      // Pointer capture is for drags. A press released outside still cancels.
      if (event.detail && (dragged || !assembly.contains(document.elementFromPoint(event.clientX, event.clientY)))) return;
      settle((destination ?? phase) < halfway ? 1 : 0);
    });
    assembly.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || assembly.disabled) return;
      dragged = false;
      // Catch the visible part immediately, even before the drag threshold.
      if (visit?.met) destination = 1;
      if (tween || visit?.met) {
        tween = null;
        manual = phase;
      }
      grip = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        dock: event.target.closest(".housing, .board"),
        seat: ease(phase), time: performance.now(), speed: 0,
      };
      refreshFace();
      assembly.dataset.held = "";
      assembly.setPointerCapture(grip.id);
    });
    assembly.addEventListener("pointermove", event => {
      if (grip?.id !== event.pointerId) return;
      const dx = event.clientX - grip.x;
      const dy = event.clientY - grip.y;
      if (!dragged && (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy))) return;
      if (!dragged) {
        const style = getComputedStyle(grip.dock || face);
        const stroke = parseFloat(style.getPropertyValue("--closed")) - parseFloat(style.getPropertyValue("--open"));
        grip.travel = stroke * bot.getBoundingClientRect().width / bot.viewBox.baseVal.width;
        grip.from = parseFloat(style.getPropertyValue("--seat"));
        dragged = true;
        releaseParts();
        closedAt = window.scrollY;
        assembly.toggleAttribute("data-drag", true);
      }
      // Project onto the mounting axis and invert the selected part's curve.
      // The glass, PCB and rear cover each follow the hand for a full pull.
      const slope = -.4 / .86;
      const distance = (dx + dy * slope) / (1 + slope * slope);
      const travel = Math.max(0, Math.min(1, grip.from + distance / grip.travel));
      const seat = grip.dock ? travel / (2 - travel) : travel;
      const now = performance.now();
      const dt = now - grip.time;
      const speed = (seat - grip.seat) / Math.max(8, dt);
      grip.speed = dt > 64 ? speed : (grip.speed + speed) / 2;
      grip.seat = seat;
      grip.time = now;
      manual = .5 - Math.sin(Math.asin(1 - 2 * seat) / 3);
      scheduleDrawings();
    });
    function releaseGrip(event) {
      if (grip?.id !== event.pointerId) return;
      const { seat, speed, time } = grip;
      grip = null;
      refreshFace();
      delete assembly.dataset.held;
      delete assembly.dataset.drag;
      if (dragged && manual !== null) {
        // Carry a flick by up to a fifth of the stroke. A pause or a cancelled
        // gesture leaves the part at the nearer end.
        const age = performance.now() - time;
        const decay = Math.max(0, Math.min(1, (64 - age) / 44));
        const releaseSpeed = event.type === "pointerup" ? speed * decay : 0;
        const coast = Math.max(-.2, Math.min(.2, releaseSpeed * 60));
        settle(seat + coast < halfway ? 0 : 1, releaseSpeed);
      } else if (destination !== null && phase !== destination) {
        settle(destination);
      }
    }
    assembly.addEventListener("pointerup", releaseGrip);
    assembly.addEventListener("lostpointercapture", releaseGrip);
  }
  const layout = new ResizeObserver(scheduleDrawings);
  layout.observe(document.body);
  document.fonts?.ready.then(scheduleDrawings);
  motion.addEventListener("change", () => { releaseParts(); scheduleDrawings(); });
  updateDrawings();
}

// Each stop is an event. The physical scale spans 48 hours, including
// overnight gaps. Leave rows without an exact start time off the scale.
(() => {
  const schedule = document.querySelector("#schedule");
  const graph = schedule?.querySelector(".build-window");
  const days = schedule?.querySelector(".day-program");
  const stampLabel = graph?.querySelector(".clock-stamp");
  const eventLabel = graph?.querySelector(".clock-event");
  if (!days || !stampLabel || !eventLabel) return;

  const trace = graph.querySelector("svg");
  const table = days.closest(".timetable");
  // Draw the trace as it enters, then stamp the dates once the header is in view.
  if (!returning && !motion.matches && !days.contains(fragmentTarget()) && window.IntersectionObserver) {
    const headerFraction = .23;
    const feed = new IntersectionObserver(entries => {
      for (const { target, isIntersecting, boundingClientRect, intersectionRatio } of entries) {
        if (!isIntersecting) continue;
        if (location.hash === "#faq" || boundingClientRect.top < 0) return complete();
        if (target === table && intersectionRatio < headerFraction) continue;
        feed.unobserve(target);
        (target === trace ? graph : table).dataset.feed = "run";
      }
    }, { rootMargin: "0px 0px -12px", threshold: [0, headerFraction] });
    // A rotation can swap the three date buttons for the desktop headings.
    // Clear the trigger after Sunday so the second set can't replay the stamp.
    function finishStamp(event) {
      if (event.animationName === "imprint" && event.target.closest(".day-option:last-child, .schedule-day:last-child")) complete();
    }
    table.addEventListener("animationend", finishStamp);
    function complete() {
      feed.disconnect();
      table.removeEventListener("animationend", finishStamp);
      delete graph.dataset.feed;
      delete table.dataset.feed;
    }
    for (const part of [graph, table]) {
      part.dataset.feed = "ready";
      feed.observe(part === graph ? trace : table);
      part.addEventListener("pointerdown", complete, { once: true });
    }
    jumps.find(link => link.hash === "#faq")?.addEventListener("click", complete, { once: true });
    schedule.addEventListener("focusin", complete, { once: true });
    motion.addEventListener("change", complete, { once: true });
  }

  const origin = Date.parse(graph.dataset.origin);
  const campus = days.querySelector(".campus");
  const radios = [...schedule.querySelectorAll(".day-option input")];
  const stops = [...days.querySelectorAll("time.event-time")].map(time => {
    const row = time.closest("li");
    const day = row.closest("ol").getAttribute("aria-label");
    const stamp = time.textContent.trim();
    const start = Date.parse(time.dateTime);
    const title = row.querySelector(".event-title").textContent.trim();
    // The clock tower reads the printed Vancouver time, wherever the visitor is.
    const [hour, minute] = time.dateTime.slice(11, 16).split(":").map(Number);
    return {
      row, title, start, minutes: hour * 60 + minute,
      radio: radios.find(el => el.value === time.dateTime.slice(0, 10)),
      fraction: (start - origin) / (48 * 3600000),
      short: day.slice(0, 3) + " " + stamp,
      full: day + " at " + stamp + ", " + title
    };
  });
  if (!stops.length || stops.some(s => !s.radio || !(s.fraction >= 0 && s.fraction <= 1))) return;

  // Use the same timestamps for the notches, the handle and keyboard steps.
  const width = trace.viewBox.baseVal.width;
  const ticks = stops.map(s => `M${s.fraction * width} 17v8`);
  trace.querySelector(".clock-stops").setAttribute("d", ticks.join(" "));

  const input = document.createElement("input");
  input.type = "range";
  input.className = "clock-input";
  input.min = "0";
  input.max = String(stops.length - 1);
  input.setAttribute("aria-label", "Explore the schedule");
  input.setAttribute("aria-controls", days.id);
  graph.append(input);

  // A half-hour can occupy just three pixels. The readout and its buttons
  // step through events, while the trace stays proportional to elapsed time.
  function displayedIndex() {
    return active ? stops.indexOf(active) : input.valueAsNumber;
  }
  function stepButton(delta) {
    const button = document.createElement("button");
    button.className = "clock-step keycap";
    button.type = "button";
    button.tabIndex = -1;
    button.setAttribute("aria-label", delta < 0 ? "Previous event" : "Next event");
    button.setAttribute("aria-controls", days.id);
    button.append(document.createElement("span"));
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", event => {
      if (event.detail && pressed !== button) return;
      const index = displayedIndex();
      commit(!active && delta > 0 ? index : index + delta);
    });
    graph.append(button);
    return button;
  }
  const previous = stepButton(-1);
  const next = stepButton(1);

  let active, drag, pressed, timer, linked, upcoming, wake;
  function select(index) {
    const stop = stops[index];
    input.value = String(index);
    input.setAttribute("aria-valuetext", stop === upcoming ? phase() + ", " + stop.full : stop.full);
  }
  // Use the offset in the schedule, even on devices with old Vancouver
  // time-zone data. All three days of the event share that offset.
  function midnight(day) {
    return Date.parse(day.value + "T00:00" + graph.dataset.origin.slice(-6));
  }
  function minutesToday(day) {
    if (!day) return;
    const minutes = Math.floor((Date.now() - midnight(day)) / 60000);
    if (minutes >= 0 && minutes < 1440) return minutes;
  }

  let hourTurns = 0, minuteTurns = 0;
  function setTower(minutes) {
    // Take the short way across 12, even when the next event is on another day.
    const hours = minutes / 60;
    hourTurns = hours / 12 + Math.round(hourTurns - hours / 12);
    minuteTurns = hours + Math.round(minuteTurns - hours);
    campus.querySelector(".hour-hand").style.transform = `rotate(${hourTurns}turn)`;
    campus.querySelector(".minute-hand").style.transform = `rotate(${minuteTurns}turn)`;
    campus.toggleAttribute("data-night", hours >= 18 || hours < 7);
  }
  function paint(stop) {
    clearTimeout(timer);
    window.removeEventListener("scroll", restore);
    stampLabel.textContent = stop && stop === upcoming ? phase() + " · " + stop.short : stop?.short ?? "";
    if (stop && active === stop) return;
    active?.row.removeAttribute("data-probing");
    active = stop;
    eventLabel.textContent = stop?.title ?? "";
    graph.toggleAttribute("data-instant", !!stop);
    if (stop) stop.row.setAttribute("data-probing", "");
    const cursor = stop ?? stops[input.valueAsNumber];
    if (campus) setTower(stop?.minutes ?? minutesToday(cursor.radio) ?? cursor.minutes);
    graph.style.setProperty("--instant", cursor.fraction);
    // The two shoulders of the trace sit at hours 6 and 42.
    const high = cursor.fraction >= 6 / 48 && cursor.fraction <= 42 / 48;
    graph.style.setProperty("--level", high ? 8 / 48 : 32 / 48);
    previous.disabled = cursor === stops[0];
    next.disabled = stop === stops.at(-1);
  }
  function showSelected() {
    if (table.dataset.swipe === "release") endSwipe();
    linked = null;
    const stop = stops[input.valueAsNumber];
    if (stop.radio) stop.radio.checked = true;
    paint(stop);
  }
  function restore() {
    paint(document.activeElement === input ? stops[input.valueAsNumber] : linked ?? upcoming);
  }
  function restoreOnScroll() {
    window.addEventListener("scroll", restore, { once: true, passive: true });
  }
  function delayRestore() {
    clearTimeout(timer);
    if (active && document.activeElement !== input) timer = setTimeout(restore, 1200);
  }
  function followDay() {
    stopFollowing();
    if (table.dataset.swipe === "release") endSwipe();
    linked = null;
    const index = stops.findIndex(s => s.radio?.checked);
    select(Math.max(0, index));
    paint(null);
  }
  // Include the date picker and Vancouver time when linking to a day.
  const linkedStops = stops.filter(stop => stop.row.id);
  function alignDays() {
    const top = table.getBoundingClientRect().top - schedule.getBoundingClientRect().top + days.offsetTop;
    // Leave room for the date and dial above a linked event.
    const start = top + parseFloat(getComputedStyle(schedule).scrollMarginTop);
    const offsets = linkedStops.map(({ row }) => start + row.offsetTop);
    days.style.setProperty("--day-inset", `${top}px`);
    linkedStops.forEach(({ row }, i) => {
      row.style.scrollMarginTop = `min(${offsets[i]}px, 100svh - 140px)`;
    });
    table.toggleAttribute("data-aligned", true);
  }
  new ResizeObserver(alignDays).observe(schedule);
  function restoreDay(saved) {
    stopFollowing();
    const target = linkedStops.find(stop => stop.row.id === location.hash.slice(1));
    linked = null;
    if (stops[saved] && stops[saved] !== target) {
      select(saved);
      const { radio } = stops[saved];
      if (radio) radio.checked = true;
      paint(null);
      return;
    }
    linked = target;
    if (linked) {
      select(stops.indexOf(linked));
      if (linked.radio) linked.radio.checked = true;
      paint(linked);
      alignDays();
      return;
    }
    const day = radios.find(radio => radio.getAttribute("aria-controls") === location.hash.slice(1));
    if (day) {
      day.checked = true;
      alignDays();
    }
    followDay();
  }
  // Follow the next published time until someone chooses a day or event.
  // Only wake at a boundary. A workshop has a start time, no assumed duration.
  const dayLength = 24 * 3600000;
  const opens = midnight(radios[0]);
  const closes = midnight(radios.at(-1)) + dayLength;
  function phase() {
    return Date.now() < upcoming.start ? "Next" : "Now";
  }
  function stopFollowing() {
    clearTimeout(wake);
    document.removeEventListener("visibilitychange", followClock);
    if (upcoming) {
      upcoming = null;
      select(input.valueAsNumber);
    }
  }
  function followClock() {
    clearTimeout(wake);
    if (document.hidden) return;
    const now = Date.now();
    if (now < opens) {
      wake = setTimeout(followClock, Math.min(opens - now, dayLength));
      return;
    }
    const previewing = active && active !== upcoming;
    const index = stops.findIndex(stop => now < stop.start + 60000);
    upcoming = stops[index];
    // After equipment return keep Sunday open until midnight.
    select(index >= 0 ? index : now < closes ? stops.length - 1 : 0);
    stops[input.valueAsNumber].radio.checked = true;
    if (!previewing) paint(upcoming);
    if (now >= closes) return stopFollowing();
    const boundary = !upcoming ? closes
      : now < upcoming.start ? upcoming.start : upcoming.start + 60000;
    wake = setTimeout(followClock, boundary - now);
  }
  // Preserve links, history and early tab presses.
  const untouched = radios.every(r => r.checked === r.defaultChecked && r !== document.activeElement);
  const resume = returning ? history.state?.timetable?.stop ?? departure?.stop : undefined;
  restoreDay(resume);
  // A calendar link can land as soon as its day and scroll margin are set.
  if (!returning && !window.scrollY) linked?.row.scrollIntoView({ behavior: "instant" });
  if (!returning && untouched && !days.contains(fragmentTarget())) {
    document.addEventListener("visibilitychange", followClock);
    followClock();
  }
  // Form controls can be restored after the script runs.
  if (returning) window.addEventListener("pageshow", () => {
    restoreDay(resume ?? input.valueAsNumber);
  }, { once: true });
  // Following the same fragment twice does not fire hashchange.
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (link?.hash === location.hash && days.contains(fragmentTarget())) {
      restoreDay();
      rememberStop();
    }
  });
  window.addEventListener("hashchange", event => {
    clearTimeout(saveTimer);
    saveTimer = null;
    // On a tall tablet, expanding the FAQ can change where its fragment lands.
    const answer = history.state?.answer;
    if (answer && answer.target === new URL(event.oldURL).hash) {
      restoreDay(answer.stop);
      const source = [...document.querySelectorAll("#answers a")].find(link => link.hash === answer.target);
      restoreLink(source, answer);
      return;
    }
    if (!days.contains(fragmentTarget())) {
      if (linked) followDay();
      return;
    }
    const saved = history.state?.timetable;
    restoreDay(saved?.stop);
    linked?.row.focus({ preventScroll: true });
    if (saved) window.scrollTo({ top: saved.y, behavior: "instant" });
    else linked?.row.scrollIntoView({ block: "start" });
  });
  input.addEventListener("input", () => {
    stopFollowing();
    select(input.valueAsNumber);
    showSelected();
  });
  input.addEventListener("focus", showSelected);
  input.addEventListener("keydown", () => graph.removeAttribute("data-pointer"));
  input.addEventListener("blur", () => {
    graph.removeAttribute("data-pointer");
    // A hovered selection becomes a preview when the range loses focus.
    if (active?.row.matches(":hover")) restoreOnScroll();
    else paint(upcoming);
  });
  for (const radio of radios) radio.addEventListener("change", followDay);
  // Keep an explicit choice across Back and Forward. Coalesce rapid key
  // repeats so traversing the dial cannot exhaust the browser's history quota.
  let saveTimer, nextSave = 0;
  function saveStop() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const stop = input.valueAsNumber;
    if (history.state?.timetable?.stop === stop) return;
    nextSave = performance.now() + 200;
    history.replaceState({ ...history.state, timetable: { stop, y: scrollY } }, "");
  }
  function rememberStop() {
    const wait = nextSave - performance.now();
    if (wait <= 0) saveStop();
    else if (!saveTimer) saveTimer = setTimeout(saveStop, wait);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && saveTimer) saveStop();
  });
  schedule.addEventListener("change", rememberStop);
  graph.addEventListener("click", rememberStop);
  graph.addEventListener("lostpointercapture", rememberStop);
  // Move focus with the selection, including when wrapping between Fri and Sun.
  schedule.querySelector(".day-picker").addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const i = radios.indexOf(event.target);
    let target;
    if (event.key === "Home") target = radios[0];
    else if (event.key === "End") target = radios.at(-1);
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") target = radios[(i + 1) % radios.length];
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") target = radios.at(i - 1);
    else return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.click();
  });

  function commit(index) {
    stopFollowing();
    const bounded = Math.max(0, Math.min(stops.length - 1, index));
    if (bounded !== input.valueAsNumber) select(bounded);
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    graph.setAttribute("data-pointer", "");
    showSelected();
  }
  // A move or press starts a preview. Scrolling under a parked cursor
  // should neither select a row nor pin an old preview.
  function preview(stop) {
    if (active === stop) return;
    paint(stop);
    restoreOnScroll();
  }
  function scrub(x, hovering = false) {
    if (drag?.fine) return commit(drag.start + Math.round((x - drag.x) / drag.fine));
    const box = graph.getBoundingClientRect();
    const t = (x - box.left - (drag?.offset ?? 0)) / box.width;
    const nearest = stops.findIndex((s, i) =>
      i === stops.length - 1 || t < (s.fraction + stops[i + 1].fraction) / 2);
    if (hovering) return preview(stops[nearest]);
    commit(nearest);
  }
  // A few pixels can span two workshops. Keep the finger's original place
  // on the grip while leaving the rest of the scale available for direct taps.
  function gripOffset(event) {
    const grip = event.target.closest(".clock-cursor");
    if (!grip) return null;
    const box = grip.getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    if (event.clientY < box.bottom - 10 || Math.abs(dx) > (event.pointerType === "touch" ? 20 : 12))
      return null;
    return dx;
  }
  graph.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.pointerType === "touch") clearTimeout(timer);
    // A browser may expand a touch target into the nearby clock trace.
    const key = event.target.closest(".clock-step");
    pressed = key && event.clientY <= key.getBoundingClientRect().bottom ? key : null;
    if (pressed) return;
    event.preventDefault();
    const fine = event.target.closest(".build-bounds, .clock-readout");
    graph.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      start: displayedIndex(), offset: gripOffset(event), fine: fine && Math.min(44, graph.clientWidth / 12),
      moving: event.pointerType !== "touch" };
    if (drag.moving) scrub(event.clientX);
  });
  // A tap or scroll can also produce a synthetic mouse move over the
  // destination in WebKit. Compare the positions in the viewport.
  let pointerX, pointerY;
  function moved(event) {
    const same = pointerX === event.clientX && pointerY === event.clientY;
    pointerX = event.clientX;
    pointerY = event.clientY;
    return !same;
  }
  window.addEventListener("pointerup", moved, { passive: true });
  window.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || !moved(event) || drag) return;
    if (days.contains(event.target)) return preview(rowAt(event.target));
    if (!graph.contains(event.target) || radios[0].offsetWidth) return;
    // Crossing into the controls must not preview the event underneath a key.
    if (document.activeElement === input || gripOffset(event) !== null) return;
    if (event.clientY >= trace.getBoundingClientRect().top) scrub(event.clientX, true);
    else if (active) restore();
  }, { passive: true });
  graph.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moving) {
      const dx = Math.abs(event.clientX - drag.x);
      if (dx < 6 || dx <= Math.abs(event.clientY - drag.y)) return;
      drag.moving = true;
    }
    scrub(event.clientX);
  });
  graph.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.moving) scrub(event.clientX);
    else if (Math.abs(event.clientY - drag.y) < 6) scrub(drag.x);
  });
  graph.addEventListener("pointercancel", restore);
  graph.addEventListener("pointerleave", event => {
    // Touch leaves the key before click. Keep the tapped row until the key acts.
    if (event.pointerType === "touch") delayRestore();
    else if (!drag) restore();
  });
  graph.addEventListener("lostpointercapture", () => { drag = null; });
  function rowAt(target) {
    const row = target?.closest("li");
    return stops.find(s => s.row === row) ?? linked ?? upcoming;
  }
  // On a touch display the day strip can follow a finger. Taps, keys and
  // the time scale all use the same radios and stay independent of the swipe.
  let swipe, settle;
  function endSwipe() {
    clearTimeout(settle);
    swipe = null;
    table.removeAttribute("data-swipe");
    table.style.removeProperty("--drag");
  }
  days.addEventListener("pointerdown", event => {
    // Scrolling a row under a stationary pointer skips its hover preview.
    if (event.pointerType === "mouse" && event.button === 0) return preview(rowAt(event.target));
    if (event.pointerType !== "touch" || !radios[0].offsetWidth) return;
    const settling = table.dataset.swipe === "release";
    endSwipe();
    if (!event.isPrimary) return;
    // Keep the row under the finger, unless it belonged to a day sliding away.
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY,
      target: settling ? document.elementFromPoint(event.clientX, event.clientY) : event.target,
      day: radios.findIndex(radio => radio.checked), width: days.clientWidth, start: event.timeStamp };
  });
  days.addEventListener("pointermove", event => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    if (!swipe.moving) {
      if (Math.abs(dx) < Math.max(8, 1.2 * Math.abs(event.clientY - swipe.y))) return;
      swipe.moving = true;
      if (active) paint(null);
      if (!motion.matches) table.dataset.swipe = "held";
    }
    if (motion.matches) return;
    const distance = dx / swipe.width;
    // Give a little resistance at the first and last day.
    const travel = radios[swipe.day - Math.sign(dx)] ? distance : .15 * Math.tanh(distance);
    table.style.setProperty("--drag", travel * 100 + "%");
  });
  days.addEventListener("pointerup", event => {
    // A scroll cancels the touch before release and leaves the selection alone.
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    input.blur();
    if (swipe?.moving && swipe.id === event.pointerId) {
      const { x, y, day, width, start } = swipe;
      swipe = null;
      const dx = event.clientX - x;
      const flick = Math.abs(dx) > 32 && Math.abs(dx) > (event.timeStamp - start) * .42;
      if ((flick || Math.abs(dx) > width / 4) && Math.abs(dx) > Math.abs(event.clientY - y))
        radios[day - Math.sign(dx)]?.click();
      if (upcoming) paint(upcoming);
      if (motion.matches) return endSwipe();
      table.dataset.swipe = "release";
      table.style.removeProperty("--drag");
      settle = setTimeout(endSwipe, 190);
      return;
    }
    const target = swipe?.target ?? event.target;
    swipe = null;
    paint(rowAt(target));
    delayRestore();
  });
  days.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") restore();
  });
  days.addEventListener("pointercancel", () => { endSwipe(); restore(); });
  window.addEventListener("resize", endSwipe);
})();

// The key operates the whole bank. Individual questions stay native.
{
  const key = document.querySelector(".faq-switch");
  const list = document.querySelector("#answers");
  const lights = key?.querySelectorAll(".faq-lights path");
  const action = key?.querySelector(".faq-action");
  function syncKey() {
    const count = answers.filter(item => item.open).length;
    const allOpen = count === answers.length;
    lights.forEach((light, i) => light.toggleAttribute("data-on", answers[i]?.open));
    key.style.setProperty("--press", count ? .25 + .75 * count / answers.length : 0);
    action.textContent = allOpen ? "Hide all" : "Show all";
    key.setAttribute("aria-label", `${action.textContent} answers`);
    key.setAttribute("aria-expanded", String(allOpen));
  }
  if (key && answers.length) {
    key.disabled = false;
    // Phones can delay :active until release. Let a swipe cancel before pressing.
    const bank = key.closest("#faq");
    let pressTimer;
    function followPress(event) {
      if (event.isPrimary === false) return;
      const button = event.target.closest(".faq-switch, summary");
      if (!button) return;
      const touch = event.pointerType === "touch";
      button.toggleAttribute("data-touch", touch);
      if (!touch) return;
      clearTimeout(pressTimer);
      if (event.type === "pointerdown") pressTimer = setTimeout(() => { button.dataset.press = ""; }, 80);
      else button.removeAttribute("data-press");
    }
    for (const type of ["keydown", "pointerdown", "pointerup", "pointercancel", "lostpointercapture"])
      bank.addEventListener(type, followPress);
    // On tall tablets the bottom of the page limits how far the key can scroll.
    // Measure its resting position even if the tablet rotates with answers open.
    function measureKey() {
      const style = getComputedStyle(key);
      if (style.position !== "sticky") return;
      const contact = key.parentElement.querySelector(".faq-contact");
      const top = contact.getBoundingClientRect().bottom + parseFloat(style.marginTop);
      const extra = answers.reduce((height, item) => {
        const summary = item.querySelector("summary");
        const padding = getComputedStyle(summary);
        // A closed question has equal padding above and below its label.
        const gap = parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom);
        return height + item.getBoundingClientRect().bottom - summary.getBoundingClientRect().bottom - gap;
      }, 0);
      // On some widths the switch is taller than the five closed questions.
      const keyEnd = top + key.getBoundingClientRect().height;
      const travel = key.parentElement.getBoundingClientRect().bottom - keyEnd;
      const space = document.documentElement.scrollHeight - scrollY - top - Math.min(extra, travel);
      key.style.setProperty("--closed-space", space + "px");
    }
    window.addEventListener("resize", measureKey);
    document.fonts.ready.then(measureKey);
    motion.addEventListener("change", () => {
      if (!motion.matches) return;
      for (const animation of list.parentElement.getAnimations({ subtree: true })) animation.cancel();
    });
    key.addEventListener("click", () => {
      const open = !answers.every(item => item.open);
      if (!open && !list.getAnimations().length) {
        // Keep the switch under the pointer as the sticky column shortens.
        const offset = list.getBoundingClientRect().top - key.parentElement.getBoundingClientRect().top;
        if (offset < 0) {
          window.scrollBy({ top: offset, behavior: "instant" });
          // Return the list in step with the rows. Rapid presses share this motion.
          if (!motion.matches) list.animate(
            { marginTop: [offset + "px", "0px"] }, { duration: 230, easing: "ease" },
          );
        }
      }
      for (const item of answers) item.open = open;
      syncKey();
    });
    for (const [i, item] of answers.entries()) {
      item.addEventListener("toggle", syncKey);
      const summary = item.querySelector("summary");
      // White locates a question. Red remembers which answers are open.
      const light = lights[i];
      summary.addEventListener("pointerenter", event =>
        light?.toggleAttribute("data-preview", event.pointerType !== "touch"));
      summary.addEventListener("pointerleave", () => light?.removeAttribute("data-preview"));
      summary.addEventListener("focus", () => light?.toggleAttribute("data-focus", summary.matches(":focus-visible")));
      summary.addEventListener("blur", () => light?.removeAttribute("data-focus"));
      summary.addEventListener("click", () => {
        requestAnimationFrame(() => {
          if (!item.open) return;
          // Reveal only the part below the fold and keep the question in view.
          const extra = item.querySelector("p").getBoundingClientRect().bottom - innerHeight;
          const top = Math.min(extra, item.getBoundingClientRect().top - 16);
          if (top > 0) window.scrollBy({ top, behavior: motion.matches ? "instant" : "smooth" });
        });
      });
    }
    syncKey();
  }
}

// The S and the jaws move on one carriage. The first pass starts loaded.
{
  const signature = document.querySelector(".signature");
  const replay = signature?.querySelector(".replay-gripper");
  if (replay) {
    const state = signature.dataset;
    let fixture;
    let queued = false;
    let hold;
    let pickedUp = false;

    signature.addEventListener("pointermove", event => {
      if (motion.matches || event.pointerType === "touch" || state.cycle) return;
      const box = signature.getBoundingClientRect();
      if (event.clientY < box.top) return cool();
      delete state.scanning;
      signature.style.setProperty("--scan", (event.clientX - box.left) / box.width);
      signature.style.setProperty("--heat", ".84");
    });
    function cool() { signature.style.removeProperty("--heat"); }
    signature.addEventListener("pointerleave", cool);
    signature.addEventListener("pointercancel", cool);

    function place() {
      fixture?.disconnect();
      state.cycle = "lower";
    }
    replay.hidden = motion.matches;
    if (!motion.matches && "IntersectionObserver" in window) {
      // Wait until the baseline is in view.
      const threshold = .98;
      fixture = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio >= threshold && state.cycle === "ready") place();
      }, { threshold });
      state.cycle = "ready";
      fixture.observe(signature);
    }
    // A tap still clicks. A held press keeps the S in the jaws until release.
    function arm(input = "key") {
      pickedUp = false;
      if (state.cycle || motion.matches) return;
      replay.dataset.held = input;
      // Leave a little longer for a touch to become a scroll.
      hold = setTimeout(() => {
        pickedUp = true;
        cool();
        state.cycle = "lift";
      }, input === "touch" ? 170 : 90);
    }
    function release() {
      clearTimeout(hold);
      delete replay.dataset.held;
      hold = 0;
      if (pickedUp && state.cycle === "ready") place();
    }
    replay.addEventListener("focus", () => {
      if (replay.matches(":focus-visible"))
        replay.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    replay.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      replay.setPointerCapture(event.pointerId);
      arm(event.pointerType);
    });
    replay.addEventListener("keydown", event => {
      if (event.key === "Enter" && event.repeat) event.preventDefault();
      if (event.code === "Space" && !event.repeat) arm();
    });
    replay.addEventListener("keyup", event => {
      if (event.code !== "Space") return;
      if (pickedUp) event.preventDefault();
      release();
    });
    // Safari can blur this button as a pointer press begins.
    replay.addEventListener("blur", () => {
      if (replay.dataset.held === "key") release();
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      replay.addEventListener(type, release);
    window.addEventListener("blur", release);
    replay.addEventListener("click", event => {
      if (motion.matches) return;
      // Capture follows a held S outside the button. A tap can still be cancelled.
      if (event.detail && (pickedUp || document.elementFromPoint(event.clientX, event.clientY) !== replay)) return;
      cool();
      if (state.cycle === "ready") place();
      else if (!state.cycle) state.cycle = "lift";
      else if (state.cycle !== "lift") queued = true;
    });
    // Use the end of each physical stroke to start the next.
    signature.addEventListener("animationend", event => {
      if (motion.matches) return;
      if (event.animationName === "scan-word") delete state.scanning;
      if (event.animationName === "lift-letter") {
        if (hold) state.cycle = "ready";
        else place();
      }
      if (event.animationName === "set-letter") {
        state.cycle = "release";
        signature.style.removeProperty("--scan");
        state.scanning = "";
      }
      if (event.animationName === "withdraw") {
        if (queued) state.cycle = "lift";
        else delete state.cycle;
        queued = false;
      }
    });
    motion.addEventListener("change", () => {
      delete state.scanning;
      release();
      cool();
      fixture?.disconnect();
      queued = false;
      delete state.cycle;
      replay.hidden = motion.matches;
    });
  }
}
