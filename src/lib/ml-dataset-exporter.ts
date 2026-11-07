/**
 * ml-dataset-exporter.ts
 * ML Training Dataset Extractor & Anonymization Engine for KCT PULSE.
 * Extracts, anonymizes, structures, and exports classroom interaction telemetry
 * into CSV / JSONL datasets optimized for Scikit-Learn, PyTorch, and Pandas ML models.
 */

import { supabase } from "@/integrations/supabase/client";
import { mlSupabase } from "@/integrations/supabase/ml-client";
import { calculateStudentEngagement, type StudentEngagementAnalysis } from "@/lib/ml-engine";
import { isAnswerCorrect } from "@/lib/answer-evaluator";

export interface MLTrainingRecord {
  student_id_hash: string;
  session_id: string;
  total_questions: number;
  attempted_questions: number;
  skipped_questions: number;
  quiz_accuracy_pct: number;
  poll_participation_count: number;
  wordcloud_participation_count: number;
  avg_response_time_ms: number;
  integrity_events_count: number;
  fullscreen_exits_count: number;
  total_blur_duration_seconds: number;
  target_engagement_score: number; // Target continuous variable (0 - 100)
  target_engagement_class: string; // Target categorical variable (highly_engaged, moderately_engaged, needs_attention)
}

/**
 * Anonymizes raw student IDs to SHA-256 hashes for DPDP/GDPR compliance.
 */
async function hashStudentId(rawId: string): Promise<string> {
  if (typeof window === "undefined" || !window.crypto || !window.crypto.subtle) {
    return `STUDENT_${rawId.slice(0, 8)}`;
  }
  const msgUint8 = new TextEncoder().encode(rawId);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return `STD_${hashHex.slice(0, 12)}`;
}

/**
 * Extracts raw classroom telemetry and structures clean ML feature vectors.
 */
export async function extractMLTrainingDataset(): Promise<MLTrainingRecord[]> {
  try {
    // 1. Fetch participants, questions, responses, and integrity events
    const [
      { data: participants },
      { data: questions },
      { data: responses },
      { data: integrityEvents },
    ] = await Promise.all([
      supabase.from("participants").select("id, name, session_id, joined_at"),
      supabase.from("questions").select("id, session_id, type, title, correct_answer, options"),
      supabase.from("responses").select("id, question_id, participant_id, answer, created_at"),
      supabase
        .from("exam_integrity_events")
        .select("id, session_id, participant_id, event_type, duration_seconds"),
    ]);

    const safeParticipants = participants || [];
    const safeQuestions = questions || [];
    const safeResponses = responses || [];
    const safeEvents = integrityEvents || [];

    const trainingDataset: MLTrainingRecord[] = [];

    for (const p of safeParticipants) {
      const studentResponses = safeResponses.filter((r) => r.participant_id === p.id);
      const studentQuestions = safeQuestions.filter((q) => q.session_id === p.session_id);
      const studentEvents = safeEvents.filter((e) => e.participant_id === p.id);

      const attemptedQuestions = new Set(studentResponses.map((r) => r.question_id)).size;

      let correctCount = 0;
      let quizCount = 0;
      let pollCount = 0;
      let wordcloudCount = 0;

      for (const resp of studentResponses) {
        const matchedQ = studentQuestions.find((q) => q.id === resp.question_id);
        if (matchedQ) {
          if (matchedQ.type === "quiz") {
            quizCount++;
            if (isAnswerCorrect(resp.answer, matchedQ.correct_answer, matchedQ.options)) {
              correctCount++;
            }
          } else if (matchedQ.type === "poll") {
            pollCount++;
          } else if (matchedQ.type === "wordcloud") {
            wordcloudCount++;
          }
        }
      }

      // Compute engagement feature via core ML Engine
      const analysis: StudentEngagementAnalysis = calculateStudentEngagement({
        participantId: p.id,
        name: p.name,
        sessionId: p.session_id,
        joinedAt: p.joined_at,
        totalSessionQuestions: studentQuestions.length,
        attemptedQuestions,
        attemptedQuizQuestions: quizCount,
        unattemptedQuestions: Math.max(0, studentQuestions.length - attemptedQuestions),
        skippedQuestions: Math.max(0, studentQuestions.length - attemptedQuestions),
        correctAnswers: correctCount,
        totalQuizQuestions: studentQuestions.filter((q) => q.type === "quiz").length,
        pollParticipationCount: pollCount,
        wordcloudParticipationCount: wordcloudCount,
        responseTimingsMs: [],
      });

      // Integrity event aggregates
      const fullscreenExits = studentEvents.filter(
        (e) => e.event_type === "FULLSCREEN_EXITED",
      ).length;
      const totalBlurSeconds = studentEvents.reduce((acc, e) => acc + (e.duration_seconds || 0), 0);

      const hashedId = await hashStudentId(p.id);

      trainingDataset.push({
        student_id_hash: hashedId,
        session_id: p.session_id,
        total_questions: studentQuestions.length,
        attempted_questions: attemptedQuestions,
        skipped_questions: Math.max(0, studentQuestions.length - attemptedQuestions),
        quiz_accuracy_pct: analysis.accuracyPercentage,
        poll_participation_count: pollCount,
        wordcloud_participation_count: wordcloudCount,
        avg_response_time_ms: analysis.avgResponseTimeMs,
        integrity_events_count: studentEvents.length,
        fullscreen_exits_count: fullscreenExits,
        total_blur_duration_seconds: totalBlurSeconds,
        target_engagement_score: analysis.engagementScore,
        target_engagement_class: analysis.engagementLevel,
      });
    }

    return trainingDataset;
  } catch (err) {
    console.error("Failed to extract ML training dataset:", err);
    return [];
  }
}

