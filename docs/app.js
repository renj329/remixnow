function bindNavigation() {
  const nav = document.querySelector(".home-navigation");
  const header = nav.closest(".home-header");
  const toggle = document.querySelector(".home-menu-toggle");
  const backdrop = document.querySelector(".home-menu-backdrop");
  const mobile = matchMedia("(max-width: 900px)");
  let active;
  new IntersectionObserver(([entry]) => {
    header.classList.toggle(
      "fixed",
      !entry.isIntersecting && entry.boundingClientRect.bottom <= 0,
    );
  }).observe(document.querySelector(".hero"));

  function showMenu(menu) {
    if (active) {
      active.firstElementChild.setAttribute("aria-expanded", "false");
      active.lastElementChild.hidden = true;
    }
    active = menu;
    if (active) {
      active.firstElementChild.setAttribute("aria-expanded", "true");
      active.lastElementChild.hidden = false;
    }
  }

  function showDrawer(open) {
    showMenu();
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute(
      "aria-label",
      open ? "Close navigation" : "Open navigation",
    );
    toggle
      .querySelector("path")
      .setAttribute(
        "d",
        open ? "M5 5l14 14M5 19 19 5" : "M4 6h16M4 12h16M4 18h16",
      );
    backdrop.hidden = !open;
    if (open) nav.querySelector("button").focus();
  }

  header.querySelectorAll(".home-product-menu").forEach((menu) => {
    const inDrawer = nav.contains(menu);
    menu.firstElementChild.addEventListener("click", () => {
      if (!inDrawer && nav.classList.contains("is-open")) showDrawer(false);
      showMenu(active === menu ? undefined : menu);
    });
    menu.addEventListener("focusout", (event) => {
      const focusScope = mobile.matches && inDrawer ? nav : menu;
      if (active === menu && !focusScope.contains(event.relatedTarget))
        showMenu();
    });
  });
  toggle.addEventListener("click", () =>
    showDrawer(!nav.classList.contains("is-open")),
  );
  backdrop.addEventListener("click", () => {
    showDrawer(false);
    toggle.focus();
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) showDrawer(false);
  });
  header
    .querySelector(".lp-header-actions > .extension-button")
    .addEventListener("click", () => showDrawer(false));
  mobile.addEventListener("change", () => showDrawer(false));
  document.addEventListener("click", (event) => {
    if (active && !active.contains(event.target)) showMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (nav.classList.contains("is-open")) {
      showDrawer(false);
      toggle.focus();
    } else if (active) {
      const trigger = active.firstElementChild;
      showMenu();
      trigger.focus();
    }
  });
}

bindNavigation();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// Cache two small, soft versions of each scene once. Scrolling only blends
// them, avoiding a full-screen blur pass on every frame on Retina displays.
function prepareScene(image) {
  const scene = document.createElement("div");
  scene.className = "film-scene";
  image.replaceWith(scene);
  scene.append(image);

  function prepare() {
    if (!image.naturalWidth) return;
    for (const width of [640, 256]) {
      const layer = document.createElement("canvas");
      layer.width = width;
      layer.height = Math.round(
        (width * image.naturalHeight) / image.naturalWidth,
      );
      const ctx = layer.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingQuality = "high";
      if ("filter" in ctx) {
        ctx.filter = "blur(2px)";
        ctx.drawImage(image, 0, 0, width, layer.height);
      } else {
        // Older WebKit has no canvas filter. Soften once by downsampling
        // and interpolating instead of filtering a viewport-sized element.
        const w = width / 4;
        const h = Math.round(layer.height / 4);
        ctx.drawImage(image, 0, 0, w, h);
        ctx.imageSmoothingQuality = "low";
        ctx.drawImage(layer, 0, 0, w, h, 0, 0, width, layer.height);
      }
      scene.append(layer);
    }
  }
  if (image.complete) prepare();
  else image.addEventListener("load", prepare, { once: true });
}

