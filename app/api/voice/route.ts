import { askAssistant, openSpeechSession, transcribeAudio } from "@/lib/assistant/server";
import { voiceHandler } from "@/lib/assistant/voice-http.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
const daily = Number(process.env.VOICE_DAILY_LIMIT ?? 150);
const post = voiceHandler(
  { ask: (message, history, signal, budgetMs) => askAssistant(message, history, signal, undefined, budgetMs), transcribe: transcribeAudio, speech: openSpeechSession },
  {
    daily: Number.isSafeInteger(daily) && daily >= 0 ? daily : 0,
    // Timings and outcome only: never the question, the answer or the evidence.
    log: ({ internal, ...timing }: Record<string, unknown>) =>
      console.info(
        "[voice]",
        JSON.stringify({
          ...timing,
          reason: (internal as { reason?: unknown })?.reason,
          ms: (internal as { timingsMs?: unknown })?.timingsMs,
          skipped: (internal as { budgetSkipped?: unknown })?.budgetSkipped,
        }),
      ),
  },
);
export async function POST(request: Request) {
  return post(request);
}
