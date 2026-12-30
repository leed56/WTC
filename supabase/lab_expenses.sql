-- WTC GEM LAB — Operating Expenses Table for Owner Accounting Dashboard
-- Run this once in your Supabase SQL Editor if the table does not exist yet.

CREATE TABLE IF NOT EXISTS public.lab_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_lkr NUMERIC(12, 2) NOT NULL CHECK (amount_lkr >= 0),
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lab_expenses_date
  ON public.lab_expenses (expense_date DESC, created_at DESC);

ALTER TABLE public.lab_expenses ENABLE ROW LEVEL SECURITY;