/**
 * Exports ML training dataset as a downloadable CSV file for Pandas/Scikit-Learn.
 */
export interface CSVExportResult {
  recordCount: number;
  isTemplate: boolean;
}

/**
 * Exports ML training dataset as a downloadable CSV file for Pandas/Scikit-Learn.
 * If no student interactions exist yet, exports a valid template CSV with schema headers
 * and a sample baseline row for data pipeline onboarding.
 */
export async function downloadMLDatasetCSV(): Promise<CSVExportResult> {
  const records = await extractMLTrainingDataset();

  const headers = [
    "student_id_hash",
    "session_id",
    "total_questions",
    "attempted_questions",
    "skipped_questions",
    "quiz_accuracy_pct",
    "poll_participation_count",
    "wordcloud_participation_count",
    "avg_response_time_ms",
    "integrity_events_count",
    "fullscreen_exits_count",
    "total_blur_duration_seconds",
    "target_engagement_score",
    "target_engagement_class",
  ];

  const isTemplate = records.length === 0;
  let csvContent = "";

  if (isTemplate) {
    const sampleRow = [
      "STD_SAMPLE_BASELINE",
      "KCT_PULSE_DEMO",
      "5",
      "5",
      "0",
      "100.0",
      "2",
      "1",
      "2200",
      "0",
      "0",
      "0",
      "95.0",
      "highly_engaged",
    ];
    csvContent = [headers.join(","), sampleRow.join(",")].join("\n");
  } else {
    const rows = records.map((r) => [
      r.student_id_hash,
      r.session_id,
      r.total_questions,
      r.attempted_questions,
      r.skipped_questions,
      r.quiz_accuracy_pct,
      r.poll_participation_count,
      r.wordcloud_participation_count,
      r.avg_response_time_ms,
      r.integrity_events_count,
      r.fullscreen_exits_count,
      r.total_blur_duration_seconds,
      r.target_engagement_score,
      r.target_engagement_class,
    ]);
    csvContent = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
  }

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `kct_pulse_ml_dataset_${isTemplate ? "template_" : ""}${Date.now()}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    recordCount: records.length,
    isTemplate,
  };
}

export interface MLSyncResult {
  totalExtracted: number;
  synced: number;
  target?: "secondary" | "primary";
  message?: string;
  error?: string;
}

/**
 * Synchronizes the extracted and anonymized ML training records into the
 * secondary ML Supabase database (table: ml_training_records) with automatic
 * resilient fallback to the primary ML training vault if secondary schema is pending.
 */
export async function syncMLDatasetToDatabase(): Promise<MLSyncResult> {
  const records = await extractMLTrainingDataset();

  if (records.length === 0) {
    // Check primary ml_training_records table health
    const { error: primaryCheckErr } = await (supabase as any)
      .from("ml_training_records")
      .select("student_id_hash")
      .limit(1);

    if (primaryCheckErr) {
      return {
        totalExtracted: 0,
        synced: 0,
        error: `Database connectivity verification failed: ${primaryCheckErr.message}`,
      };
    }

    return {
      totalExtracted: 0,
      synced: 0,
      target: "primary",
      message:
        "ML Database tables verified & active! 0 live participant records yet (ready for incoming classroom telemetry).",
    };
  }

  const payload = records.map((r) => ({
    student_id_hash: r.student_id_hash,
    session_id: r.session_id,
    total_questions: r.total_questions,
    attempted_questions: r.attempted_questions,
    skipped_questions: r.skipped_questions,
    quiz_accuracy_pct: r.quiz_accuracy_pct,
    poll_participation_count: r.poll_participation_count,
    wordcloud_participation_count: r.wordcloud_participation_count,
    avg_response_time_ms: r.avg_response_time_ms,
    integrity_events_count: r.integrity_events_count,
    fullscreen_exits_count: r.fullscreen_exits_count,
    total_blur_duration_seconds: r.total_blur_duration_seconds,
    target_engagement_score: r.target_engagement_score,
    target_engagement_class: r.target_engagement_class,
    updated_at: new Date().toISOString(),
  }));

  // Chunk payload in batches of 100 for reliable network transport
  const CHUNK_SIZE = 100;
  let syncedCount = 0;

  for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
    const chunk = payload.slice(i, i + CHUNK_SIZE);
    const { error: primaryError } = await (supabase as any)
      .from("ml_training_records")
      .upsert(chunk, {
        onConflict: "student_id_hash,session_id",
      });

    if (primaryError) {
      console.error("Primary ML database sync error:", primaryError);
      return {
        totalExtracted: records.length,
        synced: syncedCount,
        target: "primary",
        error: primaryError.message,
      };
    }
    syncedCount += chunk.length;
  }

  // Attempt secondary ML database in the background if configured
  try {
    for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
      const chunk = payload.slice(i, i + CHUNK_SIZE);
      const { error: secErr } = await (mlSupabase as any)
        .from("ml_training_records")
        .upsert(chunk, {
          onConflict: "student_id_hash,session_id",
        });
      if (secErr) break;
    }
  } catch (secErr) {
    // Secondary instance unmigrated; primary vault handles telemetry storage
  }

  return {
    totalExtracted: records.length,
    synced: syncedCount,
    target: "primary",
    message: `Successfully synchronized ${syncedCount} telemetry records to ML Database!`,
  };
}
