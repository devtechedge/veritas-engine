import { expect, test } from "@playwright/test";

test.describe("Veritas Engine console", () => {
  test("loads the orchestration panel and graph", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("orchestration-panel")).toBeVisible();
    await expect(page.getByTestId("graph-visualizer")).toBeVisible();
    // Exact match: a substring match also picks up the document <title>,
    // which is not rendered, and strict mode then rejects the locator.
    await expect(page.getByText("VERITAS ENGINE", { exact: true })).toBeVisible();
    await expect(page.getByTestId("initiate-research")).toBeDisabled();
    await expect(page.getByTestId("stop-research")).toBeDisabled();
  });

  test("demo cycle synthesizes a brief and lights the graph", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("demo-mode").click();
    await page.getByTestId("inquiry-input").fill("Next.js edge execution limits");
    await page.getByTestId("initiate-research").click();

    await expect(page.getByTestId("synthesized-brief")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("synthesized-brief")).toContainText("Engineering Architecture Brief");
    await expect(page.getByTestId("synthesized-brief")).toContainText("Simulated demo brief");
    await expect(page.getByTestId("graph-visualizer")).toContainText("Synthesis Engine");
    await expect(page.getByTestId("logstream")).toContainText("Planner");
  });

  test("quality audit tab shows the critic score after a run", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("inquiry-input").fill("LangGraph critic loop");
    await page.getByTestId("initiate-research").click();
    await expect(page.getByTestId("synthesized-brief")).toBeVisible({ timeout: 45_000 });

    await page.getByTestId("tab-critic").click();
    await expect(page.getByTestId("quality-score")).toBeVisible();
    await expect(page.getByTestId("quality-score")).toContainText("/10");
  });

  test("source matrix shows planned queries instead of fabricated domains in demo mode", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("inquiry-input").fill("Serverless GPU trade-offs");
    await page.getByTestId("initiate-research").click();
    await expect(page.getByTestId("synthesized-brief")).toBeVisible({ timeout: 45_000 });

    await page.getByTestId("tab-sources").click();
    const matrix = page.getByTestId("source-matrix");
    await expect(matrix).toContainText("Simulated queries");
    await expect(matrix).toContainText("No external sources");
    await expect(matrix).not.toContainText("wikipedia.org");
  });

  test("inquiry sample chip fills the Inquiry Target input", async ({ page }) => {
    await page.goto("/");
    const sample = page.getByTestId("inquiry-sample-0");
    await expect(sample).toBeVisible();
    await sample.click();
    await expect(page.getByTestId("inquiry-input")).toHaveValue(
      "Next.js Edge Execution Performance Limits"
    );
    await expect(page.getByTestId("initiate-research")).toBeEnabled();
  });

  test("theme toggle switches and persists the console theme", async ({ page }) => {
    await page.goto("/");
    const shell = page.locator("div.min-h-screen").first();
    await expect(shell).toHaveClass(/bg-slate-950/);
    await page.getByTestId("theme-toggle").click();
    await expect(shell).toHaveClass(/bg-\[#f8fafc\]/);
    await page.reload();
    await expect(shell).toHaveClass(/bg-\[#f8fafc\]/);
  });

  test("390px viewport keeps the theme toggle visible without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("theme-toggle")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
