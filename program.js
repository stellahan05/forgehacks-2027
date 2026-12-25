// Make a phone-sized print from the same dates and rows as the timetable.
(() => {
  const save = document.querySelector(".save-program");
  if (!save) return;
  const days = document.querySelectorAll(".schedule-day");
  const year = days[0].querySelector("time").dateTime.slice(0, 4);
  const mark = document.querySelector("h1 img");
  const scene = document.querySelector("#controller image");
  const paper = "#f4efe5", muted = "#d1cabc", orange = "#ff876b", ink = "#191815";

  function drawCover(ctx, photo) {
    // Leave the middle of the inlet clear for the running order.
    if (photo) {
      ctx.drawImage(photo, 0, -9, 390, 366);
      ctx.drawImage(photo, 0, 478, 390, 366);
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
    ctx.translate(326, y);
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
    if (scene) photo.src = scene.href.baseVal;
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
    label("UBC · " + year, 368, 116, '400 13px "IBM Plex Mono"', muted);
    label("Vancouver time", 368, 136, '480 14px "Geist Sans"');

    // The timetable runs from 146 to 743, leaving the boat in the clear.
    const height = (597 - days.length * 51) / document.querySelectorAll(".schedule-day li").length;
    let y = 146;
    for (const day of days) {
      const list = day.querySelector("ol");
      y += 51;
      ctx.textAlign = "left";
      ctx.letterSpacing = "-1px";
      label(list.getAttribute("aria-label"), 22, y - 10, '580 28px "Funnel Display"');
      ctx.letterSpacing = "-.2px";
      ctx.textAlign = "right";
      const month = day.querySelector(".date-month").textContent;
      label(month.toUpperCase(), 319, y - 12, '400 12px "IBM Plex Mono"', muted);
      drawDate(ctx, day.querySelector(".date-number").textContent, y - 36);
      ctx.fillStyle = "#d1cabc92";
      ctx.fillRect(22, y, 346, .8);
      ctx.textAlign = "left";
      for (const row of list.children) {
        const hot = row.classList.contains("milestone");
        const baseline = y + height / 2 + 6;
        const stamp = row.querySelector(".event-time").textContent.trim();
        const title = row.querySelector(".event-title").textContent.trim();
        label(stamp.toUpperCase(), 22, baseline, '400 13.4px "IBM Plex Mono"', hot ? orange : muted);
        label(title, 106, baseline, (hot ? 620 : 455) + ' 16px "Geist Sans"', hot ? orange : paper, 262);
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
