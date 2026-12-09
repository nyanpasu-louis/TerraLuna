import { chromium } from "playwright";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { createServer } from "vite";
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const url = server.resolvedUrls.local[0];
const edge =
  process.env["ProgramFiles(x86)"] + "/Microsoft/Edge/Application/msedge.exe";
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH || (existsSync(edge) ? edge : undefined),
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.locator(".globe canvas").last().waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.ATLAS_SCREENSHOT)
    await page.screenshot({ path: process.env.ATLAS_SCREENSHOT });
  for (const map of await page.locator(".map-view").all()) {
    assert.ok(await map.evaluate(el => {
      const panel=el.closest(".map-panel");
      return Math.abs(el.clientWidth-panel.clientWidth)<=1 && Math.abs(el.clientHeight-panel.clientHeight)<=1;
    }));
    await map.hover();
    assert.ok(await map.locator(".map-tip").isVisible());
  }
  const selectedQuantity = page.locator(".quantity[aria-pressed=true]");
  const earthMap = page.locator(".earth .map-view");
  await button("Lunar").click();
  await page.getByRole("button", { name: /月面照亮比例/ }).click();
  await earthMap.click();
  assert.match(await selectedQuantity.innerText(), /月面照亮比例/);
  await button("Solar").click();
  await page.getByRole("button", { name: /几何昼长/ }).click();
  const observer = page.locator(".inspector > small");
  const initialObserver = await observer.innerText();
  await earthMap.click({ position: { x: 100, y: 100 } });
  assert.match(await selectedQuantity.innerText(), /几何昼长/);
  assert.notEqual(await observer.innerText(), initialObserver);
  await page.getByRole("button",{name:/太阳赤纬/}).click();
  for (const category of ["Solar", "Lunar", "Geometry"]) {
    await button(category).click();
    for (const quantity of await page.locator(".quantity").all()) {
      await quantity.click();
      assert.equal(await page.locator(".formula .katex").count(), 1);
      assert.ok(await page.locator(".chart text").evaluateAll(nodes =>
        nodes.every(node => node.getBBox().x >= 0)));
    }
  }
  await button("Solar").click();
  const before = await page.locator(".map-caption").allTextContents();
  const zone = page.getByLabel("时区", { exact: true });
  assert.equal(await zone.locator("option").count(), 24);
  assert.equal(await zone.inputValue(), "+08:00");
  assert.match(await zone.locator("option").first().innerText(), /^GMT-11:00$/);
  assert.match(await zone.locator("option").last().innerText(), /^GMT\+12:00$/);
  await zone.selectOption("-05:00");
  assert.deepEqual(
    await page.locator(".map-caption").allTextContents(),
    before,
  );
  await button("前进一步").click();
  assert.notDeepEqual(
    await page.locator(".map-caption").allTextContents(),
    before,
  );
  const saved = await page.getByLabel("时刻", { exact: true }).inputValue();
  await button("正午").click();
  await page.getByLabel("lambda", { exact: true }).fill("90");
  assert.match(await page.locator(".metric").innerText(), /23.44/);
  await button("Lunar").click();
  await page.getByRole("button", { name: /月面照亮比例/ }).click();
  assert.equal(await page.locator(".chart rect").count(), 648);
  await page.locator(".chart").click({ position: { x: 100, y: 55 } });
  await button("Geometry").click();
  await page.getByRole("button", { name: /月下点经度/ }).click();
  assert.match(await page.locator(".chart-head").innerText(), /轨迹/);
  await button("时间").click();
  assert.equal(
    await page.getByLabel("时刻", { exact: true }).inputValue(),
    saved,
  );
  await button("切换夜间主题").click();
  assert.equal(await page.locator("main").getAttribute("data-theme"), "night");
  await button("播放").click();
  await page.waitForTimeout(500);
  await button("暂停").click();
  assert.notEqual(
    await page.getByLabel("时刻", { exact: true }).inputValue(),
    saved,
  );
  for (const width of [390, 820, 1024]) {
    await page.setViewportSize({width, height: Math.max(844, width+200)});
    await page.locator("main > .brand").waitFor();
    assert.ok(await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      return rect(".brand").bottom <= rect(".maps").top + 1 &&
        rect(".maps").height > 0 && rect(".maps").bottom <= rect(".lower").top + 1 &&
        rect(".lower").bottom <= rect(".inspector").top + 1 &&
        document.documentElement.scrollWidth <= innerWidth;
    }));
  }
  await page.setViewportSize({width:1440,height:900});
  await page.locator("aside > .brand").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Browser checks passed, including WebGL creation, time zones, stepping, playback, noon mode, chart selection, theme and mobile width.",
  );
} finally {
  await browser?.close();
  await server.close();
}
