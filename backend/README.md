# Gomi Gacha Backend (Phase 1)

This FastAPI service turns a phone photo into one waste-sorting result per item for Nakano City, Tokyo. The [Phase 1 PRD](../docs/PRD.md) describes the demo, and the [API contract](../docs/reference/nakano/phase-one-contract.json) contains fixtures and reviewed rules.

## 処理フロー

1. スマホ写真を受け取り、バリデーション・長辺1024pxリサイズ・JPEG正規化（HEIC/MPO対応）
2. 写真 ＋ 中野区15カテゴリ定義を **Nebius Token Factory**（`zai-org/GLM-5.3-Flash` / OpenAI互換）へ1回のリクエストで送信
3. 返ってきた観測結果を [中野区カタログ](../docs/reference/nakano/nakano-catalog.json)（942品目）および `reviewed_rule_seed` と照合し、品目ごとの分別カードを返却

## Run locally in mock mode

From the repository root, create a Python 3.12 virtual environment and install the backend dependencies.

```sh
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
MOCK_MODE=true DATABASE_URL= python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Mock mode uses the checked-in Nakano data and needs neither a database nor an API key. A valid upload returns four fixed demo results: a PET bottle, a drink can, a food tray, and an unidentified item. Use live mode to test recognition of what is actually in the photo.

In a second terminal, check the server and upload a local photo.

```sh
curl -fsS http://127.0.0.1:8000/health

curl -fsS http://127.0.0.1:8000/api/v1/analyze \
  -F 'image=@/path/to/photo.jpg' \
  -F 'region_id=JP-131148'
```

The health response should report `status: ok`, `llm_provider: mock`, and `data_source: file`. Interactive API docs are at [localhost:8000/docs](http://127.0.0.1:8000/docs).

## Run live recognition with Nebius

From `backend/`, copy [`.env.example`](.env.example) to `.env` on first setup. Set the following values in `.env`, then restart the server with `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`.

```dotenv
MOCK_MODE=false
LLM_PROVIDER=nebius
NEBIUS_API_KEY=your_nebius_api_key
NEBIUS_MODEL=zai-org/GLM-5.3-Flash
NEBIUS_BASE_URL=https://api.tokenfactory.nebius.com/v1
```

Keep the API key in the backend environment. Live mode sends the preprocessed photo and regional category definitions to the configured provider. The backend processes the upload in memory and uses local catalog data and rules to produce the response. Set `CORS_ORIGINS` to a comma-separated list of frontend origins when a browser UI calls the API from a different origin.

## Use PostgreSQL locally

The backend uses the checked-in Nakano catalog when `DATABASE_URL` is empty. To use the PostgreSQL catalog, run `docker compose up -d postgres` from `backend/`. Once it is accepting connections, set `DATABASE_URL` in `.env` to the local Compose connection string shown below and run the seed.

```dotenv
DATABASE_URL=postgresql://gomi_gacha:gomi_gacha_dev_password@127.0.0.1:5432/gomi_gacha
```

```sh
python scripts/seed_postgres.py
```

Restart the server and check that `GET /health` reports `data_source: postgres`. The [Nakano reference](../docs/reference/nakano/README.md) describes the schema, source data, and catalog releases.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Reports the model provider, catalog source and version, default region, and catalog counts. |
| `GET /api/v1/regions` | Lists supported regions. |
| `GET /api/v1/catalog/categories` | Lists waste categories for the selected region. |
| `GET /api/v1/catalog/items?q=can&limit=10` | Searches Japanese names, English names, and kana readings. `limit` accepts 1–100. |
| `POST /api/v1/analyze` | Accepts a multipart `image` and an optional `region_id`. Returns one result per observed item. |

The default region is Nakano City (`JP-131148`). The image size limit is 10 MiB by default. The server accepts JPEG, PNG, WebP, MPO, and HEIC/HEIF, and normalizes uploads to JPEG with a longest side of at most 1024 pixels by default.

Analysis returns `municipality`, `catalog_version`, `item_number`, and `items`. Use `preparation` for disposal steps, `outcomes` for conditional results, and `next_action: retake_photo` for an unidentified item. An optional `bbox` stores normalized `[x1, y1, x2, y2]` coordinates for the item in the photo.

## Frontend integration

The web app sends camera and file uploads to `{VITE_API_BASE_URL}/analyze` when an API base URL is configured. With the backend running on the same computer, `http://127.0.0.1:8000/api/v1` reaches the FastAPI route. The frontend sends an extra `ward` field. The API uses its default region, Nakano City, when `region_id` is omitted.

The [UI response format](../docs/UI_DATA_CONTRACT.md) still needs an adapter for the Phase 1 payload. In particular, it expects `category`, `label`, `confidence`, and `{x, y, width, height}` boxes. This API sends `sorting_category`, `name`, `identification_confidence`, and `[x1, y1, x2, y2]` boxes. Use the standalone API examples above to verify backend results and the [web demo](../README.md#run-the-web-demo) to verify the browser flow.

## Tests

Run from `backend/` with the virtual environment active. The API tests use mocks and the checked-in catalog.

```sh
python -m pytest -q
```
