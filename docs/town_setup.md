# みんなの街（Googleスプレッドシート共有）設定状況

既存ゲーム（おてんきプランター / SEIGA）と同じ **`clasp` ＋ スタンドアロン Apps Script ＋ 自動スプレッドシート作成** 方式でプロジェクトを作成・デプロイ済みです。

- **Apps Script エディタ**: https://script.google.com/d/1YXsnKwxEA5rODfLZeL_D46PRdcngtISsuS9vFtFfmJpjm9JSKoZdSwym/edit
- **デプロイ済みウェブアプリ URL**: `https://script.google.com/macros/s/AKfycbylMmS7d0ormc_Z5dqIzH8VtYc9UhY7hKibJ47sw_eKVQJZGk84ch_zDK8TOEv7kosZ/exec`
- **ソース**: [gas/Code.gs](../gas/Code.gs) / [gas/appsscript.json](../gas/appsscript.json)
- **フロント連携**: [js/town.js](../js/town.js) の `DEFAULT_TOWN_API` に設定済み（初回承認完了前は自動でローカルの街へフォールバックします）

## あと1回だけの初回承認（約30秒）

1. 上記 **Apps Script エディタ** を開く
2. 関数プルダウンで **`setup`** を選んで **「実行」** → 権限を許可
   - 専用スプレッドシート **「匠の家づくり — みんなの街 管理表」** が自動作成され、`town_plots` シートに初期住人8軒が登録されます
3. まだウェブアプリが開かない場合は、右上の **「デプロイ」→「デプロイを管理」** でアクセスできるユーザーを **「全員」** に確認・再保存してください
