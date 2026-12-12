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
| [Rio’s Phase 1 checklist](rio-phase-one-checklist.md) | Steps and acceptance checks for connecting PostgreSQL, Nebius, and the mobile results screen. |
| [PostgreSQL schema](schema.sql) | Initial migration for multiple regions with one active catalog release per region. |
| [Nakano seed](seed_nakano.py) | Loads `JP-131148`, its 15 categories, 942 items, and six reviewed rule rows for the three Phase 1 demo items. |

## Import and database mapping

Use a BOM-aware CSV parser with multiline-field support. Import by release and keep the original Japanese notes and row reference. Blank descriptions are missing notes. The bilingual file and catalog JSON carry the same item IDs.

| CSV or catalog field | Suggested DB field | Handling |
| --- | --- | --- |
| `ごみの品目`, `item_name_en` | `catalog_item.name_local`, `name_en` | Official Japanese name and English search/display text. |
| `インデックス` | `catalog_item.reading_local` | Kana reading for search. |
| `種別` | `catalog_item.default_category_id` | Map the exact Japanese value through the category registry. The default may have exceptions. |
| `説明`, `instructions_en` | `catalog_item.instructions_local`, `instructions_en` | Imported source guidance, including exceptions. Promote reviewed conditions to `disposal_rule`. |
| `item_id` or catalog `id` | `catalog_item.item_id` | Stable identifier for this release and its rule joins. Reconcile renamed rows when refreshing. |
| Catalog `sourceRecord` | `catalog_item.source_record` | Logical 1-based data record, excluding the header. |
| GIS address, coordinates, `分類` | Raw source archive | Keep in the source snapshot. |

The PostgreSQL schema scopes all category, item, and rule keys by `region_id` and `catalog_version`. Use the release key throughout a scan so a catalog update during model inference cannot mix releases.

| Table | Key and fields |
| --- | --- |
| `region` | PK `region_id`; country, municipality code, names, time zone |
| `catalog_release` | PK (`region_id`, `catalog_version`); source URL, source hash, seed payload hash, retrieval date |
| `active_catalog_release` | PK `region_id`; composite FK to that region's chosen release |
| `waste_category` | PK (`region_id`, `catalog_version`, `category_id`); labels and `model_description` |
| `catalog_item` | PK (`region_id`, `catalog_version`, `item_id`); default category FK, names and instructions, reading, source record |
| `disposal_rule` | PK (`region_id`, `catalog_version`, `rule_id`); item FK, display order, kind, optional condition and result category, instruction, source URL |

The `*_local` fields use the source language, Japanese for Nakano. The contract's `reviewed_rule_seed` covers the PRD's three demo items. The larger catalog's `reviewedRuleExamples` are earlier illustrative fixtures.

### Seed Nakano into PostgreSQL

From the repository root, use your local database name or your team's configured libpq connection. Apply `schema.sql` once as the initial migration.

```bash
cd docs/reference/nakano
export PGDATABASE=gomi_gacha
psql -X -v ON_ERROR_STOP=1 -f schema.sql
python3 seed_nakano.py
```

The seed uses Python's standard library and `psql`. It verifies the source CSV hash and release, imports the rows in one transaction, and activates Nakano's first release. Rerunning the same seed is safe. It preserves an existing active release, and changed content needs a new version. To publish a later release, load and validate it first, then update that region's active pointer in the same transaction.

### Read a region's categories and rules

Resolve the active catalog version once per scan. Pass the same region and release parameters when retrieving candidates and rules after inference. The category query projects the list the AI sees. Bind `$1` to `JP-131148`, `$2` to the active version, and `$3` in the rule query to the matched item ID.

```sql
SELECT category_id AS id, label_local AS label_ja, label_en, model_description AS description
FROM gomi_gacha.waste_category
WHERE region_id = $1 AND catalog_version = $2
ORDER BY category_id;

SELECT rule_id, kind, condition_text, result_category_id, instruction_en, source_url
FROM gomi_gacha.disposal_rule
WHERE region_id = $1 AND catalog_version = $2 AND item_id = $3
ORDER BY display_order;
```

Use the matched catalog row and the reviewed rules to populate the UI contract. Pickup calendars remain a separate extension to this Phase 1 schema.

## Per-photo request and response

1. Python projects the active release's category rows into `{id, label_ja, label_en, description}`. Send that list, the photo, and the matching instructions in one Nebius request. Keep item descriptions and executable disposal rules in the database.
2. Validate the returned per-item observations against `ai_response_schema`. The optional value of `identification_confidence` is a model-reported score or `null`. It describes identity and has no bearing on whether an exception applies.
3. Search the full catalog using the Japanese and English labels. The category hint can boost a match, including the two demo items in the same bottles/cans/PET stream. Retrieve reviewed rules by `catalog_item_id` after matching. A category match alone leaves the item identity unresolved.
4. Serve `rules` and `special_rules` alongside the PRD fields `sorting_category`, `preparation`, `outcomes`, and `next_action`. For the tray, put both conditions on the same card. For an unidentified object, offer **Retake photo** on that item and keep the other results visible.

The JSON examples are fixtures for the backend and frontend. The `{image_attachment}` value describes where the provider adapter attaches the uploaded image. Use the actual Nebius image request format when wiring the endpoint. The demo rules follow the official bottle/can and plastics guides. [Bottle and can guidance](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/bin-kan.html) · [Plastics guidance](https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/dashikata/plastic.html)

Source data is attributed to Nakano Ward, **ごみ分別一覧** (CC BY). [Tokyo Open Data catalog](https://spec.api.metro.tokyo.lg.jp/spec/t131148d0000000139-318e70c466477a12f8e58d715c3eca27-0?lang=ja)
