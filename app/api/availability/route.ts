// Expose only whether a server credential is configured. This does not test the balance.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    { configured: Boolean(process.env.FAL_KEY?.trim()) },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
