(() => {
  const root = document.documentElement;
  const main = document.querySelector('main');
  const toggle = document.querySelector('.inspect');
  if (!main || !toggle) return;
  const namespace = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(namespace, 'svg');
  layer.classList.add('xray-network');
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  const readout = document.createElement('button');
  readout.type = 'button';
  readout.className = 'xray-readout';
  readout.hidden = true;
  document.body.append(readout);

  // A shaped outline from each image's own pixels preserves the original logo.
  const filters = document.createElementNS(namespace, 'svg');
  filters.classList.add('xray-filters');
  filters.setAttribute('aria-hidden', 'true');
  filters.innerHTML = `<defs>
    <filter id="xray-outline" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="erode" radius="1" result="interior"/>
      <feComposite in="SourceAlpha" in2="interior" operator="out" result="edge"/>
      <feFlood flood-color="#b1f3ff" result="metal"/>
      <feComposite in="metal" in2="edge" operator="in" result="outline"/>
      <feFlood flood-color="#2886b4" flood-opacity=".24" result="base"/>
      <feComposite in="base" in2="SourceAlpha" operator="in" result="body"/>
      <feMerge><feMergeNode in="body"/><feMergeNode in="outline"/></feMerge>
    </filter>
    <filter id="xray-radiograph" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="0 0 0 0 .44  0 0 0 0 .88  0 0 0 0 1  .32 .52 .26 0 0"/>
    </filter>
    <filter id="xray-luminance" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="0 0 0 0 .69  0 0 0 0 .95  0 0 0 0 1  .65 .63 0 0 0" result="ink"/>
      <feMorphology in="ink" operator="erode" radius="1" result="interior"/>
      <feComposite in="ink" in2="interior" operator="out" result="edge"/>
      <feComponentTransfer in="ink" result="base"><feFuncA type="linear" slope=".32"/></feComponentTransfer>
      <feMerge><feMergeNode in="base"/><feMergeNode in="edge"/></feMerge>
    </filter>
  </defs>`;
  document.body.append(filters);

  const sections = [...main.querySelectorAll(':scope > section')];
  const prints = main.querySelectorAll('.drawing img, .signature img');
  const print = prints[0].getAttribute('src');
  const footer = document.querySelector('footer');
  let active = false;
  let frame = 0;
  const round = value => Math.round(value);

  function element(tag, attributes, content) {
    const node = document.createElementNS(namespace, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function measure() {
    frame = 0;
    if (!active) return;
    const width = root.clientWidth;
    const scroll = window.scrollY;
    const height = round((footer || main).getBoundingClientRect().bottom + scroll);
    layer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    layer.style.width = `${width}px`;
    layer.style.height = `${height}px`;
    const drawing = document.createDocumentFragment();
    const path = (d, type = 'branch') => drawing.append(element('path', { d, class: type }));
    const text = (x, y, content, extra = {}) => drawing.append(element('text', { x, y, ...extra }, content));
    const pad = (x, y) => drawing.append(element('circle', { cx: x, cy: y, r: 3, class: 'pad' }));
    const junction = (x, y) => drawing.append(element('circle', { cx: x, cy: y, r: 2, class: 'junction' }));
    const mobile = width < 760;
    const rail = Math.max(10, Math.min(28, width * .024));
    const lanes = mobile ? 2 : 3;
    const top = 22;
    const end = height - 20;
    for (let lane = 0; lane < lanes; lane++) {
      const x = rail + lane * 5;
      path(`M${x} ${top}V${end} M${width - x} ${top}V${end}`, 'bus');
      pad(x, top); pad(width - x, top);
      pad(x, end); pad(width - x, end);
    }
    const names = ['PRINT', 'ASSEMBLY', 'PARTNERS', 'CLOCK', 'FAQ', 'OUTPUT'];
    sections.forEach((section, index) => {
      const box = section.getBoundingClientRect();
      const y = round(box.top + scroll);
      const bottom = round(box.bottom + scroll);
      const heading = section.querySelector('h1, h2');
      const headingBox = heading?.getBoundingClientRect();
      const inner = Math.max(rail + 24, Math.min(width / 2 - 30, parseFloat(getComputedStyle(section).paddingLeft) || width * .06));
      const seam = index === 0 ? bottom - 12 : y + 12;
      const lastX = width - rail - (lanes - 1) * 5;
      const leftNode = inner + (mobile ? 4 : 16);
      const rightNode = width - leftNode;
      path(`M${rail} ${seam + 14}l14 -14H${leftNode} M${lastX} ${seam + 14}l-14 -14H${rightNode}`);
      // The crossbar ties both backbone rails together at each section seam.
      const center = width * .55;
      path(`M${leftNode} ${seam}H${center - 12}l12 -8H${rightNode - 12}l12 8`, 'bus');
      junction(center, seam - 8);
      for (let lane = 1; lane < lanes; lane++) {
        const offset = lane * 5;
        path(`M${rail + offset} ${seam + 24}l16 -16H${leftNode - 5} M${lastX + offset} ${seam + 24}l-16 -16H${rightNode + 5}`);
      }
      pad(leftNode, seam); pad(rightNode, seam);
      junction(rail, seam + 14); junction(lastX, seam + 14);
      const headingTop = headingBox ? round(headingBox.top + scroll) : bottom;
      // In short landscape views, set the label into the rule itself.
      const labelY = index === 0 ? seam - 8 : seam + (headingTop < seam + 32 ? 3 : 18);
      const labelX = index === 0 ? section.querySelector('.scroll').getBoundingClientRect().right + 12 : leftNode + 8;
      text(labelX, labelY, `0${index + 1} / ${names[index]}`, { class: 'signal-label' });
      if (!mobile) {
        const tool = section.querySelector('.tool-slide');
        const end = tool ? tool.getBoundingClientRect().left : rightNode;
        text(end - 8, labelY, `${round(box.width)} × ${round(box.height)} PX`, { 'text-anchor': 'end' });
      }
      if (!headingBox) return;
      const left = Math.max(inner, headingBox.left);
      const right = Math.min(width - inner, headingBox.right);
      if (right - left < 70 || headingTop < y + 52) return;
      const lineY = headingTop - 14;
      path(`M${left} ${lineY + 4}v-8 M${left} ${lineY}H${right} M${right} ${lineY + 4}v-8`, 'dimension');
      if (!mobile && (index === 0 || lineY > seam + 42)) {
        text((left + right) / 2, lineY - 4, `${round(right - left)} PX`, { 'text-anchor': 'middle' });
      }
    });
    // Sponsor packages connect to the same backbone, with one numbered
    // component and its rendered dimensions on each real grid cell.
    const cells = [...main.querySelectorAll('.sponsor-roster .brand-link')];
    const rows = new Map();
    cells.forEach((cell, index) => {
      const box = cell.getBoundingClientRect();
      const y = round(box.top + scroll);
      const center = round(y + box.height / 2);
      const left = round(box.left);
      const right = round(box.right);
      const annotation = `U${String(index + 1).padStart(2, '0')}`;
      text(left + 14, y + 13, annotation, { class: 'signal-label' });
      if (!mobile && box.height > 100) text(right - 14, y + 13, `${round(box.width)}×${round(box.height)}`, { 'text-anchor': 'end' });
      const row = rows.get(center) || { left, right };
      row.left = Math.min(row.left, left);
      row.right = Math.max(row.right, right);
      rows.set(center, row);
    });
    for (const [y, row] of rows) {
      path(`M${rail} ${y + 12}l12 -12H${row.left} M${width - rail} ${y + 12}l-12 -12H${row.right}`);
      junction(row.left, y);
      junction(row.right, y);
    }
    layer.replaceChildren(drawing);
  }

  function queueMeasure() {
    if (active && !frame) frame = requestAnimationFrame(measure);
  }
  // The in-place switch becomes a fixed exit only after leaving the screen.
  new IntersectionObserver(([entry]) => {
    readout.hidden = entry.isIntersecting;
  }).observe(toggle);
  let transition;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function paint() {
    // Both wordmarks use the same vector drawing, including the lifted S.
    for (const image of prints) image.src = active ? print + '#inspection' : print;
    if (active) {
      root.setAttribute('data-xray', '');
      readout.textContent = active === 'held' ? 'Release Space to exit' : 'Exit X-ray';
      measure();
    } else {
      root.removeAttribute('data-xray');
      cancelAnimationFrame(frame);
      frame = 0;
      layer.replaceChildren();
    }
  }

  function display(next, animate = false) {
    if (next === active) return;
    transition?.skipTransition();
    active = next;
    toggle.setAttribute('aria-pressed', String(Boolean(active)));
    if (!animate || reduced.matches || !document.startViewTransition) return paint();
    root.classList.add('scanning');
    const wipe = document.startViewTransition(paint);
    transition = wipe;
    wipe.finished.then(() => {
      if (transition === wipe) {
        root.classList.remove('scanning');
        transition = null;
      }
    });
  }

  function scan() {
    display(active ? false : 'on', true);
  }
  function release() {
    if (active === 'held') display(false);
  }
  toggle.hidden = false;
  toggle.addEventListener('click', scan);
  readout.addEventListener('click', scan);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') display(false);
    if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, button, summary, [contenteditable]:not([contenteditable="false"])')) return;
    if (event.defaultPrevented || active === 'on' || transition) return;
    event.preventDefault();
    if (!active && !event.repeat) display('held');
  });
  window.addEventListener('keyup', event => { if (event.code === 'Space') release(); });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  window.addEventListener('resize', queueMeasure, { passive: true });
  const observer = new ResizeObserver(queueMeasure);
  observer.observe(main);
  if (footer) observer.observe(footer);
})();
