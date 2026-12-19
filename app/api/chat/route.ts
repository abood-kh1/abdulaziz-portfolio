import { askAssistant } from "@/lib/assistant/server";
import { handler } from "@/lib/assistant/http.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
const daily = Number(process.env.CHAT_DAILY_LIMIT ?? 500);
const post = handler(askAssistant, { daily: Number.isSafeInteger(daily) && daily >= 0 ? daily : 0 });
export async function POST(request: Request) {
  return post(request);
}
