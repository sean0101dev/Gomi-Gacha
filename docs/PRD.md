# BinSense Hackathon PRD

BinSense helps residents of Nakano City, Tokyo, sort household waste from a phone photo. In Phase 1, a person can photograph one or more items and see what each item is, how to dispose of it under Nakano City rules, and any special instructions that apply.

# Applied AI Hackathon Tokyo

+81Builders is hosting a one-day build in Shinjuku on December 12, 2026. The event asks teams to make an AI tool that helps a real person do a real task. The published team size is two to four, so the four-person BinSense team fits. [Organizer’s event page](https://luma.com/zw9ciuhc)

- **10:30 JST** · Building begins.

- **16:00 JST** · Submissions close and judges visit team tables.

- **16:30 JST** · The top five teams give live demos.

Every team must use at least one sponsored tool and explain its use in the submission. The public listing gives the judging format and leaves the scoring weights and demo length open. Confirm the submission fields and rules for using prior work in the event briefing or participant materials. [Organizer’s event page](https://luma.com/zw9ciuhc)

**Demo scope.** The hackathon demo must handle a clear PET drink bottle, a drink can, and an eligible plastic food tray in one photo. Show separate results for the three items, including the cap and label instructions for the bottle and both disposal outcomes for the tray.

# Demo checks

- On the demo phone, place a clear PET drink bottle, a drink can, and an eligible plastic food tray fully inside the central square crop guide, then tap Scan. The frozen preview and the image handed to the backend contain only the guided region. The results show three named items that match that cropped photo.

- The PET bottle result explains how to dispose of the bottle and where to put its cap and label. The can result gives its own sorting and preparation instructions.

- The tray result shows both outcomes together. Use recyclable plastics if it rinses clean. Use combustible waste if the dirt cannot be removed.

- Take a second photo with one item removed. The results reflect the changed photo.

- When an item is marked unidentified, the results show **Retake photo** beside that item and still show the results for the items that were identified.

# In scope

- **Capture a cropped photo.** Show a fixed central square guide over the live phone camera. Users place one or more complete items inside it, leaving a little margin. Scan crops the guided region and freezes that cropped photo. The guide selects a region; it does not control camera autofocus. Export JPEG with a configurable resolution/quality limit, rather than requiring PNG. Future upload uses this same cropped image, not the full frame.

- **Identify the items.** Send the photo to the Python backend, which uses Nebius Token Factory to identify items and returns separate results for the photo.

- **Show Nakano City disposal guidance for each item.** Display its identification, household sorting category, and any applicable preparation steps or exceptions.

- **Display both outcomes when a sorting rule depends on an unknown detail.** Show both conditions and their matching Nakano disposal instructions on the same item result. The user can read the guidance without answering a follow-up.

- **Offer a retake for an unidentified item.** Show **Couldn’t identify** and **Retake photo** alongside the results for identified items. A retake makes a new scan from the newly captured photo.

- **Plan the hackathon demo.** Use the event rules and judging criteria to set the demo goals and divide the work among four teammates.

# Proposed results flow

In the demo, a Nakano resident takes one photo of three items after a meal. The web app crops the central guided region, shows that frozen crop, and sends that same JPEG to Python. Nebius returns one observation per item it sees. Python matches those observations to reviewed Nakano rules and gives the web app the result for each item.

| Item | What the user sees |
| --- | --- |
| Clear PET drink bottle | Use PET bottle collection. Empty and rinse the bottle. Remove its cap and label and put them with recyclable plastics. |
| Drink can | Use can collection. Empty and rinse the can. |
| Plastic food tray | If it rinses clean, put it with recyclable plastics. If the dirt won’t come off, put it in combustible waste. |

[Official Nakano bottle and can rules](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bin-kan.html) · [Official Nakano plastics rules](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/plastic.html)

Use the sample below as the first handoff among data research, backend, UI/UX, and web app development.

## Sample backend response

This proposed JSON response shows what Python returns to the web app for a photo with the three demo items and a fourth item that couldn’t be identified.

```json
{
  "municipality": "Nakano City, Tokyo",
  "items": [
    {
      "id": "item-1",
      "status": "identified",
      "name": "Clear PET drink bottle",
      "sorting_category": "PET bottle collection",
      "preparation": [
        "Empty and rinse the bottle.",
        "Remove the cap and label and put them with recyclable plastics."
      ],
      "outcomes": [],
      "source_url": "https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bin-kan.html",
      "next_action": null
    },
    {
      "id": "item-2",
      "status": "identified",
      "name": "Drink can",
      "sorting_category": "Can collection",
      "preparation": [
        "Empty and rinse the can."
      ],
      "outcomes": [],
      "source_url": "https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bin-kan.html",
      "next_action": null
    },
    {
      "id": "item-3",
      "status": "conditional",
      "name": "Plastic food tray",
      "sorting_category": null,
      "preparation": [
        "Empty the tray and rinse it to see if the dirt comes off."
      ],
      "outcomes": [
        {
          "condition": "If it rinses clean",
          "sorting_category": "Recyclable plastics"
        },
        {
          "condition": "If the dirt won’t come off",
          "sorting_category": "Combustible waste"
        }
      ],
      "source_url": "https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/plastic.html",
      "next_action": null
    },
    {
      "id": "item-4",
      "status": "unidentified",
      "name": null,
      "sorting_category": null,
      "preparation": [],
      "outcomes": [],
      "source_url": null,
      "next_action": "retake_photo"
    }
  ]
}
```

For `identified`, show the item’s sorting category and preparation. For `conditional`, show both outcomes together on the same card. For `unidentified`, show **Couldn’t identify** and use `retake_photo` to offer **Retake photo**. The other item cards stay visible.

# Team of four

The team chose one owner for each area. The responsibilities below are a proposed starting point.

- **Sean (Data/Lead).** Use Nakano City’s official household guidance to structure the supported items, sorting categories, preparation steps, exceptions, and sources. Provide expected results for the demo items.

- **Rio (BE).** Build the Python photo endpoint, connect item identification to the local rules, and return a result per item.

- **Lauren (UI/UX).** Design the mobile camera and results flow. Define how the app shows each item, its sorting instructions, and cases that need more information.

- **Chambers (Web App).** Next, extend the existing React camera component with a fixed central square crop guide, crop-to-JPEG capture, matching frozen preview, and retake. Keep region selection separate from image cropping/encoding so a future detector can supply the region. Verify the geometry and photo handoff locally, then on iPhone 15 + Chrome. Backend integration remains a separate checkpoint; the current camera slice makes no recognition request.

Start by agreeing on one example response with multiple item results. That gives data research a format to fill in, backend a response to return, and UI/UX and web app a shared example to design and build against.

# Chambers: next camera capture plan (confirmed 2026-12-12)

**Decision and status.** Implement fixed-square cropping first. Automatic object detection/cropping is deferred; it is not a dependency of this slice. The local React implementation now includes the central guide, crop/resize/JPEG encoding, matching frozen preview and handoff. Local validation passed 17 component/geometry tests, 5 desktop browser tests and the production build; see [implementation details](CAMERA_CAPTURE.md). Actual iPhone 15 + Chrome acceptance is still pending; the last reported phone attempt could not reach the local HTTPS page. Mac-side HTTPS was rechecked successfully during implementation; phone reachability has not been confirmed.

**User flow.** Open camera → live view with a central square guide → put one or more complete items inside → Scan → freeze only the cropped JPEG → hand off that same Blob → Scan again restores live view and the guide. Keep the current user-initiated camera permission flow. Do not add automatic camera activation on page load.

**Implementation boundaries.** Extend `src/camera/CameraCapture.jsx`, `capture.js` and `camera.css`; preserve existing permission/retry/cancel and cleanup behavior. Determine the guide's rectangle within the actual displayed video image, then map it to native video pixels, accounting for scaling, letterboxing and any cropping. Clamp the region to the source frame. On Scan, crop and encode once; frozen preview and `onCapture` consume the same cropped Blob. Width and height in the handoff describe the encoded output, not the original frame. Keep resolution/quality configurable and document chosen defaults; exact values and a backend byte limit are not yet agreed. Do not claim a guaranteed size reduction or accuracy gain without measurement.

Separate region selection from crop/resize/encode, using a small explicit rectangle contract in source-image pixels. A future detector may supply this rectangle while reusing preview, encoding and handoff. Do not implement the detector or a general plugin system now. Multiple detector boxes and item-to-crop mapping will require later work.

**Acceptance for this slice.**

- A visible central square guide works at mobile viewport sizes and remains inside the actual video image; one frame can contain multiple items.
- Scan produces a nonempty square JPEG containing the guide's region only; output pixels are capped without upscaling smaller crops. The frozen preview shows exactly the handed-off image.
- Test source-to-display mapping with portrait and landscape source video, letterboxing and resized layouts. Use an image/pattern with distinguishable inside/outside regions so a full-frame capture or offset crop fails the test.
- Scan again restores the guide/live view and clears the previous crop; existing error handling and media cleanup continue to work.
- No recognition call, fake classification, automatic object box, background removal, transparent PNG, sticker, SVG or tracking is added.
- Pass appropriate automated checks and production build; separately verify trusted HTTPS, live capture, crop alignment and retake on the actual iPhone. A desktop synthetic camera does not satisfy phone acceptance.

**Suggested work budget.** Check current component and phone-access blocker (0–5 min); implement guide/mapping/crop/encode (5–20 min); run focused geometry and flow checks/build (20–25 min); phone validation when reachable (25–30 min). This is a planning estimate, not a completion guarantee. Lauren can review guide size, instruction wording and preview layout; coordinate before changing shared styles. No new visual direction is required.

Detailed local handoff: [Fixed-square crop plan](../notes/2026-12-12-fixed-square-crop-plan.md).

# Hackathon build schedule

The targets below assume the team is lining up the build around noon JST. If a checkpoint is already complete, start at the next one. Aim to submit by **15:45 JST**. The organizer’s deadline is **16:00 JST**, followed by table judging. [Organizer’s schedule](https://luma.com/zw9ciuhc)

| Time, JST | Owners and work | Checkpoint |
| --- | --- | --- |
| Now–12:30 | All four agree on the sample photo, expected item results, and demo phone. Backend checks that the team’s Nebius access can process a photo. Web app checks the phone camera and how the phone will reach the app. | Everyone can work from the same example. The team knows whether the sponsor endpoint and phone camera are usable. |
| 12:30–12:50 | Lunch. Note any blockers and use only the remaining setup time needed. | Each owner knows their next deliverable. |
| 12:50–13:40 | Data research verifies and structures the three Nakano rules. Backend connects Nebius recognition to the rules and returns results per item. UI/UX defines capture, results, both tray outcomes, and retake. Web app builds the screens against the shared example. | Rules and results agree on an item format. The front end can render the sample while backend checks live recognition. |
| 13:40–14:20 | Backend and web app connect the real phone upload to Python and Nebius. Data checks the returned categories. UI/UX checks the cards on the phone. | A new photo of all three items produces separate results with the cap and label guidance and both tray outcomes. |
| 14:20–15:05 | Web app and backend run the demo checks on the phone, including the changed photo and retake state. Data verifies the displayed rules. UI/UX drafts the walkthrough. | The phone demo runs, known issues are recorded, and the walkthrough is ready to rehearse. |
| 15:05–15:45 | Rehearse one live scan. Prepare the submission using the organizer’s actual fields. Describe Nebius’s role in identifying the items and include any required links. Pick one teammate to submit and verify receipt. | Submission confirmed by 15:45. |
| 15:45–16:00 | Keep the working demo ready for table judging and use this buffer for submission issues. | A teammate can run the phone demo when the judges arrive. |

**If a dependency slips.** If the first Nebius model is unavailable, try the documented fallback before expanding the UI. If camera capture fails on the judging device, use a saved photo of the same three items through the photo picker and keep inference live. If live inference is unstable, save a successful run for rehearsal or backup and identify it as recorded if it is shown. Keep the three-item rules and readable results as the priority.

**Demo order.** Show the one-photo problem, run the scan, point out the bottle’s cap and label instructions, and show both outcomes on the tray card. Explain where Nebius is used. Reuse the same sequence if the team advances to the 16:30 live demos.

# Nebius photo identification

**Sponsor decision.** Use Nebius Token Factory to identify items in the photo. The submission will describe this step. The Python backend can then match each item to reviewed local guidance.

**First model to try.** Nebius lists GLM-5.3-Flash as a public endpoint that accepts images and supports structured responses. Verify access through the event account during the build. If that model is unavailable, Kimi K3.1 Pro is a candidate with a documented phone-photo input example. [GLM-5.3-Flash model card](https://nebius.com/models/zai-org/GLM-5.3-Flash) · [Nebius Kimi vision example](https://dev.nebius.com/cookbook/kimi-k3-1-pro-token-factory)

**Proposed first test.** Take two photos of a small set of items, adding one object to the second photo. Check that the model returns a separate observation for each visible item and that its results reflect the added object. Record unclear details as unknown so that a guess does not decide the sorting rule.

# Open questions

- Which image model can the team access through Nebius, and does it return separate items from a real mixed photo?

- What submission fields, judging criteria, demo length, and prior-work rules will the organizers confirm at the briefing?

- For an identified item without a reviewed rule, the proposed fallback is to display the item and link to Nakano’s household guide. Confirm this wording with the UI/UX owner.

- Which phone browsers must work on demo day, and what is the expected path if the camera cannot open?

# Starting point

The existing BinSense mockup illustrates how to show one photo with separate item results. Nakano City already offers an app with an item dictionary and collection reminders, plus an AI chatbot documented for text questions. The proposed demo shows the value of identifying and sorting several items from one photo. [Nakano sorting app](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bunbetsu-app.html) · [Nakano chatbot](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/chatbot.html)

# Research for Phase 1

**Rule sources.** Nakano City publishes Japanese and English household guides, and the Tokyo open data catalog lists a Nakano sorting CSV under CC BY. Start with a small set of CSV entries, credit the data source, and check each demo item and exception against the current city guidance. [Nakano household sorting guides](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/leaflet.html) · [Nakano sorting dataset](https://spec.api.metro.tokyo.lg.jp/spec/t131148d0000000139-318e70c466477a12f8e58d715c3eca27-0?lang=ja)

**Phone camera.** The selected flow uses live `getUserMedia` video, user-triggered Scan and a fixed central square crop. A trusted secure origin and camera permission are required. Real-device reachability and capture remain to be verified. A file-picker fallback is deferred from this camera slice. [MDN getUserMedia reference](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
