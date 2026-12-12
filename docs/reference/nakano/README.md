# Nakano data and photo handoff

![Gomi Gacha photo lookup and Nakano data flow](data-flow.png)

The mobile web app uploads one photo to Python. Python sends the photo and all **15 Nakano category definitions** to Nebius Token Factory in a single request. Python matches each observation to the local catalog, applies reviewed Nakano rules, and returns one card per item. This reference follows the [Phase 1 PRD](../../PRD.md).

## Reference files

| File | Use |
| --- | --- |
| [Official sorting CSV](nakano-sorting-items.csv) | Original Nakano source snapshot with 942 rows. |
| [Bilingual sorting CSV](nakano-sorting-items-bilingual.csv) | Original columns plus `item_id`, `item_name_en`, `category_en`, and `instructions_en`. English is unofficial and preserves the snapshot's legacy guidance. |
| [Collection schedule CSV](nakano-collection-schedule.csv) | Optional future scheduling reference. It has 42 rows of recurring pickup rules for four streams, including grouped areas and a daily-service exclusion. Phase 1 cards can run without it. |
| [Catalog JSON](nakano-catalog.json) | Versioned import data with 942 item objects and the complete category registry. |
| [Phase 1 contract](phase-one-contract.json) | Full Nebius input content, AI response schema, sample response, reviewed demo-rule seed, and frontend response fixture. |
| [Data flow image](data-flow.png) | Shareable diagram of import and scan processing. |

## Import and database mapping

Use a BOM-aware CSV parser with multiline-field support. Import by release and keep the original Japanese notes and row reference. Blank descriptions are missing notes. The bilingual file and catalog JSON carry the same item IDs.

| CSV or catalog field | Suggested DB field | Handling |
| --- | --- | --- |
| `ごみの品目`, `item_name_en` | `catalog_item.name_ja`, `name_en` | Official Japanese name and English search/display text. |
| `インデックス` | `catalog_item.reading_ja` | Kana reading for search. |
| `種別` | `catalog_item.default_category_id` | Map the exact Japanese value through the category registry. The default may have exceptions. |
| `説明`, `instructions_en` | `catalog_item.instructions_ja`, `instructions_en` | Imported source guidance, including exceptions. Promote reviewed conditions to `disposal_rule`. |
| `item_id` or catalog `id` | `catalog_item.item_id` | Stable identifier for this release and its rule joins. Reconcile renamed rows when refreshing. |
| Catalog `sourceRecord` | `catalog_item.source_record` | Logical 1-based data record, excluding the header. |
| GIS address, coordinates, `分類` | Raw source archive | Keep in the source snapshot. |

Use these logical tables with the team's chosen database. The import and API contracts are independent of the physical database engine.

| Table | Key and fields |
| --- | --- |
| `catalog_release` | PK `catalog_version`; `municipality_code`, `source_url`, `source_sha256`, `retrieved_on` |
| `waste_category` | PK (`catalog_version`, `category_id`); `label_ja`, `label_en`, `model_description` |
| `catalog_item` | PK (`catalog_version`, `item_id`); default category FK, bilingual names and instructions, reading, source record |
| `disposal_rule` | PK (`catalog_version`, `rule_id`); item FK, `kind`, nullable condition, nullable result category FK, instruction, source URL |

Stage the release, validate the 942 unique IDs and 15 known category IDs, insert the demo-rule seed using the composite item key, and make the release active in one transaction. The contract's `reviewed_rule_seed` covers the PRD's three demo items. The larger catalog's `reviewedRuleExamples` are illustrative fixtures from the earlier exploration.

## Per-photo request and response

1. Python projects the active release's category rows into `{id, label_ja, label_en, description}`. Send that list, the photo, and the matching instructions in one Nebius request. Keep item descriptions and executable disposal rules in the database.
2. Validate the returned per-item observations against `ai_response_schema`. The optional value of `identification_confidence` is a model-reported score or `null`. It describes identity and has no bearing on whether an exception applies.
3. Search the full catalog using the Japanese and English labels. The category hint can boost a match, including the two demo items in the same bottles/cans/PET stream. Retrieve reviewed rules by `catalog_item_id` after matching. A category match alone leaves the item identity unresolved.
4. Serve `rules` and `special_rules` alongside the PRD fields `sorting_category`, `preparation`, `outcomes`, and `next_action`. For the tray, put both conditions on the same card. For an unidentified object, offer **Retake photo** on that item and keep the other results visible.

The JSON examples are fixtures for the backend and frontend. The `{image_attachment}` value describes where the provider adapter attaches the uploaded image. Use the actual Nebius image request format when wiring the endpoint. The demo rules follow the official bottle/can and plastics guides. [Bottle and can guidance](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bin-kan.html) · [Plastics guidance](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/plastic.html)

Source data is attributed to Nakano Ward, **ごみ分別一覧** (CC BY). [Tokyo Open Data catalog](https://spec.api.metro.tokyo.lg.jp/spec/t131148d0000000139-318e70c466477a12f8e58d715c3eca27-0?lang=ja)
