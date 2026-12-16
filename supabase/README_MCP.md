# miero MCP サーバー セットアップ手順

miero を Claude.ai のカスタムコネクターとして接続し、カレンダー・業務・請求データの取得やメール・画像からの予定作成を Claude 内から行えるようにする手順。

## 1. API Key を生成して Vercel に設定

### 1-1. 強いランダムキーを生成

```bash
# Mac / Linux
openssl rand -base64 32

# Windows PowerShell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

出力例: `c3VwZXJfc2VjcmV0X2tleV9mb3JfbWllcm9fbWNwX3NlcnZlcg==`

### 1-2. Vercel プロジェクト設定に追加

1. https://vercel.com/dashboard → miero プロジェクト
2. **Settings** → **Environment Variables**
3. 以下2つを追加:
   - `MCP_API_KEY` = 上で生成したランダムキー
   - `ANTHROPIC_API_KEY` = Anthropic Console から取得したキー (画像抽出機能用)
4. Production / Preview / Development すべてにチェック
5. **Save** → **Redeploy**

### 1-3. ローカル .env.local にも追記

```
MCP_API_KEY=生成したキー
ANTHROPIC_API_KEY=sk-ant-xxx
```

## 2. Claude.ai にコネクター登録

Claude.ai (Pro/Team プラン必須):

1. Settings → **Connectors** → **Add Custom Connector**
2. フォーム入力:
   - **Name**: miero
   - **Description**: miero業務管理 (カレンダー・業務・請求)
   - **Remote MCP server URL**: `https://miero.vercel.app/api/mcp` (実際のVercel URLに置換)
   - **Authentication**: `Bearer` を選択
   - **API Key**: 上で生成した `MCP_API_KEY`
3. **Add** → **Enable**

## 3. 動作確認

Claude.ai で新しいチャットを開いて:

```
miero コネクターを使って、今月の請求状況を教えて
```

Claude が `get_fiscal_year_summary` や `list_invoices` を自動で呼び出すはず。

その他の試用例:

```
山田さんの案件を検索して

今週の予定一覧を見せて

明日15時から会議の予定を作って (タイトル: 顧客打合せ、場所: 本社)

[航空券メールのスクショを貼り付け]
これ予定にして
```

## 4. 提供されているツール一覧

| ツール | 内容 |
|---|---|
| `search_customers` | 顧客を名前/カナ/電話で検索 |
| `list_projects` | 業務一覧 (状態/顧客/キーワードで絞込) |
| `get_project` | 業務詳細 + 顧客 + 担当 + 関連請求書 |
| `list_calendar_events` | 期間指定で予定一覧 |
| `create_calendar_event` | 予定作成 |
| `update_calendar_event` | 予定更新 (完了チェック・日付の持ち越しなど) |
| `get_next_business_day` | 翌営業日 (土日・勤怠カレンダーの休日を除く) |
| `list_invoices` | 請求書一覧 (年度/月/顧客/入金状態で絞込) |
| `get_fiscal_year_summary` | 年度別の件数・合計額・入金状況 |
| `extract_event_from_text` | テキスト(メール等)から予定情報抽出の指示 |
| `extract_event_from_image` | スクショから予定情報を AI抽出 |

## 5. セキュリティ注意

**現在の実装は API Key 1本の単純認証**です。以下に注意:

- API Key を知っている人は **全データを RLS バイパスで** 読み書き可能
- 社員全員に配布するのではなく、自分専用として使うことを想定
- Key は Git に commit しない (`.env.local` に置き、`.gitignore` 済み)
- Vercel の環境変数経由で本番に渡す

**複数社員で使いたい場合** は OAuth 2.0 認証 (Supabase Auth 連携) への移行が必要です。

## 6. トラブルシューティング

### Claude.ai から接続できない

- Vercel の Logs で `/api/mcp` へのリクエストが来ているか確認
- `MCP_API_KEY` が Production に設定されているか再確認
- URL の末尾スラッシュ有無が影響するケースあり → `/api/mcp` と `/api/mcp/` 両方試す

### 401 Unauthorized

- Claude.ai 側で設定した API Key と Vercel 側の `MCP_API_KEY` が完全一致しているか確認 (改行やスペース混入注意)

### 500 エラー

- Vercel Logs で詳細確認
- `SUPABASE_SERVICE_ROLE_KEY` も Vercel に設定済みか確認 (admin client で必要)
