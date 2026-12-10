"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import type {
  SalaryProfile,
  SalaryProfileWithEmployee,
  Payslip,
  PayslipWithEmployee,
  EmploymentType,
} from "@/types/database";

// ============================================
// 管理者チェック
// ============================================
async function requireAdmin(): Promise<
  | { ok: true; employeeId: string }
  | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "ログインが必要です" };

  const admin = createAdminClient();
  const { data: employee } = await admin
    .from("employees")
    .select("id, role")
    .eq("auth_id", user.id)
    .single();
  if (!employee || employee.role !== "admin") {
    return { ok: false, error: "権限がありません" };
  }
  return { ok: true, employeeId: employee.id };
}

// ============================================
// Salary Profile
// ============================================

export async function getAllSalaryProfiles(): Promise<SalaryProfileWithEmployee[]> {
  const check = await requireAdmin();
  if (!check.ok) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("salary_profiles")
    .select(`*, employee:employees!salary_profiles_employee_id_fkey(id, name, role)`);

  if (error) {
    console.error("Error fetching salary profiles:", error);
    return [];
  }
  return (data || []) as SalaryProfileWithEmployee[];
}

export async function upsertSalaryProfile(
  data: Omit<SalaryProfile, "id" | "created_at" | "updated_at">
): Promise<{ success: boolean; error?: string }> {
  const check = await requireAdmin();
  if (!check.ok) return { success: false, error: check.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("salary_profiles")
    .upsert(data, { onConflict: "employee_id" });

  if (error) {
    console.error("Error upserting salary profile:", error);
    return { success: false, error: "基本情報の保存に失敗しました" };
  }

  revalidatePath("/payroll");
  return { success: true };
}

// ============================================
// Payslip
// ============================================

export async function getPayslipsByMonth(
  year: number,
  month: number
): Promise<PayslipWithEmployee[]> {
  const check = await requireAdmin();
  if (!check.ok) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payslips")
    .select(`*, employee:employees!payslips_employee_id_fkey(id, name, role)`)
    .eq("year", year)
    .eq("month", month);

  if (error) {
    console.error("Error fetching payslips:", error);
    return [];
  }
  return (data || []) as PayslipWithEmployee[];
}

export async function upsertPayslip(
  data: Omit<Payslip, "id" | "created_at" | "updated_at">
): Promise<{ success: boolean; error?: string }> {
  const check = await requireAdmin();
  if (!check.ok) return { success: false, error: check.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("payslips")
    .upsert(data, { onConflict: "employee_id,year,month" });

  if (error) {
    console.error("Error upserting payslip:", error);
    return { success: false, error: "給与明細の保存に失敗しました" };
  }

  revalidatePath("/payroll");
  return { success: true };
}

export async function deletePayslip(
  payslipId: string
): Promise<{ success: boolean; error?: string }> {
  const check = await requireAdmin();
  if (!check.ok) return { success: false, error: check.error };

  const supabase = await createClient();
  const { error } = await supabase.from("payslips").delete().eq("id", payslipId);

  if (error) {
    console.error("Error deleting payslip:", error);
    return { success: false, error: "削除に失敗しました" };
  }

  revalidatePath("/payroll");
  return { success: true };
}

// 基本情報からプリフィル (給与明細作成時に呼ぶ)
export async function prefillPayslipFromProfile(
  employeeId: string
): Promise<Partial<Payslip> | null> {
  const check = await requireAdmin();
  if (!check.ok) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("salary_profiles")
    .select("*")
    .eq("employee_id", employeeId)
    .maybeSingle();

  if (!profile) return null;

  return {
    base_salary: profile.base_salary,
    qualification_allowance: profile.qualification_allowance,
    position_allowance: profile.position_allowance,
    mobile_allowance: profile.mobile_allowance,
    commute_allowance: profile.commute_allowance,
    car_allowance: profile.car_allowance,
    family_allowance: profile.family_allowance,
    health_insurance: profile.health_insurance,
    long_term_care_insurance: profile.long_term_care_insurance,
    child_support_fund: profile.child_support_fund,
    pension_insurance: profile.pension_insurance,
    income_tax: profile.income_tax_base,
    resident_tax: profile.resident_tax,
  };
}

// ============================================
// Employee list (給与対象者)
// ============================================

export async function getPayrollEmployees(): Promise<
  { id: string; name: string; role: string }[]
> {
  const check = await requireAdmin();
  if (!check.ok) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, name, role")
    .order("name");

  if (error) {
    console.error("Error fetching employees:", error);
    return [];
  }
  return data || [];
}

// employment_type (役員/専従者/従業員) は salary_profiles から取得。
// 未登録の社員は役員/専従者/従業員のどれにもマッピングされない。
