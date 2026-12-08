# Hackathon Demonstration Script (3–4 Minutes)

## Setup Before Presenting
- Open `/` in a browser window (`npm run dev` or `npm start`).
- Keep `Reset Demo Data` in the footer handy to reset state cleanly between runs.

---

## Act 1 — The Problem & Landing Overview (30s)
1. Open `/` (**The Lost & Found Detective**).
2. Highlight the **6 Specialized Agents** pipeline and the core privacy guarantee: *found items never leak secret traits or exact finder contact info publicly*.

## Act 2 — Student A Loses a Black Wallet (45s)
1. Click **Report Lost** (`/report/lost`).
2. Upload a photo, enter `"Black Leather Wallet"`, category **IDs & Documents**, color `"Black"`, brand `"Bellroy"`, description `"Lost my black Bellroy leather wallet on a 2nd floor library study table"`, pick **Main Science Library**, select `~3 hrs ago`, and enter private identifying info: `"Campus ID ending 7742 and green transit pass"`.
3. Submit to show the AI Extraction summary.

## Act 3 — Student B Finds a Similar Wallet & AI Matches Them (45s)
1. Click **Report Found** (`/report/found`).
2. Select **IDs & Documents**, title `"Black Bi-fold Leather Wallet"`, color `"Black"`, brand `"Bellroy"`, location **Main Science Library**, time `Just now`, and enter private hidden verification trait: `"Campus ID ending 7742 and green transit card"`.
3. Submit — point out the immediate match badge (`Paired with 1 Lost Report`) and click **View Match** (`/matches`).
4. On `/matches`, walk through the **4-Axis Similarity Breakdown**, **Side-by-Side Image Comparison** (with privacy-blurred preview), and **Google Maps Approximate Zone** indicator.

## Act 4 — Real-Time Alert & Blind Ownership Verification (45s)
1. Open `/dashboard#notifications` to show the privacy-safe match alert (no secret traits exposed).
2. Click **Open** -> **Verify Ownership** (`/verify`).
3. First enter a wrong guess (`"Red plastic bottle"`) to show the anti-fraud rejection gate; then enter `"Campus ID ending 7742 and green transit card"` + `"Main Science Library Black"` to pass verification.

## Act 5 — Admin Review & Dual-Party Recovery Confirmation (45s)
1. Open `/admin` (**Admin Operations Dashboard**) to show staff oversight across **All Item Reports**, **Pending Verification** (demonstrating staff approval of escalated claims), **Confirmed Matches**, and **Suspicious Reports**.
2. Return to `/verify`, click **Confirm Pickup Schedule** to generate a single-use `LFD-XXX` handoff code, click **Confirm Receipt** (Owner), and enter the code + **Confirm Handover** (Desk Staff / Finder).
3. Show that both lost and found reports automatically close as **Recovered**!
