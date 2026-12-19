# Cloud Chromium Browser

認証付きのクラウドChromiumブラウザーです。Node.js上でPlaywright管理の実Chromiumを起動し、Xvfb + x11vnc + noVNC/RFBで画面・マウス・キーボードをリアルタイム転送します。定期スクリーンショットを貼り替える方式ではありません。デスクトップおよびiPhone Safari向けのダークUI、URL入力シート、戻る・進む・更新、接続状態とエラー通知を備えています。

## 重要な制約

- 認証ユーザー、Expressセッション、ブラウザー状態はプロセスメモリー上にあります。**Renderは単一インスタンスで運用してください。**複数インスタンス・水平スケーリング・再起動後のログイン継続には、共有セッションストアとブラウザー操作の適切なルーティングが別途必要です。
- ブラウザープロファイルやダウンロードを永続化しません。Renderの永続ディスクには依存しません。セッション終了・アイドルタイムアウト・再起動でブラウザー状態は消えます。
- noVNC/RFBは画面と入力を運びますが**音声を転送しません**。WebRTC音声には別途、音声キャプチャ/RTP gateway、シグナリング、ICE/TURNなどの構築・運用が必要です（例: GStreamer WebRTCまたはJanusを分離配置）。このリポジトリでは未実装です。
- Renderの実ビルド・実デプロイは、接続済みのRender環境で別途確認してください。`render.yaml`はBlueprint設定であり、デプロイ成功を保証するものではありません。

## 主な構成

- Backend: Node.js 22、Express 5、TypeScript、Playwright、WebSocket (`ws`)
- Frontend: HTML/CSS/ブラウザー向けES modules。TypeScript backendは`dist/`へビルドし、フロントエンドコードは`public/js/`に分離
- Remote display/input: Xvfb、loopback限定x11vnc、認証済みWebSocket bridge、noVNC/RFB
- Deployment: Docker、Render Blueprint (`render.yaml`)、`/health` health check

`src/`がサーバー・ブラウザー管理・認証/SSRF機能、`public/`がUI、`tests/`がNode.js組込みテストランナー用の自動テストです。

## ローカル起動

Node.js 22とnpmが必要です。Linux環境では、Chromiumの画面を使うためDockerfileにあるXvfb、x11vnc、X11関連ライブラリーも必要です。

```bash
npm ci
cp .env.example .env
npm run typecheck
npm test
npm run dev
```

開発時の初期ユーザーは`demo` / `change-this-password-now`です。これは**ローカル開発専用**です。外部公開・Render環境では絶対に流用しないでください。ローカル開発サーバーは`http://localhost:3000`で起動します。OSや環境によっては`.env`を読み込むランチャーが別途必要です。通常の`npm run dev`はシェル環境変数を参照します。

本番用ビルドと起動:

```bash
npm ci
npm run build
npm start
```

## 環境変数

`.env.example`が一覧です。productionでは`SESSION_SECRET`と`AUTH_USERS_JSON`が必須です。

| 変数 | 用途 | 既定値 / 制約 |
| --- | --- | --- |
| `NODE_ENV` | 実行モード | Renderでは`production` |
| `PORT` | HTTP listener | `3000`。Renderから渡される値を使用 |
| `SESSION_SECRET` | Cookie署名用シークレット | 32文字以上の長いランダム値。productionでは必須 |
| `AUTH_USERS_JSON` | ユーザー名とパスワードのJSON object | productionでは必須。ユーザー1〜100名、ユーザー名1〜64文字、パスワード12〜256文字 |
| `MAX_BROWSER_SESSIONS` | 同時Chromiumセッション数上限 | `1`（1〜8）。小規模インスタンスは1を推奨 |
| `SESSION_IDLE_MINUTES` | ブラウザーセッションのアイドル期限 | `30`分（5〜240） |
| `BROWSER_VIEWPORT_WIDTH` / `BROWSER_VIEWPORT_HEIGHT` | リモートChromium viewport | `1280` x `800`。設定可能範囲はそれぞれ800〜1920、600〜1200 |
| `OUTBOUND_PROXY_PORT` | loopback限定の送信プロキシ | `8899` |
| `CHROMIUM_PATH` | 任意のChromium実行ファイル | 未指定時は`/usr/bin/chromium`があればそれを使い、なければPlaywright同梱版 |

ユーザーJSON例（実運用では例のパスワードを置き換えてください）:

