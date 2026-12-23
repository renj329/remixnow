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
    .querySelector(".lp-header-actions > a")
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
function bindPlayer(root) {
  const clips = [...root.querySelectorAll("video")];
  const [first, second] = clips;
  const control = root.querySelector(".play");
  const range = root.querySelector("input");
  // Keep the design cover visible until the visitor uses the comparison.
  const manual = root.dataset.player === "manual";
  let visible = false,
    enabled = !manual && !reduced.matches;
  function alignClips() {
    if (!second || second.seeking || first.seeking) return;
    const time = first.currentTime;
    if (Math.abs(second.currentTime - time) < 0.1) return;
    // Seeking into unbuffered media can restart a slow range request every frame.
    for (let i = 0; i < second.buffered.length; i++) {
      if (second.buffered.start(i) <= time && time < second.buffered.end(i)) {
        second.currentTime = time;
        break;
      }
    }
  }
  function update() {
    const active = visible && enabled && !root.hidden && !document.hidden;
    control.setAttribute("aria-label", active ? "Pause video" : "Play video");
    if (active && second && clips.some((v) => v.readyState < 3)) {
      for (const v of clips) {
        v.pause();
        if (v.preload !== "auto") v.preload = "auto";
      }
      return;
    }
    if (active) alignClips();
    clips.forEach((v) => {
      if (!active) {
        v.pause();
        return;
      }
      v.play().catch((error) => {
        if (error.name === "AbortError") return;
        enabled = false;
        update();
      });
    });
  }
  document.addEventListener("visibilitychange", update);
  control.onclick = () => {
    enabled = !enabled;
    update();
  };
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      update();
    },
    { threshold: 0.18 },
  ).observe(root);
  reduced.addEventListener("change", () => {
    enabled = !manual && !reduced.matches;
    update();
  });
  if (second) {
    for (const v of clips) {
      v.addEventListener("canplay", update);
      v.addEventListener("waiting", update);
    }
    first.addEventListener("timeupdate", () => {
      if (!first.paused && !second.paused && second.readyState >= 3)
        alignClips();
    });
  }
  if (range) {
    range.oninput = () => root.style.setProperty("--split", range.value + "%");
    if (manual) {
      range.addEventListener("input", () => {
        if (reduced.matches || first.played.length || enabled) return;
        enabled = true;
        update();
      }, { once: true });
    }
  }
  if (root.classList.contains("demo")) {
    const options = [...document.querySelectorAll("[data-gift]")];
    const hero = root.closest(".hero");
    const close = () => {
      root.hidden = true;
      hero.classList.remove("show-demo");
      update();
      options
        .find((el) => el.getAttribute("aria-pressed") === "true")
        ?.focus({ preventScroll: true });
    };
    root.querySelector(".close-demo").onclick = close;
    hero.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !root.hidden) close();
    });
    options.forEach(
      (btn, i) =>
        (btn.onclick = () => {
          const opening = root.hidden;
          root.hidden = false;
          hero.classList.add("show-demo");
          if (opening && matchMedia("(max-width:900px)").matches)
            hero.scrollIntoView({ block: "start" });
          options.forEach((el) =>
            el.setAttribute("aria-pressed", String(el === btn)),
          );
          if (i && second.getAttribute("src") !== btn.dataset.video) {
            second.poster = btn.dataset.poster;
            second.src = btn.dataset.video;
            second.setAttribute("aria-label", btn.dataset.alt);
          }
          if (!opening && !reduced.matches) {
            second.getAnimations().forEach((a) => a.cancel());
            second.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: 400,
              easing: flow,
            });
          }
          range.value = i ? 50 : 100;
          range.oninput();
          update();
        }),
    );
  }
}
const flow = getComputedStyle(document.documentElement)
  .getPropertyValue("--flow")
  .trim();
document.querySelectorAll("[data-player]").forEach(bindPlayer);

// Still images keep the Figma composition at rest. Playback is opt-in.
function bindPreview(frame) {
  const slider = frame.querySelector("input");
  const play = frame.querySelector(".play");
  let animation;
  function stop() {
    animation?.cancel();
    animation = undefined;
    play?.setAttribute("aria-label", "Play preview");
  }
  slider.addEventListener("input", () => {
    stop();
    frame.classList.add("exploring");
    frame.style.setProperty("--split", slider.value + "%");
  });
  if (!play) return;
  play.onclick = () => {
    if (animation) {
      stop();
      return;
    }
    play.setAttribute("aria-label", "Pause preview");
    frame.classList.add("exploring");
    if (frame.hasAttribute("data-single")) {
      animation = frame
        .querySelector(".original")
        .animate([{ transform: "scale(1)" }, { transform: "scale(1.1)" }], {
          duration: 5000,
          direction: "alternate",
          iterations: 2,
          easing: "ease-in-out",
        });
      animation.onfinish = stop;
    } else {
      const start = Number(slider.value);
      const steps = [start, 8, 92, start];
      const started = performance.now();
      let raf;
      const tick = (now) => {
        const t = Math.min(3, (now - started) / 1600),
          i = Math.min(2, Math.floor(t));
        const x = (1 - Math.cos(Math.PI * (t - i))) / 2;
        slider.value = steps[i] + (steps[i + 1] - steps[i]) * x;
        frame.style.setProperty("--split", slider.value + "%");
        if (t < 3) raf = requestAnimationFrame(tick);
        else stop();
      };
      animation = { cancel: () => cancelAnimationFrame(raf) };
      raf = requestAnimationFrame(tick);
    }
  };
  reduced.addEventListener("change", stop);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop();
  }).observe(frame);
}
document.querySelectorAll("[data-still]").forEach(bindPreview);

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
  const selectors = [
    ".lp-hero-copy",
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
  function measure() {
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
    const blend = 1 - Math.exp(-Math.min(64, Math.max(1, now - last)) / 160);
    last = now;
    let settling = false;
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
