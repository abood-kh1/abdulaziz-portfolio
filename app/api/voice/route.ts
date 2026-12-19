import { askAssistant, openSpeechSession, transcribeAudio } from "@/lib/assistant/server";
import { voiceHandler } from "@/lib/assistant/voice-http.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
const daily = Number(process.env.VOICE_DAILY_LIMIT ?? 150);
const post = voiceHandler(
  { ask: (message, history, signal) => askAssistant(message, history, signal), transcribe: transcribeAudio, speech: openSpeechSession },
  {
    daily: Number.isSafeInteger(daily) && daily >= 0 ? daily : 0,
    log: ({ internal: _internal, ...timing }: Record<string, unknown>) => console.info("[voice]", JSON.stringify(timing)),
  },
);
export async function POST(request: Request) {
  return post(request);
}
