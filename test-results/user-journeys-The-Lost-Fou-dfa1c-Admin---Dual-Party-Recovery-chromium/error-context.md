# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: user-journeys.spec.ts >> The Lost & Found Detective — Full End-to-End QA Journeys >> executes Scenarios 1–7: Lost -> Found -> Match -> Notify -> Verify -> Admin -> Dual-Party Recovery
- Location: e2e\user-journeys.spec.ts:4:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/4-Axis Similarity Breakdown/i)
Expected: visible
Error: strict mode violation: getByText(/4-Axis Similarity Breakdown/i) resolved to 5 elements:
    1) <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">4-Axis Similarity Breakdown</p> aka getByText('-Axis Similarity Breakdown').first()
    2) <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">4-Axis Similarity Breakdown</p> aka getByText('-Axis Similarity Breakdown').nth(1)
    3) <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">4-Axis Similarity Breakdown</p> aka getByText('-Axis Similarity Breakdown').nth(2)
    4) <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">4-Axis Similarity Breakdown</p> aka getByText('-Axis Similarity Breakdown').nth(3)
    5) <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">4-Axis Similarity Breakdown</p> aka getByText('-Axis Similarity Breakdown').nth(4)

Call log:
  - Expect "toBeVisible" getByText(/4-Axis Similarity Breakdown/i) with timeout 5000ms
  - waiting for getByText(/4-Axis Similarity Breakdown/i)

