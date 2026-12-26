// Make a phone-sized print from the same dates and rows as the timetable.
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

    // The 99 B-Line shares its route numeral with BizBot.
    const bus = document.querySelector(".line-99 svg")?.cloneNode(true);
    const nine = document.getElementById("nine");
    if (bus && nine) {
      bus.querySelector("defs").append(nine.cloneNode(true));
      bus.setAttribute("viewBox", "-6 -10 380 75");
      bus.setAttribute("width", "760");
      bus.setAttribute("height", "150");
      const image = new Image();
      image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(bus));
      try {
        await image.decode();
        ctx.drawImage(image, 114, 764, 256, 50.5);
      } catch { /* Keep the timetable usable without the illustration. */ }
    }
    return new Promise(resolve => sheet.toBlob(resolve));
  }

  // Unbundled file:// images cannot be exported by a canvas.
  if (location.protocol === "file:" && !mark?.src.startsWith("data:")) return;
  // All three days are in one image, independent of the day in view.
  let file;
  save.hidden = false;
  save.addEventListener("click", async function download() {
    if (save.hasAttribute("aria-busy")) return;
    save.setAttribute("aria-busy", "true");
    try {
      file ??= await program();
      if (!file) throw new Error("Could not export schedule");
      const link = document.createElement("a");
      link.download = `ForgeHacks-${year}-schedule.png`;
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      save.removeEventListener("click", download);
      save.textContent = "Print schedule";
      save.setAttribute("aria-label", "Print schedule (image unavailable)");
      save.addEventListener("click", () => window.print());
    } finally {
      save.removeAttribute("aria-busy");
    }
  });
})();
