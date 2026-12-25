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

// Keep the original image visible until the first playable frame. Only the
// current scene plays, and its soft layers follow the same video frame.
function prepareScene(image) {
  const scene = document.createElement("div");
  scene.className = "film-scene";
  image.replaceWith(scene);
  scene.append(image);
  const video = document.createElement("video");
  video.muted = video.loop = video.playsInline = true;
  video.preload = "none";
  scene.append(video);

  const layers = [320, 128].map((width) => {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = (width * 9) / 16;
    scene.append(layer);
    return layer.getContext("2d");
  });
  function paint(source) {
    for (const ctx of layers) {
      if (!ctx) continue;
      const { width, height } = ctx.canvas;
      ctx.clearRect(0, 0, width, height);
      if ("filter" in ctx) {
        ctx.filter = "blur(1px)";
        ctx.drawImage(source, 0, 0, width, height);
      } else {
        // WebKit without canvas filters can interpolate a smaller frame.
        ctx.drawImage(source, 0, 0, width / 2, height / 2);
        ctx.drawImage(ctx.canvas, 0, 0, width / 2, height / 2, 0, 0, width, height);
      }
    }
  }
  function paintPoster() {
    if (!scene.classList.contains("is-playing") && image.naturalWidth)
      paint(image);
  }
  if (image.complete) paintPoster();
  else image.addEventListener("load", paintPoster, { once: true });

  const cover = scene.parentElement;
  function update() {
    if (video.readyState >= 2 && +cover.style.getPropertyValue("--soft"))
      paint(video);
  }
  if (video.requestVideoFrameCallback) {
    function onFrame() {
      update();
      video.requestVideoFrameCallback(onFrame);
    }
    video.requestVideoFrameCallback(onFrame);
  } else video.addEventListener("timeupdate", update);
  video.addEventListener("playing", () => {
    scene.classList.add("is-playing");
    update();
  });
  video.addEventListener("error", () => {
    scene.classList.remove("is-playing");
    paintPoster();
  });
  return video;
}

function bindCarousel(hero) {
  const buttons = [...hero.querySelectorAll(".lp-gift")];
  const scenes = buttons.map((button) =>
    document.getElementById(button.getAttribute("aria-controls")),
  );
  // The original shot opens the page once, then the four characters loop.
  let current = -1;
  let active = hero.querySelector(".film-intro");
  const videos = new Map(
    [active, ...scenes].map((img) => [img, prepareScene(img)]),
  );
  const interval = 2;
  let inView = false;
  let timer;
  let pending = 0;
  let elapsed = 0;
  let startedAt = null;
  let deadline = interval;

  // One clock for all five clips. Only time spent on the visible hero counts.
  function position() {
    if (startedAt === null) return elapsed;
    return elapsed + (performance.now() - startedAt) / 1000;
  }
  function nextScene() {
    return scenes[(current + 1) % scenes.length];
  }
  function align(image) {
    const video = videos.get(image);
    if (!Number.isFinite(video.duration) || !video.duration) return;
    const time = image === active ? position() : deadline;
    const target = time % video.duration;
    // Avoid another seek for drift smaller than one frame.
    if (Math.abs(video.currentTime - target) > 0.04) video.currentTime = target;
  }
  for (const [image, video] of videos) {
    video.addEventListener("loadedmetadata", () => {
      // A cold clip can become current while its first request is in flight.
      if (image === active || image === nextScene()) align(image);
    });
  }

  function queueSwitch() {
    clearTimeout(timer);
    const next = nextScene();
    const upcoming = videos.get(next);
    if (!upcoming.src) {
      upcoming.preload = "auto";
      upcoming.src = next.dataset.video;
    }
    // Decode the frame needed at the next boundary before the crossfade.
    align(next);
    timer = setTimeout(
      () => show((current + 1) % scenes.length, true),
      Math.max(0, deadline - position()) * 1000,
    );
  }

  async function schedule() {
    clearTimeout(timer);
    const video = videos.get(active);
    if (!inView || document.hidden || reduced.matches) {
      elapsed = position();
      startedAt = null;
      video.pause();
      return;
    }
    if (!video.src) video.src = active.dataset.video;
    align(active);
    const playback = video.play();
    if (startedAt !== null) queueSwitch();
    try {
      await playback;
    } catch {
      if (video.paused && videos.get(active) === video)
        video.parentElement.classList.remove("is-playing");
    }
    if (videos.get(active) !== video || !inView || document.hidden || reduced.matches)
      return;
    if (startedAt === null) {
      // Exclude initial buffering from the opening shot's two seconds.
      startedAt = performance.now();
      queueSwitch();
    } else if (!video.paused) {
      align(active);
    }
  }

  async function show(index, automatic = false) {
    const request = ++pending;
    clearTimeout(timer);
    const next = scenes[index];
    if (!next.complete) {
      try {
        await next.decode();
      } catch {
        // The video can still play if its fallback image is unavailable.
      }
    }
    if (request !== pending) return;
    // A click gives the selected character two seconds without rewinding.
    const now = position();
    deadline = (automatic && now < deadline + interval ? deadline : now) + interval;
    if (index !== current) {
      videos.get(active).pause();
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

// Comparisons and developer insets share one playback clock per pair.
function bindPreview(frame) {
  const videos = [...frame.querySelectorAll("video")];
  const [master, peer] = videos;
  const slider = frame.querySelector("input");
  const play =
    frame.querySelector(".reference") || document.createElement("button");
  if (slider) {
    slider.addEventListener("input", () => {
      frame.style.setProperty("--split", slider.value + "%");
    });
  } else {
    play.type = "button";
    play.className = "play";
    frame.append(play);
  }

  let visible = false;
  let paused = reduced.matches;
  let request = 0;
  function stop() {
    request++;
    for (const video of videos) video.pause();
    play.setAttribute("aria-label", "Play preview");
  }
  function align() {
    if (
      !master.paused &&
      peer.readyState >= 2 &&
      !peer.seeking &&
      Math.abs(master.currentTime - peer.currentTime) > 0.09
    )
      peer.currentTime = master.currentTime;
  }
  function restorePosters() {
    stop();
    for (const video of videos) {
      video.removeAttribute("src");
      video.load();
    }
  }
  async function refresh() {
    if (!visible || document.hidden || paused) return stop();
    const id = ++request;
    play.setAttribute("aria-label", "Pause preview");
    try {
      await Promise.all(
        videos.map((video) => {
          video.muted = true;
          if (!video.src) video.src = video.dataset.src;
          return video.play();
        }),
      );
      if (id === request) align();
    } catch {
      if (id === request) restorePosters();
    }
  }
  for (const video of videos) video.addEventListener("error", restorePosters);
  master.addEventListener("timeupdate", align);
  play.addEventListener("click", () => {
    paused = play.getAttribute("aria-label") === "Pause preview";
    refresh();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(frame);
  document.addEventListener("visibilitychange", refresh);
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    refresh();
  });
}
document.querySelectorAll(".compare, .lp-api-media").forEach(bindPreview);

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
