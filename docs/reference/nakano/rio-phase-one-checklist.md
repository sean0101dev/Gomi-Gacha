# Rio’s Phase 1 checklist

**Done when** one phone photo produces a Nakano-backed result card per visible item, with both outcomes shown for a conditional rule and a retake option for an unidentified item.

![Phase 1 in three steps: fixture-backed lookup, live Nebius photo recognition, and phone verification.](rio-phase-one-flow.png)

## 1. Make the fixture work

- [ ] Apply the [schema and Nakano seed](README.md#seed-nakano-into-postgresql). Confirm `JP-131148` has an active release with 15 categories, 942 items, and six reviewed rule rows.
- [ ] Run `example_ai_response` through item matching and rule lookup for the same region and release. Serve the [UI response fixture](phase-one-contract.json) fields, including `rules`, `special_rules`, and `next_action`.

## 2. Turn on live photo recognition

- [ ] Send one photo with the active release’s 15 category definitions to Nebius. Validate each observation, then use the same catalog lookup as the fixture. Category and confidence are hints. If a rule depends on a detail the photo cannot establish, return conditional guidance.

## 3. Check the phone demo

- [ ] Scan a mixed photo. The PET bottle gets separate cap and label instructions, the drink can gets rinse instructions, and the food tray shows both outcomes without a tap.
- [ ] Retake with one item removed and verify that the results reflect the new photo. An unidentified item offers **Retake photo**, and the other results stay visible.

Record failures by stage: recognition, catalog match, or rule coverage. Use those results to decide what to fix before testing a second municipality.