function bindCarousel(hero) {
  const buttons = [...hero.querySelectorAll(".lp-gift")];
  const scenes = buttons.map((button) =>
    document.getElementById(button.getAttribute("aria-controls")),
  );
  // The original shot opens the page once, then the four characters loop.
  let current = -1;
  let active = hero.querySelector(".film-intro");
  [active, ...scenes].forEach(prepareScene);
  let inView = false;
  let timer;
  let pending = 0;

  function schedule() {
    clearTimeout(timer);
    if (!inView || document.hidden || reduced.matches) return;
    timer = setTimeout(() => show((current + 1) % scenes.length), 2000);
  }

  async function show(index) {
    const request = ++pending;
    clearTimeout(timer);
    const next = scenes[index];
    if (!next.complete || !next.naturalWidth) {
      try {
        await next.decode();
      } catch {
        if (request === pending) schedule();
        return;
      }
    }
    if (request !== pending) return;
    if (index !== current) {
      // Keep an opaque background under the incoming scene throughout the fade.
      hero.querySelector(".is-previous")?.classList.remove("is-previous");
      active.classList.replace("is-active", "is-previous");
      next.classList.add("is-active");
      active = next;
      buttons.forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === index)),
      );
      current = index;
    }
    schedule();
  }

  buttons.forEach((button, i) =>
    button.addEventListener("click", () => show(i)),
  );
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    schedule();
  }).observe(hero);
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", schedule);
}
bindCarousel(document.querySelector(".hero"));

const flow = getComputedStyle(document.documentElement)
  .getPropertyValue("--flow")
  .trim();

// Still images keep the Figma composition at rest. Playback is opt-in.
function bindPreview(frame) {
  const slider = frame.querySelector("input");
  const play = frame.querySelector(".play");
  let raf;
  function syncSplit() {
    frame.style.setProperty("--split", slider.value + "%");
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = undefined;
    play.setAttribute("aria-label", "Play preview");
  }
  slider.addEventListener("input", () => {
    stop();
    syncSplit();
  });
  play.onclick = () => {
    if (raf !== undefined) {
      stop();
      return;
    }
    play.setAttribute("aria-label", "Pause preview");
    const start = Number(slider.value);
    const steps = [start, 8, 92, start];
    const started = performance.now();
    const tick = (now) => {
      const t = Math.min(3, Math.max(0, now - started) / 1600);
      const i = Math.min(2, Math.floor(t));
      const x = (1 - Math.cos(Math.PI * (t - i))) / 2;
      slider.value = steps[i] + (steps[i + 1] - steps[i]) * x;
      syncSplit();
      if (t < 3) raf = requestAnimationFrame(tick);
      else stop();
    };
    raf = requestAnimationFrame(tick);
  };
  reduced.addEventListener("change", stop);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop();
  }).observe(frame);
}
document.querySelectorAll("[data-still]").forEach(bindPreview);

// Preserve the full poster until playback, then hand off to native controls.
document.querySelectorAll(".lp-api-cases video").forEach((video) => {
  const play = document.createElement("button");
  play.type = "button";
  play.className = "play";
  play.setAttribute("aria-label", "Play " + video.getAttribute("aria-label"));
  play.onclick = () => {
    video.controls = true;
    play.remove();
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      // Leave native controls available for a retry.
    });
  };
  video.controls = false;
  video.after(play);
});

function bindAnswer(details) {
  const summary = details.querySelector("summary");
  const answer = details.querySelector("p");
  let expanded = details.open;
  let transition;
  function finish() {
    details.open = expanded;
    details.style.overflow = "";
    transition = undefined;
  }
  summary.addEventListener("click", (event) => {
    event.preventDefault();
    const from = details.offsetHeight;
    expanded = !expanded;
    transition?.cancel();
    answer.getAnimations().forEach((a) => a.cancel());
    if (reduced.matches || event.detail === 0) {
      finish();
      return;
    }
    details.open = true;
    const to = expanded ? details.offsetHeight : summary.offsetHeight + 1;
    details.style.overflow = "hidden";
    transition = details.animate(
      { height: [from + "px", to + "px"] },
      { duration: 300, easing: flow },
    );
    transition.onfinish = finish;
    if (expanded)
      answer.animate(
        { opacity: [0, 1], transform: ["translateY(6px)", "translateY(0)"] },
        { duration: 260, easing: flow },
      );
  });
  reduced.addEventListener("change", () => transition?.finish());
}
document.querySelectorAll(".lp-questions details").forEach(bindAnswer);

