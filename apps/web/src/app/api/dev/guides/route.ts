import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auth } from "@clerk/nextjs/server";
import { guides } from "@/screens/guide-steps";

async function location() {
  if (process.env.NODE_ENV !== "development" || process.env.NEXT_PUBLIC_PAYSPLIT_MOCK_GUIDES !== "1") {
    return new Response(null, { status: 404 });
  }
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });
  const account = createHash("sha256").update(userId).digest("hex");
  const directory = join(tmpdir(), "paysplit-web-guide-mock", account);
  await mkdir(directory, { recursive: true });
  return directory;
}

export async function GET() {
  const directory = await location();
  if (directory instanceof Response) return directory;
  const saved = await readdir(/* turbopackIgnore: true */ directory);
  return Response.json(
    { guidesSeen: saved.filter((name) => Object.hasOwn(guides, name)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: Request) {
  const directory = await location();
  if (directory instanceof Response) return directory;
  const name: unknown = await request.json().catch(() => null);
  if (typeof name !== "string" || !Object.hasOwn(guides, name)) {
    return new Response(null, { status: 400 });
  }
  await writeFile(join(directory, name), "");
  return new Response(null, { status: 204 });
}

export async function DELETE() {
  const directory = await location();
  if (directory instanceof Response) return directory;
  await Promise.all(Object.keys(guides).map((name) => rm(join(directory, name), { force: true })));
  return new Response(null, { status: 204 });
}
