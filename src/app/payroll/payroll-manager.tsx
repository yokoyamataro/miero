"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Wallet, Pencil, Plus } from "lucide-react";
import {
  type SalaryProfileWithEmployee,
  type PayslipWithEmployee,
  type SalaryProfile,
  type Payslip,
  type EmploymentType,
  EMPLOYMENT_TYPE_OPTIONS,
} from "@/types/database";
import {
  upsertSalaryProfile,
  upsertPayslip,
  prefillPayslipFromProfile,
} from "./actions";

interface Props {
  initialProfiles: SalaryProfileWithEmployee[];
  initialPayslips: PayslipWithEmployee[];
  employees: { id: string; name: string; role: string }[];
  initialYear: number;
  initialMonth: number;
}

const yen = (n: number) => `${n.toLocaleString()}円`;

// 空の基本情報
function emptyProfile(employee_id: string): Omit<SalaryProfile, "id" | "created_at" | "updated_at"> {
  return {
    employee_id,
    employment_type: "従業員",
    affiliation: "",
    base_salary: 0,
    hourly_rate: 0,
    qualification_allowance: 0,
    position_allowance: 0,
    mobile_allowance: 0,
    commute_allowance: 0,
    car_allowance: 0,
    family_allowance: 0,
    health_insurance: 0,
    long_term_care_insurance: 0,
    child_support_fund: 0,
    pension_insurance: 0,
    employment_insurance_rate: 0,
    income_tax_base: 0,
    resident_tax: 0,
    notes: "",
  };
}

// 空の給与明細
function emptyPayslip(
  employee_id: string,
  year: number,
  month: number
): Omit<Payslip, "id" | "created_at" | "updated_at"> {
  return {
    employee_id,
    year,
    month,
    payment_date: null,
    work_days: 0,
    work_hours: 0,
    overtime_hours: 0,
    holiday_work_hours: 0,
    late_night_overtime_hours: 0,
    late_early_leave_hours: 0,
    paid_leave_days: 0,
    base_salary: 0,
    overtime_pay: 0,
    holiday_pay: 0,
    family_allowance: 0,
    qualification_allowance: 0,
    position_allowance: 0,
    mobile_allowance: 0,
    commute_allowance: 0,
    car_allowance: 0,
    late_early_leave_deduction: 0,
    health_insurance: 0,
    long_term_care_insurance: 0,
    child_support_fund: 0,
    pension_insurance: 0,
    employment_insurance: 0,
    income_tax: 0,
    resident_tax: 0,
    taxable_income: 0,
    year_end_adjustment: 0,
    gross_pay: 0,
    total_deductions: 0,
    net_pay: 0,
    notes: "",
  };
}

