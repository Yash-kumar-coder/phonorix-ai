import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const p = await b.newPage({
    baseURL: process.env.TEST_URL ?? "http://localhost:3000",
    viewport: { width: 320, height: 800 },
  });
  p.setDefaultTimeout(15000);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  async function fits() {
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      p.url() + " width " + p.viewportSize().width,
    );
  }
  const headers = new Map();
  for (const route of ["/", "/demo/", "/dashboard/", "/auth/"]) {
    await p.goto(route);
    assert.equal(await p.locator("input[type=email]").count(), 0);
    for (const link of await p.getByRole("link", { name: "Get started", exact: true }).all()) {
      assert.equal(await link.getAttribute("href"), "/dashboard/");
    }
    if (route === "/" || route === "/demo/") {
      assert.equal(
        await p.locator("header nav a").last().getAttribute("href"),
        "/demo/",
      );
      assert.deepEqual(
        await p.locator("header a:not(.brand)").allTextContents(),
        ["Home", "Demo", "Get started"],
      );
    }
    for (const width of [1440, 1024, 768, 390, 360, 320]) {
      await p.setViewportSize({ width, height: 840 });
      await fits();
      if (route === "/" || route === "/demo/") {
        await p.evaluate(() => document.fonts.ready.then(() => true));
        const boxes = await p.locator("header, header img, header nav, header a").evaluateAll(
          els => els.map(el => el.getBoundingClientRect().toJSON()),
        );
        assert.equal(boxes[0].height, 59);
        if (route === "/") headers.set(width, boxes);
        else assert.deepEqual(boxes, headers.get(width), "Header mismatch at " + width);
        console.log(route, width, boxes[0].height);
      }
    }
  }
  await p.goto("/");
  await fits();
  assert.equal(await p.locator(".sources .source-pill").count(), 2);
  assert.equal(await p.locator(".roadmap .soon").count(), 3);
  await p.getByLabel("Your product link").fill("A CRM for freelancers");
  await click("Find my customers");
  await p.getByText("Try the demo", { exact: false }).click();
  const supported = ["Reddit", "LinkedIn"];
  assert.deepEqual(
    await p.locator(".scan-pill span:nth-child(2)").allTextContents(),
    supported,
  );
  for (const name of ["Habit tracker", "AI video tool", "Invoice tool"]) {
    await click(name);
    await p.locator("#queue .post-card.in").nth(1).waitFor();
    assert.deepEqual(
      await p.locator("#queue .platform").allTextContents(),
      supported,
    );
  }

  await fits();
  assert(
    await p
      .locator("video")
      .evaluate(
        (v) => v.paused && v.controls && !v.autoplay && !v.textTracks.length,
      ),
  );
  await click("Edit");
  await p.locator(".draft textarea").fill("Updated");
  await click("Save draft");
  await click("Approve");

  await p.getByRole("button", { name: "Reject", exact: true }).nth(1).click();
  await click("Undo");
  assert.equal(await p.locator(".is-approved .stamp").count(), 1);
  assert.equal(await p.locator("article").count(), 2);
  await fits();
  await p.goto("/auth/");
  await fits();
  await p.getByText("Continue to demo dashboard").click();
  await p.locator("article").first().waitFor();
  await fits();
  assert.deepEqual(
    await p.locator("article .source strong").allTextContents(),
    supported,
  );
  assert.equal(await p.locator(".filters button").count(), 3);
  await click("Reddit");
  await click("Edit");
  await p.getByLabel("Edit draft").fill("Edited demo reply");
  await click("Save draft");
  await click("Approve");
  await p.getByLabel("Status", { exact: true }).selectOption("Approved");
  assert.equal(await p.locator("article").count(), 1);
  await click("Undo");
  await click("Clear filters");
  await click("Reject");
  await click("Undo");
  await p.getByText("Edited demo reply").waitFor();
  await click("Approve");
  await p.getByLabel("Status", { exact: true }).selectOption("Posted");
  await p.getByText("Nothing published").waitFor();
  for (const name of [
    "Launch Posts",
    "Activity",
    "Product",
    "Settings",
    "Approval Queue",
  ]) {
    await click("Toggle navigation");
    await fits();
    await click(name);
    if (name === "Launch Posts") {
      assert.equal(
        new Set(await p.locator(".draft p").allTextContents()).size,
        2,
      );
      await click("Reject");
    }
    if (name === "Activity") {
      assert.deepEqual(
        await p
          .locator(".totals button")
          .first()
          .locator("b")
          .allTextContents(),
        ["2", "1", "1", "0"],
      );
      assert.equal(await p.locator(".metrics dd").count(), 20);
      assert(
        (await p.locator(".metrics dd").allTextContents()).every(
          (x) => x === "—",
        ),
      );
    }
    if (name === "Product") {
      for (const label of [
        "Name",
        "One-line description",
        "Who it is for",
        "Problem",
      ])
        await p.getByLabel(label, { exact: true }).fill("Sample");
      await click("Generate marketing profile");
      await p.getByRole("heading", { name: "Marketing profile" }).waitFor();
    }
    if (name === "Settings") {
      await p.getByText(/Locked ON/).waitFor();
      await p.getByRole("switch").first().click();
      await p.getByRole("switch").last().click();
    }
    for (const width of [1440, 1024, 861, 768, 390, 360, 320]) {
      await p.setViewportSize({ width, height: 840 });
      await fits();
    }
  }
  await p.getByText("Paused").waitFor();
  assert.equal(await p.locator(".metrics").count(), 0);
  console.log("Passed");
} finally {
  await b.close();
}
