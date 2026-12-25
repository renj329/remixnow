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

function prepareScene(video) {
  const scene = document.createElement("div");
  scene.className = "film-scene";
  video.replaceWith(scene);
  video.muted = true;
  scene.append(video);
  video.addEventListener("playing", () => {
    video.removeAttribute("poster");
    scene.classList.add("is-playing");
  }, { once: true });
}

function bindCarousel(hero) {
  const buttons = [...hero.querySelectorAll(".lp-gift")];
  const scenes = buttons.map((button) =>
    document.getElementById(button.getAttribute("aria-controls")),
  );
  let current = 0;
  let active = scenes[current];
  let visible = active;
  scenes.forEach(prepareScene);
  let interval;
  const frame = 1 / 24;
  let inView = false;
  let timer;
  let generation = 0;
  let elapsed = 0;
  let startedAt = null;
  let deadline = null;

  // One clock for all clips. Only time spent on the visible hero counts.
  function position() {
    if (startedAt === null) return elapsed;
    return elapsed + (performance.now() - startedAt) / 1000;
  }
  function nextScene() {
    return scenes[(current + 1) % scenes.length];
  }
  function align(video) {
    if (!Number.isFinite(video.duration) || !video.duration) return;
    const time = video === active ? position() : deadline;
    const target = time % video.duration;
    // Avoid another seek for drift smaller than one frame.
    if (Math.abs(video.currentTime - target) > 0.04) video.currentTime = target;
  }
  for (const video of scenes) {
    video.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(video.duration) && video.duration > 0)
        interval ??= video.duration / scenes.length;
      // A cold clip can become current while its first request is in flight.
      if (reduced.matches) return;
      const preload = deadline !== null && video === nextScene() && video !== visible;
      if (video === active || preload) align(video);
    });
  }

  function queueSwitch() {
    clearTimeout(timer);
    if (!interval) return;
    deadline ??= position() + interval;
    // Give slow downloads two slots to buffer, but only seek the next clip.
    for (let offset = 1; offset <= 2; offset++) {
      const clip = scenes[(current + offset) % scenes.length];
      if (clip.src) continue;
      clip.preload = "auto";
      clip.src = clip.dataset.video;
    }
    // Pre-seek without exposing this clip while it is buffering.
    const upcoming = nextScene();
    if (upcoming !== visible) align(upcoming);
    timer = setTimeout(
      () => show((current + 1) % scenes.length, true),
      Math.max(0, deadline - position()) * 1000,
    );
  }

  // A seek changes currentTime before the compositor replaces frame zero.
  // Keep the outgoing video live until a frame on the shared clock is ready.
  function waitForFrame(video, request) {
    const pending = () =>
      request === generation && video === active && video !== visible;
    function check(mediaTime) {
      if (!pending() || video.seeking || video.readyState < 2) return;
      const target = position() % video.duration;
      if (Math.abs(video.currentTime - target) > 3 * frame) {
        align(video);
        return;
      }
      if (mediaTime < frame / 2 || Math.abs(mediaTime - target) > 3 * frame)
        return;
      reveal(video);
    }

    // Some browsers suppress frame callbacks for transparent video layers.
    // In that case, require playback to advance after the last seek.
    let previous = video.currentTime;
    let fallbackFrame;
    function fallback() {
      if (!pending()) return;
      if (video.seeking || video.currentTime < previous)
        previous = video.currentTime;
      if (video.currentTime - previous >= 2 * frame) check(video.currentTime);
      if (pending()) fallbackFrame = requestAnimationFrame(fallback);
    }
    if (!video.requestVideoFrameCallback) return requestAnimationFrame(fallback);
    let timeout = setTimeout(fallback, 180);
    function onFrame(_, metadata) {
      clearTimeout(timeout);
      cancelAnimationFrame(fallbackFrame);
      check(metadata.mediaTime);
      if (!pending()) return;
      timeout = setTimeout(fallback, 180);
      video.requestVideoFrameCallback(onFrame);
    }
    video.requestVideoFrameCallback(onFrame);
  }

  function reveal(video) {
    visible.classList.remove("is-active");
    visible.pause();
    video.classList.add("is-active");
    visible = video;
    // A slow load must not skip a character. Keep the original cadence unless
    // the slot already elapsed or the user selected this clip manually.
    const now = position();
    if (deadline === null || deadline <= now) deadline = now + interval;
    if (startedAt !== null) queueSwitch();
  }

  async function schedule() {
    const request = ++generation;
    clearTimeout(timer);
    if (!inView || document.hidden || reduced.matches) {
      elapsed = position();
      startedAt = null;
      for (const clip of scenes) clip.pause();
      return;
    }
    const video = active;
    if (!video.src) video.src = video.dataset.video;
    align(video);
    try {
      await video.play();
    } catch {
      // A failed or blocked clip must not replace a working frame.
      if (request === generation) {
        startedAt ??= performance.now();
        if (interval) queueSwitch();
        else if (current + 1 < scenes.length) show(current + 1);
      }
      return;
    }
    if (request !== generation) return;
    if (startedAt === null) startedAt = performance.now();
    else align(video);
    if (video === visible) return queueSwitch();
    waitForFrame(video, request);
  }

  function show(index, automatic = false) {
    // A click gives the selected character one full slot without rewinding.
    const now = position();
    if (automatic) deadline = (now < deadline + interval ? deadline : now) + interval;
    else deadline = scenes[index] === visible && interval ? now + interval : null;
    if (index !== current) {
      if (active !== visible) active.pause();
      active = scenes[index];
      current = index;
      buttons.forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === index)),
      );
    }
    schedule();
    if (reduced.matches && active !== visible) {
      // A deliberate selection still shows a paused frame with motion reduced.
      const video = active;
      const request = generation;
      function cue() {
        if (request !== generation || video === visible) return;
        const target = Math.max(2 * frame, position() % video.duration);
        if (Math.abs(video.currentTime - target) > 0.001) video.currentTime = target;
        if (video.seeking || video.readyState < 2) {
          video.addEventListener(video.seeking ? "seeked" : "loadeddata", cue, {
            once: true,
          });
        } else reveal(video);
      }
      video.preload = "auto";
      if (!video.src) video.src = video.dataset.video;
      if (video.readyState >= 1) cue();
      else video.addEventListener("loadedmetadata", cue, { once: true });
    }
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
  let heroHeight, shortSide, progress;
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
    const inset = compact.matches ? 60 : 40;
    const span = heroHeight - inset;
    const end = inset + 32 + span * 0.42;
    const target = reduced.matches ? 0 : Math.min(end, Math.max(0, scroll));
    if (progress === target) return false;
    // Ease wheel steps without changing native scrolling or queuing transitions.
    const snap =
      progress == null ||
      reduced.matches ||
      scroll >= heroHeight ||
      Math.abs(target - progress) < 0.25;
    progress = snap
      ? target
      : target + (progress - target) * Math.exp(-elapsed / 65);

    // Filter the original video layer. Overscan by three blur radii per side
    // to keep the soft edge outside the hero, including portrait screens.
    const blur = 6 * smooth((progress - inset - 32) / (span * 0.42));
    cover.style.filter = blur ? `blur(${blur.toFixed(3)}px)` : "";
    cover.style.scale = blur ? String(1 + (6 * blur) / shortSide) : "";

    // The foreground softens a little earlier than the footage.
    const fade = smooth((progress - inset - 12) / (span * 0.26));
    copy.style.opacity = fade ? String(1 - fade ** 1.45) : "";
    copy.style.filter =
      fade && fade < 1 ? `blur(${(18 * fade).toFixed(2)}px)` : "";
    copy.classList.toggle("is-faded", fade === 1);
    return !snap;
  }
  function measure() {
    const height = hero.offsetHeight;
    const side = Math.min(height, hero.offsetWidth);
    if (height !== heroHeight || side !== shortSide) progress = undefined;
    heroHeight = height;
    shortSide = side;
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
