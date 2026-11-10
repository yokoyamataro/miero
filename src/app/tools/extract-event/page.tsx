import { ExtractEventPlayground } from "./playground";

export default function ExtractEventTestPage() {
  return (
    <main className="container mx-auto px-4 py-8 max-w-4xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-2">スクショから予定抽出 (試作)</h1>
        <p className="text-sm text-muted-foreground">
          航空券・メール・予約票などのスクリーンショットから、カレンダー予定に登録できる情報を AI
          で抽出します。精度の確認用ページです。
        </p>
      </header>
      <ExtractEventPlayground />
    </main>
  );
}
