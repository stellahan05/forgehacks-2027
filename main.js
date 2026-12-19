const motion = matchMedia("(prefers-reduced-motion: reduce)");

// Track the light within the stationary link, independent of the scaling logo.

for (const link of document.querySelectorAll(".brand-link")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType === "touch") return;
    link.style.setProperty("--light-x", event.offsetX + "px");
    link.style.setProperty("--light-y", event.offsetY + "px");
  });
}
