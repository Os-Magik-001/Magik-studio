import type { NextRequest } from "next/server";
import { getAgency } from "@/lib/brand-server";
import { HELLO, answerTo } from "@/lib/franchise/address";

// Asked by the Franchises app when a franchise's web address is checked: which agency does this
// address open? The answer proves it without saying anything else.
export async function GET(request: NextRequest) {
  const word = request.nextUrl.searchParams.get("word") ?? "";
  if (!HELLO.test(word)) return new Response(null, { status: 400 });
  return Response.json({ answer: answerTo((await getAgency()).id, word) }, { headers: { "cache-control": "no-store" } });
}
