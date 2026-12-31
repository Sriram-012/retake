import { client, guard, fail, failure } from "@/lib/server";
export async function POST(req: Request) {
  const blocked = guard(req, true);
  if (blocked) return blocked;
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || file.size > 4000000 || file.size < 16)
    return fail("Choose a valid file up to 4 MB.");
  const b = new DataView(await file.slice(0, 16).arrayBuffer());
  const mime =
    b.getUint32(0) === 0x89504e47 && b.getUint32(4) === 0x0d0a1a0a
      ? "image/png"
      : b.getUint32(0) >>> 8 === 0xffd8ff
        ? "image/jpeg"
        : b.getUint32(0) === 0x52494646 && b.getUint32(8) === 0x57454250
          ? "image/webp"
          : b.getUint32(4) === 0x66747970
            ? "video/mp4"
            : b.getUint32(0) === 0x1a45dfa3
              ? "video/webm"
              : "";
  if (!mime || mime !== file.type)
    return fail("Choose a JPEG, PNG, WebP, MP4 or WebM file.");
  try {
    return Response.json({
      mime,
      url: await client().storage.upload(
        new File([file], "reference." + mime.split("/")[1], { type: mime }),
      ),
    });
  } catch (e) {
    return failure(e);
  }
}
