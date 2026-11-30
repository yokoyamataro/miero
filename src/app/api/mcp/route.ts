/**
 * MCP Server API Route
 *
 * POST /api/mcp - JSON-RPC リクエストを受信
 * GET  /api/mcp - SSE ストリーム
 * DELETE /api/mcp - セッション終了
 *
 * 認証: Authorization: Bearer <MCP_API_KEY>
 */

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/lib/mcp/create-server";

// Next.js エッジランタイムではなくNode.js ランタイムで実行 (Supabaseを使うため)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authenticate(req: Request): { ok: true } | { ok: false; status: number; body: string } {
  const expected = process.env.MCP_API_KEY;
  if (!expected) {
    return {
      ok: false,
      status: 500,
      body: JSON.stringify({ error: "MCP_API_KEY が設定されていません" }),
    };
  }

  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1];

  if (!token || token !== expected) {
    return {
      ok: false,
      status: 401,
      body: JSON.stringify({ error: "認証に失敗しました" }),
    };
  }

  return { ok: true };
}

async function handle(req: Request): Promise<Response> {
  const auth = authenticate(req);
  if (!auth.ok) {
    return new Response(auth.body, {
      status: auth.status,
      headers: { "content-type": "application/json" },
    });
  }

  // ステートレスモード: 1リクエストごとに新しい server + transport
  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    // sessionIdGenerator 未指定 = stateless
    // 単純な request/response パターンで動く
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // クリーンアップ
    try {
      await transport.close();
    } catch {
      // ignore
    }
    try {
      await server.close();
    } catch {
      // ignore
    }
  }
}

export async function POST(req: Request): Promise<Response> {
  return handle(req);
}

export async function GET(req: Request): Promise<Response> {
  return handle(req);
}

export async function DELETE(req: Request): Promise<Response> {
  return handle(req);
}
