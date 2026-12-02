"use client";

import { useEffect, useMemo, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { getSupabaseBrowser } from "@/lib/supabase/client";

type Report = {
  range: { startDate: string; endDate: string };
  bookings: number;
  totals: {
    sessions: number;
    totalUsers: number;
    newUsers: number;
    pageViews: number;
    avgSessionDuration: number;
    bounceRate: number;
    engagedSessions: number;
    pagesPerSession: number;
  };
  dailyUsers: { date: string; users: number }[];
  countries: { name: string; users: number }[];
  devices: { name: string; users: number }[];
  topPages: { path: string; views: number; users: number }[];
};

const DEVICE_COLORS = ["#720142", "#B2DAFF", "#9ca3af"];

function fmtDuration(sec: number) {
  if (!sec) return "0s";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="rounded-xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.05)]">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-2 text-2xl font-bold" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
    </div>
  );
}

function Reports() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      const {
        data: { session },
      } = await getSupabaseBrowser().auth.getSession();
      const res = await fetch(`/api/admin/analytics?month=${month}`, {
        headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
      });
      const json = await res.json();
      if (res.ok) setReport(json);
      else setError(json.error ?? "Could not load analytics.");
      setLoading(false);
    })();
  }, [month]);

  const line = useMemo(() => {
    const rows = report?.dailyUsers ?? [];
    if (!rows.length) return null;
    const W = 1000;
    const H = 240;
    const PAD = 8;
    const max = Math.max(1, ...rows.map((r) => r.users));
    const pts = rows.map((r, i) => ({
      x: PAD + (i * (W - PAD * 2)) / Math.max(1, rows.length - 1),
      y: H - PAD - (r.users / max) * (H - PAD * 2),
    }));
    return { path: pts.map((p) => `${p.x},${p.y}`).join(" "), max };
  }, [report]);

  const donut = useMemo(() => {
    const rows = report?.devices ?? [];
    const total = rows.reduce((s, r) => s + r.users, 0);
    if (!total) return null;
    const C = 2 * Math.PI * 45;
    let offset = 0;
    const segments = rows.map((r, i) => {
      const frac = r.users / total;
      const seg = { ...r, dash: frac * C, offset: -offset * C, color: DEVICE_COLORS[i % DEVICE_COLORS.length] };
      offset += frac;
      return seg;
    });
    return { segments, total, C };
  }, [report]);

  const maxCountry = Math.max(1, ...(report?.countries ?? []).map((c) => c.users));
  const t = report?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Analytics report</h1>
          <p className="mt-1 text-xs text-gray-500">
            Website traffic from Google Analytics 4 · Bookings from the platform database
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-black outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
          >
            Download PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-600">{error}</div>
      )}

      {loading ? (
        <p className="py-16 text-center text-sm text-gray-400">Loading report…</p>
      ) : !report ? null : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Sessions" value={t!.sessions} />
            <Stat label="Total users" value={t!.totalUsers} />
            <Stat label="New users" value={t!.newUsers} />
            <Stat label="Page views" value={t!.pageViews} />
            <Stat label="Avg. engagement" value={fmtDuration(t!.avgSessionDuration)} />
            <Stat label="Bounce rate" value={`${(t!.bounceRate * 100).toFixed(1)}%`} />
            <Stat label="Engaged sessions" value={t!.engagedSessions} />
            <Stat label="Pages / session" value={t!.pagesPerSession.toFixed(2)} />
            <Stat label="New bookings" value={report.bookings} accent="#720142" />
            <Stat
              label="Session → booking"
              value={t!.sessions ? `${((report.bookings / t!.sessions) * 100).toFixed(1)}%` : "—"}
              accent="#720142"
            />
          </div>

          <div className="rounded-xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.05)]">
            <h2 className="text-base font-bold text-black">Daily active users</h2>
            {line ? (
              <svg viewBox="0 0 1000 260" className="mt-6 w-full">
                {[0, 0.33, 0.66, 1].map((f) => (
                  <g key={f}>
                    <line x1="0" x2="1000" y1={20 + f * 220} y2={20 + f * 220} stroke="#f0f0f0" />
                    <text x="0" y={16 + f * 220} fontSize="12" fill="#9ca3af">
                      {Math.round(line.max * (1 - f))}
                    </text>
                  </g>
                ))}
                <g transform="translate(0,20)">
                  <polyline
                    points={line.path}
                    fill="none"
                    stroke="#720142"
                    strokeWidth="2.5"
                  />
                </g>
              </svg>
            ) : (
              <p className="py-10 text-center text-sm text-gray-400">No traffic this month</p>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.05)]">
              <h2 className="text-base font-bold text-black">Top 5 countries</h2>
              {report.countries.length ? (
                <div className="mt-6 space-y-4">
                  {report.countries.map((c) => (
                    <div key={c.name} className="flex items-center gap-3">
                      <span className="w-24 truncate text-xs text-gray-500">{c.name}</span>
                      <div className="h-4 flex-1 rounded bg-gray-50">
                        <div
                          className="h-4 rounded bg-primary transition-all"
                          style={{ width: `${(c.users / maxCountry) * 100}%` }}
                          title={`${c.users} users`}
                        />
                      </div>
                      <span className="w-8 text-right text-xs text-gray-500">{c.users}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-gray-400">No data this month</p>
              )}
            </div>

            <div className="rounded-xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.05)]">
              <h2 className="text-base font-bold text-black">Devices</h2>
              {donut ? (
                <div className="mt-6 flex flex-col items-center">
                  <svg viewBox="0 0 120 120" className="w-48">
                    {donut.segments.map((s) => (
                      <circle
                        key={s.name}
                        cx="60"
                        cy="60"
                        r="45"
                        fill="none"
                        stroke={s.color}
                        strokeWidth="30"
                        strokeDasharray={`${s.dash} ${donut.C}`}
                        strokeDashoffset={s.offset}
                        transform="rotate(-90 60 60)"
                      />
                    ))}
                    <text x="60" y="65" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#000">
                      {donut.total}
                    </text>
                  </svg>
                  <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs text-black">
                    {donut.segments.map((s) => (
                      <span key={s.name} className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full" style={{ background: s.color }} />
                        {s.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-gray-400">No data this month</p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.05)]">
            <h2 className="text-base font-bold text-black">Top pages</h2>
            <table className="mt-4 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs uppercase text-gray-400">
                  <th className="pb-3 pr-4 font-medium">Page</th>
                  <th className="pb-3 pr-4 font-medium">Views</th>
                  <th className="pb-3 font-medium">Users</th>
                </tr>
              </thead>
              <tbody>
                {report.topPages.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-gray-400">
                      No data this month
                    </td>
                  </tr>
                ) : (
                  report.topPages.map((p) => (
                    <tr key={p.path} className="border-b border-gray-50 last:border-0">
                      <td className="py-3 pr-4 font-medium text-black">{p.path}</td>
                      <td className="py-3 pr-4 text-black">{p.views}</td>
                      <td className="py-3 text-black">{p.users}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AdminShell>
      <Reports />
    </AdminShell>
  );
}
