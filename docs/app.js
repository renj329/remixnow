function bindNavigation() {
  const nav = document.querySelector(".home-navigation");
  const header = nav.closest(".home-header");
  const toggle = document.querySelector(".home-menu-toggle");
  const backdrop = document.querySelector(".home-menu-backdrop");
  const mobile = matchMedia("(max-width: 900px)");
  let active;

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
  let visible = false,
    enabled = !reduced.matches;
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
    const active = visible && enabled;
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
    enabled = !reduced.matches;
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
  if (range)
    range.oninput = () => root.style.setProperty("--split", range.value + "%");
  if (root.classList.contains("demo")) {
    const options = [...document.querySelectorAll("[data-gift]")];
    options.forEach(
      (btn, i) =>
        (btn.onclick = () => {
          options.forEach((el) =>
            el.setAttribute("aria-pressed", String(el === btn)),
          );
          if (i && second.getAttribute("src") !== btn.dataset.video) {
            second.poster = btn.dataset.poster;
            second.src = btn.dataset.video;
            second.setAttribute("aria-label", btn.dataset.alt);
          }
          range.value = i ? 50 : 100;
          range.oninput();
          update();
        }),
    );
  }
  if (root.closest(".live")) {
    const cues = [...document.querySelectorAll(".cue")],
      times = [0, 0.6, 1.85, 4.06];
    const highlight = (i) =>
      cues.forEach((cue, j) =>
        cue.setAttribute("aria-pressed", String(i === j)),
      );
    cues.forEach(
      (cue, i) =>
        (cue.onclick = () => {
          enabled = false;
          update();
          highlight(i);
          const seek = () => {
            first.currentTime = times[i];
          };
          if (first.readyState) seek();
          else {
            first.addEventListener("loadedmetadata", seek, { once: true });
            first.load();
          }
        }),
    );
    first.ontimeupdate = () => {
      if (!first.paused)
        highlight(
          [0, 0.4, 1.6, 2.6, 3.95, 4.4].reduce(
            (a, t, j) => (first.currentTime >= t ? [0, 1, 2, -1, 3, -1][j] : a),
            0,
          ),
        );
    };
  }
}
document.querySelectorAll("[data-player]").forEach(bindPlayer);
