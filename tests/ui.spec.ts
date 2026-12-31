import { test, expect } from "@playwright/test";
for (const [width, height] of [
  [1440, 960],
  [390, 844],
  [320, 700],
  [768, 920],
]) {
  test("layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle");
    if (process.env.CAPTURE && [1440, 390].includes(width))
      await page.screenshot({
        path: "docs/" + (width === 1440 ? "desktop" : "mobile") + ".png",
      });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    expect(
      await page
        .locator(".toolbar")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBeTruthy();
    const click = (n: string) => page.getByRole("button", { name: n }).click();
    await click("Help");
    await click("Close");
    if (width > 760) await click("Collapse sidebar");
    await click("Open sidebar");
    await click("New creation");
    await click("In Motion");
    await expect(page.getByLabel("Creative prompt")).toHaveValue(/five-second/);
    await expect(
      page.getByRole("button", { name: "Video", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await click("Clean Catalogue");
    await click("Golden Hour");
    await page.getByLabel("Aspect ratio").selectOption("3:4");
    await click("Link reference");
    await page.getByLabel("Reference URL").fill("https://127.0.0.1/a.jpg");
    await click("Add reference");
    await expect(page.locator("p[role=alert]")).toBeVisible();
    await page.getByLabel("Reference URL").fill("https://fal.media/test.jpg");
    await click("Add reference");
    await click("Remove reference");
  });
}
test("missing key, retry and saved history", async ({ page }) => {
  // Simulate a credential removed between page load and the first submission.
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  await page.getByText("Golden Hour").click();
  await page.getByLabel("Send prompt").click();
  await expect(page.locator("p[role=alert]")).toContainText("FAL_KEY");
  await page.reload();
  await expect(page.getByText("Resume request")).toBeVisible();
  await page.getByText("Resume request").click();
  await expect(page.locator("p[role=alert]")).toContainText("FAL_KEY");
  await page.getByText("Copy to new draft").click();
  await expect(page.getByLabel("Creative prompt")).toHaveValue(/perfume/);
  await page.locator("nav button").click();
  await expect(page.getByText("Resume request")).toBeVisible();
});
test("simulated campaign: upload, clarify, approve, preview, save, edit, motion and playback", async ({
  page,
}) => {
  const calls: Record<string, unknown>[] = [];
  const asset = { artifact: "art_1", mime: "image/webp", url: "/0.webp" };
  const response = {
    id: "resp_1",
    conversation: "conv_1",
    status: "completed",
    phase: "finished",
    pending: [],
    text: "",
    assets: [asset],
  };
  const ask = {
    id: "ask_1",
    prompt: "Choose the lighting",
    kind: "clarification",
    questions: [
      {
        id: "q",
        text: "Time of day?",
        multiple: false,
        allow_text: true,
        options: [{ id: "gold", label: "Sunset" }],
      },
    ],
  };
  const approval = {
    id: "ask_2",
    kind: "approval",
    prompt: "Generate the shot?",
    accepted_answers: ["approve", "reject"],
  };
  await page.route("**/api/upload", (route) =>
    route.fulfill({
      json: { url: "https://fal.media/reference.webp", mime: "image/webp" },
    }),
  );
  await page.route("https://fal.media/reference.webp", (route) =>
    route.fulfill({ path: "public/0.webp" }),
  );
  await page.route("**/swatch.webm", (route) =>
    route.fulfill({
      path: "tests/fixtures/swatch.webm",
      contentType: "video/webm",
    }),
  );
  await page.route("**/api/agent", (route) => {
    const c = route.request().postDataJSON();
    calls.push(c);
    const wait = {
      ...response,
      status: "in_progress",
      phase: "waiting_for_input",
      assets: [],
    };
    const snapshots = [
      { ...wait, pending: [ask] },
      { ...wait, pending: [approval] },
      response,
      {
        ...response,
        id: "resp_2",
        assets: [{ ...asset, artifact: "art_2", url: "/1.webp" }],
      },
      {
        ...response,
        id: "resp_3",
        assets: [
          { artifact: "art_3", mime: "video/webm", url: "/swatch.webm" },
        ],
      },
    ];
    return route.fulfill({ json: snapshots[calls.length - 1] });
  });
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Attach image or video" }).click();
  await (await chooser).setFiles("public/0.webp");
  await page.getByLabel("Creative prompt").fill("Shoot this product");
  await page.getByLabel("Send prompt").click();
  await page.getByLabel("Sunset").check();
  await page.getByText("Continue").click();
  await page.getByRole("button", { name: "Approve" }).click();
  if (process.env.REVIEW_SCREEN)
    await page.screenshot({ path: process.env.REVIEW_SCREEN });
  await page.getByLabel("View full size").click();
  await page.getByLabel("Close", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByLabel("Download").click();
  expect((await download).suggestedFilename()).toContain("art_1");
  const popup = page.waitForEvent("popup");
  await page.getByText("Original").click();
  const target = await popup;
  await target.waitForLoadState();
  expect(target.url()).toContain("0.webp");
  await target.close();
  await page.getByText("Use as reference").click();
  await page.getByLabel("Creative prompt").fill("Change the backdrop");
  await page.getByLabel("Send prompt").click();
  await expect(page.locator("figure")).toHaveCount(2);
  await page.getByText("Use as reference").last().click();
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await page.getByLabel("Creative prompt").fill("Animate it");
  await page.getByLabel("Send prompt").click();
  const video = page.locator("figure video");
  await video.evaluate(async (el: HTMLVideoElement) => {
    await el.play();
  });
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(0);
  expect(calls[0].ref).toMatchObject({
    url: "https://fal.media/reference.webp",
  });
  expect(calls[1].answer).toMatchObject({
    answers: [{ question_id: "q", selected_option_ids: ["gold"] }],
  });
  expect(calls[2].answer).toMatchObject({ decision: "approve" });
  expect(calls[3]).toMatchObject({
    conversation: "conv_1",
    ref: { artifact: "art_1" },
  });
  expect(calls[4]).toMatchObject({ mode: "Video", ref: { artifact: "art_2" } });
  await page.reload();
  await expect(page.locator("figure")).toHaveCount(3);
});
test("lost acknowledgement reuses its key, refresh after acceptance only reads", async ({
  page,
}) => {
  const calls: Record<string, unknown>[] = [];
  await page.route("**/api/agent", (route) => {
    calls.push(route.request().postDataJSON());
    if (calls.length === 1) return route.abort();
    const done = calls.length > 2;
    return route.fulfill({
      json: {
        id: "resp",
        conversation: "c",
        status: done ? "completed" : "in_progress",
        phase: done ? "finished" : "running",
        text: done ? "Finished" : "",
        assets: [],
        pending: [],
      },
    });
  });
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  await page.getByText("Golden Hour").click();
  await page.getByLabel("Send prompt").dblclick();
  await page.getByText("Resume request").click();
  await expect(page.locator(".status")).toHaveText("running");
  await page.reload();
  await page.getByText("Resume request").click();
  await expect(page.getByText("Finished", { exact: true })).toBeVisible();
  expect(calls[1]).toEqual(calls[0]);
  expect(calls[2]).toEqual({ op: "read", id: "resp" });
});
test("simulated expired media refresh and rejected approval", async ({
  page,
}) => {
  const response = {
    id: "r",
    conversation: "c",
    status: "completed",
    phase: "finished",
    text: "",
    assets: [],
    pending: [],
  };
  const item = {
    artifact: "artifact",
    url: "/expired.webp",
    mime: "image/webp",
  };
  await page.route("**/api/agent", (route) => {
    const data = route.request().postDataJSON();
    if (data.op === "refresh")
      return route.fulfill({ json: [{ ...item, url: "/0.webp" }] });
    if (data.op === "answer")
      return route.fulfill({
        json: {
          ...response,
          text: data.answer.decision === "reject" ? "Declined" : "Unexpected",
        },
      });
    if (data.conversation)
      return route.fulfill({
        json: {
          ...response,
          phase: "waiting_for_input",
          status: "in_progress",
          pending: [
            {
              kind: "approval",
              id: "input",
              prompt: "Proceed?",
              accepted_answers: ["approve", "reject"],
            },
          ],
        },
      });
    return route.fulfill({ json: { ...response, assets: [item] } });
  });
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  await page.getByText("Clean Catalogue").click();
  await page.getByLabel("Send prompt").click();
  await page.getByText(/Refresh link/).click();
  await expect(page.getByAltText("Generated result")).toHaveAttribute(
    "src",
    "/0.webp",
  );
  await page.getByLabel("Creative prompt").fill("Animate");
  await page.getByLabel("Creative prompt").press("Enter");
  await page.getByText("Reject").click();
  await expect(page.getByText("Declined")).toBeVisible();
});
test("invalid upload, video attachment and multiline editing", async ({
  page,
}) => {
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  await page.locator("#file").setInputFiles({
    name: "file.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("test"),
  });
  await expect(page.getByText(/Choose a JPEG/)).toBeVisible();
  await page.locator("#file").setInputFiles("tests/fixtures/swatch.webm");
  await expect(page.locator(".attached video")).toBeVisible();
  await page.getByLabel("Creative prompt").fill("First line");
  await page.getByLabel("Creative prompt").press("Shift+Enter");
  await expect(page.getByLabel("Creative prompt")).toHaveValue("First line\n");
  await page.getByLabel("Remove reference").click();
  await expect(page.locator(".attached")).toHaveCount(0);
});

test("saved approval retries the original answer, without a second create", async ({
  page,
}) => {
  const calls: Record<string, unknown>[] = [];
  await page.route("**/api/agent", (route) => {
    const cmd = route.request().postDataJSON();
    calls.push(cmd);
    const response = {
      id: "r",
      conversation: "c",
      phase: "running",
      status: "in_progress",
      text: "",
      assets: [],
      pending: [],
    };
    if (calls.length === 1)
      return route.fulfill({
        json: {
          ...response,
          phase: "waiting_for_input",
          pending: [
            {
              id: "i",
              kind: "approval",
              prompt: "Create now?",
              accepted_answers: ["approve", "reject"],
            },
          ],
        },
      });
    if (calls.length === 2)
      return route.fulfill({ json: { ...response, replay: true } });
    return route.fulfill({
      json: {
        ...response,
        status: "completed",
        phase: "finished",
        text: "Recovered.",
      },
    });
  });
  await page.route("**/api/availability", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.goto("/");
  await page.getByText("In Motion").click();
  await page.getByLabel("Send prompt").click();
  await page.getByText("Approve", { exact: true }).click();
  await expect(page.getByText("Resume request")).toBeVisible();
  await page.reload();
  await page.getByText("Resume request").click();
  await expect(page.getByText("Recovered.")).toBeVisible();
  expect(calls[1].op).toBe("answer");
  expect(calls[2]).toEqual(calls[1]);
});
for (const width of [375, 1280]) {
  test(
    "local crop and brief without fal access at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes("/api/"))
          sent.push(r.url());
      });
      await page.goto("/");
      await expect(page.getByText(/AI generation is off/)).toBeVisible();
      await page.getByText("Golden Hour").click();
      await page.locator("#file").setInputFiles("public/0.webp");
      await page.getByRole("button", { name: "Frame", exact: true }).click();
      await page.getByRole("button", { name: "1:1", exact: true }).click();
      await page.getByLabel("Zoom").fill("1.25");
      await page.getByLabel("Vertical").fill("65");
      const jpeg = page.waitForEvent("download");
      await page.getByText("Save JPEG").click();
      const { readFileSync } = await import("node:fs");
      const bytes = readFileSync(await (await jpeg).path());
      expect(bytes.readUInt16BE(0)).toBe(0xffd8);
      const canvas = page.locator("canvas");
      expect(await canvas.getAttribute("width")).toBe(
        await canvas.getAttribute("height"),
      );
      expect(await canvas.getAttribute("width")).toBe("403");
      if (process.env.REVIEW_CROP)
        await page.screenshot({ path: "/tmp/retake-" + width + ".png" });
      await page.getByText("Use crop").click();
      await expect(page.getByText("retake-1x1.jpg")).toBeVisible();
      const download = page.waitForEvent("download");
      await page.getByLabel("Save brief").click();
      expect(readFileSync(await (await download).path(), "utf8")).toContain(
        "perfume bottle",
      );
      expect(sent).toEqual([]);
    },
  );
}
