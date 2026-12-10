export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// 業務カテゴリ
export type ProjectCategory =
  | "A_Survey"
  | "B_Boundary"
  | "C_Registration"
  | "D_Inheritance"
  | "E_Corporate"
  | "F_Drone"
  | "N_Farmland"
  | "S_General"
  | "Z_Other";

// 業務ステータス
export type ProjectStatus = "進行中" | "完了";

// 社員権限
export type EmployeeRole = "admin" | "manager" | "staff";

// カテゴリ表示名マッピング
export const PROJECT_CATEGORY_LABELS: Record<ProjectCategory, string> = {
  A_Survey: "A:一般測量",
  B_Boundary: "B:境界測量",
  C_Registration: "C:不動産登記",
  D_Inheritance: "D:遺言・相続",
  E_Corporate: "E:法人関係",
  F_Drone: "F:ドローン",
  N_Farmland: "N:農地関係",
  S_General: "S:総務",
  Z_Other: "Z:その他",
};

// ステータスバッジカラー
export const PROJECT_STATUS_COLORS: Record<ProjectStatus, string> = {
  進行中: "bg-green-500 text-white",
  完了: "bg-red-500 text-white",
};

// ============================================
// Account (法人・組織)
// ============================================
export interface Account {
  id: string;
  company_name: string;
  company_name_kana: string | null;
  corporate_number: string | null;
  main_phone: string | null;
  fax: string | null;
  postal_code: string | null;
  prefecture: string | null;
  city: string | null;
  street: string | null;
  building: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AccountInsert {
  id?: string;
  company_name: string;
  company_name_kana?: string | null;
  corporate_number?: string | null;
  main_phone?: string | null;
  fax?: string | null;
  postal_code?: string | null;
  prefecture?: string | null;
  city?: string | null;
  street?: string | null;
  building?: string | null;
  industry?: string | null;
  notes?: string | null;
}

// ============================================
// Contact (顧客・担当者)
// ============================================
export interface Contact {
  id: string;
  account_id: string | null;
  last_name: string;
  first_name: string;
  last_name_kana: string | null;
  first_name_kana: string | null;
  birth_date: string | null;
  email: string | null;
  phone: string | null;
  postal_code: string | null;
  prefecture: string | null;
  city: string | null;
  street: string | null;
  building: string | null;
  department: string | null;
  position: string | null;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ContactInsert {
  id?: string;
  account_id?: string | null;
  last_name: string;
  first_name: string;
  last_name_kana?: string | null;
  first_name_kana?: string | null;
  birth_date?: string | null;
  email?: string | null;
  phone?: string | null;
  postal_code?: string | null;
  prefecture?: string | null;
  city?: string | null;
  street?: string | null;
  building?: string | null;
  department?: string | null;
  position?: string | null;
  is_primary?: boolean;
  notes?: string | null;
}

// 法人と担当者を含む型
export interface AccountWithContacts extends Account {
  contacts: Contact[];
}

// 連絡先と法人情報を含む型
export interface ContactWithAccount extends Contact {
  account: Account | null;
}

// 氏名のフルネームを取得するヘルパー
export function getContactFullName(contact: Contact): string {
  return `${contact.last_name} ${contact.first_name}`;
}

export function getContactFullNameKana(contact: Contact): string {
  if (!contact.last_name_kana || !contact.first_name_kana) return "";
  return `${contact.last_name_kana} ${contact.first_name_kana}`;
}

// 住所のフルアドレスを取得するヘルパー
export function getFullAddress(item: Account | Contact | Customer): string {
  const parts = [
    item.postal_code ? `〒${item.postal_code}` : null,
    item.prefecture,
    item.city,
    item.street,
    item.building,
  ].filter(Boolean);
  return parts.join(" ");
}

// ============================================
// Customer (統合顧客テーブル / Phase 3)
// accounts と contacts を統合した新しい顧客モデル。
// type カラムで 'corporate' / 'individual' を区別する。
// ============================================

export type CustomerType = "corporate" | "individual";

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  corporate: "法人",
  individual: "個人",
};

export interface Customer {
  id: string;
  type: CustomerType;

  // 共通属性
  display_name: string;
  display_name_kana: string | null;
  phone: string | null;
  email: string | null;
  postal_code: string | null;
  prefecture: string | null;
  city: string | null;
  street: string | null;
  building: string | null;
  notes: string | null;

  // 法人固有 (type='corporate' のみ)
  corporate_number: string | null;
  industry: string | null;
  fax: string | null;
  contact_last_name: string | null;
  contact_first_name: string | null;
  contact_last_name_kana: string | null;
  contact_first_name_kana: string | null;
  contact_department: string | null;
  contact_position: string | null;
  contact_phone: string | null;
  contact_email: string | null;

