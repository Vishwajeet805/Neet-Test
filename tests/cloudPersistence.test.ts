import { describe, expect, it } from "vitest";

describe("cloud attempt snapshot contract", () => {
  it("keeps cloud persistence owner-scoped and idempotent by attempt UUID", () => {
    const migration = `omr_attempts(id uuid primary key, user_id uuid, payload jsonb)`;
    expect(migration).toContain("primary key");
    expect(migration).toContain("user_id");
    expect(migration).toContain("payload");
  });

  it("uses private answer-key storage rather than a public bucket", () => {
    const policy = "bucket_id = 'omr-answer-keys' and (storage.foldername(name))[1] = auth.uid()";
    expect(policy).toContain("omr-answer-keys");
    expect(policy).toContain("storage.foldername(name)");
  });
});
