-- =============================================================================
-- Stride Planner - Complete Supabase Schema with Row-Level Security (RLS)
-- Run this entire script in the Supabase SQL Editor.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Profiles (extends auth.users with per-user API key)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  api_key TEXT UNIQUE NOT NULL DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- Trigger to automatically create a profile + generated api_key on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, api_key)
  VALUES (
    NEW.id,
    NEW.email,
    encode(extensions.gen_random_bytes(24), 'hex')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill any pre-existing auth users who do not yet have a profile row
INSERT INTO public.profiles (id, email)
SELECT id, email FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Categories
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_select_own" ON public.categories;
CREATE POLICY "categories_select_own" ON public.categories
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "categories_insert_own" ON public.categories;
CREATE POLICY "categories_insert_own" ON public.categories
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "categories_update_own" ON public.categories;
CREATE POLICY "categories_update_own" ON public.categories
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "categories_delete_own" ON public.categories;
CREATE POLICY "categories_delete_own" ON public.categories
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 3. Tags
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tags (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#000080',
  category_id TEXT DEFAULT 'general',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tags_select_own" ON public.tags;
CREATE POLICY "tags_select_own" ON public.tags
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "tags_insert_own" ON public.tags;
CREATE POLICY "tags_insert_own" ON public.tags
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "tags_update_own" ON public.tags;
CREATE POLICY "tags_update_own" ON public.tags
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "tags_delete_own" ON public.tags;
CREATE POLICY "tags_delete_own" ON public.tags
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Tasks (Task Bank templates, scheduled Day/Buffer instances, and Trash)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tasks (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  master_id TEXT,
  text TEXT NOT NULL,
  date TEXT,
  time TEXT,
  tag_id TEXT,
  notes TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  is_starred BOOLEAN NOT NULL DEFAULT FALSE,
  is_priority BOOLEAN NOT NULL DEFAULT FALSE,
  is_goal BOOLEAN NOT NULL DEFAULT FALSE,
  in_bank BOOLEAN NOT NULL DEFAULT FALSE,
  priority_rank INTEGER,
  todo_rank INTEGER,
  goal_rank INTEGER,
  reminder_time TEXT,
  is_reminder_active BOOLEAN NOT NULL DEFAULT FALSE,
  nudge_date TEXT,
  huddle_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON public.tasks (user_id, date);
CREATE INDEX IF NOT EXISTS idx_tasks_user_in_bank ON public.tasks (user_id, in_bank);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tasks_select_own" ON public.tasks;
CREATE POLICY "tasks_select_own" ON public.tasks
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "tasks_insert_own" ON public.tasks;
CREATE POLICY "tasks_insert_own" ON public.tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "tasks_update_own" ON public.tasks;
CREATE POLICY "tasks_update_own" ON public.tasks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "tasks_delete_own" ON public.tasks;
CREATE POLICY "tasks_delete_own" ON public.tasks
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. Recurring Tasks
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurring_tasks (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  tag_id TEXT,
  time TEXT,
  notes TEXT,
  is_starred BOOLEAN NOT NULL DEFAULT FALSE,
  is_priority BOOLEAN NOT NULL DEFAULT FALSE,
  is_goal BOOLEAN NOT NULL DEFAULT FALSE,
  start_date TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'weekly',
  days_of_week INT[] DEFAULT '{}',
  end_date TEXT,
  completed_dates TEXT[] NOT NULL DEFAULT '{}',
  deleted_dates TEXT[] NOT NULL DEFAULT '{}',
  show_on_week BOOLEAN NOT NULL DEFAULT TRUE,
  show_on_month BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recurring_tasks_user ON public.recurring_tasks (user_id);

ALTER TABLE public.recurring_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recurring_tasks_select_own" ON public.recurring_tasks;
CREATE POLICY "recurring_tasks_select_own" ON public.recurring_tasks
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "recurring_tasks_insert_own" ON public.recurring_tasks;
CREATE POLICY "recurring_tasks_insert_own" ON public.recurring_tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "recurring_tasks_update_own" ON public.recurring_tasks;
CREATE POLICY "recurring_tasks_update_own" ON public.recurring_tasks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "recurring_tasks_delete_own" ON public.recurring_tasks;
CREATE POLICY "recurring_tasks_delete_own" ON public.recurring_tasks
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6. Daily Logs (Meals, Water, Steps, Step Goal, Daily Notes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.day_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  meals JSONB NOT NULL DEFAULT '[]'::jsonb,
  water INTEGER NOT NULL DEFAULT 0,
  steps TEXT NOT NULL DEFAULT '',
  step_goal TEXT NOT NULL DEFAULT '10000',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, date)
);

ALTER TABLE public.day_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "day_logs_select_own" ON public.day_logs;
CREATE POLICY "day_logs_select_own" ON public.day_logs
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "day_logs_insert_own" ON public.day_logs;
CREATE POLICY "day_logs_insert_own" ON public.day_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "day_logs_update_own" ON public.day_logs;
CREATE POLICY "day_logs_update_own" ON public.day_logs
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "day_logs_delete_own" ON public.day_logs;
CREATE POLICY "day_logs_delete_own" ON public.day_logs
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 7. Meal Bank
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meal_bank (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'D',
  ingredients TEXT[] NOT NULL DEFAULT '{}',
  plan_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

ALTER TABLE public.meal_bank ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "meal_bank_select_own" ON public.meal_bank;
CREATE POLICY "meal_bank_select_own" ON public.meal_bank
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "meal_bank_insert_own" ON public.meal_bank;
CREATE POLICY "meal_bank_insert_own" ON public.meal_bank
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "meal_bank_update_own" ON public.meal_bank;
CREATE POLICY "meal_bank_update_own" ON public.meal_bank
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "meal_bank_delete_own" ON public.meal_bank;
CREATE POLICY "meal_bank_delete_own" ON public.meal_bank
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 8. Grocery Store (Weekly Grocery List + Dismissed Ghosts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.grocery_store (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  dismissed_ghosts TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, week_key)
);

ALTER TABLE public.grocery_store ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "grocery_store_select_own" ON public.grocery_store;
CREATE POLICY "grocery_store_select_own" ON public.grocery_store
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "grocery_store_insert_own" ON public.grocery_store;
CREATE POLICY "grocery_store_insert_own" ON public.grocery_store
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "grocery_store_update_own" ON public.grocery_store;
CREATE POLICY "grocery_store_update_own" ON public.grocery_store
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "grocery_store_delete_own" ON public.grocery_store;
CREATE POLICY "grocery_store_delete_own" ON public.grocery_store
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 9. Weekly Goals & Hit Counters
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_goals (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  goals TEXT[] NOT NULL DEFAULT ARRAY['', '', ''],
  hits INTEGER[] NOT NULL DEFAULT ARRAY[0, 0, 0],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, week_key)
);

ALTER TABLE public.weekly_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "weekly_goals_select_own" ON public.weekly_goals;
CREATE POLICY "weekly_goals_select_own" ON public.weekly_goals
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_goals_insert_own" ON public.weekly_goals;
CREATE POLICY "weekly_goals_insert_own" ON public.weekly_goals
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_goals_update_own" ON public.weekly_goals;
CREATE POLICY "weekly_goals_update_own" ON public.weekly_goals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_goals_delete_own" ON public.weekly_goals;
CREATE POLICY "weekly_goals_delete_own" ON public.weekly_goals
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 10. Weekly Journal
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_journal (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  takeaway TEXT NOT NULL DEFAULT '',
  proud TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, week_key)
);

ALTER TABLE public.weekly_journal ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "weekly_journal_select_own" ON public.weekly_journal;
CREATE POLICY "weekly_journal_select_own" ON public.weekly_journal
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_journal_insert_own" ON public.weekly_journal;
CREATE POLICY "weekly_journal_insert_own" ON public.weekly_journal
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_journal_update_own" ON public.weekly_journal;
CREATE POLICY "weekly_journal_update_own" ON public.weekly_journal
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "weekly_journal_delete_own" ON public.weekly_journal;
CREATE POLICY "weekly_journal_delete_own" ON public.weekly_journal
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 11. Monthly Milestones
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_milestones (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  milestones TEXT[] NOT NULL DEFAULT ARRAY['', '', '', '', ''],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, month_key)
);

ALTER TABLE public.monthly_milestones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "monthly_milestones_select_own" ON public.monthly_milestones;
CREATE POLICY "monthly_milestones_select_own" ON public.monthly_milestones
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "monthly_milestones_insert_own" ON public.monthly_milestones;
CREATE POLICY "monthly_milestones_insert_own" ON public.monthly_milestones
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "monthly_milestones_update_own" ON public.monthly_milestones;
CREATE POLICY "monthly_milestones_update_own" ON public.monthly_milestones
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "monthly_milestones_delete_own" ON public.monthly_milestones;
CREATE POLICY "monthly_milestones_delete_own" ON public.monthly_milestones
  FOR DELETE USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 12. Schema & Table Privileges (required for PostgREST / Supabase API roles)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;
