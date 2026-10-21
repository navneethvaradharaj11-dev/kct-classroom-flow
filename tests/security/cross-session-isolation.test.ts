import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const MIGRATIONS = join(ROOT, "supabase", "migrations");
const HARDENING_FILE = "20261022000000_harden_security_and_telemetry.sql";
const sqlPath = join(MIGRATIONS, HARDENING_FILE);

describe("Phase 3I-X2: Cross-Session Isolation & Security Hardening Migration (Static)", () => {
  test("forward-only migration file exists and is atomic", () => {
    expect(existsSync(sqlPath)).toBe(true);
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toMatch(/^BEGIN;$/m);
    expect(sql).toMatch(/^COMMIT;$/m);
  });

  test("uses verified creator_id ownership column and never host_id", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).not.toContain("host_id");
    expect(sql).toContain("creator_id = public.auth_uid()");
  });

  test("adds participant_token_hash and revokes direct writes from anon and authenticated", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS participant_token_hash TEXT");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.participants FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.responses FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.exam_integrity_events FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.exam_heartbeats FROM PUBLIC, anon, authenticated");
  });

  test("student_questions view has security_barrier and masks correct_answer during active sessions", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("CREATE OR REPLACE VIEW public.student_questions");
    expect(sql).toContain("WITH (security_barrier = true)");
    expect(sql).toContain("WHEN s.creator_id = public.auth_uid() OR public.is_platform_admin() THEN q.correct_answer");
    expect(sql).toContain("WHEN s.status = 'ended' THEN q.correct_answer");
    expect(sql).toContain("ELSE NULL");
    expect(sql).toContain("GRANT SELECT ON public.student_questions TO anon, authenticated");
  });

  test("removes questions and responses from global realtime publication to prevent WAL leaks", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("pg_publication_tables");
    expect(sql).toContain("ALTER PUBLICATION supabase_realtime DROP TABLE public.questions");
    expect(sql).toContain("ALTER PUBLICATION supabase_realtime DROP TABLE public.responses");
  });

  test("join_session RPC generates 256-bit token and stores only sha256 digest", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.join_session");
    expect(sql).toContain("v_raw_token := encode(gen_random_bytes(32), 'hex')");
    expect(sql).toContain("v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex')");
    expect(sql).toContain("FOR SHARE");
    expect(sql).toContain("participant_token_hash");
    expect(sql).toContain("'participant_token', v_raw_token");
  });

  test("record_exam_integrity_event RPC serializes participant requests and suppresses duplicates", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_exam_integrity_event");
    // Row lock on participant ensures concurrent requests execute serially
    expect(sql).toContain("FROM public.participants WHERE id = p_participant_id AND session_id = p_session_id FOR UPDATE");
    // Verifies sha256 of supplied token matches stored hash
    expect(sql).toContain("encode(digest(p_participant_token, 'sha256'), 'hex') <> v_expected_hash");
    // Shared lock on session
    expect(sql).toContain("FROM public.sessions WHERE id = p_session_id FOR SHARE");
    // Duplicate suppression within 2 seconds
    expect(sql).toContain("timestamp >= (now() - INTERVAL '2 seconds')");
    expect(sql).toContain("'duplicate_suppressed'");
    // Rate limit within 10 seconds
    expect(sql).toContain("timestamp >= (now() - INTERVAL '10 seconds')");
    expect(sql).toContain("'rate_limit_exceeded'");
  });

  test("submit_response RPC verifies question belongs to session and locks session for share", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.submit_response");
    expect(sql).toMatch(/FROM\s+public\.questions\s+WHERE\s+id\s*=\s*p_question_id\s+AND\s+session_id\s*=\s*p_session_id/);
    expect(sql).toContain("Question does not belong to this session");
    expect(sql).toContain("ON CONFLICT (question_id, participant_id) DO NOTHING");
  });

  test("get_participant_responses RPC filters by both participant and session", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.get_participant_responses");
    expect(sql).toMatch(/FROM\s+public\.responses\s+r\s+JOIN\s+public\.questions\s+q\s+ON\s+q\.id\s*=\s*r\.question_id/);
    expect(sql).toMatch(/r\.participant_id\s*=\s*p_participant_id\s+AND\s+q\.session_id\s*=\s*p_session_id/);
  });

  test("hardens WAF tables with public.is_platform_admin() RLS policies", () => {
    const sql = readFileSync(sqlPath, "utf-8");
    expect(sql).toContain('CREATE POLICY "Platform admin read waf_metrics" ON public.waf_metrics');
    expect(sql).toContain("USING (public.is_platform_admin())");
    expect(sql).toContain('CREATE POLICY "Platform admin read waf_security_logs" ON public.waf_security_logs');
  });
});

describe("Phase 3I-X2: Client Integration Parity", () => {
  const joinFile = join(ROOT, "src", "routes", "join.$code.tsx");
  const integrityFile = join(ROOT, "src", "hooks", "use-exam-integrity.ts");

  test("join.$code.tsx calls join_session RPC and manages token in sessionStorage", () => {
    const code = readFileSync(joinFile, "utf-8");
    expect(code).toContain('"join_session"');
    expect(code).toContain("participantToken");
    expect(code).toContain("sessionStorage.setItem");
    expect(code).toContain("sessionStorage.getItem");
  });

  test("join.$code.tsx queries student_questions view instead of base questions table", () => {
    const code = readFileSync(joinFile, "utf-8");
    expect(code).toContain('.from("student_questions")');
  });

  test("join.$code.tsx calls submit_response and get_participant_responses RPCs", () => {
    const code = readFileSync(joinFile, "utf-8");
    expect(code).toContain('"submit_response"');
    expect(code).toContain('"get_participant_responses"');
  });

  test("use-exam-integrity.ts accepts participantToken and invokes record_exam_integrity_event and record_exam_heartbeat RPCs", () => {
    const code = readFileSync(integrityFile, "utf-8");
    expect(code).toContain("participantToken");
    expect(code).toContain('"record_exam_integrity_event"');
    expect(code).toContain('"record_exam_heartbeat"');
    expect(code).not.toContain('.from("exam_integrity_events").insert');
    expect(code).not.toContain('.from("exam_heartbeats").insert');
  });
});
