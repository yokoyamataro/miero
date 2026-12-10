import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getAllSalaryProfiles,
  getPayslipsByMonth,
  getPayrollEmployees,
} from "./actions";
import { PayrollManager } from "./payroll-manager";

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: { year?: string; month?: string };
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("employees")
    .select("role")
    .eq("auth_id", user.id)
    .maybeSingle();

  const isAdmin = (me as { role: string } | null)?.role === "admin";
  if (!isAdmin) redirect("/");

  const now = new Date();
  const year = searchParams.year
    ? parseInt(searchParams.year, 10)
    : now.getFullYear();
  const month = searchParams.month
    ? parseInt(searchParams.month, 10)
    : now.getMonth() + 1;

  const [profiles, payslips, employees] = await Promise.all([
    getAllSalaryProfiles(),
    getPayslipsByMonth(year, month),
    getPayrollEmployees(),
  ]);

  return (
    <div className="container mx-auto py-6">
      <PayrollManager
        initialProfiles={profiles}
        initialPayslips={payslips}
        employees={employees}
        initialYear={year}
        initialMonth={month}
      />
    </div>
  );
}