```json
{"alice":"replace-with-a-long-unique-password"}
```

Render Dashboardでは`AUTH_USERS_JSON`にJSON全体を設定します。`SESSION_SECRET`は安全なランダム値を設定してください。`render.yaml`では自動生成を指定しています。初回認証後にセッションCookieとCSRFトークンが利用されます。サイトはHTTPSで公開してください。

## URL・ネットワーク安全策

- 遷移はHTTP/HTTPSだけで、宛先ポートは80/443のみです。URL内のユーザー名/パスワード、`file:`や`javascript:`等のスキームは拒否します。
- `localhost`、loopback、private、link-local、予約済み、metadataなど非公開/特殊用途IPへの接続を拒否します。DNS解決結果に非公開IPが一つでも含まれる場合も拒否します。
- Chromiumは外向き通信にloopback限定プロキシを使います。プロキシ側でも宛先を解決・検証し、検査したアドレスへ接続します。したがって、事前検査と実接続の間にDNS回答だけを差し替える攻撃（DNS rebinding）への防御を行います。
- ブラウザー画面用WebSocketと操作WebSocketはログイン済みセッションを検証し、Origin/CSRFトークンとセッション所有者を確認します。セッション数、メッセージサイズ、操作頻度にも上限があります。
- これはインターネット接続を許可するリモートブラウザーです。認証情報を安全に扱い、強いパスワードを配布し、公開範囲と利用者を管理してください。Render側のegress、メモリー、レート制限も運用者が監視してください。

## Docker / Render

### GitHubへの保存

GitHub CLIにログイン済みで、新しい非公開リポジトリを作る場合:

```bash
gh repo create cloud-chromium-browser --private --source=. --remote=github --push
```

既存リポジトリへアップロードする場合は、GitHub上で作成したrepositoryを`github` remoteとして追加し、`main`をpushします。`.env`、セッション情報、ユーザーの実パスワードはコミットしないでください（`.gitignore`で環境ファイルを除外しています）。

### Render Blueprint

1. GitHubにこのソース一式を保存し、Render DashboardでBlueprintを作成してリポジトリの`render.yaml`を選びます。
2. Renderのサービス環境変数で`AUTH_USERS_JSON`に独自の強固なアカウント情報を設定します。`SESSION_SECRET`はBlueprintで自動生成されます。ユーザー名・パスワードJSONの書式を確認し、開発用`demo`を使わないでください。
3. Docker image build後、`/health`が成功することを確認します。アプリはRender提供の`PORT`をlistenします。Health checkは未認証の`GET /health`です。
4. 初回デプロイ後、ログのChromiumバージョン、メモリー、Xvfb/x11vnc起動、ログインとWebSocket接続、外部HTTP/HTTPS閲覧を確認します。ブラウザーセッション上限は小規模環境では1から始めてください。
5. 単一インスタンスを維持します。Renderのインスタンス追加で複数プロセスにしないでください。現在のセッションストアはインスタンス間共有されません。

DockerfileはNode 22 Bookworm slim、Playwright互換Chromium、Xvfb、x11vnc、必要フォントを入れ、TypeScriptをコンパイルして`dist/src/server.js`を起動します。Renderでビルド時間・RAM・CPU・egressの条件はプランや実際のサイトで異なるため、選択したプラン上で負荷を確認してください。

### Dockerでローカル実行

```bash
docker build -t cloud-chromium-browser .
docker run --rm -p 3000:3000 \
  -e NODE_ENV=production \
  -e SESSION_SECRET="$(openssl rand -hex 32)" \
  -e 'AUTH_USERS_JSON={"alice":"replace-with-a-long-unique-password"}' \
  cloud-chromium-browser
```

## 検証コマンド

```bash
npm run typecheck
npm test
npm audit --audit-level=high
```

現時点の自動テストはセッション所有者分離、WebSocket Origin検証、ナビゲーション、HTTP/HTTPS制約、private/loopback/link-local/metadata拒否、公開IPの許可、Render実ブラウザー構成ファイルの存在を確認します。

## 依存バージョン参照

作成時に確認したnpm公開パッケージ情報: [Express](https://www.npmjs.com/package/express), [Playwright](https://www.npmjs.com/package/playwright), [noVNC](https://www.npmjs.com/package/@novnc/novnc)。実際に固定したバージョンは`package.json`と`package-lock.json`を正とします。
