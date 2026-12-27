// The phone print and calendar downloads share the dates and rows of the timetable.
(() => {
  const save = document.querySelector(".save-program");
  if (!save) return;
  const days = document.querySelectorAll(".schedule-day");
  const year = days[0].querySelector("time").dateTime.slice(0, 4);
  const mark = document.querySelector("h1 img");
  const paper = "#f5f0e6", muted = "#d2cdc5", orange = "#ff7458", ink = "#0e0e0e";

  function drawWordmark(ctx) {
    if (!mark?.complete || !mark.naturalWidth) {
      ctx.fillStyle = paper;
      ctx.font = '600 52px "Funnel Display", sans-serif';
      ctx.fillText("FORGEHACKS", 22, 97, 346);
      return;
    }
    // Unstack the two halves, just like the footer.
    for (const [x, y] of [[22, 48], [196, -9]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 48, 172, 53);
      ctx.clip();
      ctx.drawImage(mark, x, y, 172, 109.5);
      ctx.restore();
    }
  }

  function drawDate(ctx, digits, y) {
    ctx.save();
    ctx.translate(35, y);
    ctx.scale(56 / 123, 56 / 123);
    ctx.strokeStyle = paper;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (const digit of digits) {
      ctx.stroke(new Path2D(document.getElementById("date-" + digit).getAttribute("d")));
      ctx.translate(65, 0);
    }
    ctx.restore();
  }

  async function program() {
    await document.fonts.ready;
    const sheet = document.createElement("canvas");
    sheet.width = 1170;
    sheet.height = 2532;
    const ctx = sheet.getContext("2d");
    ctx.scale(3, 3);
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, 390, 844);

    function label(value, x, y, font, color = paper, width = 390) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, width);
    }

    drawWordmark(ctx);
    const month = days[0].querySelector(".date-month").textContent;
    label("UBC · " + month.toUpperCase() + " " + year, 23, 122, '400 14px "IBM Plex Mono", monospace', muted);
    ctx.textAlign = "right";
    label("Vancouver time", 367, 122, '520 14px "Geist Sans", sans-serif', muted);

    const dayHeight = 59;
    let y = 129, lastMark;
    const height = (752 - y - days.length * dayHeight) / document.querySelectorAll(".schedule-day li").length;
    for (const day of days) {
      const list = day.querySelector("ol");
      if (day !== days[0]) {
        ctx.fillStyle = "#534f48";
        ctx.fillRect(22, y + 6, 69, .6);
        ctx.fillRect(117, y + 6, 250, .6);
      }
      y += dayHeight;
      ctx.textAlign = "left";
      ctx.letterSpacing = "-1.3px";
      label(list.getAttribute("aria-label"), 117, y - 9, '620 37px "Funnel Display", sans-serif');
      ctx.letterSpacing = "-.25px";
      drawDate(ctx, day.querySelector(".date-number").textContent, y - 46);
      for (const row of list.children) {
        const hot = row.classList.contains("milestone");
        const center = y + height / 2;
        const stamp = row.querySelector(".event-time").textContent.trim();
        const title = row.querySelector(".event-title").textContent.trim();
        // The three solder pads mark the build window and printing cutoff.
        if (hot) {
          ctx.fillStyle = orange;
          if (lastMark) ctx.fillRect(104, lastMark, 1, center - lastMark);
          ctx.fillRect(101, center - 3.5, 7, 7);
          lastMark = center;
        }
        ctx.textAlign = "right";
        label(stamp.toUpperCase(), 91, center + 6, '400 16px "IBM Plex Mono", monospace', hot ? orange : muted, 71);
        ctx.textAlign = "left";
        label(title, 117, center + 6, (hot ? 660 : 470) + ' 18px "Geist Sans", sans-serif', hot ? orange : paper, 251);
        y += height;
      }
    }

    ctx.letterSpacing = "0px";
    label("forgehacks.ca", 22, 800, '550 14px "Geist Sans", sans-serif', muted, 95);

    // The 99 B-Line shares its route numeral with BizBot.
    const bus = document.querySelector(".line-99 svg")?.cloneNode(true);
    const nine = document.getElementById("nine");
    if (bus && nine) {
      bus.querySelector(".stop-route")?.remove();
      bus.querySelector("defs")?.append(nine.cloneNode(true));
      bus.setAttribute("viewBox", "-6 -10 380 75");
      bus.setAttribute("width", "760");
      bus.setAttribute("height", "150");
      const image = new Image();
      image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(bus));
      try {
        await image.decode();
        ctx.drawImage(image, 125, 766, 245, 48.4);
      } catch { /* Keep the timetable usable without the illustration. */ }
    }
    return new Promise(resolve => sheet.toBlob(resolve));
  }

  // Use the offsets on the printed rows. A milestone is a point in time,
  // with no inferred end time, alert or busy block on someone's calendar.
  const utc = date => date.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const escapeText = value => value.replace(/[\\,;]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const encoder = new TextEncoder();
  function fold(line) {
    // iCalendar has a 75-byte line limit. Never split a UTF-8 character.
    if (encoder.encode(line).length <= 75) return line;
    let bytes = 0, folded = "";
    for (const char of line) {
      const length = encoder.encode(char).length;
      if (bytes + length > 75) {
        folded += "\r\n ";
        bytes = 1;
      }
      folded += char;
      bytes += length;
    }
    return folded;
  }
  function calendar(times) {
    const stamp = utc(new Date());
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//UBC BizTech//ForgeHacks ${year}//EN`];
    for (const time of times) {
      const row = time.closest("li");
      const title = row.querySelector(".event-title").textContent.trim();
      const day = row.closest("ol").getAttribute("aria-label");
      const start = utc(new Date(time.dateTime));
      lines.push("BEGIN:VEVENT", `UID:${year}-${row.id || start}@forgehacks.ca`,
        "DTSTAMP:" + stamp, "DTSTART:" + start,
        "SUMMARY:ForgeHacks · " + escapeText(title), "LOCATION:UBC Vancouver",
        "DESCRIPTION:" + escapeText(day + " at " + time.textContent.trim() + " Vancouver time"),
        "URL:https://www.forgehacks.ca/#" + (row.id || "schedule"),
        "TRANSP:TRANSPARENT", "END:VEVENT");
    }
    lines.push("END:VCALENDAR", "");
    return new Blob([lines.map(fold).join("\r\n")], { type: "text/calendar;charset=utf-8" });
  }

  const dialog = document.getElementById("save-options");
  const preview = dialog.querySelector(".print-preview");
  const image = preview.querySelector("img");
  const download = dialog.querySelector(".save-image");
  const localFile = location.protocol === "file:" && !mark?.src.startsWith("data:");

  function prepareCalendar() {
    const timed = [...document.querySelectorAll(".schedule-day time.event-time")];
    const keys = timed.filter(time => time.closest(".milestone"));
    for (const [name, times] of [["key-times", keys], ["all-times", timed]]) {
      const link = dialog.querySelector("." + name);
      link.download = `ForgeHacks-${year}-${name}.ics`;
      link.href = URL.createObjectURL(calendar(times));
    }
  }

  // One render for the preview, repeat visits and the full-resolution file.
  let poster;
  function prepareImage() {
    if (localFile) return Promise.resolve(null);
    return poster ??= program().then(png => png && URL.createObjectURL(png)).catch(() => null);
  }
  async function saveImage() {
    const url = await prepareImage();
    if (!url) {
      if (dialog.open) dialog.close();
      window.print();
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `ForgeHacks-${year}-schedule.png`;
    link.click();
  }
  save.hidden = false;
  if (!dialog.showModal) {
    save.removeAttribute("aria-haspopup");
    save.textContent = localFile ? "Print schedule" : "Download image";
    save.addEventListener("click", saveImage);
    return;
  }

  save.addEventListener("click", async () => {
    prepareCalendar();
    const url = await prepareImage();
    if (url) {
      image.src = url;
      preview.disabled = false;
    } else {
      preview.hidden = true;
      download.querySelector("span").textContent = "Print schedule";
      download.querySelector("svg").remove();
    }
  }, { once: true });

  // Keep both download choices within reach while inspecting the actual file.
  function sizePreview(large) {
    preview.setAttribute("aria-expanded", large);
    preview.setAttribute("aria-label", large ? "Shrink schedule image" : "Enlarge schedule image");
    dialog.scrollTop = 0;
  }
  function togglePreview() {
    const panels = [preview, dialog.querySelector(".save-actions")];
    const animate = preview.animate && matchMedia("(prefers-reduced-motion: no-preference)").matches;
    const before = animate && panels.map(panel => panel.getBoundingClientRect());
    sizePreview(preview.getAttribute("aria-expanded") !== "true");
    if (!animate) return;
    const after = panels.map(panel => panel.getBoundingClientRect());
    panels.forEach((panel, i) => {
      const a = before[i], b = after[i];
      if (!b.width) return;
      const scale = panel === preview ? a.width / b.width : 1;
      panel.animate([
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${scale})` },
        { transform: "none" }
      ], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
  }
  preview.addEventListener("click", togglePreview);
  dialog.addEventListener("cancel", event => {
    if (preview.getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      togglePreview();
      preview.focus({ preventScroll: true });
    }
  });
  dialog.addEventListener("close", () => sizePreview(false));

  // In landscape the second tap of a double tap can land on the new download.
  // Accept taps on other controls immediately, and leave keyboard input alone.
  let lastTap;
  save.addEventListener("click", event => {
    lastTap = event;
    dialog.showModal();
  });
  dialog.addEventListener("click", event => {
    const last = lastTap;
    lastTap = event;
    if (!event.detail || !last?.detail || event.timeStamp - last.timeStamp > 300) return;
    if (Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < 15) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  dialog.querySelector(".close-options").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  download.addEventListener("click", saveImage);
})();
