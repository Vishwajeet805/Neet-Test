import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LocalAttempt } from "../types";
import type { ImportedResult } from "../legacyResultParser";

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
let client: SupabaseClient | null = null;
let syncQueue: Promise<unknown> = Promise.resolve();

function getClient(): SupabaseClient {
  if (!projectUrl || !publishableKey) throw new Error("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  client ??= createClient(projectUrl, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

export type CloudSyncResult = { syncedAt: string; answerKeyStoragePath: string | null };

export function isCloudSyncConfigured(): boolean {
  return Boolean(projectUrl && publishableKey);
}

async function writeAttemptToCloud(attempt: LocalAttempt): Promise<CloudSyncResult> {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== attempt.userId) throw new Error("Signed-in account does not own this local attempt.");

  let answerKeyStoragePath = attempt.answerKeyFile?.storagePath ?? null;
  const file = attempt.answerKeyFile;
  if (file?.blob && !answerKeyStoragePath) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "answer-key.pdf";
    answerKeyStoragePath = `${user.id}/${attempt.id}/${safeName}`;
    const { error } = await supabase.storage.from("omr-answer-keys").upload(answerKeyStoragePath, file.blob, {
      contentType: "application/pdf",
      upsert: true,
    });
    if (error) throw error;
  }

  const { blob: localOnlyBlob, ...answerKeyMetadata } = file ?? { name: "", size: 0 };
  void localOnlyBlob;
  const payload = {
    ...attempt,
    answerKeyFile: file ? { ...answerKeyMetadata, storagePath: answerKeyStoragePath } : null,
  };

  const { error } = await supabase.from("omr_attempts").upsert({
    id: attempt.id,
    user_id: user.id,
    stage: attempt.stage,
    created_at: new Date(attempt.createdAt).toISOString(),
    updated_at: new Date(attempt.updatedAt).toISOString(),
    payload,
    answer_key_storage_path: answerKeyStoragePath,
    schema_version: 1,
  }, { onConflict: "id" });
  if (error) throw error;

  return { syncedAt: new Date().toISOString(), answerKeyStoragePath };
}

export async function listCloudAttempts(userId: string) {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== userId) throw new Error("Cannot read another student's attempts.");
  const { data, error } = await supabase.from("omr_attempts")
    .select("id, stage, created_at, updated_at, payload")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Serial cloud writes so an older snapshot cannot overtake a newer edit. */
export function syncAttemptToCloud(attempt: LocalAttempt): Promise<CloudSyncResult> {
  const next = syncQueue.catch(() => undefined).then(() => writeAttemptToCloud(attempt));
  syncQueue = next;
  return next;
}

/** Restore one selected attempt under the authenticated owner's RLS context. */
export async function restoreCloudAttempt(userId: string, attemptId: string): Promise<LocalAttempt | null> {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== userId) throw new Error("Cannot restore another student's attempts.");

  const { data, error } = await supabase.from("omr_attempts")
    .select("payload")
    .eq("user_id", user.id)
    .eq("id", attemptId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.payload) return null;

  const restored = data.payload as LocalAttempt;
  if (restored.id !== attemptId || restored.userId !== user.id) {
    throw new Error("Selected cloud attempt does not belong to the signed-in student.");
  }
  const storagePath = restored.answerKeyFile?.storagePath;
  if (storagePath && restored.answerKeyFile) {
    const { data: file, error: downloadError } = await supabase.storage.from("omr-answer-keys").download(storagePath);
    if (downloadError) throw downloadError;
    restored.answerKeyFile = { ...restored.answerKeyFile, blob: file };
  } else if (restored.answerKeyFile) {
    restored.answerKeyFile = { ...restored.answerKeyFile, blob: new Blob([], { type: "application/pdf" }) };
  }
  return restored;
}

/** Restore the most recently updated cloud attempt for the authenticated owner. */
export async function restoreLatestCloudAttempt(userId: string): Promise<LocalAttempt | null> {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== userId) throw new Error("Cannot restore another student's attempts.");

  const { data, error } = await supabase.from("omr_attempts")
    .select("payload")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data?.payload) return null;

  const restored = data.payload as LocalAttempt;
  if (restored.userId !== user.id) throw new Error("Cloud attempt owner does not match the signed-in student.");

  const storagePath = restored.answerKeyFile?.storagePath;
  if (storagePath && restored.answerKeyFile) {
    const { data: file, error: downloadError } = await supabase.storage
      .from("omr-answer-keys").download(storagePath);
    if (downloadError) throw downloadError;
    restored.answerKeyFile = { ...restored.answerKeyFile, blob: file };
  } else if (restored.answerKeyFile) {
    restored.answerKeyFile = { ...restored.answerKeyFile, blob: new Blob([], { type: "application/pdf" }) };
  }
  return restored;
}

/** Save a reviewed historical summary under the signed-in student's own account. */
export async function saveImportedResultToCloud(result: ImportedResult): Promise<void> {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== result.userId) throw new Error("Signed-in account does not own this imported result.");
  const { error } = await supabase.from("omr_imported_results").insert({
    id: result.id,
    user_id: user.id,
    test_name: result.testName,
    exam_date: result.examDate,
    imported_at: new Date(result.importedAt).toISOString(),
    source_file_name: result.sourceFileName,
    score: result.score,
    max_marks: result.maxMarks,
    correct: result.correct,
    wrong: result.wrong,
    skipped: result.skipped,
    accuracy: result.accuracy,
    subject_stats: result.subjectStats,
  });
  if (error) throw error;
}

export async function listCloudImportedResults(userId: string): Promise<ImportedResult[]> {
  const supabase = getClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user || user.id !== userId) throw new Error("Cannot read another student's imported results.");
  const { data, error } = await supabase.from("omr_imported_results")
    .select("id, user_id, test_name, exam_date, imported_at, source_file_name, score, max_marks, correct, wrong, skipped, accuracy, subject_stats")
    .eq("user_id", user.id)
    .order("imported_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id,
    userId: row.user_id,
    testName: row.test_name,
    examDate: row.exam_date,
    importedAt: new Date(row.imported_at).getTime(),
    sourceFileName: row.source_file_name,
    score: Number(row.score),
    maxMarks: Number(row.max_marks),
    correct: row.correct === null ? null : Number(row.correct),
    wrong: row.wrong === null ? null : Number(row.wrong),
    skipped: row.skipped === null ? null : Number(row.skipped),
    accuracy: row.accuracy === null ? null : Number(row.accuracy),
    subjectStats: row.subject_stats ?? [],
  }));
}