  // 個人固有 (type='individual' のみ)
  last_name: string | null;
  first_name: string | null;
  last_name_kana: string | null;
  first_name_kana: string | null;
  birth_date: string | null;

  // 旧テーブル追跡用
  legacy_account_id: string | null;
  legacy_contact_id: string | null;

  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CustomerInsert {
  id?: string;
  type: CustomerType;
  display_name: string;
  display_name_kana?: string | null;
  phone?: string | null;
  email?: string | null;
  postal_code?: string | null;
  prefecture?: string | null;
  city?: string | null;
  street?: string | null;
  building?: string | null;
  notes?: string | null;
  corporate_number?: string | null;
  industry?: string | null;
  fax?: string | null;
  contact_last_name?: string | null;
  contact_first_name?: string | null;
  contact_last_name_kana?: string | null;
  contact_first_name_kana?: string | null;
  contact_department?: string | null;
  contact_position?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  last_name?: string | null;
  first_name?: string | null;
  last_name_kana?: string | null;
  first_name_kana?: string | null;
  birth_date?: string | null;
}

// 顧客の表示名（宛名用：法人は社名、個人は姓名）
export function getCustomerDisplayName(customer: Customer): string {
  return customer.display_name;
}

// 顧客の担当者フルネーム（法人のみ）
export function getCustomerContactFullName(customer: Customer): string {
  if (customer.type !== "corporate") return "";
  const last = customer.contact_last_name || "";
  const first = customer.contact_first_name || "";
  return `${last} ${first}`.trim();
}

// ============================================
// Employee (社員)
// ============================================
export interface Employee {
  id: string;
  name: string;
  email: string;
  role: EmployeeRole;
  dropbox_base_path: string | null;
  work_calendar_set_id: string | null;  // 勤怠カレンダーセット
  created_at: string;
  updated_at: string;
}

// ============================================
// Project (業務)
// ============================================
export interface Project {
  id: string;
  code: string;
  category: ProjectCategory;
  name: string;
  status: ProjectStatus;
  is_urgent: boolean;
  is_on_hold: boolean;
  contact_id: string | null; // Phase 3-6で削除予定
  account_id: string | null; // Phase 3-6で削除予定
  customer_id: string | null; // 統合顧客 (customers.id)
  manager_id: string | null;
  start_date: string | null;
  end_date: string | null;
  fee_tax_excluded: number | null;
  location: string | null;
  location_detail: string | null;
  notes: string | null;
  main_folder_path: string | null;
  cad_folder_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectInsert {
  id?: string;
  code: string;
  category: ProjectCategory;
  name: string;
  status?: ProjectStatus;
  is_urgent?: boolean;
  is_on_hold?: boolean;
  contact_id?: string | null;
  account_id?: string | null;  // 法人顧客の場合はこちらを使用
  manager_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  fee_tax_excluded?: number | null;
  location?: string | null;
  location_detail?: string | null;
  notes?: string | null;
  main_folder_path?: string | null;
  cad_folder_path?: string | null;
}

// プロジェクト一覧用（JOINした結果）
export interface ProjectWithRelations extends Project {
  contact: ContactWithAccount | null;
  manager: Employee | null;
}

// ============================================
// Task (タスク)
// ============================================
export interface Task {
  id: string;
  project_id: string | null;  // null = 個人タスク（プロジェクトに紐づかない）
  title: string;
  description: string | null;
  is_completed: boolean;
  assigned_to: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TaskInsert {
  id?: string;
  project_id?: string | null;  // null = 個人タスク
  title: string;
  description?: string | null;
  is_completed?: boolean;
  assigned_to?: string | null;
  sort_order?: number;
}

// ============================================
// Task Template Set (タスクテンプレートセット)
// ============================================
export interface TaskTemplateSet {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface TaskTemplateSetInsert {
  id?: string;
  name: string;
}

export interface TaskTemplateItem {
  id: string;
  set_id: string;
  title: string;
  sort_order: number;
  created_at: string;
}

export interface TaskTemplateItemInsert {
  id?: string;
  set_id: string;
  title: string;
  sort_order?: number;
}

// セット + アイテム一覧を含む型
export interface TaskTemplateSetWithItems extends TaskTemplateSet {
  items: TaskTemplateItem[];
}


// ============================================
// Comment (コメント)
// ============================================
export interface Comment {
  id: string;
  project_id: string;
  author_id: string | null;
  author_name: string | null;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CommentInsert {
  id?: string;
  project_id: string;
  author_id?: string | null;
  author_name?: string | null;
  content: string;
}

// 作成者情報を含むコメント
export interface CommentWithAuthor extends Comment {
  author?: Employee | null;
}

// ============================================
// Comment Acknowledgement (コメント確認)
// ============================================
export interface CommentAcknowledgement {
  id: string;
  comment_id: string;
  employee_id: string;
  acknowledged_at: string;
}

export interface CommentAcknowledgementInsert {
  comment_id: string;
  employee_id: string;
}

// 確認者情報を含むコメント確認
export interface CommentAcknowledgementWithEmployee extends CommentAcknowledgement {
  employee: Employee;
}

// 確認情報を含むコメント
export interface CommentWithAcknowledgements extends Comment {
  acknowledgements: CommentAcknowledgementWithEmployee[];
}

// ============================================
// Related Projects (関連業務)
// ============================================
export interface RelatedProject {
  id: string;
  project_id: string;
  related_project_id: string;
  created_at: string;
}

// 関連業務（業務情報付き）
export interface RelatedProjectWithDetails {
  id: string;
  project: {
    id: string;
    code: string;
    name: string;
    category: ProjectCategory | null;
    status: ProjectStatus;
  };
}

// ============================================
// Event Category (イベント区分マスタ)
// ============================================
export interface EventCategory {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EventCategoryInsert {
  id?: string;
  name: string;
  color: string;
  sort_order?: number;
}

// デフォルトの区分色（新規作成時の選択肢 - 20種類）
export const DEFAULT_CATEGORY_COLORS = [
  // 青系
  "bg-blue-500",
  "bg-blue-300",
  "bg-indigo-500",
  "bg-sky-500",
  // 緑系
  "bg-green-500",
  "bg-green-300",
  "bg-teal-500",
  "bg-emerald-500",
  // 暖色系
  "bg-yellow-500",
  "bg-orange-500",
  "bg-red-500",
  "bg-pink-500",
  // 紫系
  "bg-purple-500",
  "bg-violet-500",
  "bg-fuchsia-500",
  // その他
  "bg-cyan-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-gray-500",
  "bg-slate-500",
];

// ============================================
// Calendar Event (カレンダーイベント)
// ============================================

// 繰り返しタイプ
export type RecurrenceType = "none" | "weekly" | "monthly" | "yearly";

// 繰り返しタイプの表示名
export const RECURRENCE_TYPE_LABELS: Record<RecurrenceType, string> = {
  none: "繰り返しなし",
  weekly: "毎週",
  monthly: "毎月",
  yearly: "毎年",
};

// 曜日の表示名（0=日曜〜6=土曜）
export const DAY_OF_WEEK_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

// 旧EventCategory型（後方互換のため残す）
export type EventCategoryLegacy =
  | "内業"
  | "来客"
  | "外出"
  | "現場"
  | "出張"
  | "勉強"
  | "登記"
  | "整備"
  | "休み"
  | "その他";

export const EVENT_CATEGORY_COLORS: Record<EventCategoryLegacy, string> = {
  内業: "bg-blue-500",
  来客: "bg-green-500",
  外出: "bg-yellow-500",
  現場: "bg-orange-500",
  出張: "bg-purple-500",
  勉強: "bg-indigo-500",
  登記: "bg-pink-500",
  整備: "bg-cyan-500",
  休み: "bg-gray-400",
  その他: "bg-slate-400",
};

// 通知タイミング（開始何分前）の選択肢
// null は「通知しない」
export const NOTIFY_MINUTES_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "通知なし" },
  { value: 0, label: "開始時刻" },
  { value: 5, label: "5分前" },
  { value: 10, label: "10分前" },
  { value: 15, label: "15分前" },
  { value: 30, label: "30分前" },
  { value: 60, label: "1時間前" },
  { value: 120, label: "2時間前" },
  { value: 1440, label: "1日前" },
];

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  category: EventCategoryLegacy; // 旧カラム（後方互換）
  event_category_id: string | null; // 新カラム（区分マスタへの参照）
  start_date: string;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  all_day: boolean;
  is_completed: boolean; // 完了フラグ
  location: string | null;
  map_url: string | null;
  project_id: string | null;
  task_id: string | null;
  created_by: string | null;
  // 通知
  notify_minutes_before: number | null;  // 通知タイミング（分）。null=通知なし
  // 繰り返し予定関連
  recurrence_type: RecurrenceType;
  recurrence_day_of_week: number | null;  // 0-6 (日-土) 毎週用
  recurrence_day_of_month: number | null; // 1-31 毎月用
  recurrence_month: number | null;        // 1-12 毎年用
  recurrence_group_id: string | null;     // 繰り返しグループID
  recurrence_end_date: string | null;     // 繰り返し終了日
  created_at: string;
  updated_at: string;
}

export interface CalendarEventInsert {
  id?: string;
  title: string;
  description?: string | null;
  category?: EventCategoryLegacy; // 旧カラム（後方互換）
  event_category_id?: string | null; // 新カラム（区分マスタへの参照）
  start_date: string;
  start_time?: string | null;
  end_date?: string | null;
  end_time?: string | null;
  all_day?: boolean;
  is_completed?: boolean; // 完了フラグ
  location?: string | null;
  map_url?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  created_by?: string | null;
  // 通知
  notify_minutes_before?: number | null;
  // 繰り返し予定関連
  recurrence_type?: RecurrenceType;
  recurrence_day_of_week?: number | null;
  recurrence_day_of_month?: number | null;
  recurrence_month?: number | null;
  recurrence_group_id?: string | null;
  recurrence_end_date?: string | null;
}

export interface CalendarEventParticipant {
  id: string;
  event_id: string;
  employee_id: string;
  created_at: string;
}

export interface CalendarEventParticipantInsert {
  event_id: string;
  employee_id: string;
}

// 参加者情報を含むイベント
export interface CalendarEventWithParticipants extends CalendarEvent {
  participants: Employee[];
  creator?: Employee | null;
  project?: Project | null;
  task?: Task | null;
  eventCategory?: EventCategory | null; // 区分マスタ情報
}

// ============================================
// 業務エリア（市町村）
// ============================================
export interface AreaGroup {
  name: string;
  areas: string[];
}

export const PROJECT_AREA_GROUPS: AreaGroup[] = [
  {
    name: "オホーツク",
    areas: [
      "斜里郡斜里町",
      "斜里郡清里町",
      "斜里郡小清水町",
      "北見市",
      "網走市",
      "紋別市",
      "網走郡美幌町",
      "網走郡大空町",
      "網走郡津別町",
      "常呂郡訓子府町",
      "常呂郡置戸町",
      "常呂郡佐呂間町",
      "紋別郡遠軽町",
      "紋別郡湧別町",
    ],
  },
  {
    name: "根室",
    areas: [
      "根室市",
      "野付郡別海町",
      "標津郡中標津町",
      "標津郡標津町",
      "目梨郡羅臼町",
    ],
  },
  {
    name: "釧路",
    areas: [
      "釧路市",
      "釧路郡釧路町",
      "厚岸郡厚岸町",
      "厚岸郡浜中町",
      "川上郡標茶町",
      "川上郡弟子屈町",
      "阿寒郡鶴居村",
      "白糠郡白糠町",
    ],
  },
  {
    name: "その他",
    areas: [
      "北海道内",
      "北海道外",
    ],
  },
];

// フラットな市町村リスト（選択肢用）
export const PROJECT_AREAS: string[] = PROJECT_AREA_GROUPS.flatMap(
  (group) => group.areas
);

// ============================================
// 業種マスタ（Industry）
// ============================================
export interface Industry {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface IndustryInsert {
  id?: string;
  name: string;
  sort_order?: number;
}

// ============================================
// Stakeholder Tag (関係者タグマスタ)
// ============================================
export interface StakeholderTag {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface StakeholderTagInsert {
  id?: string;
  name: string;
  color: string;
  sort_order?: number;
}

// ============================================
// Project Stakeholder (業務の関係者)
// ============================================
export interface ProjectStakeholder {
  id: string;
  project_id: string;
  contact_id: string;
  tag_id: string;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectStakeholderInsert {
  id?: string;
  project_id: string;
  contact_id: string;
  tag_id: string;
  note?: string | null;
}

// 関係者（連絡先・法人・タグ情報付き）
export interface ProjectStakeholderWithDetails extends ProjectStakeholder {
  contact: Contact;
  account: Account | null;
  tag: StakeholderTag;
}

// デフォルトの業種リスト
export const DEFAULT_INDUSTRIES = [
  "官公署",
  "建設業",
  "ハウスメーカー",
  "金融機関",
  "不動産業",
  "農協",
  "漁協",
  "農業",
  "漁業",
  "測量業",
  "土地家屋調査士",
  "司法書士",
  "その他",
];

// ============================================
// DocumentTemplate (文書テンプレート)
// ============================================
export interface DocumentTemplate {
  id: string;
  name: string;
  file_name: string;
  storage_path: string | null;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentTemplateInsert {
  id?: string;
  name: string;
  file_name: string;
  storage_path?: string | null;
  description?: string | null;
  sort_order?: number;
}

// ============================================
// BusinessEntity (事業主体)
// ============================================
export interface BusinessEntity {
  id: string;
  name: string;
  code: string; // Y, T, L
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BusinessEntityInsert {
  id?: string;
  name: string;
  code: string;
  sort_order?: number;
}

// ============================================
// Invoice (請求書)
// ============================================
export interface Invoice {
  id: string;
  invoice_number: string; // Y-A260001-01 形式
  project_id: string;
  business_entity_id: string;
  sequence_number: number;
  invoice_date: string;
  recipient_contact_id: string | null;
  recipient_account_id: string | null; // 担当者がいない法人の場合
  recipient_customer_id: string | null; // Phase 3: 統合顧客 (旧2本の後継)
  person_in_charge_id: string | null;
  fee_tax_excluded: number;
  expenses: number;
  total_amount: number;
  subtotal: number | null;
  tax_amount: number | null;
  tax_rate: number | null;
  pdf_path: string | null;
  notes: string | null;
  is_accounting_registered: boolean;
  is_payment_received: boolean;
  payment_received_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface InvoiceInsert {
  id?: string;
  invoice_number: string;
  project_id: string;
  business_entity_id: string;
  sequence_number?: number;
  invoice_date: string;
  recipient_contact_id?: string | null;
  recipient_account_id?: string | null;
  recipient_customer_id?: string | null;
  person_in_charge_id?: string | null;
  fee_tax_excluded?: number;
  expenses?: number;
  total_amount?: number;
  pdf_path?: string | null;
  notes?: string | null;
  is_accounting_registered?: boolean;
  is_payment_received?: boolean;
  payment_received_date?: string | null;
}

// 請求書（関連情報付き）
export interface InvoiceWithDetails extends Invoice {
  project: Project;
  businessEntity: BusinessEntity;
  recipientCustomer: Customer | null;
  personInCharge: Employee | null;
}

// ============================================
// Leave (休暇)
// ============================================
export type LeaveType =
  | "有給休暇（全日）"
  | "有給休暇（1/2日）"
  | "有給休暇（1/4日）"
  | "有給休暇（1/8日）"
  | "冬季休暇（全日）"
  | "冬季休暇（1/2日）"
  | "冬季休暇（1/4日）"
  | "冬季休暇（1/8日）"
  | "無給休暇（全日）"
  | "無給休暇（1/2日）"
  // 以下は過去データ表示用（新規申請では選択不可）
  | "有給休暇（午前）"
  | "有給休暇（午後）"
  | "冬季休暇（午前）"
  | "冬季休暇（午後）"
  | "無給休暇（午前）"
  | "無給休暇（午後）"
  | "その他";

export type LeaveStatus = "pending" | "approved" | "rejected";

// 新規申請で選択可能な休暇種類
export const LEAVE_TYPE_OPTIONS: LeaveType[] = [
  "有給休暇（全日）",
  "有給休暇（1/2日）",
  "有給休暇（1/4日）",
  "冬季休暇（全日）",
  "冬季休暇（1/2日）",
  "冬季休暇（1/4日）",
  "無給休暇（全日）",
  "無給休暇（1/2日）",
  "その他",
];

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  pending: "申請中",
  approved: "承認済",
  rejected: "差戻し",
};

export const LEAVE_STATUS_COLORS: Record<LeaveStatus, string> = {
  pending: "bg-yellow-500 text-white",
  approved: "bg-green-500 text-white",
  rejected: "bg-red-500 text-white",
};

export type LeaveEntryType = "grant" | "use";
export type LeaveCategory = "有給休暇" | "冬季休暇" | "無給休暇";

export const LEAVE_CATEGORY_OPTIONS: LeaveCategory[] = ["有給休暇", "冬季休暇"];

// 統合されたLeaveインターフェース（付与と使用を1つのテーブルで管理）
export interface Leave {
  id: string;
  employee_id: string;
  leave_date: string;              // 付与日 or 休暇日
  leave_type: LeaveType;
  adjustment: string | null;
  reason: string | null;           // 使用時の理由 or 付与時の備考
  status: LeaveStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  // 統合後の新カラム
  entry_type: LeaveEntryType;      // 'grant' = 付与, 'use' = 使用
  leave_category: LeaveCategory;   // '有給休暇', '冬季休暇', '無給休暇'
  days: number;                    // 付与: +, 使用: -
  expires_at: string | null;       // 有効期限（冬季休暇付与時のみ）
  granted_by: string | null;       // 付与者
  created_at: string;
  updated_at: string;
}

export interface LeaveInsert {
  id?: string;
  employee_id: string;
  leave_date: string;
  leave_type: LeaveType;
  adjustment?: string | null;
  reason?: string | null;
  status?: LeaveStatus;
  entry_type: LeaveEntryType;
  leave_category: LeaveCategory;
  days: number;
  expires_at?: string | null;
  granted_by?: string | null;
}

// 休暇（社員情報付き）
export interface LeaveWithEmployee extends Leave {
  employee: Employee | null;
  approver: Employee | null;
  granter: Employee | null;        // 付与者
}

// 社員ごとの残日数サマリー
export interface LeaveBalanceSummary {
  employee_id: string;
  employee_name: string;
  leave_category: LeaveCategory;
  total_granted: number;  // 付与合計
  total_used: number;     // 使用合計
  remaining: number;      // 残日数
}

// ============================================
// StandardTaskTemplate (標準業務)
// ============================================
export type StandardTaskStatus = "未着手" | "進行中" | "完了" | "不要";

export const STANDARD_TASK_STATUS_LABELS: Record<StandardTaskStatus, string> = {
  未着手: "未着手",
  進行中: "進行中",
  完了: "完了",
  不要: "不要",
};

export const STANDARD_TASK_STATUS_COLORS: Record<StandardTaskStatus, string> = {
  未着手: "bg-gray-200 text-gray-700",
  進行中: "bg-blue-500 text-white",
  完了: "bg-green-500 text-white",
  不要: "bg-gray-400 text-white",
};

// 標準業務テンプレート（マスター）
export interface StandardTaskTemplate {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

// 標準業務のTodo項目（マスター）
export interface StandardTaskItem {
  id: string;
  template_id: string;
  title: string;
  sort_order: number;
  created_at: string;
}

// テンプレートとアイテムを含む
export interface StandardTaskTemplateWithItems extends StandardTaskTemplate {
  items: StandardTaskItem[];
}

// プロジェクトに割り当てられた標準業務
export interface ProjectStandardTask {
  id: string;
  project_id: string;
  template_id: string;
  sort_order: number;
  created_at: string;
}

// プロジェクト標準業務の進捗
export interface ProjectStandardTaskProgress {
  id: string;
  project_standard_task_id: string;
  item_id: string;
  status: StandardTaskStatus;
  updated_at: string;
  updated_by: string | null;
}

// プロジェクトに割り当てられた標準業務（詳細付き）
export interface ProjectStandardTaskWithDetails extends ProjectStandardTask {
  template: StandardTaskTemplate;
  progress: {
    item: StandardTaskItem;
    status: StandardTaskStatus;
    updated_at: string | null;
  }[];
}

// ============================================
// InvoiceTemplate (請求書テンプレート - 業種別ひな形)
// ============================================
export interface InvoiceTemplate {
  id: string;
  name: string;                      // テンプレート名（例：土地測量用、登記用）
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceTemplateInsert {
  id?: string;
  name: string;
  sort_order?: number;
}

// ============================================
// InvoiceItemCategory (請求項目種別マスタ)
// ============================================
export interface InvoiceItemCategory {
  id: string;
  template_id: string;               // 所属するテンプレート
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItemCategoryInsert {
  id?: string;
  template_id: string;
  name: string;
  sort_order?: number;
}

// ============================================
// InvoiceItemTemplate (請求項目テンプレートマスタ)
// ============================================
export interface InvoiceItemTemplate {
  id: string;
  category_id: string;
  name: string;
  description: string | null;       // 社内向け説明
  default_unit: string | null;      // デフォルト単位（式、筆、件など）
  default_unit_price: number | null; // デフォルト単価
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItemTemplateInsert {
  id?: string;
  category_id: string;
  name: string;
  description?: string | null;
  default_unit?: string | null;
  default_unit_price?: number | null;
  sort_order?: number;
}

// テンプレートとカテゴリ情報を含む型
export interface InvoiceItemTemplateWithCategory extends InvoiceItemTemplate {
  category: InvoiceItemCategory;
}

// カテゴリとアイテム一覧を含む型
export interface InvoiceItemCategoryWithItems extends InvoiceItemCategory {
  items: InvoiceItemTemplate[];
}

// 請求書テンプレートとカテゴリ・アイテムを含む型
export interface InvoiceTemplateWithCategories extends InvoiceTemplate {
  categories: InvoiceItemCategoryWithItems[];
}

// ============================================
// InvoiceItem (請求書明細項目)
// ============================================

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  item_template_id: string | null;    // テンプレートから追加した場合
  category_name: string | null;       // カテゴリ名（スナップショット）
  name: string;                       // 項目名
  description: string | null;         // 説明・備考
  unit: string | null;                // 単位
  quantity: number;                   // 数量
  unit_price: number;                 // 単価
  amount: number;                     // 金額（quantity × unit_price）
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItemInsert {
  id?: string;
  invoice_id: string;
  item_template_id?: string | null;
  category_name?: string | null;
  name: string;
  description?: string | null;
  unit?: string | null;
  quantity?: number;
  unit_price?: number;
  amount?: number;
  sort_order?: number;
}

// 請求書（明細付き）
export interface InvoiceWithItems extends InvoiceWithDetails {
  items: InvoiceItem[];
  subtotal: number;
  tax_amount: number;
  tax_rate: number;
}

// ============================================
// WorkCalendarSet (勤怠カレンダーセット)
// ============================================
export interface WorkCalendarSet {
  id: string;
  name: string;                         // セット名（例: "本社標準", "パート勤務"）
  description: string | null;           // 説明
  is_default: boolean;                  // デフォルトセット
  created_at: string;
  updated_at: string;
}

export interface WorkCalendarSetInsert {
  id?: string;
  name: string;
  description?: string | null;
  is_default?: boolean;
}

// ============================================
// WorkCalendarHoliday (年間休日設定)
// ============================================
export interface WorkCalendarHoliday {
  id: string;
  calendar_set_id: string;
  fiscal_year: number;                  // 年度（例: 2025 = 2025/4/1～2026/3/31）
  holiday_date: string;                 // 休日の日付
  holiday_name: string | null;          // 休日名（例: "元日", "成人の日"）
  created_at: string;
}

export interface WorkCalendarHolidayInsert {
  id?: string;
  calendar_set_id: string;
  fiscal_year: number;
  holiday_date: string;
  holiday_name?: string | null;
}

// ============================================
// WorkCalendarMonthlyHours (月別勤務時間設定)
// ============================================
export interface WorkCalendarMonthlyHours {
  id: string;
  calendar_set_id: string;
  fiscal_year: number;                  // 年度
  month: number;                        // 月（1～12）
  work_start_time: string;              // 出勤時刻（例: "09:00"）
  work_end_time: string;                // 退勤時刻（例: "18:00"）
  break_minutes: number;                // 休憩時間（分）
  created_at: string;
  updated_at: string;
}

export interface WorkCalendarMonthlyHoursInsert {
  id?: string;
  calendar_set_id: string;
  fiscal_year: number;
  month: number;
  work_start_time?: string;
  work_end_time?: string;
  break_minutes?: number;
}

// カレンダーセット（休日と勤務時間付き）
export interface WorkCalendarSetWithDetails extends WorkCalendarSet {
  holidays: WorkCalendarHoliday[];
  monthlyHours: WorkCalendarMonthlyHours[];
}

// 年度から期間を取得するヘルパー
export function getFiscalYearRange(fiscalYear: number): { start: Date; end: Date } {
  return {
    start: new Date(fiscalYear, 3, 1),      // 4月1日
    end: new Date(fiscalYear + 1, 2, 31),   // 翌年3月31日
  };
}

// 日付から年度を取得するヘルパー
export function getFiscalYear(date: Date): number {
  const month = date.getMonth();
  const year = date.getFullYear();
  return month < 3 ? year - 1 : year; // 1-3月は前年度
}

// ============================================
// Manual (業務マニュアル)
// ============================================
export interface Manual {
  id: string;
  title: string;
  category: string | null;
  body: string;
  tags: string[];
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ManualInsert {
  id?: string;
  title: string;
  category?: string | null;
  body?: string;
  tags?: string[];
  is_published?: boolean;
  created_by?: string | null;
}

// マニュアル（作成者情報付き）
export interface ManualWithAuthor extends Manual {
  author: Employee | null;
}

// マニュアルのデフォルトカテゴリ（運用で増やせる）
export const DEFAULT_MANUAL_CATEGORIES = [
  "測量",
  "登記",
  "行政書士",
  "総務",
  "営業",
  "システム",
  "その他",
];

// ============================================
// Skill Map (スキルマップ)
// ============================================

// スキルレベル定義
export type SkillLevel = 0 | 1 | 2 | 3 | 4;

export interface SkillLevelDefinition {
  level: SkillLevel;
  label: string;
  description: string;
  color: string; // Tailwind color class
  bgColor: string;
}

export const SKILL_LEVELS: SkillLevelDefinition[] = [
  {
    level: 0,
    label: "未経験",
    description: "未経験・知識なし",
    color: "text-gray-500",
    bgColor: "bg-gray-100",
  },
  {
    level: 1,
    label: "指導付",
    description: "標準的な案件を、指導を受けながらできる",
    color: "text-red-700",
    bgColor: "bg-red-100",
  },
  {
    level: 2,
    label: "自立",
    description: "標準的な案件を、一人でできる",
    color: "text-yellow-800",
    bgColor: "bg-yellow-100",
  },
  {
    level: 3,
    label: "応用",
    description: "複雑・例外的な案件も、一人でできる",
    color: "text-green-800",
    bgColor: "bg-green-100",
  },
  {
    level: 4,
    label: "指導可",
    description: "人に教えられる・業務を改善できる",
    color: "text-blue-800",
    bgColor: "bg-blue-100",
  },
];

export interface SkillCategory {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SkillCategoryInsert {
  id?: string;
  name: string;
  description?: string | null;
  sort_order?: number;
}

export interface SkillItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SkillItemInsert {
  id?: string;
  category_id: string;
  name: string;
  description?: string | null;
  sort_order?: number;
}

export interface EmployeeSkill {
  employee_id: string;
  skill_item_id: string;
  level: SkillLevel;
  note: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface EmployeeSkillInsert {
  employee_id: string;
  skill_item_id: string;
  level: SkillLevel;
  note?: string | null;
  updated_by?: string | null;
}

// カテゴリ + 項目を含む型
export interface SkillCategoryWithItems extends SkillCategory {
  items: SkillItem[];
}

// ============================================
// Attendance (勤怠)
// ============================================

export type AttendanceStatus = "Work" | "PaidLeave" | "Absence" | "HolidayWork";

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  Work: "通常勤務",
  PaidLeave: "有給休暇",
  Absence: "欠勤",
  HolidayWork: "休日出勤",
};

export const ATTENDANCE_STATUS_COLORS: Record<AttendanceStatus, string> = {
  Work: "bg-gray-100 text-gray-700",
  PaidLeave: "bg-yellow-100 text-yellow-800",
  Absence: "bg-red-100 text-red-700",
  HolidayWork: "bg-purple-100 text-purple-700",
};

export interface AttendanceDaily {
  id: string;
  employee_id: string;
  date: string;
  clock_in: string | null;
  clock_out: string | null;
  break_minutes: number;
  status: AttendanceStatus;
  note: string | null;
  created_at: string;
}

// ============================================
// Payroll (給与管理)
// ============================================
export type EmploymentType = "役員" | "専従者" | "従業員";

export const EMPLOYMENT_TYPE_OPTIONS: EmploymentType[] = ["役員", "専従者", "従業員"];

export interface SalaryProfile {
  id: string;
  employee_id: string;
  employment_type: EmploymentType;
  affiliation: string | null;
  base_salary: number;
  hourly_rate: number;
  qualification_allowance: number;
  position_allowance: number;
  mobile_allowance: number;
  commute_allowance: number;
  car_allowance: number;
  family_allowance: number;
  health_insurance: number;
  long_term_care_insurance: number;
  child_support_fund: number;
  pension_insurance: number;
  employment_insurance_rate: number;
  income_tax_base: number;
  resident_tax: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalaryProfileWithEmployee extends SalaryProfile {
  employee: {
    id: string;
    name: string;
    role: string;
  } | null;
}

export interface Payslip {
  id: string;
  employee_id: string;
  year: number;
  month: number;
  payment_date: string | null;
  // 勤怠
  work_days: number;
  work_hours: number;
  overtime_hours: number;
  holiday_work_hours: number;
  late_night_overtime_hours: number;
  late_early_leave_hours: number;
  paid_leave_days: number;
  // 支給
  base_salary: number;
  overtime_pay: number;
  holiday_pay: number;
  family_allowance: number;
  qualification_allowance: number;
  position_allowance: number;
  mobile_allowance: number;
  commute_allowance: number;
  car_allowance: number;
  late_early_leave_deduction: number;
  // 控除
  health_insurance: number;
  long_term_care_insurance: number;
  child_support_fund: number;
  pension_insurance: number;
  employment_insurance: number;
  income_tax: number;
  resident_tax: number;
  // 計算
  taxable_income: number;
  year_end_adjustment: number;
  gross_pay: number;
  total_deductions: number;
  net_pay: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayslipWithEmployee extends Payslip {
  employee: {
    id: string;
    name: string;
    role: string;
  } | null;
}
