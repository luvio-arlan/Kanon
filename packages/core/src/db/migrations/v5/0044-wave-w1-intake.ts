/**
 * Expand-only migration 0044 (Wave W1-A Verifiable Document Intake):
 * - Creates `intake_documents` and `intake_candidates` (thesis-child RLS, 42/42 tables).
 * - Grants conditional privileges to `kanon_app` and `kanon_app_local` NOBYPASSRLS roles.
 */

const INTAKE_TABLES = ["intake_documents", "intake_candidates"] as const;

function buildThesisChildRlsSql(table: string): string {
  const readPred = "kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_readable(thesis_id)";
  const writePred = "kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_writable(thesis_id)";
  return `
ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kanon_rls_${table}_select ON ${table};
DROP POLICY IF EXISTS kanon_rls_${table}_write ON ${table};
CREATE POLICY kanon_rls_${table}_select ON ${table} FOR SELECT USING (${readPred});
CREATE POLICY kanon_rls_${table}_write ON ${table} FOR ALL USING (${writePred}) WITH CHECK (${writePred});`;
}

export const KANON_WAVE_W1_INTAKE_SQL = `
CREATE TABLE IF NOT EXISTS intake_documents (
  id TEXT PRIMARY KEY,
  thesis_id TEXT NOT NULL REFERENCES theses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('hkex_pdf', 'earnings_transcript', 'filing_text')),
  doc_version TEXT NOT NULL DEFAULT 'v1',
  authorized BOOLEAN NOT NULL DEFAULT FALSE,
  llm_outbound_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 1),
  excerpt TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS intake_candidates (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES intake_documents(id) ON DELETE CASCADE,
  thesis_id TEXT NOT NULL REFERENCES theses(id) ON DELETE CASCADE,
  doc_version TEXT NOT NULL,
  page INTEGER NOT NULL CHECK (page >= 1),
  table_or_row TEXT NOT NULL,
  quote TEXT NOT NULL,
  metric TEXT NOT NULL,
  value DOUBLE PRECISION,
  unit TEXT NOT NULL CHECK (unit IN ('currency', 'pct', 'per_share')),
  currency TEXT NOT NULL,
  period TEXT NOT NULL,
  basis TEXT NOT NULL DEFAULT 'unspecified',
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'ambiguous', 'rejected', 'adopted')),
  reason TEXT,
  adopted_target TEXT CHECK (adopted_target IS NULL OR adopted_target IN ('research_note', 'guidance_commitment', 'manual_financial')),
  adopted_ref_id TEXT,
  adopted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intake_documents_thesis_created
  ON intake_documents (thesis_id, created_at);

CREATE INDEX IF NOT EXISTS idx_intake_candidates_thesis_doc
  ON intake_candidates (thesis_id, document_id);

${INTAKE_TABLES.map(buildThesisChildRlsSql).join("\n")}

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON intake_documents, intake_candidates TO kanon_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kanon_app_local') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON intake_documents, intake_candidates TO kanon_app_local;
  END IF;
END $$;
`;