export function PayrollManager({
  initialProfiles,
  initialPayslips,
  employees,
  initialYear,
  initialMonth,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);

  // 社員ID → profile のマップ
  const profileMap = useMemo(() => {
    const m: Record<string, SalaryProfileWithEmployee> = {};
    for (const p of initialProfiles) m[p.employee_id] = p;
    return m;
  }, [initialProfiles]);

  // 社員ID → payslip のマップ
  const payslipMap = useMemo(() => {
    const m: Record<string, PayslipWithEmployee> = {};
    for (const p of initialPayslips) m[p.employee_id] = p;
    return m;
  }, [initialPayslips]);

  // 編集ダイアログ
  const [editProfile, setEditProfile] = useState<Omit<SalaryProfile, "id" | "created_at" | "updated_at"> | null>(null);
  const [editPayslip, setEditPayslip] = useState<Omit<Payslip, "id" | "created_at" | "updated_at"> | null>(null);
  const [editEmployeeName, setEditEmployeeName] = useState("");

  // 年月変更 → ページリフレッシュ
  const handleYearMonthChange = (y: number, m: number) => {
    setYear(y);
    setMonth(m);
    router.push(`/payroll?year=${y}&month=${m}`);
  };

  // 基本情報編集開始
  const startEditProfile = (employeeId: string, name: string) => {
    const existing = profileMap[employeeId];
    setEditEmployeeName(name);
    if (existing) {
      const { id, created_at, updated_at, employee, ...rest } = existing;
      setEditProfile(rest);
    } else {
      setEditProfile(emptyProfile(employeeId));
    }
  };

  // 基本情報保存
  const saveProfile = () => {
    if (!editProfile) return;
    startTransition(async () => {
      const r = await upsertSalaryProfile(editProfile);
      if (r.success) {
        setEditProfile(null);
        router.refresh();
      } else {
        alert(r.error);
      }
    });
  };

  // 給与明細編集開始 (新規 or 既存)
  const startEditPayslip = async (employeeId: string, name: string) => {
    const existing = payslipMap[employeeId];
    setEditEmployeeName(name);
    if (existing) {
      const { id, created_at, updated_at, employee, ...rest } = existing;
      setEditPayslip(rest);
    } else {
      // 基本情報からプリフィル
      const prefill = await prefillPayslipFromProfile(employeeId);
      setEditPayslip({
        ...emptyPayslip(employeeId, year, month),
        ...(prefill || {}),
      });
    }
  };

  // 給与明細保存
  const savePayslip = () => {
    if (!editPayslip) return;
    // 自動計算: 支給総額, 控除総額, 差引
    const gross =
      editPayslip.base_salary +
      editPayslip.overtime_pay +
      editPayslip.holiday_pay +
      editPayslip.family_allowance +
      editPayslip.qualification_allowance +
      editPayslip.position_allowance +
      editPayslip.mobile_allowance +
      editPayslip.commute_allowance +
      editPayslip.car_allowance -
      editPayslip.late_early_leave_deduction;
    const totalDed =
      editPayslip.health_insurance +
      editPayslip.long_term_care_insurance +
      editPayslip.child_support_fund +
      editPayslip.pension_insurance +
      editPayslip.employment_insurance +
      editPayslip.income_tax +
      editPayslip.resident_tax;
    const net = gross - totalDed;

    const updated = {
      ...editPayslip,
      gross_pay: gross,
      total_deductions: totalDed,
      net_pay: net,
    };

    startTransition(async () => {
      const r = await upsertPayslip(updated);
      if (r.success) {
        setEditPayslip(null);
        router.refresh();
      } else {
        alert(r.error);
      }
    });
  };

  return (
    <div className={`space-y-6 ${isPending ? "opacity-50" : ""}`}>
      {/* ヘッダー */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Wallet className="h-6 w-6" />
          <h1 className="text-2xl font-bold">給与管理</h1>
        </div>
      </div>

      <Tabs defaultValue="profiles" className="w-full">
        <TabsList>
          <TabsTrigger value="profiles">基本情報</TabsTrigger>
          <TabsTrigger value="payslips">月次給与明細</TabsTrigger>
        </TabsList>

        {/* 基本情報タブ */}
        <TabsContent value="profiles" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">社員別 基本情報</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>社員名</TableHead>
                    <TableHead>雇用形態</TableHead>
                    <TableHead>所属</TableHead>
                    <TableHead className="text-right">基本給/報酬</TableHead>
                    <TableHead className="text-right">社保計</TableHead>
                    <TableHead className="text-right">住民税</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => {
                    const p = profileMap[emp.id];
                    const socInsTotal = p
                      ? p.health_insurance +
                        p.long_term_care_insurance +
                        p.child_support_fund +
                        p.pension_insurance
                      : 0;
                    return (
                      <TableRow key={emp.id}>
                        <TableCell className="font-medium">{emp.name}</TableCell>
                        <TableCell>
                          {p ? (
                            <Badge variant="outline">{p.employment_type}</Badge>
                          ) : (
                            <span className="text-muted-foreground text-xs">未登録</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">{p?.affiliation || "-"}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p ? yen(p.base_salary) : "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p ? yen(socInsTotal) : "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p ? yen(p.resident_tax) : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditProfile(emp.id, emp.name)}
                          >
                            {p ? (
                              <>
                                <Pencil className="h-3 w-3 mr-1" />
                                編集
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3 mr-1" />
                                登録
                              </>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 月次給与明細タブ */}
        <TabsContent value="payslips" className="mt-4 space-y-4">
          {/* 年月セレクタ */}
          <div className="flex items-center gap-3">
            <Select value={String(year)} onValueChange={(v) => handleYearMonthChange(parseInt(v, 10), month)}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 2 + i).map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}年
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={String(month)} onValueChange={(v) => handleYearMonthChange(year, parseInt(v, 10))}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {m}月
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {year}年{month}月 給与明細
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>社員名</TableHead>
                    <TableHead className="text-right">支給総額</TableHead>
                    <TableHead className="text-right">控除総額</TableHead>
                    <TableHead className="text-right">差引支給額</TableHead>
                    <TableHead>支払日</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => {
                    const slip = payslipMap[emp.id];
                    return (
                      <TableRow key={emp.id}>
                        <TableCell className="font-medium">{emp.name}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {slip ? yen(slip.gross_pay) : "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {slip ? yen(slip.total_deductions) : "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-bold">
                          {slip ? yen(slip.net_pay) : "-"}
                        </TableCell>
                        <TableCell className="text-sm">{slip?.payment_date || "-"}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEditPayslip(emp.id, emp.name)}
                          >
                            {slip ? (
                              <>
                                <Pencil className="h-3 w-3 mr-1" />
                                編集
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3 mr-1" />
                                作成
                              </>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* 基本情報 編集ダイアログ */}
      <Dialog open={!!editProfile} onOpenChange={(open) => !open && setEditProfile(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editEmployeeName} - 基本情報</DialogTitle>
          </DialogHeader>
          {editProfile && (
            <ProfileEditForm profile={editProfile} onChange={setEditProfile} />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditProfile(null)}>
              キャンセル
            </Button>
            <Button onClick={saveProfile} disabled={isPending}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 給与明細 編集ダイアログ */}
      <Dialog open={!!editPayslip} onOpenChange={(open) => !open && setEditPayslip(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editEmployeeName} - {year}年{month}月 給与明細
            </DialogTitle>
          </DialogHeader>
          {editPayslip && (
            <PayslipEditForm payslip={editPayslip} onChange={setEditPayslip} />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPayslip(null)}>
              キャンセル
            </Button>
            <Button onClick={savePayslip} disabled={isPending}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============================================
// 基本情報 編集フォーム
// ============================================
function ProfileEditForm({
  profile,
  onChange,
}: {
  profile: Omit<SalaryProfile, "id" | "created_at" | "updated_at">;
  onChange: (p: Omit<SalaryProfile, "id" | "created_at" | "updated_at">) => void;
}) {
  const set = <K extends keyof typeof profile>(key: K, value: (typeof profile)[K]) =>
    onChange({ ...profile, [key]: value });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>雇用形態</Label>
          <Select
            value={profile.employment_type}
            onValueChange={(v) => set("employment_type", v as EmploymentType)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EMPLOYMENT_TYPE_OPTIONS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>所属</Label>
          <Input
            value={profile.affiliation || ""}
            onChange={(e) => set("affiliation", e.target.value)}
          />
        </div>
      </div>

      <FieldGroup title="支給 (月固定)">
        <NumField label="基本給/役員報酬/専従者給与" value={profile.base_salary} onChange={(v) => set("base_salary", v)} />
        <NumField label="時給換算 (従業員のみ)" value={profile.hourly_rate} onChange={(v) => set("hourly_rate", v)} step="1" />
        <NumField label="資格手当" value={profile.qualification_allowance} onChange={(v) => set("qualification_allowance", v)} />
        <NumField label="役職手当" value={profile.position_allowance} onChange={(v) => set("position_allowance", v)} />
        <NumField label="私用携帯補助手当" value={profile.mobile_allowance} onChange={(v) => set("mobile_allowance", v)} />
        <NumField label="通勤手当" value={profile.commute_allowance} onChange={(v) => set("commute_allowance", v)} />
        <NumField label="自家用車使用手当" value={profile.car_allowance} onChange={(v) => set("car_allowance", v)} />
        <NumField label="家族手当" value={profile.family_allowance} onChange={(v) => set("family_allowance", v)} />
      </FieldGroup>

      <FieldGroup title="控除 (月固定)">
        <NumField label="健康保険料" value={profile.health_insurance} onChange={(v) => set("health_insurance", v)} />
        <NumField label="介護保険料" value={profile.long_term_care_insurance} onChange={(v) => set("long_term_care_insurance", v)} />
        <NumField label="子育て支援金" value={profile.child_support_fund} onChange={(v) => set("child_support_fund", v)} />
        <NumField label="厚生年金保険料" value={profile.pension_insurance} onChange={(v) => set("pension_insurance", v)} />
        <NumField
          label="雇用保険料率 (例: 0.0055)"
          value={profile.employment_insurance_rate}
          onChange={(v) => set("employment_insurance_rate", v)}
          step="0.00001"
        />
        <NumField label="所得税 基準値" value={profile.income_tax_base} onChange={(v) => set("income_tax_base", v)} />
        <NumField label="住民税" value={profile.resident_tax} onChange={(v) => set("resident_tax", v)} />
      </FieldGroup>

      <div>
        <Label>備考</Label>
        <Textarea
          value={profile.notes || ""}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="例: 令和7年3月改定、20等級"
          rows={2}
        />
      </div>
    </div>
  );
}

// ============================================
// 給与明細 編集フォーム
// ============================================
function PayslipEditForm({
  payslip,
  onChange,
}: {
  payslip: Omit<Payslip, "id" | "created_at" | "updated_at">;
  onChange: (p: Omit<Payslip, "id" | "created_at" | "updated_at">) => void;
}) {
  const set = <K extends keyof typeof payslip>(key: K, value: (typeof payslip)[K]) =>
    onChange({ ...payslip, [key]: value });

  // リアルタイム集計表示用
  const gross =
    payslip.base_salary +
    payslip.overtime_pay +
    payslip.holiday_pay +
    payslip.family_allowance +
    payslip.qualification_allowance +
    payslip.position_allowance +
    payslip.mobile_allowance +
    payslip.commute_allowance +
    payslip.car_allowance -
    payslip.late_early_leave_deduction;
  const totalDed =
    payslip.health_insurance +
    payslip.long_term_care_insurance +
    payslip.child_support_fund +
    payslip.pension_insurance +
    payslip.employment_insurance +
    payslip.income_tax +
    payslip.resident_tax;
  const net = gross - totalDed;

  return (
    <div className="space-y-4">
      <div>
        <Label>支払日</Label>
        <Input
          type="date"
          value={payslip.payment_date || ""}
          onChange={(e) => set("payment_date", e.target.value || null)}
        />
      </div>

      <FieldGroup title="勤怠">
        <NumField label="出勤日数" value={payslip.work_days} onChange={(v) => set("work_days", v)} step="0.5" />
        <NumField label="労働時間" value={payslip.work_hours} onChange={(v) => set("work_hours", v)} step="0.25" />
        <NumField label="残業時間" value={payslip.overtime_hours} onChange={(v) => set("overtime_hours", v)} step="0.25" />
        <NumField label="休日出勤" value={payslip.holiday_work_hours} onChange={(v) => set("holiday_work_hours", v)} step="0.25" />
        <NumField label="深夜残業" value={payslip.late_night_overtime_hours} onChange={(v) => set("late_night_overtime_hours", v)} step="0.25" />
        <NumField label="遅刻早退欠勤時間" value={payslip.late_early_leave_hours} onChange={(v) => set("late_early_leave_hours", v)} step="0.25" />
        <NumField label="有給使用日数" value={payslip.paid_leave_days} onChange={(v) => set("paid_leave_days", v)} step="0.125" />
      </FieldGroup>

      <FieldGroup title="支給">
        <NumField label="基本給/役員報酬/専従者給与" value={payslip.base_salary} onChange={(v) => set("base_salary", v)} />
        <NumField label="残業手当" value={payslip.overtime_pay} onChange={(v) => set("overtime_pay", v)} />
        <NumField label="休日手当" value={payslip.holiday_pay} onChange={(v) => set("holiday_pay", v)} />
        <NumField label="家族手当" value={payslip.family_allowance} onChange={(v) => set("family_allowance", v)} />
        <NumField label="資格手当" value={payslip.qualification_allowance} onChange={(v) => set("qualification_allowance", v)} />
        <NumField label="役職手当" value={payslip.position_allowance} onChange={(v) => set("position_allowance", v)} />
        <NumField label="私用携帯補助手当" value={payslip.mobile_allowance} onChange={(v) => set("mobile_allowance", v)} />
        <NumField label="通勤手当" value={payslip.commute_allowance} onChange={(v) => set("commute_allowance", v)} />
        <NumField label="自家用車使用手当" value={payslip.car_allowance} onChange={(v) => set("car_allowance", v)} />
        <NumField label="▲遅刻早退欠勤" value={payslip.late_early_leave_deduction} onChange={(v) => set("late_early_leave_deduction", v)} />
      </FieldGroup>

      <FieldGroup title="控除">
        <NumField label="健康保険" value={payslip.health_insurance} onChange={(v) => set("health_insurance", v)} />
        <NumField label="介護保険" value={payslip.long_term_care_insurance} onChange={(v) => set("long_term_care_insurance", v)} />
        <NumField label="子育て支援金" value={payslip.child_support_fund} onChange={(v) => set("child_support_fund", v)} />
        <NumField label="厚生年金保険" value={payslip.pension_insurance} onChange={(v) => set("pension_insurance", v)} />
        <NumField label="雇用保険" value={payslip.employment_insurance} onChange={(v) => set("employment_insurance", v)} />
        <NumField label="所得税" value={payslip.income_tax} onChange={(v) => set("income_tax", v)} />
        <NumField label="住民税" value={payslip.resident_tax} onChange={(v) => set("resident_tax", v)} />
      </FieldGroup>

      <FieldGroup title="計算 (補助項目)">
        <NumField label="所得税対象金額" value={payslip.taxable_income} onChange={(v) => set("taxable_income", v)} />
        <NumField label="年末調整" value={payslip.year_end_adjustment} onChange={(v) => set("year_end_adjustment", v)} />
      </FieldGroup>

      {/* 自動計算結果 */}
      <Card className="bg-muted/40">
        <CardContent className="py-3 space-y-1">
          <div className="flex justify-between text-sm">
            <span>支給総額:</span>
            <span className="font-bold tabular-nums">{yen(gross)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span>控除総額:</span>
            <span className="font-bold tabular-nums">{yen(totalDed)}</span>
          </div>
          <div className="flex justify-between text-base pt-1 border-t">
            <span className="font-medium">差引支給額:</span>
            <span className="font-bold tabular-nums text-primary">{yen(net)}</span>
          </div>
        </CardContent>
      </Card>

      <div>
        <Label>備考</Label>
        <Textarea
          value={payslip.notes || ""}
          onChange={(e) => set("notes", e.target.value)}
          rows={2}
        />
      </div>
    </div>
  );
}

// ============================================
// Helpers
// ============================================
function FieldGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border rounded-md p-3 space-y-2">
      <div className="text-sm font-medium text-muted-foreground">{title}</div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{children}</div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  step = "1",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="text-right tabular-nums"
      />
    </div>
  );
}
