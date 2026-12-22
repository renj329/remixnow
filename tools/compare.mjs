// Usage: node tools/compare.mjs [snapshot JSON] [website URL]
import { readFileSync } from "node:fs";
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
  await page.goto(url);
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
      content
        .querySelectorAll("[hidden],.lp-language-short")
        .forEach((n) => n.remove());
      content.querySelectorAll("br").forEach((n) => n.replaceWith(" "));
      return { y, height, copy: content.textContent };
    });
    return { palette, sections };
  }, Object.keys(design.palette));
  let errors = 0;
  const error = (...args) => {
    errors++;
    console.error(...args);
  };
  for (const [name, hex] of Object.entries(design.palette)) {
    if (view.palette[name].toLowerCase() !== hex)
      error(name, hex, view.palette[name]);
  }
  if (view.sections.length !== design.sections.length)
    error("Section count differs");
  const normalize = (s) => s.normalize("NFC").replace(/[✓\s]/gu, "");
  for (const [i, d] of design.sections.entries()) {
    const w = view.sections[i];
    if (!w) {
      error("Missing", d.name);
      continue;
    }
    for (const key of ["y", "height"])
      if (Math.abs(w[key] - d[key]) > 2) error(d.name, key, d[key], w[key]);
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
