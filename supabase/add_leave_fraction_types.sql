-- ============================================
-- 休暇種類に 1/2日、1/4日、1/8日 を追加
-- 既存の 午前・午後 は過去データ用に残す（UIでは新規選択不可）
-- ============================================

-- days カラムを小数3桁まで保持できるように拡張
-- 1/8日 = 0.125 を扱うため NUMERIC(5,1) → NUMERIC(6,3) に変更
ALTER TABLE leaves ALTER COLUMN days TYPE NUMERIC(6,3);

-- 既に 1 桁精度で丸められてしまった過去レコードを正しい値に戻す
-- -0.3 (1/4日 使用) → -0.25、-0.1 (1/8日 使用) → -0.125
UPDATE leaves
SET days = CASE
  WHEN leave_type::text LIKE '%（1/4日）' AND entry_type = 'use' THEN -0.25
  WHEN leave_type::text LIKE '%（1/8日）' AND entry_type = 'use' THEN -0.125
  ELSE days
END
WHERE leave_type::text LIKE '%（1/4日）' OR leave_type::text LIKE '%（1/8日）';

-- PostgreSQL の ENUM に新規ラベルを追加
-- ALTER TYPE ... ADD VALUE IF NOT EXISTS は PG12+ でサポート
-- Supabase SQL エディタはトランザクション外で実行されるため問題なし

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '有給休暇（1/2日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '有給休暇（1/2日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '有給休暇（1/4日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '有給休暇（1/4日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '有給休暇（1/8日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '有給休暇（1/8日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '冬季休暇（1/2日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '冬季休暇（1/2日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '冬季休暇（1/4日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '冬季休暇（1/4日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '冬季休暇（1/8日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '冬季休暇（1/8日）';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = '無給休暇（1/2日）' AND enumtypid = 'leave_type'::regtype) THEN
    ALTER TYPE leave_type ADD VALUE '無給休暇（1/2日）';
  END IF;
END$$;
