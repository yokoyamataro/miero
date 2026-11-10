"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload, X, Clipboard } from "lucide-react";
import {
  extractEventFromImage,
  type ExtractedEvent,
  type ExtractEventResult,
} from "@/lib/ai/extract-event";

type SupportedMediaType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";
const SUPPORTED_TYPES: SupportedMediaType[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

function isSupportedType(t: string): t is SupportedMediaType {
  return (SUPPORTED_TYPES as string[]).includes(t);
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function ExtractEventPlayground() {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<SupportedMediaType | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [result, setResult] = useState<ExtractEventResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 画像読み込み共通処理
  const loadFile = useCallback(async (file: File) => {
    if (!isSupportedType(file.type)) {
      setResult({
        success: false,
        error: `未対応の画像形式です: ${file.type}。PNG/JPEG/GIF/WebP のみ`,
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setResult({
        success: false,
        error: "画像サイズが大きすぎます (5MB まで)",
      });
      return;
    }
    const b64 = await fileToBase64(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setMediaType(file.type);
    setBase64(b64);
    setResult(null);
  }, []);

  // ペースト対応
  useEffect(() => {
    const handler = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await loadFile(file);
            return;
          }
        }
      }
    };
    document.addEventListener("paste", handler);
    return () => document.removeEventListener("paste", handler);
  }, [loadFile]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await loadFile(file);
  };

  const handleExtract = async () => {
    if (!base64 || !mediaType) return;
    setIsExtracting(true);
    setResult(null);
    try {
      const r = await extractEventFromImage(base64, mediaType);
      setResult(r);
    } catch (e) {
      setResult({
        success: false,
        error: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleClear = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setBase64(null);
    setMediaType(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-6">
      {/* 入力エリア */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">画像入力</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4 mr-1" />
              画像を選ぶ
            </Button>
            <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
              <Clipboard className="h-3 w-3" />
              クリップボードから Ctrl+V 貼り付けも可
            </span>
            {previewUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                className="ml-auto"
              >
                <X className="h-4 w-4 mr-1" />
                クリア
              </Button>
            )}
          </div>

          {previewUrl && (
            <div className="border rounded-md p-2 bg-muted/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="プレビュー"
                className="max-w-full max-h-[400px] mx-auto"
              />
            </div>
          )}

          {base64 && (
            <Button
              type="button"
              onClick={handleExtract}
              disabled={isExtracting}
              className="w-full"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  抽出中... (2〜5秒)
                </>
              ) : (
                "AI で予定情報を抽出"
              )}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* 結果表示 */}
      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">抽出結果</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!result.success ? (
              <div className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded px-3 py-2">
                {result.error}
                {result.rawResponse && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs">
                      AI生応答を表示
                    </summary>
                    <pre className="text-xs whitespace-pre-wrap mt-2">
                      {result.rawResponse}
                    </pre>
                  </details>
                )}
              </div>
            ) : result.events && result.events.length > 0 ? (
              <div className="space-y-3">
                {result.events.map((ev, i) => (
                  <ExtractedEventCard key={i} ev={ev} index={i} />
                ))}
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">
                予定情報が抽出できませんでした
              </div>
            )}

            {result.usage && (
              <div className="text-xs text-muted-foreground border-t pt-3">
                トークン使用: 入力 {result.usage.input_tokens}, 出力{" "}
                {result.usage.output_tokens}
                {" / "}
                概算コスト: $
                {(
                  (result.usage.input_tokens * 3) / 1_000_000 +
                  (result.usage.output_tokens * 15) / 1_000_000
                ).toFixed(4)}
              </div>
            )}

            {result.rawResponse && result.success && (
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">
                  AI生応答を表示 (JSON)
                </summary>
                <pre className="whitespace-pre-wrap mt-2 bg-muted p-2 rounded">
                  {result.rawResponse}
                </pre>
              </details>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ExtractedEventCard({ ev, index }: { ev: ExtractedEvent; index: number }) {
  const confidenceColor =
    ev.confidence === "high"
      ? "bg-green-100 text-green-800"
      : ev.confidence === "medium"
        ? "bg-yellow-100 text-yellow-800"
        : "bg-red-100 text-red-800";

  const formatDateTime = (date: string | null, time: string | null) => {
    if (!date && !time) return "-";
    return `${date ?? "日付不明"} ${time ?? ""}`.trim();
  };

  return (
    <div className="border rounded-md p-4 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">#{index + 1}</span>
        {ev.category && (
          <Badge variant="outline" className="text-xs">
            {ev.category}
          </Badge>
        )}
        <Badge className={`${confidenceColor} text-xs`}>
          信頼度: {ev.confidence}
        </Badge>
        {ev.all_day && (
          <Badge variant="secondary" className="text-xs">
            終日
          </Badge>
        )}
      </div>
      <div className="font-semibold">{ev.title || "(タイトルなし)"}</div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
        <div>
          <span className="text-xs text-muted-foreground">開始:</span>{" "}
          <span className="tabular-nums">
            {formatDateTime(ev.start_date, ev.start_time)}
          </span>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">終了:</span>{" "}
          <span className="tabular-nums">
            {formatDateTime(ev.end_date, ev.end_time)}
          </span>
        </div>
        <div className="md:col-span-2">
          <span className="text-xs text-muted-foreground">場所:</span>{" "}
          {ev.location || "-"}
        </div>
        {ev.description && (
          <div className="md:col-span-2">
            <span className="text-xs text-muted-foreground">詳細:</span>
            <div className="whitespace-pre-wrap text-xs mt-1 bg-muted/30 p-2 rounded">
              {ev.description}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
