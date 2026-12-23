const { test } = require("node:test");
const assert = require("node:assert/strict");
const { externalDestination, trustedSender } = require("../dist/trust.js");

for (const link of [
  "https://aistudio.google.com/apikey",
  "https://selenearchive.github.io",
  "https://selenearchive.github.io/guide",
  "https://rentry.co/Lsguide",
  "https://mashironlabs.com/euphonia/",
]) {
  test("opens " + link, () => {
    assert.equal(externalDestination(link), new URL(link).href);
  });
}

for (const link of [
  "file:///C:/Windows",
  "javascript:alert(1)",
  "cmd:calc",
  "http://aistudio.google.com/apikey",
  "https://evil.example/",
  "https://aistudio.google.com.evil.example/apikey",
  "https://aistudio.google.com@evil.example/apikey",
  "https://user@aistudio.google.com/apikey",
  "https://aistudio.google.com:444/apikey",
  "https://rentry.co/other",
  "https://aistudio.google.com/apikey?redirect=evil",
  "app://dashboard/index.html",
  "invalid",
]) {
  test("blocks " + link, () => assert.equal(externalDestination(link), null));
}

const dashboard = { url: "app://dashboard/index.html" };
function allowed(senderFrame, mainFrame = senderFrame) {
  return trustedSender({ senderFrame, sender: { mainFrame } });
}

test("accepts the dashboard main frame", () => assert.equal(allowed(dashboard), true));
test("rejects detached frames", () => assert.equal(allowed(null, dashboard), false));
test("rejects same-origin subframes", () => assert.equal(allowed({ ...dashboard }, dashboard), false));
for (const url of [
  "https://dashboard/",
  "app://dashboard.evil/",
  "app://dashboard:123/",
  "app://user@dashboard/",
  "about:blank",
  "invalid",
]) {
  test("rejects IPC from " + url, () => assert.equal(allowed({ url }), false));
}
