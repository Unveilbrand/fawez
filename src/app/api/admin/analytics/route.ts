import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/supabase/verify-admin";
import { getAnalyticsReport } from "@/lib/analytics";

// GET /api/admin/analytics?month=YYYY-MM — GA4 report for the dev admin only
export async function GET(request: Request) {
  const { supabase, email, error } = await verifyAdmin(request);
  if (error) return error;
  if (!process.env.DEV_EMAIL || email !== process.env.DEV_EMAIL.toLowerCase()) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month") ?? "";
  const month = /^\d{4}-\d{2}$/.test(monthParam)
    ? new Date(`${monthParam}-01T00:00:00`)
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const y = month.getFullYear();
  const m = month.getMonth();
  const lastDay = new Date(y, m + 1, 0);
  const today = new Date();
  const end = lastDay > today ? today : lastDay;
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const startDate = fmt(new Date(y, m, 1));
  const endDate = fmt(end);

  try {
    const [ga, bookingsCount] = await Promise.all([
      getAnalyticsReport(startDate, endDate),
      supabase!
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .gte("created_at", `${startDate}T00:00:00`)
        .lte("created_at", `${endDate}T23:59:59.999`)
        .then((r) => r.count ?? 0),
    ]);

    return NextResponse.json({
      range: { startDate, endDate },
      bookings: bookingsCount,
      ...ga,
    });
  } catch (err) {
    console.error("[analytics] report failed:", err);
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: `Could not load analytics: ${msg}` }, { status: 500 });
  }
}
