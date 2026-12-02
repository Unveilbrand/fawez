import { BetaAnalyticsDataClient } from "@google-analytics/data";

// Server-only GA4 Data API client. Never expose these env vars to the client.
export function getAnalyticsClient() {
  const { GA_CLIENT_EMAIL, GA_PRIVATE_KEY, GA_PROPERTY_ID } = process.env;
  const missing = ["GA_CLIENT_EMAIL", "GA_PRIVATE_KEY", "GA_PROPERTY_ID"].filter(
    (k) => !process.env[k]
  );
  if (missing.length) {
    throw new Error(`GA not configured — missing env vars: ${missing.join(", ")}`);
  }

  // Vercel/env files store the PEM with escaped newlines — restore them
  const privateKey = GA_PRIVATE_KEY!.replace(/\\n/g, "\n").replace(/^"|"$/g, "");

  return {
    client: new BetaAnalyticsDataClient({
      credentials: { client_email: GA_CLIENT_EMAIL, private_key: privateKey },
    }),
    property: `properties/${GA_PROPERTY_ID}`,
  };
}

type Row = { metricValues?: { value?: string | null }[] | null } | undefined;
const val = (row: Row, i: number) => Number(row?.metricValues?.[i]?.value ?? 0);

export async function getAnalyticsReport(startDate: string, endDate: string) {
  const { client, property } = getAnalyticsClient();

  const [totals, daily, countries, devices, pages] = await Promise.all([
    client.runReport({
      property,
      dateRanges: [{ startDate, endDate }],
      metrics: [
        { name: "sessions" },
        { name: "totalUsers" },
        { name: "newUsers" },
        { name: "screenPageViews" },
        { name: "averageSessionDuration" },
        { name: "bounceRate" },
        { name: "engagedSessions" },
      ],
    }),
    client.runReport({
      property,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ dimension: { dimensionName: "date" } }],
    }),
    client.runReport({
      property,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "country" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
      limit: 5,
    }),
    client.runReport({
      property,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "deviceCategory" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
    }),
    client.runReport({
      property,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "screenPageViews" }, { name: "totalUsers" }],
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: 10,
    }),
  ]);

  const t = totals[0]?.rows?.[0];
  const sessions = val(t, 0);
  const pageViews = val(t, 3);

  return {
    totals: {
      sessions,
      totalUsers: val(t, 1),
      newUsers: val(t, 2),
      pageViews,
      avgSessionDuration: val(t, 4),
      bounceRate: Number(t?.metricValues?.[5]?.value ?? 0),
      engagedSessions: val(t, 6),
      pagesPerSession: sessions ? pageViews / sessions : 0,
    },
    dailyUsers: (daily[0]?.rows ?? []).map((r) => ({
      date: r.dimensionValues?.[0]?.value ?? "",
      users: Number(r.metricValues?.[0]?.value ?? 0),
    })),
    countries: (countries[0]?.rows ?? []).map((r) => ({
      name: r.dimensionValues?.[0]?.value ?? "",
      users: Number(r.metricValues?.[0]?.value ?? 0),
    })),
    devices: (devices[0]?.rows ?? []).map((r) => ({
      name: r.dimensionValues?.[0]?.value ?? "",
      users: Number(r.metricValues?.[0]?.value ?? 0),
    })),
    topPages: (pages[0]?.rows ?? []).map((r) => ({
      path: r.dimensionValues?.[0]?.value ?? "",
      views: Number(r.metricValues?.[0]?.value ?? 0),
      users: Number(r.metricValues?.[1]?.value ?? 0),
    })),
  };
}
