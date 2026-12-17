// Run from dashboard-react with node smoke.mjs after installing Playwright Chromium.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ base: "/test-app/", server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (["error", "warning"].includes(m.type())) {
      console.log(m.type(), m.text(), m.location().url);
      errors.push(m.text());
    }
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.click(".settings-btn");
  assert.equal(await page.locator('a[href="/test-app/transfer/"]').count(), 2);
  await page.getByText("close", { exact: true }).click();
  await page.click("#tab-lessons");
  await page.getByText("Level 4", { exact: true }).click();
  await page.click(".next-up button");
  await page.waitForSelector('.lesson-toggle:focus[aria-expanded=true]');
  assert(await page.evaluate(() => {
    const r = document.activeElement.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }));
  await page.click("#tab-live");
  await page.click(".live-options summary");
  await page.getByText("Simulate voice", { exact: true }).click();
  const meter = page.getByRole("meter", { name: "Mic level" });
  const value = parseFloat(await meter.getAttribute("aria-valuenow"));
  assert(value >= 0 && value <= 100);
  console.log("Lesson focus and scroll, simulated meter", value);
  await page.click("#tab-progress");
  await page.click("#tab-takes");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.grant = () => resolve({ getTracks: () => [{ stop: () => window.stopped = true }] });
      window.deny = () => resolve(Promise.reject(new DOMException("denied", "NotAllowedError")));
    });
  });
  await page.click(".record-panel button");
  await page.locator("#tab-live").evaluate(b => b.click());
  await page.focus("#tab-takes");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getAttribute("#tab-takes", "aria-selected"), "true");
  assert.equal(await page.getAttribute("#tab-live", "aria-disabled"), "true");
  await page.evaluate(() => window.deny());
  await page.waitForSelector(".record-panel [role=status]");
  await page.click("#tab-today");
  await page.evaluate(async () => {
    window.unmount = (await import("/test-app/smoke-fixture.jsx")).mount();
  });
  await page.click("#fixture button");
  assert.equal(await page.locator('#fixture path[stroke-dasharray="6 4"]').count(), 2);
  assert(!/NaN|Infinity/.test(await page.innerHTML("#fixture")));
  await page.evaluate(() => { window.unmount(); window.grant(); });
  await page.waitForFunction(() => window.stopped);
  console.log("Pending permission lock, recovery, unmount cleanup and chart overlays passed");
  await page.evaluate(() => localStorage.setItem("vc:lang", "es"));
  await page.reload();
  await page.click(".settings-btn");
  assert.equal(await page.innerText("a.backup-btn"), "exportar o importar grabaciones");
  await page.evaluate(() => {
    window.euphonia.setTheme = () => {};
    window.euphonia.exportRecordings = async () => ({ path: "test.zip" });
    document.querySelector(".modal-actions button:first-child").click();
  });
  await page.click(".settings-btn");
  await page.getByText("💾 Exportar todas las grabaciones").click();
  await page.getByText("guardado en test.zip").waitFor();
  console.log("Browser transfer and mock desktop export passed");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
