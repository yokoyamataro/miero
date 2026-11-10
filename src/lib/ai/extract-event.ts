"use server";

import Anthropic from "@anthropic-ai/sdk";

// 抽出された予定情報
export interface ExtractedEvent {
  title: string | null;           // 件名・タイトル
  category: string | null;        // 区分推定 (航空券・会議・予約など)
  start_date: string | null;      // YYYY-MM-DD
  start_time: string | null;      // HH:mm
  end_date: string | null;        // YYYY-MM-DD
  end_time: string | null;        // HH:mm
  all_day: boolean;               // 終日かどうか
  location: string | null;        // 場所
  description: string | null;     // 詳細・備考
  confidence: "high" | "medium" | "low"; // 抽出の自信度
}

export interface ExtractEventResult {
  success: boolean;
  events?: ExtractedEvent[];
  rawResponse?: string;
  error?: string;
  // 使用トークン数 (コスト確認用)
  usage?: {
    input_tokens: number;
    output_tokens: number;
  };
}

/**
 * スクリーンショットから予定情報を抽出する (Claude API Vision)
 * 対応: 航空券・新幹線・会議案内メール・レストラン予約など
 *
 * @param imageBase64 画像の base64 (data URL プレフィックスなし)
 * @param mediaType 画像の MIME type
 */
export async function extractEventFromImage(
  imageBase64: string,
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"
): Promise<ExtractEventResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      error: "ANTHROPIC_API_KEY が設定されていません (.env.local に追加してください)",
    };
  }

  const client = new Anthropic({ apiKey });

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const systemPrompt = `あなたはスクリーンショットから予定情報を抽出するアシスタントです。
航空券・新幹線のチケット、会議案内メール、レストラン予約の確認メール、イベント告知などから、カレンダーに登録できる予定情報を抽出してください。

**ルール:**
- 日時はすべて日本時間として扱う
- 日付は YYYY-MM-DD、時刻は HH:mm (24時間制) で返す
- 不明な項目は null
- 1画像に複数予定がある場合 (例: 往復航空券) は、events 配列に複数要素を入れる
- category は「航空券」「新幹線」「会議」「予約」「イベント」などから適切なものを1語で
- 航空券なら location は「出発空港 → 到着空港 (便名)」形式
- 日付の「来週月曜」「明日」などの相対表現は、今日 (${todayStr}) を基準に絶対日付に変換
- 必ず JSON 形式のみを返す。説明文は不要

**出力フォーマット:**
{
  "events": [
    {
      "title": "文字列 or null",
      "category": "文字列 or null",
      "start_date": "YYYY-MM-DD or null",
      "start_time": "HH:mm or null",
      "end_date": "YYYY-MM-DD or null",
      "end_time": "HH:mm or null",
      "all_day": true/false,
      "location": "文字列 or null",
      "description": "文字列 or null",
      "confidence": "high" / "medium" / "low"
    }
  ]
}

予定情報が全く抽出できない場合は events を空配列 [] で返してください。`;

  try {
    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType,
                data: imageBase64,
              },
            },
            {
              type: "text",
              text: "このスクリーンショットから予定情報を抽出し、上記 JSON 形式で返してください。",
            },
          ],
        },
      ],
    });

    // テキストブロックを抽出
    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return {
        success: false,
        error: "AIからの応答にテキストが含まれていませんでした",
        usage: {
          input_tokens: response.usage.input_tokens,
          output_tokens: response.usage.output_tokens,
        },
      };
    }

    const rawText = textBlock.text.trim();

    // ```json ... ``` でラップされている場合を考慮して JSON 抽出
    const jsonMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) ?? [null, rawText];
    const jsonStr = (jsonMatch[1] || rawText).trim();

    let parsed: { events: ExtractedEvent[] };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      return {
        success: false,
        rawResponse: rawText,
        error: `JSONのパースに失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        usage: {
          input_tokens: response.usage.input_tokens,
          output_tokens: response.usage.output_tokens,
        },
      };
    }

    const events = Array.isArray(parsed.events) ? parsed.events : [];

    return {
      success: true,
      events,
      rawResponse: rawText,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
      },
    };
  } catch (error) {
    console.error("Error extracting event from image:", error);
    return {
      success: false,
      error: `Claude API呼び出しに失敗しました: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
