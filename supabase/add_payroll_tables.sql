-- ============================================
-- 給与管理機能: salary_profiles + payslips
-- ============================================

-- 雇用形態 ENUM
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'employment_type') THEN
    CREATE TYPE employment_type AS ENUM ('役員', '専従者', '従業員');
  END IF;
END$$;

-- ============================================
-- salary_profiles: 社員1名につき1行、月固定の基本情報
-- ============================================
CREATE TABLE IF NOT EXISTS salary_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
  employment_type employment_type NOT NULL DEFAULT '従業員',
  affiliation TEXT,                              -- 所属 (例: ㈲横山測量設計事務所)
  -- 基本給/役員報酬/専従者給与
  base_salary INT DEFAULT 0,
  hourly_rate NUMERIC(10,2) DEFAULT 0,           -- 時給換算 (従業員のみ)
  -- 固定手当
  qualification_allowance INT DEFAULT 0,         -- 資格手当
  position_allowance INT DEFAULT 0,              -- 役職手当
  mobile_allowance INT DEFAULT 0,                -- 私用携帯補助手当
  commute_allowance INT DEFAULT 0,               -- 通勤手当
  car_allowance INT DEFAULT 0,                   -- 自家用車使用手当
  family_allowance INT DEFAULT 0,                -- 家族手当
  -- 社会保険料固定額 (等級から決定)
  health_insurance INT DEFAULT 0,                -- 健康保険料
  long_term_care_insurance INT DEFAULT 0,        -- 介護保険料
  child_support_fund INT DEFAULT 0,              -- 子育て支援金
  pension_insurance INT DEFAULT 0,               -- 厚生年金保険料
  -- 雇用保険 (率)
  employment_insurance_rate NUMERIC(10,8) DEFAULT 0,  -- 例: 0.00550000
  -- 所得税・住民税 (固定値)
  income_tax_base INT DEFAULT 0,                 -- 所得税基準値
  resident_tax INT DEFAULT 0,                    -- 住民税
  notes TEXT,                                    -- 備考 (例: 令和7年3月改定、20等級)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- payslips: 月次給与明細 (社員×年×月で1行)
-- ============================================
CREATE TABLE IF NOT EXISTS payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  year INT NOT NULL,
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  payment_date DATE,
  -- 勤怠
  work_days NUMERIC(5,2) DEFAULT 0,              -- 出勤日数
  work_hours NUMERIC(6,2) DEFAULT 0,             -- 労働時間
  overtime_hours NUMERIC(6,2) DEFAULT 0,         -- 残業時間
  holiday_work_hours NUMERIC(6,2) DEFAULT 0,     -- 休日出勤
  late_night_overtime_hours NUMERIC(6,2) DEFAULT 0,  -- 深夜残業
  late_early_leave_hours NUMERIC(6,2) DEFAULT 0,     -- 遅刻早退欠勤時間
  paid_leave_days NUMERIC(5,3) DEFAULT 0,        -- 有給使用日数
  -- 支給
  base_salary INT DEFAULT 0,                     -- 基本給/役員報酬/専従者給与
  overtime_pay INT DEFAULT 0,                    -- 残業手当
  holiday_pay INT DEFAULT 0,                     -- 休日手当
  family_allowance INT DEFAULT 0,                -- 家族手当
  qualification_allowance INT DEFAULT 0,         -- 資格手当
  position_allowance INT DEFAULT 0,              -- 役職手当
  mobile_allowance INT DEFAULT 0,                -- 私用携帯補助手当
  commute_allowance INT DEFAULT 0,               -- 通勤手当
  car_allowance INT DEFAULT 0,                   -- 自家用車使用手当
  late_early_leave_deduction INT DEFAULT 0,      -- 遅刻早退欠勤差引
  -- 控除
  health_insurance INT DEFAULT 0,
  long_term_care_insurance INT DEFAULT 0,
  child_support_fund INT DEFAULT 0,
  pension_insurance INT DEFAULT 0,
  employment_insurance INT DEFAULT 0,
  income_tax INT DEFAULT 0,
  resident_tax INT DEFAULT 0,
  -- 計算
  taxable_income INT DEFAULT 0,                  -- 所得税対象金額
  year_end_adjustment INT DEFAULT 0,             -- 年末調整
  gross_pay INT DEFAULT 0,                       -- 支給総額
  total_deductions INT DEFAULT 0,                -- 控除総額
  net_pay INT DEFAULT 0,                         -- 差引支給額
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (employee_id, year, month)
);

CREATE INDEX IF NOT EXISTS idx_payslips_year_month ON payslips(year, month);
CREATE INDEX IF NOT EXISTS idx_payslips_employee ON payslips(employee_id);

-- ============================================
-- RLS: 管理者のみ読み書き可能
-- ============================================
ALTER TABLE salary_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE payslips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salary_profiles_admin_all" ON salary_profiles;
CREATE POLICY "salary_profiles_admin_all" ON salary_profiles
  FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM employees WHERE auth_id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM employees WHERE auth_id = auth.uid() AND role = 'admin'));

DROP POLICY IF EXISTS "payslips_admin_all" ON payslips;
CREATE POLICY "payslips_admin_all" ON payslips
  FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM employees WHERE auth_id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM employees WHERE auth_id = auth.uid() AND role = 'admin'));

-- ============================================
-- updated_at トリガ
-- ============================================
DROP TRIGGER IF EXISTS trg_salary_profiles_updated_at ON salary_profiles;
CREATE TRIGGER trg_salary_profiles_updated_at
  BEFORE UPDATE ON salary_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_payslips_updated_at ON payslips;
CREATE TRIGGER trg_payslips_updated_at
  BEFORE UPDATE ON payslips
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
