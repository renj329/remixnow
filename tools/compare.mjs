// Usage: node tools/compare.mjs [snapshot JSON] [website URL]
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const design = JSON.parse(
  readFileSync(process.argv[2] || ".figma-local.json", "utf8"),
);
const url = process.argv[3] || pathToFileURL(resolve("docs/index.html")).href;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: design.width, height: 1080 },
    reducedMotion: "reduce",
  });
  await page.goto(url, { timeout: 60000 });
  const view = await page.evaluate(async (keys) => {
    await document.fonts.ready;
    const palette = Object.fromEntries(
      keys.map((k) => [
        k,
        getComputedStyle(document.documentElement)
          .getPropertyValue("--" + k)
          .trim(),
      ]),
    );
    const sections = [
      ...document.querySelectorAll("main > *,footer"),
      document.querySelector("header"),
    ].map((el) => {
      const { height, y } = el.getBoundingClientRect();
      const content = el.cloneNode(true);
      content.querySelectorAll("[hidden]").forEach((n) => n.remove());
      content.querySelectorAll("br").forEach((n) => n.replaceWith(" "));
      const collect = (selector, measure) =>
        [...el.querySelectorAll(selector)].map(measure);
      const background = (node) => {
        const color = getComputedStyle(node).backgroundColor;
        return color.startsWith("rgb(")
          ? color.slice(4, -1).replaceAll(" ", "")
          : null;
      };
      const box = (node) => {
        const rect = node.getBoundingClientRect();
        return [
          // Figma sections span the artboard, even when the web content is centered.
          rect.x,
          rect.y - y,
          rect.width,
          rect.height,
          parseFloat(getComputedStyle(node).borderTopLeftRadius),
        ];
      };
      const style = {
        background: background(el),
        buttons: collect(".home-button, .home-footer-columns a", (node) => {
          const img = node.querySelector("img");
          return [...box(node), img?.naturalWidth ? img.width : 0];
        }),
        players: collect(".compare", box),
        previews: collect(".lp-api-media video", box),
        tips: collect(".lp-tip strong", background),
        headings: collect("h1, h2", (node) => {
          const css = getComputedStyle(node);
          return [
            parseFloat(css.fontSize),
            Number(css.fontWeight),
            parseFloat(css.letterSpacing) || 0,
            parseFloat(css.lineHeight),
          ];
        }).filter(([size]) => size >= 32),
      };
      return { y, height, copy: content.textContent, style };
    });
    const examples = [...document.querySelectorAll("main > .block")].map(
      (section) =>
        section.querySelectorAll(".pair > figure .compare input[type=range]")
          .length,
    );
    const roles = ["intro", "sunglasses", "braids", "puppet"];
    const scenes = [...document.querySelectorAll(".film-cover video")];
    const buttons = [...document.querySelectorAll(".lp-gift")];
    const carouselReady =
      scenes[0]?.classList.contains("is-active") &&
      !document.querySelector(".film-cover img") &&
      scenes.length === 4 &&
      buttons.length === 4 &&
      scenes.every(
        (scene, i) =>
          scene.id === "scene-" + roles[i] &&
          scene.dataset.video?.split("?")[0] === "assets/motion/" + scene.id + ".mp4" &&
          (i === 0 || !scene.poster) &&
          buttons[i].querySelector("img")?.getAttribute("src") ===
            "assets/showcase/character-" + (i === 0 ? "original" : roles[i]) + ".webp" &&
          buttons[i].getAttribute("aria-controls") === scene.id &&
          buttons[i].getAttribute("aria-pressed") ===
            String(scene.classList.contains("is-active")),
      );
    const card = document.querySelector(".lp-api-card");
    const apiHeader = document.querySelector(".lp-api-copy");
    const headerOutside =
      !card.contains(apiHeader) &&
      apiHeader.getBoundingClientRect().bottom <=
        card.getBoundingClientRect().top &&
      apiHeader.querySelectorAll("h2, p, .lp-api-actions").length === 3;
    const media = [...card.querySelectorAll(".lp-api-media")];
    const previewsReady = await Promise.all(
      media.map(async (frame) => {
        const inset = frame.querySelector(".lp-api-original");
        const clips = [...frame.querySelectorAll("video")];
        if (!inset || clips.length !== 2) return false;
        try {
          await Promise.all(clips.map((clip) => {
            const cover = new Image();
            cover.src = clip.poster;
            return cover.decode();
          }));
        } catch {
          return false;
        }
        const box = frame.getBoundingClientRect();
        const thumb = inset.getBoundingClientRect();
        return (
          thumb.width > 0 &&
          thumb.left > box.left + box.width / 2 &&
          thumb.top > box.top + box.height / 2 &&
          thumb.right <= box.right &&
          thumb.bottom <= box.bottom
        );
      }),
    );
    return {
      videoCount: document.querySelectorAll(
        ".film-scene video, .compare video[data-src], .lp-api-media video[data-src]",
      ).length,
      palette,
      sections,
      examples,
      carouselReady,
      headerOutside,
      previewsReady,
    };
  }, Object.keys(design.palette));
  let errors = 0;
  const error = (...args) => {
    errors++;
    console.error(...args);
  };
  // A new page URL alone still reuses cached styles and player code.
  for (const [file, selector, attribute] of [
    ["style.css", 'link[rel="stylesheet"]', "href"],
    ["app.js", "script[src]", "src"],
  ]) {
    const revision = createHash("sha256")
      .update(readFileSync(`docs/${file}`))
      .digest("hex")
      .slice(0, 10);
    const expected = `${file}?v=${revision}`;
    if ((await page.getAttribute(selector, attribute)) !== expected)
      error("Update the asset URL in docs/index.html to", expected);
  }
  for (const [name, hex] of Object.entries(design.palette)) {
    if (view.palette[name].toLowerCase() !== hex)
      error(name, hex, view.palette[name]);
  }
  if (view.sections.length !== design.sections.length)
    error("Section count differs");
  if (view.videoCount !== 30)
    error("Expected 4 hero clips, 20 comparison clips and 6 developer clips", view.videoCount);
  if (!view.carouselReady)
    error("Check the four hero videos, avatar order and selected character");
  if (!view.headerOutside) error("Developer header must sit above the card");
  if (view.previewsReady.length !== 3 || !view.previewsReady.every(Boolean))
    error("Check developer posters and bottom-right original images");
  const pairs = design.sections.filter(
    (s) => s.copy.split("Original Result ‹ ›").length === 3,
  );
  if (
    view.examples.length !== pairs.length ||
    view.examples.some((count) => count !== 2)
  )
    error(
      "Expected two comparisons per example section",
      pairs.length,
      view.examples,
    );
  const normalize = (s) => s.normalize("NFC").replace(/[✓\s]/gu, "");
  for (const [i, d] of design.sections.entries()) {
    const w = view.sections[i];
    if (!w) {
      error("Missing", d.name);
      continue;
    }
    for (const key of ["y", "height"])
      if (Math.abs(w[key] - d[key]) > 2) error(d.name, key, d[key], w[key]);
    if (d.style) {
      for (const key of ["background", "tips"])
        if (JSON.stringify(w.style[key]) !== JSON.stringify(d.style[key]))
          error(d.name, key, d.style[key], w.style[key]);
      for (const key of ["buttons", "players", "previews", "headings"]) {
        const expected = d.style[key],
          actual = w.style[key];
        const tolerance = key === "headings" ? 0.05 : 2;
        if (expected.length !== actual.length)
          error(d.name, key, "count", expected.length, actual.length);
        expected.forEach((row, index) => {
          const values = actual[index];
          if (
            !values ||
            row.some(
              (v, j) =>
                !Number.isFinite(values[j]) ||
                Math.abs(v - values[j]) > tolerance,
            )
          )
            error(d.name, key, index, row, values);
        });
      }
    }
    const src = normalize(d.copy),
      dest = normalize(w.copy);
    if (src !== dest) {
      let j = 0;
      while (j < src.length && src[j] === dest[j]) j++;
      error(
        d.name,
        "Figma",
        src.slice(j, j + 70),
        "Website",
        dest.slice(j, j + 70),
      );
    }
  }
  for (const [label, menu] of Object.entries(design.dropdowns || {})) {
    const trigger = page
      .locator(".home-nav-trigger")
      .filter({ hasText: label });
    await trigger.click();
    const panel = page.locator(
      "#" + (await trigger.getAttribute("aria-controls")),
    );
    const anchor = await trigger.boundingBox();
    const box = await panel.boundingBox();
    if (!box || normalize(await panel.innerText()) !== normalize(menu.text))
      error(label, "dropdown content", menu.text);
    if (
      box &&
      (Math.abs(box.x - anchor.x - menu.left) > 1 ||
        Math.abs(box.y - anchor.y - anchor.height - menu.gap) > 1 ||
        Math.abs(box.width - menu.width) > 1 ||
        Math.abs(box.height - menu.height) > 1)
    )
      error(label, "dropdown position or size", menu, box);
    await page.keyboard.press("Escape");
  }
  // Check the tall Safari window where a cached 991px hero left a 77px gap.
  await page.setViewportSize({ width: 2240, height: 1068 });
  const gap = await page
    .locator(".film-cover")
    .evaluate(
      (cover) => window.innerHeight - cover.getBoundingClientRect().bottom,
    );
  if (gap > 0) error("Uncovered pixels below the hero", gap);
  console.log(
    design.sections.length,
    "sections,",
    Object.keys(design.palette).length,
    "colors,",
    errors,
    "differences",
  );
  if (errors) process.exitCode = 1;
} finally {
  await browser.close();
}
