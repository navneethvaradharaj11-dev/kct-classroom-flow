/**
 * Browser code must never create, change or delete role assignments.
 *
 * Roles in public.user_roles are granted by administrators only. The migrations give
 * client roles SELECT alone on that table and define no write policy, so a client write
 * can only fail, and would become a self-escalation path if those controls were ever
 * relaxed. src/routes/auth.tsx used to insert a 'faculty' row on every sign-in.
 */

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SRC = join(ROOT, "src");

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) listSourceFiles(path, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

// Server-only modules never reach the browser bundle.
const isServerOnly = (path: string) => /\.server\.(ts|tsx)$/.test(path);

/** Matches a write chained onto .from("user_roles"), across line breaks. */
const ROLE_WRITE = /\.from\(\s*["'`]user_roles["'`]\s*\)\s*\.\s*(insert|upsert|update|delete)\s*\(/;

describe("client-side role writes", () => {
  test("no browser code writes to user_roles", () => {
    const offenders = listSourceFiles(SRC)
      .filter((file) => !isServerOnly(file))
      .filter((file) => ROLE_WRITE.test(readFileSync(file, "utf8")))
      .map((file) => relative(ROOT, file));
    expect(offenders).toEqual([]);
  });

  test("the sign-in flow still reads the caller's role without writing one", () => {
    const authRoute = readFileSync(join(SRC, "routes", "auth.tsx"), "utf8");
    expect(authRoute).toMatch(/\.from\(\s*"user_roles"\s*\)\s*\.select\(\s*"role"\s*\)/);
    expect(ROLE_WRITE.test(authRoute)).toBe(false);
  });

  test("the detector catches single-line and chained writes", () => {
    expect(ROLE_WRITE.test(`supabase.from("user_roles").insert({ role: "faculty" })`)).toBe(true);
    expect(ROLE_WRITE.test(`supabase\n  .from("user_roles")\n  .upsert({ role: "admin" })`)).toBe(
      true,
    );
    expect(ROLE_WRITE.test(`supabase.from('user_roles').delete().eq("id", id)`)).toBe(true);
    expect(ROLE_WRITE.test(`supabase.from("user_roles").select("role")`)).toBe(false);
  });
});