```

# Page snapshot

```yaml
- generic [active] [ref=f2e1]:
  - link "Skip to main content" [ref=f2e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=f2e3]:
    - generic [ref=f2e4]:
      - generic [ref=f2e5]:
        - link "Lost & Found DetectiveAI Campus Recovery Network" [ref=f2e6] [cursor=pointer]:
          - /url: /
        - navigation "Primary navigation" [ref=f2e16]:
          - link "Dashboard" [ref=f2e17] [cursor=pointer]:
            - /url: /dashboard
          - link "AI Matches" [ref=f2e18] [cursor=pointer]:
            - /url: /matches
          - link "Verification" [ref=f2e19] [cursor=pointer]:
            - /url: /verify
          - link "Admin Console" [ref=f2e20] [cursor=pointer]:
            - /url: /admin
      - generic [ref=f2e21]:
        - button "Alex Rivera" [ref=f2e22]
        - link "Notifications (4 unread)" [ref=f2e27] [cursor=pointer]:
          - /url: /dashboard#notifications
          - text: "4"
        - link "Account" [ref=f2e31] [cursor=pointer]:
          - /url: /login
        - link "Report Found" [ref=f2e32] [cursor=pointer]:
          - /url: /report/found
        - link "Report Lost" [ref=f2e36] [cursor=pointer]:
          - /url: /report/lost
      - generic [ref=f2e40]:
        - link "Notifications (4 unread)" [ref=f2e41] [cursor=pointer]:
          - /url: /dashboard#notifications
          - text: "4"
        - button "Open navigation menu" [ref=f2e45]
  - main [ref=f2e47]:
    - generic [ref=f2e49]:
      - generic [ref=f2e50]:
        - generic [ref=f2e51]:
          - generic [ref=f2e52]: Matching Agent Results
          - heading "AI Match Results & Similarity Evidence" [level=1] [ref=f2e60]
          - paragraph [ref=f2e61]: Compare visual attributes, spatial distance, and timeline consistency before initiating blind ownership verification.
        - link "Report Another Item" [ref=f2e62] [cursor=pointer]:
          - /url: /report/lost
      - generic [ref=f2e66]:
        - textbox "Search matches by item or campus building" [ref=f2e71]:
          - /placeholder: Filter by item name or campus building...
        - combobox "Filter by match status" [ref=f2e73]: All Match Statuses
      - paragraph [ref=f2e76]: Showing 5 of 5 match candidates.
      - generic [ref=f2e77]:
        - generic [ref=f2e78]:
          - generic [ref=f2e79]:
            - generic [ref=f2e80]:
              - generic [ref=f2e81]: New MatchIDs & Documents0m away
              - generic [ref=f2e82]:
                - text: AI Similarity Heuristic
                - generic [ref=f2e83]: 96%
            - heading "Black Leather Wallet ↔ Black Bi-fold Leather Wallet" [level=3] [ref=f2e84]
            - paragraph [ref=f2e85]: Matched Dec 8, 2026, 2:29 PM · Held at Student Union Information & Lost/Found Desk
          - generic [ref=f2e86]:
            - generic [ref=f2e87]:
              - generic [ref=f2e88]:
                - paragraph [ref=f2e89]: Side-by-Side Image Comparison
                - generic [ref=f2e90]: Secret traits hidden until verified
              - generic [ref=f2e94]:
                - generic [ref=f2e95]:
                  - generic [ref=f2e96]: Your Lost Item
                  - 'img "Lost item: Black Leather Wallet" [ref=f2e97]'
                  - generic [ref=f2e98]:
                    - paragraph [ref=f2e99]: Black Leather Wallet
                    - paragraph [ref=f2e100]: Main Science Library — 2nd Floor Study Commons
                - generic [ref=f2e104]:
                  - generic [ref=f2e105]: Found Candidate
                  - generic [ref=f2e109]:
                    - 'img "Found item candidate: Black Bi-fold Leather Wallet" [ref=f2e110]'
                    - text: Privacy Protected Preview
                  - generic [ref=f2e111]:
                    - paragraph [ref=f2e112]: Black Bi-fold Leather Wallet
                    - paragraph [ref=f2e113]: Main Science Library (Approximate Zone)
            - generic [ref=f2e117]:
              - generic [ref=f2e118]:
                - paragraph [ref=f2e119]: 4-Axis Similarity Breakdown
                - generic [ref=f2e120]:
                  - generic [ref=f2e121]:
                    - generic [ref=f2e122]:
                      - text: Visual Match
                      - generic [ref=f2e123]: 97%
                    - progressbar "Visual match 97%"
                  - generic [ref=f2e124]:
                    - generic [ref=f2e125]:
                      - text: Description Semantics
                      - generic [ref=f2e126]: 98%
                    - progressbar "Description semantics 98%"
                  - generic [ref=f2e127]:
                    - generic [ref=f2e128]:
                      - text: Spatial Proximity
                      - generic [ref=f2e129]: 96%
                    - progressbar "Spatial proximity 96%"
                  - generic [ref=f2e130]:
                    - generic [ref=f2e131]:
                      - text: Time Causality
                      - generic [ref=f2e132]: 92%
                    - progressbar "Time causality 92%"
                - generic [ref=f2e133]:
                  - paragraph [ref=f2e134]: Why the AI Detective Matched These
                  - list [ref=f2e135]:
                    - listitem [ref=f2e136]: Visual intelligence matched Bellroy profile & colorway.
                    - listitem [ref=f2e140]: "Spatial correlation: 0m between Main Science Library and Main Science Library pins."
                    - listitem [ref=f2e144]: Temporal causality verified (found 3h after last seen).
                - generic [ref=f2e148]:
                  - generic [ref=f2e149]: "Approximate zones: Main Science Library ↔ Main Science Library"
                  - text: 0m away
              - generic [ref=f2e153]:
                - text: Pass private verification to unlock exact handoff.
                - link "Verify Ownership" [ref=f2e154] [cursor=pointer]:
                  - /url: /verify?match=match-lost-mxegwfpo-found-mxegwgrb
        - generic [ref=f2e157]:
          - generic [ref=f2e158]:
            - generic [ref=f2e159]:
              - generic [ref=f2e160]: New MatchBottles & Accessories21m away
              - generic [ref=f2e161]:
                - text: AI Similarity Heuristic
                - generic [ref=f2e162]: 94%
            - heading "Navy Hydro Flask 32oz Bottle ↔ Dark Blue Insulated Metal Water Bottle" [level=3] [ref=f2e163]
            - paragraph [ref=f2e164]: Matched Dec 8, 2026, 10:28 AM · Held at Main Science Library Security & Circulation Desk
          - generic [ref=f2e165]:
            - generic [ref=f2e166]:
              - generic [ref=f2e167]:
                - paragraph [ref=f2e168]: Side-by-Side Image Comparison
                - generic [ref=f2e169]: Secret traits hidden until verified
              - generic [ref=f2e173]:
                - generic [ref=f2e174]:
                  - generic [ref=f2e175]: Your Lost Item
                  - 'img "Lost item: Navy Hydro Flask 32oz Bottle" [ref=f2e176]'
                  - generic [ref=f2e177]:
                    - paragraph [ref=f2e178]: Navy Hydro Flask 32oz Bottle
                    - paragraph [ref=f2e179]: Main Science Library — 2nd Floor Study Commons
                - generic [ref=f2e183]:
                  - generic [ref=f2e184]: Found Candidate
                  - generic [ref=f2e188]:
                    - 'img "Found item candidate: Dark Blue Insulated Metal Water Bottle" [ref=f2e189]'
                    - text: Privacy Protected Preview
                  - generic [ref=f2e190]:
                    - paragraph [ref=f2e191]: Dark Blue Insulated Metal Water Bottle
                    - paragraph [ref=f2e192]: Main Science Library (Approximate Zone)
            - generic [ref=f2e196]:
              - generic [ref=f2e197]:
                - paragraph [ref=f2e198]: 4-Axis Similarity Breakdown
                - generic [ref=f2e199]:
                  - generic [ref=f2e200]:
                    - generic [ref=f2e201]:
                      - text: Visual Match
                      - generic [ref=f2e202]: 96%
                    - progressbar "Visual match 96%"
                  - generic [ref=f2e203]:
                    - generic [ref=f2e204]:
                      - text: Description Semantics
                      - generic [ref=f2e205]: 93%
                    - progressbar "Description semantics 93%"
                  - generic [ref=f2e206]:
                    - generic [ref=f2e207]:
                      - text: Spatial Proximity
                      - generic [ref=f2e208]: 98%
                    - progressbar "Spatial proximity 98%"
                  - generic [ref=f2e209]:
                    - generic [ref=f2e210]:
                      - text: Time Causality
                      - generic [ref=f2e211]: 90%
                    - progressbar "Time causality 90%"
                - generic [ref=f2e212]:
                  - paragraph [ref=f2e213]: Why the AI Detective Matched These
                  - list [ref=f2e214]:
                    - listitem [ref=f2e215]: Visual agent confirmed Hydro Flask silhouette, matte navy/dark-blue finish, and black straw cap.
                    - listitem [ref=f2e219]: Spatial proximity is 19 meters inside Main Science Library 2nd Floor.
                    - listitem [ref=f2e223]: Found timestamp occurred 3 hours after last-seen timestamp (causally consistent).
                - generic [ref=f2e227]:
                  - generic [ref=f2e228]: "Approximate zones: Main Science Library ↔ Main Science Library"
                  - text: 21m away
              - generic [ref=f2e232]:
                - text: Pass private verification to unlock exact handoff.
                - link "Verify Ownership" [ref=f2e233] [cursor=pointer]:
                  - /url: /verify?match=match-101-201
        - generic [ref=f2e236]:
          - generic [ref=f2e237]:
            - generic [ref=f2e238]:
              - generic [ref=f2e239]: Ownership VerifiedElectronics14m away
              - generic [ref=f2e240]:
                - text: AI Similarity Heuristic
                - generic [ref=f2e241]: 89%
            - heading "Space Gray MacBook Air 13\" Sleeve & Charger ↔ Gray Felt Laptop Pouch with Apple Power Brick" [level=3] [ref=f2e242]
            - paragraph [ref=f2e243]: Matched Dec 8, 2026, 8:28 AM · Held at Student Union Information & Lost/Found Desk
          - generic [ref=f2e244]:
            - generic [ref=f2e245]:
              - paragraph [ref=f2e247]: Side-by-Side Image Comparison
              - generic [ref=f2e248]:
                - generic [ref=f2e249]:
                  - generic [ref=f2e250]: Your Lost Item
                  - 'img "Lost item: Space Gray MacBook Air 13\" Sleeve & Charger" [ref=f2e251]'
                  - generic [ref=f2e252]:
                    - paragraph [ref=f2e253]: Space Gray MacBook Air 13" Sleeve & Charger
                    - paragraph [ref=f2e254]: Engineering Hall — Lecture Room 204
                - generic [ref=f2e258]:
                  - generic [ref=f2e259]: Found Candidate
                  - 'img "Found item candidate: Gray Felt Laptop Pouch with Apple Power Brick" [ref=f2e264]'
                  - generic [ref=f2e265]:
                    - paragraph [ref=f2e266]: Gray Felt Laptop Pouch with Apple Power Brick
                    - paragraph [ref=f2e267]: Engineering Hall — Lecture Room 204
            - generic [ref=f2e271]:
              - generic [ref=f2e272]:
                - paragraph [ref=f2e273]: 4-Axis Similarity Breakdown
                - generic [ref=f2e274]:
                  - generic [ref=f2e275]:
                    - generic [ref=f2e276]:
                      - text: Visual Match
                      - generic [ref=f2e277]: 90%
                    - progressbar "Visual match 90%"
                  - generic [ref=f2e278]:
                    - generic [ref=f2e279]:
                      - text: Description Semantics
                      - generic [ref=f2e280]: 88%
                    - progressbar "Description semantics 88%"
                  - generic [ref=f2e281]:
                    - generic [ref=f2e282]:
                      - text: Spatial Proximity
                      - generic [ref=f2e283]: 97%
                    - progressbar "Spatial proximity 97%"
                  - generic [ref=f2e284]:
                    - generic [ref=f2e285]:
                      - text: Time Causality
                      - generic [ref=f2e286]: 82%
                    - progressbar "Time causality 82%"
                - generic [ref=f2e287]:
                  - paragraph [ref=f2e288]: Why the AI Detective Matched These
                  - list [ref=f2e289]:
                    - listitem [ref=f2e290]: Felt gray/charcoal sleeve material and Apple white USB-C charger match across both images.
                    - listitem [ref=f2e294]: Both reports pinpoint Engineering Hall Room 204 within 14 meters.
                    - listitem [ref=f2e298]: Found 3 hours post-lecture.
                - generic [ref=f2e302]:
                  - generic [ref=f2e303]: "Approximate zones: Engineering Hall ↔ Engineering Hall"
                  - text: 14m away
              - generic [ref=f2e307]:
                - text: Ownership verified. Proceed to recovery pickup.
                - link "View Recovery Pass" [ref=f2e308] [cursor=pointer]:
                  - /url: /verify?match=match-102-202
        - generic [ref=f2e311]:
          - generic [ref=f2e312]:
            - generic [ref=f2e313]:
              - generic [ref=f2e314]: New MatchIDs & Documents386m away
              - generic [ref=f2e315]:
                - text: AI Similarity Heuristic
                - generic [ref=f2e316]: 82%
            - heading "Black Leather Wallet ↔ Black Leather Cardholder & Dorm Key" [level=3] [ref=f2e317]
            - paragraph [ref=f2e318]: Matched Dec 8, 2026, 2:29 PM · Held safely by campus finder
          - generic [ref=f2e319]:
            - generic [ref=f2e320]:
              - generic [ref=f2e321]:
                - paragraph [ref=f2e322]: Side-by-Side Image Comparison
                - generic [ref=f2e323]: Secret traits hidden until verified
              - generic [ref=f2e327]:
                - generic [ref=f2e328]:
                  - generic [ref=f2e329]: Your Lost Item
                  - 'img "Lost item: Black Leather Wallet" [ref=f2e330]'
                  - generic [ref=f2e331]:
                    - paragraph [ref=f2e332]: Black Leather Wallet
                    - paragraph [ref=f2e333]: Main Science Library — 2nd Floor Study Commons
                - generic [ref=f2e337]:
                  - generic [ref=f2e338]: Found Candidate
                  - generic [ref=f2e342]:
                    - 'img "Found item candidate: Black Leather Cardholder & Dorm Key" [ref=f2e343]'
                    - text: Privacy Protected Preview
                  - generic [ref=f2e344]:
                    - paragraph [ref=f2e345]: Black Leather Cardholder & Dorm Key
                    - paragraph [ref=f2e346]: North Transit Plaza (Approximate Zone)
            - generic [ref=f2e350]:
              - generic [ref=f2e351]:
                - paragraph [ref=f2e352]: 4-Axis Similarity Breakdown
                - generic [ref=f2e353]:
                  - generic [ref=f2e354]:
                    - generic [ref=f2e355]:
                      - text: Visual Match
                      - generic [ref=f2e356]: 97%
                    - progressbar "Visual match 97%"
                  - generic [ref=f2e357]:
                    - generic [ref=f2e358]:
                      - text: Description Semantics
                      - generic [ref=f2e359]: 84%
                    - progressbar "Description semantics 84%"
                  - generic [ref=f2e360]:
                    - generic [ref=f2e361]:
                      - text: Spatial Proximity
                      - generic [ref=f2e362]: 70%
                    - progressbar "Spatial proximity 70%"
                  - generic [ref=f2e363]:
                    - generic [ref=f2e364]:
                      - text: Time Causality
                      - generic [ref=f2e365]: 52%
                    - progressbar "Time causality 52%"
                - generic [ref=f2e366]:
                  - paragraph [ref=f2e367]: Why the AI Detective Matched These
                  - list [ref=f2e368]:
                    - listitem [ref=f2e369]: Visual intelligence matched Bellroy profile & colorway.
                    - listitem [ref=f2e373]: "Spatial correlation: 386m between Main Science Library and North Transit Plaza pins."
                    - listitem [ref=f2e377]: Reported within 2-hour clock tolerance window.
                - generic [ref=f2e381]:
                  - generic [ref=f2e382]: "Approximate zones: Main Science Library ↔ North Transit Plaza"
                  - text: 386m away
              - generic [ref=f2e386]:
                - text: Pass private verification to unlock exact handoff.
                - link "Verify Ownership" [ref=f2e387] [cursor=pointer]:
                  - /url: /verify?match=match-lost-mxegwfpo-found-203
        - generic [ref=f2e390]:
          - generic [ref=f2e391]:
            - generic [ref=f2e392]:
              - generic [ref=f2e393]: Staff ReviewElectronics613m away
              - generic [ref=f2e394]:
                - text: AI Similarity Heuristic
                - generic [ref=f2e395]: 54%
            - heading "AirPods Pro 2nd Gen in Olive Silicone Case ↔ Black Leather Cardholder & Dorm Key" [level=3] [ref=f2e396]
            - paragraph [ref=f2e397]: Matched Dec 8, 2026, 6:28 AM · Held safely by campus finder
          - generic [ref=f2e398]:
            - generic [ref=f2e399]:
              - generic [ref=f2e400]:
                - paragraph [ref=f2e401]: Side-by-Side Image Comparison
                - generic [ref=f2e402]: Secret traits hidden until verified
              - generic [ref=f2e406]:
                - generic [ref=f2e407]:
                  - generic [ref=f2e408]: Your Lost Item
                  - 'img "Lost item: AirPods Pro 2nd Gen in Olive Silicone Case" [ref=f2e409]'
                  - generic [ref=f2e410]:
                    - paragraph [ref=f2e411]: AirPods Pro 2nd Gen in Olive Silicone Case
                    - paragraph [ref=f2e412]: Student Union & Dining Atrium
                - generic [ref=f2e416]:
                  - generic [ref=f2e417]: Found Candidate
                  - generic [ref=f2e421]:
                    - 'img "Found item candidate: Black Leather Cardholder & Dorm Key" [ref=f2e422]'
                    - text: Privacy Protected Preview
                  - generic [ref=f2e423]:
                    - paragraph [ref=f2e424]: Black Leather Cardholder & Dorm Key
                    - paragraph [ref=f2e425]: North Transit Plaza (Approximate Zone)
            - generic [ref=f2e429]:
              - generic [ref=f2e430]:
                - paragraph [ref=f2e431]: 4-Axis Similarity Breakdown
                - generic [ref=f2e432]:
                  - generic [ref=f2e433]:
                    - generic [ref=f2e434]:
                      - text: Visual Match
                      - generic [ref=f2e435]: 42%
                    - progressbar "Visual match 42%"
                  - generic [ref=f2e436]:
                    - generic [ref=f2e437]:
                      - text: Description Semantics
                      - generic [ref=f2e438]: 51%
                    - progressbar "Description semantics 51%"
                  - generic [ref=f2e439]:
                    - generic [ref=f2e440]:
                      - text: Spatial Proximity
                      - generic [ref=f2e441]: 68%
                    - progressbar "Spatial proximity 68%"
                  - generic [ref=f2e442]:
                    - generic [ref=f2e443]:
                      - text: Time Causality
                      - generic [ref=f2e444]: 55%
                    - progressbar "Time causality 55%"
                - generic [ref=f2e445]:
                  - paragraph [ref=f2e446]: Why the AI Detective Matched These
                  - list [ref=f2e447]:
                    - listitem [ref=f2e448]: Low visual overlap (electronics vs. leather cardholder); flagged for manual check only.
                - generic [ref=f2e452]:
                  - generic [ref=f2e453]: "Approximate zones: Student Union ↔ North Transit Plaza"
                  - text: 613m away
              - generic [ref=f2e457]:
                - text: Pass private verification to unlock exact handoff.
                - link "Verify Ownership" [ref=f2e458] [cursor=pointer]:
                  - /url: /verify?match=match-103-rec
  - contentinfo [ref=f2e461]:
    - generic [ref=f2e462]:
      - generic [ref=f2e472]:
        - paragraph [ref=f2e473]: The Lost & Found Detective
        - paragraph [ref=f2e474]: Multimodal AI matching, blind ownership verification, and safe campus recovery.
      - generic [ref=f2e475]:
        - link "Report Lost" [ref=f2e476] [cursor=pointer]:
          - /url: /report/lost
        - link "Report Found" [ref=f2e477] [cursor=pointer]:
          - /url: /report/found
        - link "AI Matches" [ref=f2e478] [cursor=pointer]:
          - /url: /matches
        - link "Verify Ownership" [ref=f2e479] [cursor=pointer]:
          - /url: /verify
        - link "Admin Console" [ref=f2e480] [cursor=pointer]:
          - /url: /admin
        - button "Reset Demo Data" [ref=f2e481]
  - alert [ref=f2e485]