// Read layout only after it changes. Translated elements must not influence their own scroll progress.
function bindScrollMotion() {
  const hero = document.querySelector(".hero");
  const cover = hero.querySelector(".film-cover");
  const copy = hero.querySelector(".lp-hero-copy");
  const compact = matchMedia("(max-width: 900px)");
  let heroHeight, progress;
  const selectors = [
    ".lp-module-head",
    ".block > p",
    ".pair figure",
    ".lp-steps",
    ".lp-tips li",
    ".lp-faq-head",
    ".lp-questions details",
    ".lp-final h2",
    ".lp-final .lp-actions",
    ".lp-api-copy",
    ".lp-api-cases figure",
  ];
  const items = Array.from(
    document.querySelectorAll(selectors.join(",")),
    (el) => ({ el, alpha: 1, offset: 0 }),
  );
  let raf = 0,
    last = 0;
  const smooth = (value) => {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  };
  function renderHero(scroll, elapsed) {
    const target = reduced.matches
      ? 0
      : Math.min(0.48, Math.max(0, scroll / heroHeight));
    if (progress === target) return false;
    // Ease wheel steps without changing native scrolling or queuing transitions.
    const snap =
      progress == null ||
      reduced.matches ||
      scroll >= heroHeight ||
      Math.abs(target - progress) < 0.001;
    progress = snap
      ? target
      : target + (progress - target) * Math.exp(-elapsed / 65);

    cover.style.setProperty("--soft", smooth(progress / 0.15));
    cover.style.setProperty("--deep", smooth((progress - 0.1) / 0.38));
    cover.style.scale = progress
      ? String(1 + 0.045 * smooth(progress / 0.48))
      : "";

    // Keep the heading, description, portraits and extension button together.
    const fade = compact.matches
      ? smooth((progress - 0.12) / 0.26)
      : smooth((progress - 0.08) / 0.22);
    copy.style.opacity = fade ? String(1 - fade) : "";
    copy.style.filter =
      fade && fade < 1 ? `blur(${(18 * fade).toFixed(2)}px)` : "";
    copy.classList.toggle("is-faded", fade === 1);
    return !snap;
  }
  function measure() {
    heroHeight = hero.offsetHeight;
    for (const item of items) {
      let y = 0;
      for (let n = item.el; n; n = n.offsetParent) y += n.offsetTop;
      item.top = y;
      item.bottom = y + item.el.offsetHeight;
    }
    schedule();
  }
  function schedule() {
    if (document.hidden || raf) return;
    last = performance.now() - 16;
    raf = requestAnimationFrame(render);
  }
  function render(now) {
    raf = 0;
    const h = innerHeight,
      scroll = scrollY,
      focus = document.querySelector(":focus-visible");
    const elapsed = Math.min(64, Math.max(1, now - last));
    const blend = 1 - Math.exp(-elapsed / 160);
    last = now;
    let settling = renderHero(scroll, elapsed);
    for (const item of items) {
      const { el, top, bottom } = item;
      const instant = reduced.matches || el.contains(focus);
      const enter = instant
        ? 1
        : smooth((scroll + h * 0.94 - top) / (h * 0.46));
      const exit = instant
        ? 1
        : smooth((bottom - scroll + h * 0.12) / (h * 0.24));
      const alpha = enter * exit,
        offset = (exit - enter) * 32;
      if (alpha === item.alpha && offset === item.offset) continue;
      const done =
        instant ||
        (Math.abs(item.alpha - alpha) < 0.001 &&
          Math.abs(item.offset - offset) < 0.05);
      item.alpha = done ? alpha : item.alpha + (alpha - item.alpha) * blend;
      item.offset = done
        ? offset
        : item.offset + (offset - item.offset) * blend;
      if (!done) settling = true;
      el.style.opacity = item.alpha === 1 ? "" : item.alpha;
      el.style.translate = item.offset ? "0 " + item.offset + "px" : "";
    }
    if (settling) raf = requestAnimationFrame(render);
  }
  const observer = new ResizeObserver(measure);
  items.forEach(({ el }) => observer.observe(el));
  document
    .querySelectorAll("main > section")
    .forEach((el) => observer.observe(el));
  window.addEventListener("scroll", schedule, { passive: true });
  compact.addEventListener("change", () => {
    progress = undefined;
    schedule();
  });
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
  document.addEventListener("focusin", schedule);
  document.addEventListener("focusout", schedule);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else measure();
  });
  reduced.addEventListener("change", schedule);
  document.fonts.ready.then(measure);
  measure();
}
bindScrollMotion();
