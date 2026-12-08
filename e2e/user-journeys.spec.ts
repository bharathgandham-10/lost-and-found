import { expect, test } from "@playwright/test";

test.describe("The Lost & Found Detective — Full End-to-End QA Journeys", () => {
  test("executes Scenarios 1–7: Lost -> Found -> Match -> Notify -> Verify -> Admin -> Dual-Party Recovery", async ({
    page,
  }) => {
    // Ensure clean starting state
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());

    // -------------------------------------------------------------------------
    // Scenario 1: Student loses a black wallet and submits report with image,
    // location, and description.
    // -------------------------------------------------------------------------
    await page.goto("/report/lost");
    await expect(
      page.getByRole("heading", { name: /File a Lost Item Investigation/i })
    ).toBeVisible();

    // Upload a valid minimal 1x1 PNG buffer
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    await page.locator("#lost-images").setInputFiles({
      name: "lost-wallet.png",
      mimeType: "image/png",
      buffer: validPng,
    });
    await expect(page.getByAltText("Uploaded item preview 1")).toBeVisible();

    await page.fill("#lost-title", "Black Leather Wallet");
    await page.locator("#lost-category").click();
    await page.getByRole("option", { name: "IDs & Documents" }).click();
    await page.fill("#lost-color", "Black");
    await page.fill("#lost-brand", "Bellroy");
    await page.fill(
      "#lost-description",
      "Lost my black Bellroy leather wallet on a 2nd floor library study table."
    );
    await page.getByRole("button", { name: "~3 hrs ago" }).click();
    await page.fill(
      "#lost-identifying",
      "Campus ID ending 7742 and green transit pass"
    );

    await page.getByRole("button", { name: /Submit Lost Report/i }).click();
    await expect(
      page.getByText(/Lost Report Indexed by AI Detective/i)
    ).toBeVisible({ timeout: 10_000 });

    // -------------------------------------------------------------------------
    // Scenario 2: Another student finds a similar wallet and submits found report
    // -------------------------------------------------------------------------
    await page.goto("/report/found");
    await expect(
      page.getByRole("heading", { name: /Submit a Found Item Safely/i })
    ).toBeVisible();

    await page.locator("#found-category").click();
    await page.getByRole("option", { name: "IDs & Documents" }).click();
    await page.fill("#found-title", "Black Bi-fold Leather Wallet");
    await page.fill("#found-color", "Black");
    await page.fill("#found-brand", "Bellroy");
    await page.fill(
      "#found-description",
      "Found a black leather wallet on a 2nd floor Main Science Library table."
    );
    await page.getByRole("button", { name: "Just now" }).click();
    await page.fill(
      "#found-secret",
      "Campus ID ending 7742 and green transit card"
    );

    await page.getByRole("button", { name: /Submit Found Item/i }).click();
    await expect(
      page.getByText(/Found Submission Indexed Securely/i)
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Paired with \d+ Lost Report/i)).toBeVisible();

    // -------------------------------------------------------------------------
    // Scenario 3: AI analyzes both reports and identifies a potential match
    // -------------------------------------------------------------------------
    await page.getByRole("link", { name: /View .* Match/i }).click();
    await page.waitForURL(/\/matches/);
    await expect(
      page.getByText(/Black Leather Wallet ↔ Black Bi-fold Leather Wallet/i).first()
    ).toBeVisible();
    await expect(
      page.getByText(/4-Axis Similarity Breakdown/i).first()
    ).toBeVisible();
    await expect(
      page.getByText(/Side-by-Side Image Comparison/i).first()
    ).toBeVisible();

    // -------------------------------------------------------------------------
    // Scenario 4: Original owner receives a notification
    // -------------------------------------------------------------------------
    await page.goto("/dashboard#notifications");
    await expect(page.locator("#notifications")).toBeVisible();
    await expect(
      page.getByText(/Found Report Matched/i).first()
    ).toBeVisible();

    // -------------------------------------------------------------------------
    // Scenario 5: Owner answers private verification questions (wrong first, then right)
    // -------------------------------------------------------------------------
    await page.goto("/matches");
    const walletCard = page
      .locator("div.rounded-xl", {
        hasText: "Black Leather Wallet ↔ Black Bi-fold Leather Wallet",
      })
      .first();
    await walletCard.getByRole("link", { name: /Verify Ownership/i }).click();
    await page.waitForURL(/\/verify/);

    // Incorrect answers -> rejected
    await page.fill("#verify-q-1", "Red plastic sports bottle");
    await page.fill("#verify-q-2", "Central Quad Yellow");
    await page
      .getByRole("button", { name: /Submit Verification Answers/i })
      .click();
    await expect(
      page.getByText(/Verification Did Not Pass/i)
    ).toBeVisible({ timeout: 10_000 });

    // Correct answers -> verified (note: maxAttempts=2, so 2nd attempt succeeds)
    await page.fill("#verify-q-1", "Campus ID ending 7742 and green transit card");
    await page.fill("#verify-q-2", "Main Science Library Black");
    await page
      .getByRole("button", { name: /Submit Verification Answers/i })
      .click();
    await expect(page.getByText(/Ownership Verified/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // -------------------------------------------------------------------------
    // Scenario 6: Admin reviews evidence and confirms handover status
    // -------------------------------------------------------------------------
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Admin Operations Dashboard/i })
    ).toBeVisible();
    await expect(page.getByText("Black Leather Wallet").first()).toBeVisible();
    await page.getByRole("tab", { name: /Confirmed Matches/i }).click();
    await expect(
      page.getByText(/Black Leather Wallet ↔ Black Bi-fold Leather Wallet/i)
    ).toBeVisible();

    // Also test Admin approval on an escalated staff-review item
    await page.getByRole("tab", { name: /Pending Verification/i }).click();
    const approveBtn = page
      .getByRole("button", { name: /Approve Ownership/i })
      .first();
    if (await approveBtn.isVisible()) {
      await approveBtn.click();
      await expect(page.getByText(/Moderation Action Applied/i)).toBeVisible();
    }

    // -------------------------------------------------------------------------
    // Scenario 7: Both parties schedule & confirm successful recovery
    // -------------------------------------------------------------------------
    await page.goto("/matches");
    const verifiedWalletCard = page
      .locator("div.rounded-xl", {
        hasText: "Black Leather Wallet ↔ Black Bi-fold Leather Wallet",
      })
      .first();
    await verifiedWalletCard
      .getByRole("link", { name: /View Recovery Pass/i })
      .click();
    await page.waitForURL(/\/verify/);

    await page
      .getByRole("button", { name: /Confirm Pickup Schedule/i })
      .click();
    await expect(page.getByText(/Verified Handoff Pass/i)).toBeVisible({
      timeout: 10_000,
    });

    const codeText = await page
      .locator("p.font-mono.text-2xl")
      .textContent();
    const handoffCode = (codeText ?? "").trim();
    expect(handoffCode).toMatch(/^LFD-\d{3}$/);

    // Party 1: Owner confirms receipt
    await page.getByRole("button", { name: /Confirm Receipt/i }).click();
    await expect(
      page.getByText(/Owner receipt confirmed/i)
    ).toBeVisible();

    // Party 2: Finder / Desk Staff confirms handover with code
    await page.fill("#complete-code", handoffCode);
    await page.getByRole("button", { name: /Confirm Handover/i }).click();
    await expect(
      page.getByText(/Belonging Successfully Recovered/i)
    ).toBeVisible({ timeout: 10_000 });
  });

  test("validates missing fields, invalid image uploads, and duplicate report prevention", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.goto("/report/lost");

    // 1. Missing information check
    await page.getByRole("button", { name: /Submit Lost Report/i }).click();
    await expect(page.getByText(/Please check the form/i)).toBeVisible();

    // 2. Invalid file type upload (.txt)
    await page.locator("#lost-images").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello world"),
    });
    await expect(
      page.getByText(/Only JPEG, PNG, or WEBP images are supported/i)
    ).toBeVisible();

    // 3. Duplicate submission prevention (submitting same Navy Hydro Flask already in initial demo state)
    await page.fill("#lost-title", "Navy Hydro Flask 32oz Bottle");
    await page.locator("#lost-category").click();
    await page.getByRole("option", { name: "Bottles & Accessories" }).click();
    await page.fill("#lost-color", "Navy Blue");
    await page.fill(
      "#lost-description",
      "Duplicate check for navy insulated bottle in main science library."
    );
    await page.getByRole("button", { name: "~1 hr ago" }).click();
    await page.getByRole("button", { name: /Submit Lost Report/i }).click();

    await expect(page.getByText(/Duplicate submission blocked/i)).toBeVisible({
      timeout: 10_000,
    });
  });
});
