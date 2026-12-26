// Make a phone-sized print from the same dates and rows as the timetable.
(() => {
  const save = document.querySelector(".save-program");
  if (!save) return;
  const days = document.querySelectorAll(".schedule-day");
  const year = days[0].querySelector("time").dateTime.slice(0, 4);
  const mark = document.querySelector("h1 img");
  const paper = "#f4efe5", muted = "#d1cabc", orange = "#ff876b", ink = "#191815";

  function drawCover(ctx, photo) {
    // Leave the middle of the inlet clear for the running order.
    if (photo) {
      ctx.drawImage(photo, 0, -4, 390, 366);
      ctx.drawImage(photo, 0, 483, 390, 366);
      const shade = ctx.createLinearGradient(0, 95, 0, 770);
      shade.addColorStop(0, ink + "00");
      shade.addColorStop(.09, ink);
      shade.addColorStop(.9, ink);
      shade.addColorStop(1, ink + "00");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 95, 390, 675);
    }
    // Unstack the two halves, just like the footer.
    for (const [x, y] of [[21, 104], [131, 68.25]]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 104, 108, 33);
      ctx.clip();
      ctx.drawImage(mark, x, y, 108, 68.75);
      ctx.restore();
    }
  }

  function drawDate(ctx, digits, y) {
    ctx.save();
    ctx.translate(52, y);
    ctx.scale(42 / 123, 42 / 123);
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
    const photo = new Image();
    photo.src = "controller/inlet.webp";
    await Promise.all([mark.decode(), document.fonts.ready]);
    const cover = await photo.decode().then(() => photo, () => null);
    const sheet = document.createElement("canvas");
    sheet.width = 1170;
    sheet.height = 2532;
    const ctx = sheet.getContext("2d");
    ctx.scale(3, 3);
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, 390, 844);
    drawCover(ctx, cover);

    function label(value, x, y, font, color = paper, width = 346) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, width);
    }
    ctx.letterSpacing = "-.2px";
    ctx.textAlign = "right";
    label("UBC · " + year, 368, 116, '400 14px "IBM Plex Mono", monospace', muted);
    label("Vancouver time", 368, 136, '480 14px "Geist Sans", sans-serif');

    // The timetable runs from 142 to 739, leaving the boat in the clear.
    const height = (597 - days.length * 51) / document.querySelectorAll(".schedule-day li").length;
    // The date and times share one column, the weekday and events the other.
    const eventX = 112;
    let y = 142;
    for (const day of days) {
      const list = day.querySelector("ol");
      y += 51;
      ctx.textAlign = "left";
      ctx.letterSpacing = "-1px";
      label(list.getAttribute("aria-label"), eventX, y - 10, '580 29px "Funnel Display", sans-serif');
      ctx.letterSpacing = "-.2px";
      const month = day.querySelector(".date-month").textContent;
      label(month.toUpperCase(), 22, y - 11, '400 14px "IBM Plex Mono", monospace', muted);
      drawDate(ctx, day.querySelector(".date-number").textContent, y - 36);
      ctx.fillStyle = "#d1cabc6e";
      ctx.fillRect(22, y, 346, .8);
      for (const row of list.children) {
        const hot = row.classList.contains("milestone");
        const baseline = y + height / 2 + 7;
        const stamp = row.querySelector(".event-time").textContent.trim();
        const title = row.querySelector(".event-title").textContent.trim();
        ctx.textAlign = "right";
        label(stamp.toUpperCase(), 94, baseline, '400 16px "IBM Plex Mono", monospace', hot ? orange : muted, 72);
        ctx.textAlign = "left";
        label(title, eventX, baseline, (hot ? 620 : 455) + ' 18px "Geist Sans", sans-serif', hot ? orange : paper, 368 - eventX);
        y += height;
      }
    }
    return new Promise(resolve => sheet.toBlob(resolve));
  }

  // Unbundled file:// images cannot be exported by a canvas.
  if (location.protocol === "file:" && !mark.src.startsWith("data:")) return;
  save.hidden = false;
  save.addEventListener("click", async function download() {
    if (save.hasAttribute("aria-busy")) return;
    save.setAttribute("aria-busy", "true");
    try {
      const file = await program();
      if (!file) throw new Error("Could not export schedule");
      const link = document.createElement("a");
      link.download = `ForgeHacks-${year}-schedule.png`;
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      save.removeEventListener("click", download);
      save.textContent = "Print schedule";
      save.removeAttribute("aria-label");
      save.addEventListener("click", () => window.print());
    } finally {
      save.removeAttribute("aria-busy");
    }
  });
})();
