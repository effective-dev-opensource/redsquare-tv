import { queryCatalog, snapshot } from "../../../../lib/catalog-server";
import { validateQuery } from "../../../../lib/catalog-query";

export const runtime = "nodejs";
const maximumBytes = 256 * 1024;
const headers = { "Cache-Control": "private, no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Запрос разрешён только с этого сайта." }, { status: 403, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Ожидается JSON." }, { status: 415, headers });
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "Отсутствует тело запроса." }, { status: 400, headers });
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBytes) { await reader.cancel(); return Response.json({ error: "Запрос слишком большой." }, { status: 413, headers }); }
      chunks.push(value);
    }
    const input = validateQuery(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (input.snapshot && input.snapshot !== snapshot) return Response.json({ error: "Каталог обновился. Загружаем новую выдачу.", snapshot }, { status: 409, headers });
    return Response.json(queryCatalog(input), { headers });
  } catch {
    return Response.json({ error: "Не удалось прочитать параметры. Повторите запрос." }, { status: 400, headers });
  }
}
