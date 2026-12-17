/**
 * miero MCP Server
 *
 * Model Context Protocol サーバー。Claude.ai のカスタムコネクターとして接続し、
 * mieroのカレンダー・業務・請求データの読み書き、スクショやメールからの
 * 予定情報抽出を可能にする。
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractEventFromImage } from "@/lib/ai/extract-event";

// 日付→年度(4月はじまり)
function getFiscalYear(d: Date): number {
  const m = d.getMonth();
  const y = d.getFullYear();
  return m < 3 ? y - 1 : y;
}

// YYYY-MM-DD の日付計算 (タイムゾーンの影響を受けないよう UTC で扱う)
function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(`${s}T00:00:00Z`));
}

function addDays(s: string, n: number): string {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function diffDays(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000
  );
}

function todayInTokyo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
}

export function createMcpServer() {
  const server = new McpServer({
    name: "miero",
    version: "1.0.0",
  });

  // =============================================
  // 1. 顧客検索
  // =============================================
  server.registerTool(
    "search_customers",
    {
      title: "顧客検索",
      description:
        "顧客を名前・カナ・電話・担当者名などで検索する。法人・個人を統合して返す。",
      inputSchema: {
        keyword: z.string().describe("検索キーワード (名前・カナ・電話など)"),
        limit: z.number().optional().describe("最大件数 (デフォルト20)"),
      },
    },
    async ({ keyword, limit }) => {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("customers")
        .select(
          "id, type, display_name, display_name_kana, phone, email, prefecture, city, contact_last_name, contact_first_name"
        )
        .is("deleted_at", null)
        .or(
          `display_name.ilike.%${keyword}%,display_name_kana.ilike.%${keyword}%,phone.ilike.%${keyword}%,contact_last_name.ilike.%${keyword}%,contact_first_name.ilike.%${keyword}%`
        )
        .limit(limit ?? 20);

      if (error) {
        return {
          content: [{ type: "text", text: `検索エラー: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `${(data || []).length}件ヒット\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 2. 業務一覧
  // =============================================
  server.registerTool(
    "list_projects",
    {
      title: "業務一覧",
      description:
        "業務(案件)を一覧取得する。進行中/完了のフィルタ、顧客ID指定、キーワード検索に対応。",
      inputSchema: {
        status: z
          .enum(["進行中", "完了"])
          .optional()
          .describe("業務ステータス"),
        customer_id: z.string().optional().describe("顧客IDで絞込"),
        keyword: z
          .string()
          .optional()
          .describe("業務コード/業務名のキーワード"),
        limit: z.number().optional().describe("最大件数 (デフォルト50)"),
      },
    },
    async ({ status, customer_id, keyword, limit }) => {
      const supabase = createAdminClient();
      let query = supabase
        .from("projects")
        .select(
          "id, code, category, name, status, is_urgent, is_on_hold, customer_id, manager_id, start_date, end_date, fee_tax_excluded, location"
        )
        .order("code", { ascending: false })
        .limit(limit ?? 50);

      if (status) query = query.eq("status", status);
      if (customer_id) query = query.eq("customer_id", customer_id);
      if (keyword) {
        query = query.or(`code.ilike.%${keyword}%,name.ilike.%${keyword}%`);
      }

      const { data, error } = await query;
      if (error) {
        return {
          content: [{ type: "text", text: `取得エラー: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `${(data || []).length}件\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 3. 業務詳細
  // =============================================
  server.registerTool(
    "get_project",
    {
      title: "業務詳細取得",
      description:
        "業務ID指定で詳細情報を取得。顧客情報・担当社員・関連請求書も一括取得。",
      inputSchema: {
        project_id: z.string().describe("業務ID (UUID)"),
      },
    },
    async ({ project_id }) => {
      const supabase = createAdminClient();
      const [projectRes, invoicesRes] = await Promise.all([
        supabase.from("projects").select("*").eq("id", project_id).maybeSingle(),
        supabase
          .from("invoices")
          .select(
            "id, invoice_number, invoice_date, fee_tax_excluded, expenses, total_amount, is_accounting_registered, payment_received_date"
          )
          .eq("project_id", project_id)
          .is("deleted_at", null)
          .order("invoice_date", { ascending: false }),
      ]);

      if (projectRes.error || !projectRes.data) {
        return {
          content: [
            {
              type: "text",
              text: `業務が見つかりません: ${projectRes.error?.message ?? "not found"}`,
            },
          ],
          isError: true,
        };
      }

      const p = projectRes.data as { customer_id: string | null; manager_id: string | null };
      const [customerRes, managerRes] = await Promise.all([
        p.customer_id
          ? supabase.from("customers").select("*").eq("id", p.customer_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        p.manager_id
          ? supabase
              .from("employees")
              .select("id, name, email, role")
              .eq("id", p.manager_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                project: projectRes.data,
                customer: customerRes.data,
                manager: managerRes.data,
                invoices: invoicesRes.data || [],
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // =============================================
  // 4. カレンダー予定一覧
  // =============================================
  server.registerTool(
    "list_calendar_events",
    {
      title: "予定一覧取得",
      description:
        "指定期間のカレンダー予定を取得する。社員IDで絞込可能。",
      inputSchema: {
        from: z.string().describe("開始日 (YYYY-MM-DD)"),
        to: z.string().describe("終了日 (YYYY-MM-DD、両端含む)"),
        employee_id: z
          .string()
          .optional()
          .describe("社員IDで絞込 (未指定なら全員)"),
        limit: z.number().optional().describe("最大件数 (デフォルト100)"),
      },
    },
    async ({ from, to, employee_id, limit }) => {
      const supabase = createAdminClient();
      let query = supabase
        .from("calendar_events")
        .select(
          "id, title, description, start_date, start_time, end_date, end_time, all_day, is_completed, location, project_id, created_by"
        )
        .gte("start_date", from)
        .lte("start_date", to)
        .order("start_date")
        .order("start_time", { nullsFirst: true })
        .limit(limit ?? 100);

      if (employee_id) query = query.eq("created_by", employee_id);

      const { data, error } = await query;
      if (error) {
        return {
          content: [{ type: "text", text: `取得エラー: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `${(data || []).length}件\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 4b. 予定区分一覧 (create_calendar_event で使う category の選択肢)
  // =============================================
  server.registerTool(
    "list_event_categories",
    {
      title: "予定区分一覧",
      description:
        "予定の区分 (内業・外出・現場・会議・出張 など) の一覧を取得する。create_calendar_event の category パラメータに使う名前を確認できる。",
      inputSchema: {},
    },
    async () => {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("event_categories")
        .select("id, name")
        .order("sort_order");

      if (error) {
        return {
          content: [{ type: "text", text: `取得失敗: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `${(data || []).length}件の区分\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 5. 予定作成
  // =============================================
  server.registerTool(
    "create_calendar_event",
    {
      title: "予定作成",
      description:
        "カレンダーに予定を新規登録する。end_date/end_time は省略可(同日扱い)。category は内業/外出/現場/来客/出張/研修/会議/ごみ/休み/その他 から選択。list_event_categories で確認可。",
      inputSchema: {
        title: z.string().describe("予定のタイトル"),
        start_date: z.string().describe("開始日 YYYY-MM-DD"),
        start_time: z
          .string()
          .nullable()
          .optional()
          .describe("開始時刻 HH:mm (null可)"),
        end_date: z.string().nullable().optional().describe("終了日 YYYY-MM-DD"),
        end_time: z
          .string()
          .nullable()
          .optional()
          .describe("終了時刻 HH:mm (null可)"),
        all_day: z.boolean().optional().describe("終日予定か"),
        location: z.string().nullable().optional().describe("場所"),
        description: z.string().nullable().optional().describe("詳細・備考"),
        category: z
          .string()
          .nullable()
          .optional()
          .describe(
            "区分名 (内業/外出/現場/来客/出張/研修/会議/ごみ/休み/その他)。未指定ならその他扱い。"
          ),
        event_category_id: z
          .string()
          .nullable()
          .optional()
          .describe("区分ID (category の代わりに直接UUID指定したい場合のみ)"),
        created_by_employee_id: z
          .string()
          .optional()
          .describe("作成者の社員ID (未指定なら設定なし)"),
      },
    },
    async ({
      title,
      start_date,
      start_time,
      end_date,
      end_time,
      all_day,
      location,
      description,
      category,
      event_category_id,
      created_by_employee_id,
    }) => {
      const supabase = createAdminClient();

      // 区分: category 名が与えられていたら ID を引く
      let resolvedCategoryId = event_category_id || null;
      if (!resolvedCategoryId && category) {
        const { data: cat, error: catErr } = await supabase
          .from("event_categories")
          .select("id, name")
          .eq("name", category)
          .maybeSingle();
        if (catErr) {
          return {
            content: [{ type: "text", text: `区分検索失敗: ${catErr.message}` }],
            isError: true,
          };
        }
        if (!cat) {
          return {
            content: [
              {
                type: "text",
                text: `区分名「${category}」が見つかりません。list_event_categories で確認してください。`,
              },
            ],
            isError: true,
          };
        }
        resolvedCategoryId = cat.id;
      }

      const { data, error } = await supabase
        .from("calendar_events")
        .insert({
          title,
          start_date,
          start_time: start_time || null,
          end_date: end_date || null,
          end_time: end_time || null,
          all_day: all_day ?? false,
          location: location || null,
          description: description || null,
          event_category_id: resolvedCategoryId,
          created_by: created_by_employee_id || null,
        })
        .select(
          "id, title, start_date, start_time, end_date, end_time, event_category_id"
        )
        .single();

      if (error) {
        return {
          content: [{ type: "text", text: `作成失敗: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `予定を作成しました\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 5b. 予定更新 (完了チェック・日付変更など)
  // =============================================
  server.registerTool(
    "update_calendar_event",
    {
      title: "予定更新",
      description:
        "既存の予定を更新する。完了チェック(is_completed)や日付変更(持ち越し)に使う。指定した項目だけ変更する。start_date だけ変えて end_date を省略した場合、end_date は同じ日数だけ自動でずらす。",
      inputSchema: {
        event_id: z.string().describe("予定ID (UUID)"),
        is_completed: z.boolean().optional().describe("完了フラグ"),
        title: z.string().optional().describe("タイトル"),
        start_date: z.string().optional().describe("開始日 YYYY-MM-DD"),
        start_time: z
          .string()
          .nullable()
          .optional()
          .describe("開始時刻 HH:mm (null で時刻なし)"),
        end_date: z.string().nullable().optional().describe("終了日 YYYY-MM-DD"),
        end_time: z
          .string()
          .nullable()
          .optional()
          .describe("終了時刻 HH:mm (null で時刻なし)"),
        all_day: z.boolean().optional().describe("終日予定か"),
        location: z.string().nullable().optional().describe("場所"),
        description: z.string().nullable().optional().describe("詳細・備考"),
      },
    },
    async ({ event_id, ...fields }) => {
      const supabase = createAdminClient();
      const cols =
        "id, title, description, start_date, start_time, end_date, end_time, all_day, is_completed, location, created_by";

      const { data: before, error: getError } = await supabase
        .from("calendar_events")
        .select(cols)
        .eq("id", event_id)
        .maybeSingle();

      if (getError || !before) {
        return {
          content: [
            {
              type: "text",
              text: `予定が見つかりません: ${getError?.message ?? "not found"}`,
            },
          ],
          isError: true,
        };
      }

      const update: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        if (v !== undefined) update[k] = v;
      }

      if (Object.keys(update).length === 0) {
        return {
          content: [{ type: "text", text: "変更する項目が指定されていません" }],
          isError: true,
        };
      }

      if (update.start_date !== undefined && !isValidDate(update.start_date as string)) {
        return {
          content: [{ type: "text", text: "start_date は YYYY-MM-DD 形式で指定してください" }],
          isError: true,
        };
      }

      // 開始日だけ変えた場合は終了日も同じ日数ずらす
      const prev = before as { start_date: string; end_date: string | null };
      if (
        update.start_date !== undefined &&
        fields.end_date === undefined &&
        prev.end_date
      ) {
        const delta = diffDays(prev.start_date, update.start_date as string);
        update.end_date = addDays(prev.end_date, delta);
      }

      const { data: after, error } = await supabase
        .from("calendar_events")
        .update(update as never)
        .eq("id", event_id)
        .select(cols)
        .single();

      if (error) {
        return {
          content: [{ type: "text", text: `更新失敗: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `予定を更新しました\n\n${JSON.stringify({ before, after }, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 5c. 翌営業日
  // =============================================
  server.registerTool(
    "get_next_business_day",
    {
      title: "翌営業日取得",
      description:
        "指定日の翌営業日を返す。土日と勤怠カレンダーの休日を除く。社員IDを渡すとその社員の勤怠カレンダー、なければデフォルトのカレンダーを使う。",
      inputSchema: {
        date: z
          .string()
          .optional()
          .describe("基準日 YYYY-MM-DD。省略時は今日(日本時間)"),
        employee_id: z
          .string()
          .optional()
          .describe("社員ID。その社員の勤怠カレンダーで判定する"),
      },
    },
    async ({ date, employee_id }) => {
      const base = date || todayInTokyo();
      if (!isValidDate(base)) {
        return {
          content: [{ type: "text", text: "date は YYYY-MM-DD 形式で指定してください" }],
          isError: true,
        };
      }

      const supabase = createAdminClient();

      let calendarSetId: string | null = null;
      if (employee_id) {
        const { data: emp } = await supabase
          .from("employees")
          .select("work_calendar_set_id")
          .eq("id", employee_id)
          .maybeSingle();
        calendarSetId =
          (emp as { work_calendar_set_id: string | null } | null)?.work_calendar_set_id ?? null;
      }
      if (!calendarSetId) {
        const { data: def } = await supabase
          .from("work_calendar_sets")
          .select("id")
          .eq("is_default", true)
          .limit(1)
          .maybeSingle();
        calendarSetId = (def as { id: string } | null)?.id ?? null;
      }

      const searchEnd = addDays(base, 60);
      const holidays = new Map<string, string | null>();
      if (calendarSetId) {
        const { data } = await supabase
          .from("work_calendar_holidays")
          .select("holiday_date, holiday_name")
          .eq("calendar_set_id", calendarSetId)
          .gt("holiday_date", base)
          .lte("holiday_date", searchEnd);
        for (const h of (data || []) as { holiday_date: string; holiday_name: string | null }[]) {
          holidays.set(h.holiday_date, h.holiday_name);
        }
      }

      const skipped: { date: string; reason: string }[] = [];
      let d = addDays(base, 1);
      while (d <= searchEnd) {
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
        if (dow === 0 || dow === 6) {
          skipped.push({ date: d, reason: dow === 0 ? "日曜" : "土曜" });
        } else if (holidays.has(d)) {
          skipped.push({ date: d, reason: holidays.get(d) || "休日" });
        } else {
          break;
        }
        d = addDays(d, 1);
      }

      const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                base_date: base,
                next_business_day: d,
                weekday: weekdays[dow],
                calendar_set_id: calendarSetId,
                skipped,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // =============================================
  // 6. 請求書一覧
  // =============================================
  server.registerTool(
    "list_invoices",
    {
      title: "請求書一覧",
      description:
        "請求書を取得。年度(4月はじまり)/月/顧客IDで絞込可。入金済み/未入金フィルタも。",
      inputSchema: {
        fiscal_year: z
          .number()
          .optional()
          .describe("年度 (例: 2026 = 2026年4月〜2027年3月)"),
        month: z.number().optional().describe("月 1-12 (年度と組み合わせ)"),
        customer_id: z.string().optional().describe("顧客IDで絞込"),
        is_paid: z
          .boolean()
          .optional()
          .describe("入金済みで絞込。未指定なら全件"),
        limit: z.number().optional().describe("最大件数 (デフォルト100)"),
      },
    },
    async ({ fiscal_year, month, customer_id, is_paid, limit }) => {
      const supabase = createAdminClient();

      let fromDate: string | undefined;
      let toDate: string | undefined;

      if (fiscal_year !== undefined) {
        // 年度の期間を計算
        const fyStart = `${fiscal_year}-04-01`;
        const fyEnd = `${fiscal_year + 1}-03-31`;
        if (month !== undefined) {
          // 月指定あり
          const y = month >= 4 ? fiscal_year : fiscal_year + 1;
          const mm = String(month).padStart(2, "0");
          const lastDay = new Date(y, month, 0).getDate();
          fromDate = `${y}-${mm}-01`;
          toDate = `${y}-${mm}-${String(lastDay).padStart(2, "0")}`;
        } else {
          fromDate = fyStart;
          toDate = fyEnd;
        }
      }

      let query = supabase
        .from("invoices")
        .select(
          "id, invoice_number, project_id, invoice_date, recipient_customer_id, fee_tax_excluded, expenses, total_amount, is_accounting_registered, payment_received_date, notes"
        )
        .is("deleted_at", null)
        .order("invoice_date", { ascending: false })
        .limit(limit ?? 100);

      if (fromDate) query = query.gte("invoice_date", fromDate);
      if (toDate) query = query.lte("invoice_date", toDate);
      if (customer_id) query = query.eq("recipient_customer_id", customer_id);
      if (is_paid === true) query = query.not("payment_received_date", "is", null);
      if (is_paid === false) query = query.is("payment_received_date", null);

      const { data, error } = await query;
      if (error) {
        return {
          content: [{ type: "text", text: `取得エラー: ${error.message}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `${(data || []).length}件\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 7. 年度別請求サマリー
  // =============================================
  server.registerTool(
    "get_fiscal_year_summary",
    {
      title: "年度集計",
      description:
        "指定年度(4月はじまり)の請求件数・合計額・入金済み件数を集計する。省略時は当年度。",
      inputSchema: {
        fiscal_year: z
          .number()
          .optional()
          .describe("年度。省略時は当年度 (今日基準の4月はじまり)"),
      },
    },
    async ({ fiscal_year }) => {
      const fy = fiscal_year ?? getFiscalYear(new Date());
      const fyStart = `${fy}-04-01`;
      const fyEnd = `${fy + 1}-03-31`;

      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("invoices")
        .select(
          "id, invoice_date, fee_tax_excluded, expenses, total_amount, is_accounting_registered, payment_received_date"
        )
        .gte("invoice_date", fyStart)
        .lte("invoice_date", fyEnd)
        .is("deleted_at", null);

      if (error) {
        return {
          content: [{ type: "text", text: `集計エラー: ${error.message}` }],
          isError: true,
        };
      }

      const invoices = data || [];
      const totalFee = invoices.reduce(
        (s, i: { fee_tax_excluded: number }) => s + (i.fee_tax_excluded || 0),
        0
      );
      const totalExpenses = invoices.reduce(
        (s, i: { expenses: number }) => s + (i.expenses || 0),
        0
      );
      const totalAmount = invoices.reduce(
        (s, i: { total_amount: number }) => s + (i.total_amount || 0),
        0
      );
      const paidCount = invoices.filter(
        (i: { payment_received_date: string | null }) => !!i.payment_received_date
      ).length;
      const accountingRegisteredCount = invoices.filter(
        (i: { is_accounting_registered: boolean }) => i.is_accounting_registered
      ).length;

      // 月別
      const byMonth: Record<string, { count: number; total: number }> = {};
      for (const i of invoices as { invoice_date: string; total_amount: number }[]) {
        const d = new Date(i.invoice_date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (!byMonth[key]) byMonth[key] = { count: 0, total: 0 };
        byMonth[key].count += 1;
        byMonth[key].total += i.total_amount || 0;
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                fiscal_year: fy,
                period: { from: fyStart, to: fyEnd },
                summary: {
                  count: invoices.length,
                  total_fee_tax_excluded: totalFee,
                  total_expenses: totalExpenses,
                  total_amount: totalAmount,
                  paid_count: paidCount,
                  unpaid_count: invoices.length - paidCount,
                  accounting_registered_count: accountingRegisteredCount,
                },
                by_month: byMonth,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // =============================================
  // 8. テキスト(メール等)から予定情報抽出
  // =============================================
  server.registerTool(
    "extract_event_from_text",
    {
      title: "テキストから予定抽出",
      description:
        "メール本文や予約確認テキストから予定情報(タイトル・日時・場所)を構造化抽出する。Claude 自身で解釈するので抽出ロジックは呼び出し元が担当する指示。",
      inputSchema: {
        text: z.string().describe("解析対象のテキスト (メール本文など)"),
        today: z
          .string()
          .optional()
          .describe(
            "基準日 YYYY-MM-DD。相対日付(明日・来週)の解釈に使う。未指定なら呼び出し時の今日"
          ),
      },
    },
    async ({ text, today }) => {
      const base = today || new Date().toISOString().slice(0, 10);
      // 構造化抽出のガイドをプロンプトとして返す
      // (Claude 側がこの指示に従って自ら JSON を組み立て、create_calendar_event に渡す)
      return {
        content: [
          {
            type: "text",
            text: `以下のテキストから予定情報を抽出してください。
基準日: ${base} (相対日付はこの日を基準に絶対化)

抽出したら、create_calendar_event ツールで実際に登録してください。
不足情報は呼び出し元にフィードバックしてください。

--- テキスト ---
${text}`,
          },
        ],
      };
    }
  );

  // =============================================
  // 9. 画像から予定情報抽出
  // =============================================
  server.registerTool(
    "extract_event_from_image",
    {
      title: "画像から予定抽出",
      description:
        "航空券・新幹線チケット・会議案内メールのスクリーンショットから予定情報を Claude API で抽出する。",
      inputSchema: {
        image_base64: z.string().describe("画像の base64 (data: プレフィックスなし)"),
        media_type: z
          .enum(["image/png", "image/jpeg", "image/gif", "image/webp"])
          .describe("MIME type"),
      },
    },
    async ({ image_base64, media_type }) => {
      const result = await extractEventFromImage(image_base64, media_type);
      if (!result.success) {
        return {
          content: [
            { type: "text", text: `抽出失敗: ${result.error || "unknown"}` },
          ],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: "text",
            text: `${(result.events || []).length}件の予定を抽出しました。\n\n${JSON.stringify(result.events, null, 2)}\n\n抽出結果を使って create_calendar_event で登録してください。`,
          },
        ],
      };
    }
  );

  return server;
}
