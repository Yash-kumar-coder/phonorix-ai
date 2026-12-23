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
  const consoleErrors = [];
  p.on("pageerror", error => consoleErrors.push(error.message));
  p.on("console", message => {
    if (message.type() === "error" && !message.text().includes("404")) consoleErrors.push(message.text());
  });
  for (const route of ["/", "/demo/", "/pricing", "/privacy", "/terms", "/login", "/forgot-password", "/onboarding", "/missing-page"]) {
    const response = await p.goto(route);
    assert.equal(response.status(), ["/missing-page", "/onboarding", "/pricing"].includes(route) ? 404 : 200);
    if (route !== "/dashboard/") {
      assert.equal(await p.locator("footer.site-footer").count(), 1);
      assert.equal(await p.locator("header a[href='/login']").allTextContents().then(labels => labels.every(label => label.trim() === "Get started")), true);
    }
    assert.equal(await p.locator('a[href="/dashboard"], a[href="/dashboard/"]').count(), 0);
    for (const cta of await p.getByRole("link", { name: "Get started", exact: true }).all()) {
      assert.equal(await cta.getAttribute("href"), "/login");
    }
    if (route === "/login") {
      const google = p.getByRole("button", { name: "Continue with Google" });
      assert.equal(await google.evaluate(button => button.nextElementSibling?.textContent), "or");
      assert.equal(await google.evaluate(button => button.nextElementSibling?.nextElementSibling?.tagName), "FORM");
      assert.deepEqual(await google.locator("svg path").evaluateAll(paths => paths.map(path => path.getAttribute("fill"))),
        ["#4285F4", "#34A853", "#FBBC05", "#EA4335"]);
    }
    assert.equal(await p.locator('a[href="/pricing"], a[href="/pricing/"]').count(), 0);
    if (route === "/" || route === "/demo/") {
      assert.match(await p.locator("main").textContent(), /Approval Replies/);
      assert.doesNotMatch(await p.locator("main").textContent(), /approval queue/i);
    }
    if (route === "/privacy" || route === "/terms") {
      assert.equal(await p.locator("main time").getAttribute("datetime"), "2026-12-19");
    }
    for (const width of [1440, 1024, 768, 390, 360, 320]) {
      await p.setViewportSize({ width, height: 840 });
      await fits();
      if (route !== "/dashboard/") {
        await p.evaluate(() => document.fonts.ready.then(() => true));
        const boxes = await p.locator("header.topbar, header img, header .nav, header .nav a, header .primary-cta").evaluateAll(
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
  await click("Find my customers");
  await p.locator("#productNote").getByText(/Enter a product link/).waitFor();
  await p.locator("#rejectBtn").click();
  await p.locator("#stamp").getByText("Rejected", { exact: true }).waitFor();
  await p.getByLabel("Your product link").fill("A CRM for freelancers");
  await click("Find my customers");
  await p.waitForURL("**/demo");
  const supported = ["Reddit", "LinkedIn"];
  await p.waitForFunction(() => document.querySelector("#productInput")?.value === "A CRM for freelancers");
  await p.locator("#queue .post-card.in").nth(1).waitFor();
  assert.deepEqual(
    await p.locator(".scan-pill span:nth-child(2)").allTextContents(),
    supported,
  );
  await p.goto("/demo");
  await p.locator("#productInput").fill("asdfghjkl");
  await p.locator("#findBtn").click();
  await p.locator("#describeNote").getByText(/at least three different words/).waitFor();
  assert.equal(await p.locator("#queue .post-card").count(), 0);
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
  await p.goto("/dashboard");
  await p.waitForURL("**/login");
  assert.equal(await p.getByRole("heading", { name: "Approval Replies" }).count(), 0);
  if (process.env.TEST_SESSION_COOKIE) {
    const cookie = JSON.parse(process.env.TEST_SESSION_COOKIE);
    await p.context().addCookies([cookie]);
    await p.goto("/");
    assert.equal(await p.getByRole("link", { name: "Dashboard", exact: true }).getAttribute("href"), "/dashboard");
    assert.equal(await p.locator("header").getByRole("link", { name: "Get started", exact: true }).count(), 0);
    await p.getByRole("link", { name: "Dashboard", exact: true }).click();
    await p.locator("article").first().waitFor();
    await fits();
    assert.deepEqual(
      await p.locator("article .source strong").allTextContents(),
      supported,
    );
    assert.equal(await p.locator(".filters button").count(), 3);
    await click("Reddit");
    await p.locator(".summary small").getByText("1 conversation", { exact: true }).waitFor();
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
      "Activity",
      "Product",
      "Settings",
      "Approval Replies",
    ]) {
      await click("Toggle navigation");
      await fits();
      await click(name);
      if (name === "Activity") {
        assert.deepEqual(
          await p
            .locator(".totals button")
            .first()
            .locator("b")
            .allTextContents(),
          ["1", "1", "0", "0"],
        );
        assert.equal(await p.locator(".metrics dd").count(), 10);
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
        await click("Save product");
        await p.getByText("Saved to your account").waitFor();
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
    await p.context().clearCookies();
  }
  await p.setViewportSize({ width: 390, height: 840 });
  await p.goto("/");
  await p.getByText("Menu", { exact: true }).click();
  await p.getByRole("navigation", { name: "Mobile navigation" }).getByText("Demo").click();
  assert.equal(await p.locator('link[rel=canonical]').getAttribute("href"), "https://phonorix-ai.vercel.app/demo");
  await p.getByRole("link", { name: "Privacy", exact: true }).click();
  await p.getByRole("heading", { name: "Privacy Policy", exact: true }).waitFor();
  await p.getByRole("link", { name: "Get started", exact: true }).click();
  await p.getByRole("heading", { name: "Log in", exact: true }).waitFor();
  await p.locator(".google-button svg").waitFor();
  await click("Continue with Google");
  await p.getByRole("status").getByText(/Google sign-in is unavailable/).waitFor();
  await p.getByRole("link", { name: "Forgot password?" }).click();
  await click("Send reset link");
  await p.getByRole("status").getByText(/highlighted field/).waitFor();
  await p.getByLabel("Email").fill("demo@example.com");
  await click("Send reset link");
  await p.getByRole("status").getByText(/No email was sent/).waitFor();
  await p.getByRole("link", { name: "Get started", exact: true }).click();
  await click("Create account");
  await p.getByRole("heading", { name: "Create account", exact: true }).waitFor();
  assert.equal(new URL(p.url()).pathname, "/login");
  await click("Log in");
  await p.getByRole("heading", { name: "Log in", exact: true }).waitFor();
  await click("Create account");
  await p.locator(".google-button svg").waitFor();
  await click("Continue with Google");
  await p.getByRole("status").getByText(/Google sign-in is unavailable/).waitFor();
  await p.getByLabel("Name", { exact: true }).fill("Demo visitor");
  await p.getByLabel("Email", { exact: true }).fill("demo@example.com");
  await p.getByLabel("Password", { exact: true }).fill("example-only");
  await p.getByRole("checkbox").check();
  await p.locator("form").getByRole("button", { name: "Create account", exact: true }).click();
  await p.getByRole("status").getByText(/Your details were not sent/).waitFor();
  assert.equal(new URL(p.url()).pathname, "/login");
  assert.deepEqual(consoleErrors, []);
  console.log("Passed");
} finally {
  await b.close();
}
