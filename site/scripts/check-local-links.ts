import { Glob } from "bun";
import { join } from "node:path";

import { SITE_ORIGIN } from "../lib/site-url";

const output = new URL("../out/", import.meta.url).pathname;
const files = new Set(new Glob("**/*").scanSync({ cwd: output, onlyFiles: true }));
const htmlFiles = [...files].filter((path) => path.endsWith(".html")).sort();
if (htmlFiles.length === 0) throw new Error("No exported HTML pages to check");

let checked = 0;
const broken: string[] = [];
for (const path of htmlFiles) {
  const links = new Set<string>();
  new HTMLRewriter()
    .on("a[href]", {
      element(anchor) {
        const href = anchor.getAttribute("href");
        if (href) links.add(href);
      },
    })
    .transform(await Bun.file(join(output, path)).text());

  const route = path === "index.html" ? "/" : `/${path.slice(0, -".html".length)}`;
  for (const href of links) {
    const url = URL.parse(href, new URL(route, SITE_ORIGIN));
    if (!url) {
      broken.push(`${route} → ${href}: malformed URL`);
      continue;
    }
    if (url.origin !== SITE_ORIGIN) continue;

    checked += 1;
    const target = url.pathname.replace(/^\/+|\/+$/g, "");
    const exists =
      target === "" ||
      files.has(target) ||
      files.has(`${target}.html`) ||
      files.has(`${target}/index.html`);
    if (!exists) broken.push(`${route} → ${href}`);
  }
}

if (checked === 0) throw new Error("No local links found in exported HTML");
if (broken.length > 0) {
  throw new Error(`Broken local links:\n${broken.join("\n")}`);
}
console.log(`smoke: ${checked} local links resolve across ${htmlFiles.length} HTML pages`);