```

# Test source

```ts
  1   | import { expect, test } from "@playwright/test";
  2   | 
  3   | test.describe("The Lost & Found Detective — Full End-to-End QA Journeys", () => {
  4   |   test("executes Scenarios 1–7: Lost -> Found -> Match -> Notify -> Verify -> Admin -> Dual-Party Recovery", async ({
  5   |     page,
  6   |   }) => {
  7   |     // Ensure clean starting state
  8   |     await page.goto("/");
  9   |     await page.evaluate(() => window.localStorage.clear());
  10  | 
  11  |     // -------------------------------------------------------------------------
  12  |     // Scenario 1: Student loses a black wallet and submits report with image,
  13  |     // location, and description.
  14  |     // -------------------------------------------------------------------------
  15  |     await page.goto("/report/lost");
  16  |     await expect(
  17  |       page.getByRole("heading", { name: /File a Lost Item Investigation/i })
  18  |     ).toBeVisible();
  19  | 
  20  |     // Upload a valid minimal 1x1 PNG buffer
  21  |     const validPng = Buffer.from(
  22  |       "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  23  |       "base64"
  24  |     );
  25  |     await page.locator("#lost-images").setInputFiles({
  26  |       name: "lost-wallet.png",
  27  |       mimeType: "image/png",
  28  |       buffer: validPng,
  29  |     });
  30  |     await expect(page.getByAltText("Uploaded item preview 1")).toBeVisible();
  31  | 
  32  |     await page.fill("#lost-title", "Black Leather Wallet");
  33  |     await page.locator("#lost-category").click();
  34  |     await page.getByRole("option", { name: "IDs & Documents" }).click();
  35  |     await page.fill("#lost-color", "Black");
  36  |     await page.fill("#lost-brand", "Bellroy");
  37  |     await page.fill(
  38  |       "#lost-description",
  39  |       "Lost my black Bellroy leather wallet on a 2nd floor library study table."
  40  |     );
  41  |     await page.getByRole("button", { name: "~3 hrs ago" }).click();
  42  |     await page.fill(
  43  |       "#lost-identifying",
  44  |       "Campus ID ending 7742 and green transit pass"
  45  |     );
  46  | 
  47  |     await page.getByRole("button", { name: /Submit Lost Report/i }).click();
  48  |     await expect(
  49  |       page.getByText(/Lost Report Indexed by AI Detective/i)
  50  |     ).toBeVisible({ timeout: 10_000 });
  51  | 
  52  |     // -------------------------------------------------------------------------
  53  |     // Scenario 2: Another student finds a similar wallet and submits found report
  54  |     // -------------------------------------------------------------------------
  55  |     await page.goto("/report/found");
  56  |     await expect(
  57  |       page.getByRole("heading", { name: /Submit a Found Item Safely/i })
  58  |     ).toBeVisible();
  59  | 
  60  |     await page.locator("#found-category").click();
  61  |     await page.getByRole("option", { name: "IDs & Documents" }).click();
  62  |     await page.fill("#found-title", "Black Bi-fold Leather Wallet");
  63  |     await page.fill("#found-color", "Black");
  64  |     await page.fill("#found-brand", "Bellroy");
  65  |     await page.fill(
  66  |       "#found-description",
  67  |       "Found a black leather wallet on a 2nd floor Main Science Library table."
  68  |     );
  69  |     await page.getByRole("button", { name: "Just now" }).click();
  70  |     await page.fill(
  71  |       "#found-secret",
  72  |       "Campus ID ending 7742 and green transit card"
  73  |     );
  74  | 
  75  |     await page.getByRole("button", { name: /Submit Found Item/i }).click();
  76  |     await expect(
  77  |       page.getByText(/Found Submission Indexed Securely/i)
  78  |     ).toBeVisible({ timeout: 10_000 });
  79  |     await expect(page.getByText(/Paired with \d+ Lost Report/i)).toBeVisible();
  80  | 
  81  |     // -------------------------------------------------------------------------
  82  |     // Scenario 3: AI analyzes both reports and identifies a potential match
  83  |     // -------------------------------------------------------------------------
  84  |     await page.getByRole("link", { name: /View .* Match/i }).click();
  85  |     await page.waitForURL(/\/matches/);
  86  |     await expect(
  87  |       page.getByText(/Black Leather Wallet ↔ Black Bi-fold Leather Wallet/i)
  88  |     ).toBeVisible();
> 89  |     await expect(page.getByText(/4-Axis Similarity Breakdown/i)).toBeVisible();
      |                                                                  ^ Error: expect(locator).toBeVisible() failed
  90  |     await expect(page.getByText(/Side-by-Side Image Comparison/i)).toBeVisible();
  91  | 
  92  |     // -------------------------------------------------------------------------
  93  |     // Scenario 4: Original owner receives a notification
  94  |     // -------------------------------------------------------------------------
  95  |     await page.goto("/dashboard#notifications");
  96  |     await expect(page.locator("#notifications")).toBeVisible();
  97  |     await expect(
  98  |       page.getByText(/Found Report Matched/i).first()
  99  |     ).toBeVisible();
  100 | 
  101 |     // -------------------------------------------------------------------------
  102 |     // Scenario 5: Owner answers private verification questions (wrong first, then right)
  103 |     // -------------------------------------------------------------------------
  104 |     await page.goto("/matches");
  105 |     const walletCard = page
  106 |       .locator("div.rounded-xl", {
  107 |         hasText: "Black Leather Wallet ↔ Black Bi-fold Leather Wallet",
  108 |       })
  109 |       .first();
  110 |     await walletCard.getByRole("link", { name: /Verify Ownership/i }).click();
  111 |     await page.waitForURL(/\/verify/);
  112 | 
  113 |     // Incorrect answers -> rejected
  114 |     await page.fill("#verify-q-1", "Red plastic sports bottle");
  115 |     await page.fill("#verify-q-2", "Central Quad Yellow");
  116 |     await page
  117 |       .getByRole("button", { name: /Submit Verification Answers/i })
  118 |       .click();
  119 |     await expect(
  120 |       page.getByText(/Verification Did Not Pass/i)
  121 |     ).toBeVisible({ timeout: 10_000 });
  122 | 
  123 |     // Correct answers -> verified (note: maxAttempts=2, so 2nd attempt succeeds)
  124 |     await page.fill("#verify-q-1", "Campus ID ending 7742 and green transit card");
  125 |     await page.fill("#verify-q-2", "Main Science Library Black");
  126 |     await page
  127 |       .getByRole("button", { name: /Submit Verification Answers/i })
  128 |       .click();
  129 |     await expect(page.getByText(/Ownership Verified/i).first()).toBeVisible({
  130 |       timeout: 10_000,
  131 |     });
  132 | 
  133 |     // -------------------------------------------------------------------------
  134 |     // Scenario 6: Admin reviews evidence and confirms handover status
  135 |     // -------------------------------------------------------------------------
  136 |     await page.goto("/admin");
  137 |     await expect(
  138 |       page.getByRole("heading", { name: /Admin Operations Dashboard/i })
  139 |     ).toBeVisible();
  140 |     await expect(page.getByText("Black Leather Wallet").first()).toBeVisible();
  141 |     await page.getByRole("tab", { name: /Confirmed Matches/i }).click();
  142 |     await expect(
  143 |       page.getByText(/Black Leather Wallet ↔ Black Bi-fold Leather Wallet/i)
  144 |     ).toBeVisible();
  145 | 
  146 |     // Also test Admin approval on an escalated staff-review item
  147 |     await page.getByRole("tab", { name: /Pending Verification/i }).click();
  148 |     const approveBtn = page
  149 |       .getByRole("button", { name: /Approve Ownership/i })
  150 |       .first();
  151 |     if (await approveBtn.isVisible()) {
  152 |       await approveBtn.click();
  153 |       await expect(page.getByText(/Moderation Action Applied/i)).toBeVisible();
  154 |     }
  155 | 
  156 |     // -------------------------------------------------------------------------
  157 |     // Scenario 7: Both parties schedule & confirm successful recovery
  158 |     // -------------------------------------------------------------------------
  159 |     await page.goto("/matches");
  160 |     const verifiedWalletCard = page
  161 |       .locator("div.rounded-xl", {
  162 |         hasText: "Black Leather Wallet ↔ Black Bi-fold Leather Wallet",
  163 |       })
  164 |       .first();
  165 |     await verifiedWalletCard
  166 |       .getByRole("link", { name: /View Recovery Pass/i })
  167 |       .click();
  168 |     await page.waitForURL(/\/verify/);
  169 | 
  170 |     await page
  171 |       .getByRole("button", { name: /Confirm Pickup Schedule/i })
  172 |       .click();
  173 |     await expect(page.getByText(/Verified Handoff Pass/i)).toBeVisible({
  174 |       timeout: 10_000,
  175 |     });
  176 | 
  177 |     const codeText = await page
  178 |       .locator("p.font-mono.text-2xl")
  179 |       .textContent();
  180 |     const handoffCode = (codeText ?? "").trim();
  181 |     expect(handoffCode).toMatch(/^LFD-\d{3}$/);
  182 | 
  183 |     // Party 1: Owner confirms receipt
  184 |     await page.getByRole("button", { name: /Confirm Receipt/i }).click();
  185 |     await expect(
  186 |       page.getByText(/Owner receipt confirmed/i)
  187 |     ).toBeVisible();
  188 | 
  189 |     // Party 2: Finder / Desk Staff confirms handover with code
```