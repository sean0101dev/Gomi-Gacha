# Gomi Gacha Backend (Phase 1)

`docs/PRD.md` および `docs/reference/nakano/phase-one-contract.json` に準拠した Python (FastAPI) バックエンドです。

## 処理フロー
1. スマホ写真を受け取り、バリデーション・長辺1024pxリサイズ・JPEG正規化（HEIC/MPO対応）
2. 写真 ＋ 中野区15カテゴリ定義を **Nebius Token Factory**（`zai-org/GLM-5.3-Flash` / OpenAI互換）へ1回のリクエストで送信
3. 返ってきた観測結果を `docs/reference/nakano/nakano-catalog.json`（942品目）および `reviewed_rule_seed` と照合し、`phase-one-contract.json` 準拠のカードを返却

## セットアップ

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

## 環境変数（`.env`）

### Nebius Token Factory を使う場合（ハッカソン本番）
```env
MOCK_MODE=false
LLM_PROVIDER=nebius
NEBIUS_API_KEY=your_nebius_api_key
NEBIUS_MODEL=zai-org/GLM-5.3-Flash
NEBIUS_BASE_URL=https://api.tokenfactory.nebius.com/v1
```

### モックモード（フロントエンド結合開発用・APIキー不要）
```env
MOCK_MODE=true
```
※`phase-one-contract.json` の `example_ui_response` と完全一致する4件（PETボトル・飲料缶・食品トレイ・未識別）を返します。

## 起動・テスト

```bash
# テスト実行
.venv/bin/pytest -v

# サーバー起動
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## 主なエンドポイント
- `GET /health` — ヘルスチェック・現在のプロバイダとカタログバージョン確認
- `POST /api/v1/analyze` — 画像送信（`multipart/form-data`, `image`）→ 分別カードJSON返却
- `GET /api/v1/catalog/categories` — 中野区15カテゴリ定義一覧
- `GET /api/v1/catalog/items?q=...` — 中野区942品目カタログ検索
