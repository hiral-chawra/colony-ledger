"use client";

import { useMemo } from "react";
import { Area, AreaChart } from "@/components/charts/area-chart";
import { Bar } from "@/components/charts/bar";
import { BarChart } from "@/components/charts/bar-chart";
import { BarXAxis } from "@/components/charts/bar-x-axis";
import { BarYAxis } from "@/components/charts/bar-y-axis";
import { ComposedChart } from "@/components/charts/composed-chart";
import { Grid } from "@/components/charts/grid";
import {
  Legend,
  LegendItem,
  LegendLabel,
  LegendMarker,
} from "@/components/charts/legend";
import { Line } from "@/components/charts/line";
import { PieCenter } from "@/components/charts/pie-center";
import { PieChart } from "@/components/charts/pie-chart";
import { PieSlice } from "@/components/charts/pie-slice";
import { SeriesBar } from "@/components/charts/series-bar";
import { ChartTooltip } from "@/components/charts/tooltip";
import { XAxis } from "@/components/charts/x-axis";
import { YAxis } from "@/components/charts/y-axis";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DashboardFilters, useFilteredDashboardData } from "@/components/DashboardEnhancements";
import { useColony } from "@/context/ColonyContext";

export interface MonthlySummaryPoint {
  month: string;
  billed: number;
  collected: number;
  expenses: number;
}

export interface ExpenseCategoryPoint {
  category: string;
  amount: number;
}

interface DashboardChartsProps {
  monthlyData: MonthlySummaryPoint[];
  expenseBreakdown: ExpenseCategoryPoint[];
}

const CHART_COLORS = [
  "#2563eb", // Blue
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#8b5cf6", // Violet
  "#ec4899", // Pink
  "#64748b", // Slate
];

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseMonthToDate(label: string, fallbackIndex: number): Date {
  const isoMatch = /^(\d{4})-(\d{2})$/.exec(label.trim());
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, 1);
  }
  const parts = label.trim().split(/\s+/);
  const mKey = parts[0]?.toLowerCase() ?? "";
  const mIdx = MONTH_INDEX[mKey];
  const yr = Number(parts[1]) || new Date().getFullYear();
  if (mIdx !== undefined) {
    return new Date(yr, mIdx, 1);
  }
  return new Date(new Date().getFullYear(), fallbackIndex, 1);
}

const glassCardClass = "border-border/50 bg-card/75 shadow-sm backdrop-blur-md";

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="h-56 flex items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground px-4 text-center">
      {message}
    </div>
  );
}

function formatInr(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatCompactInr(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${value}`;
}

export function DashboardCharts({
  monthlyData,
  expenseBreakdown,
}: DashboardChartsProps) {
  const collectionTrend = useMemo(
    () =>
      monthlyData
        .map((row, idx) => ({
          date: parseMonthToDate(row.month, idx),
          label: row.month,
          rate: row.billed > 0 ? Math.round((row.collected / row.billed) * 100) : 0,
        }))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [monthlyData],
  );

  const pieData = useMemo(
    () =>
      expenseBreakdown.map((item, idx) => ({
        label: item.category,
        value: item.amount,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      })),
    [expenseBreakdown],
  );

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {/* 1. Monthly Billed vs Collected */}
      <Card className={`${glassCardClass} lg:col-span-2`}>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Monthly Billed vs. Collected</CardTitle>
          <CardDescription>Maintenance accounting and expense outflow</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {monthlyData.length === 0 ? (
            <EmptyChart message="No monthly invoices generated yet. Billing vs. collection bars will appear here." />
          ) : (
            <>
              <BarChart
                data={monthlyData as unknown as Record<string, unknown>[]}
                xDataKey="month"
                aspectRatio="2.2 / 1"
                barGap={0.18}
              >
                <Grid horizontal />
                <Bar dataKey="billed" fill="#94a3b8" lineCap={6} />
                <Bar dataKey="collected" fill="#10b981" lineCap={6} />
                <Bar dataKey="expenses" fill="#2563eb" lineCap={6} />
                <BarXAxis />
                <YAxis formatValue={formatCompactInr} />
                <ChartTooltip
                  rows={(point) => [
                    { color: "#94a3b8", label: "Billed", value: formatInr(Number(point.billed ?? 0)) },
                    { color: "#10b981", label: "Collected", value: formatInr(Number(point.collected ?? 0)) },
                    { color: "#2563eb", label: "Expenses", value: formatInr(Number(point.expenses ?? 0)) },
                  ]}
                />
              </BarChart>
              <Legend
                className="flex-row flex-wrap gap-4 pt-1"
                items={[
                  { label: "Billed", value: 0, color: "#94a3b8" },
                  { label: "Collected", value: 0, color: "#10b981" },
                  { label: "Expenses", value: 0, color: "#2563eb" },
                ]}
              >
                <LegendItem className="flex items-center gap-1.5 text-xs">
                  <LegendMarker />
                  <LegendLabel />
                </LegendItem>
              </Legend>
            </>
          )}
        </CardContent>
      </Card>

      {/* 2. Expense Breakdown Donut */}
      <Card className={glassCardClass}>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Expense Breakdown</CardTitle>
          <CardDescription>Share by spending category</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center gap-4">
          {pieData.length === 0 ? (
            <div className="w-full">
              <EmptyChart message="No approved expenses recorded yet." />
            </div>
          ) : (
            <>
              <PieChart data={pieData} size={220} innerRadius={58} padAngle={0.04} cornerRadius={4}>
                {pieData.map((_, idx) => (
                  <PieSlice key={idx} index={idx} />
                ))}
                <PieCenter defaultLabel="Total" prefix="₹" />
              </PieChart>
              <Legend
                className="flex-row flex-wrap justify-center gap-3"
                items={pieData.map((d) => ({ label: d.label, value: d.value, color: d.color }))}
              >
                <LegendItem className="flex items-center gap-1.5 text-xs">
                  <LegendMarker />
                  <LegendLabel />
                </LegendItem>
              </Legend>
            </>
          )}
        </CardContent>
      </Card>

      {/* 3. Collection Rate Trend */}
      <Card className={`${glassCardClass} md:col-span-2 lg:col-span-3`}>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Monthly Collection Rate</CardTitle>
          <CardDescription>Percentage of billed maintenance recovered each month</CardDescription>
        </CardHeader>
        <CardContent>
          {collectionTrend.length === 0 ? (
            <EmptyChart message="Collection percentage trend will appear once invoices are generated." />
          ) : (
            <AreaChart
              data={collectionTrend as unknown as Record<string, unknown>[]}
              xDataKey="date"
              aspectRatio="3.2 / 1"
            >
              <Grid horizontal />
              <Area dataKey="rate" fill="#10b981" stroke="#10b981" fillOpacity={0.28} />
              <XAxis />
              <YAxis formatValue={(v) => `${Math.round(v)}%`} />
              <ChartTooltip
                rows={(point) => [
                  { color: "#10b981", label: "Collection Rate", value: `${Number(point.rate ?? 0)}%` },
                ]}
              />
            </AreaChart>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const DEFAULT_FILTERS: DashboardFilters = {
  timeframe: "6m",
  customMonth: new Date().toISOString().slice(0, 7),
  wing: "all",
  category: "all",
};

export function ResidentAnalyticsSection({ filters = DEFAULT_FILTERS }: { filters?: DashboardFilters }) {
  const { currentUser, invoices, expenses, ledgerTransactions } = useColony();
  const filtered = useFilteredDashboardData(filters);
  const activeInvoices = filtered?.filteredInvoices ?? invoices;
  const activeExpenses = filtered?.filteredExpenses ?? expenses;
  const activeLedger = filtered?.filteredLedger ?? ledgerTransactions;

  const monthlyData: MonthlySummaryPoint[] = useMemo(() => {
    const map = new Map<string, MonthlySummaryPoint>();
    for (const inv of activeInvoices) {
      const entry = map.get(inv.month) ?? {
        month: inv.month,
        billed: 0,
        collected: 0,
        expenses: 0,
      };
      entry.billed += inv.amount;
      if (inv.status === "paid") entry.collected += inv.amount;
      map.set(inv.month, entry);
    }

    for (const exp of activeExpenses) {
      if (exp.status !== "approved") continue;
      const d = new Date(exp.date);
      const label = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const existing = map.get(label);
      if (existing) existing.expenses += exp.amount;
    }

    return Array.from(map.values()).slice(-12);
  }, [activeInvoices, activeExpenses]);

  const expenseBreakdown: ExpenseCategoryPoint[] = useMemo(() => {
    const totals = new Map<string, number>();
    for (const exp of activeExpenses) {
      if (exp.status === "approved") {
        const key = exp.category || "other";
        totals.set(key, (totals.get(key) ?? 0) + exp.amount);
      }
    }
    if (totals.size === 0) {
      for (const tx of activeLedger) {
        if (tx.type === "expense") {
          const key = tx.category || "other";
          totals.set(key, (totals.get(key) ?? 0) + tx.amount);
        }
      }
    }
    return Array.from(totals.entries()).map(([category, amount]) => ({
      category: category.charAt(0).toUpperCase() + category.slice(1),
      amount,
    }));
  }, [activeExpenses, activeLedger]);

  const flatTimeline = useMemo(() => {
    const relevant = currentUser.flatNo
      ? activeInvoices.filter((i) => i.flatNo === currentUser.flatNo)
      : activeInvoices;
    return relevant.slice(0, 12).reverse();
  }, [activeInvoices, currentUser.flatNo]);

  return (
    <section className="mb-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Society Financial Health</h2>
          <p className="text-sm text-muted-foreground">
            Live billing, collection trends, and expense breakdown
          </p>
        </div>
        {currentUser.flatNo && <Badge variant="outline">Flat {currentUser.flatNo}</Badge>}
      </div>

      <DashboardCharts monthlyData={monthlyData} expenseBreakdown={expenseBreakdown} />

      <Card className={glassCardClass}>
        <CardHeader>
          <CardTitle className="text-base">Your Flat Payment Timeline</CardTitle>
          <CardDescription>
            {currentUser.flatNo
              ? `Monthly status for Flat ${currentUser.flatNo}`
              : "Recent monthly invoice status"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {flatTimeline.length === 0 ? (
            <EmptyChart message="No maintenance bills found for your flat yet." />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {flatTimeline.map((inv) => {
                  const statusStyle =
                    inv.status === "paid"
                      ? "bg-success/10 text-success border-success/30"
                      : inv.status === "overdue"
                      ? "bg-destructive/10 text-destructive border-destructive/30"
                      : "bg-yellow-500/10 text-yellow-700 border-yellow-500/30";
                  return (
                    <div key={inv.id} className={`p-3 rounded-lg border ${statusStyle}`}>
                      <p className="text-xs font-semibold truncate">{inv.month}</p>
                      <p className="text-sm font-bold mt-0.5">{formatInr(inv.amount)}</p>
                      <p className="text-[10px] uppercase tracking-wide mt-1">{inv.status}</p>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-success" /> Paid
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" /> Pending
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-destructive" /> Overdue
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export function SecretaryAnalyticsSection({ filters = DEFAULT_FILTERS }: { filters?: DashboardFilters }) {
  const { invoices, ledgerTransactions, complaints, visitors } = useColony();
  const filtered = useFilteredDashboardData(filters);
  const activeInvoices = filtered?.filteredInvoices ?? invoices;
  const activeLedger = filtered?.filteredLedger ?? ledgerTransactions;
  const activeComplaints = filtered?.filteredComplaints ?? complaints;
  const activeVisitors = filtered?.filteredVisitors ?? visitors;

  // 1. Dues Aging Stacked Bar (0-30, 31-60, 60+ days)
  const agingData = useMemo(() => {
    const today = Date.now();
    const buckets: Record<
      string,
      { bucket: string; current: number; overdue31_60: number; overdue60Plus: number }
    > = {
      Pending: { bucket: "Pending (0–30d)", current: 0, overdue31_60: 0, overdue60Plus: 0 },
      Overdue: { bucket: "Overdue", current: 0, overdue31_60: 0, overdue60Plus: 0 },
    };

    for (const inv of activeInvoices) {
      if (inv.status === "paid") continue;
      const dueMs = new Date(inv.dueDate).getTime();
      const daysPastDue = Number.isFinite(dueMs)
        ? Math.max(0, Math.floor((today - dueMs) / 86400000))
        : 0;
      const target = inv.status === "overdue" ? buckets.Overdue : buckets.Pending;

      if (daysPastDue <= 30) target.current += inv.amount;
      else if (daysPastDue <= 60) target.overdue31_60 += inv.amount;
      else target.overdue60Plus += inv.amount;
    }

    return Object.values(buckets).filter(
      (b) => b.current > 0 || b.overdue31_60 > 0 || b.overdue60Plus > 0,
    );
  }, [activeInvoices]);

  // 2. Income vs. Expenses Cash Flow (ComposedChart)
  const cashFlowData = useMemo(() => {
    const byMonth = new Map<string, { month: string; income: number; expense: number }>();

    for (const tx of activeLedger) {
      const monthKey = tx.date.slice(0, 7);
      const entry = byMonth.get(monthKey) ?? { month: monthKey, income: 0, expense: 0 };
      if (tx.type === "income") entry.income += tx.amount;
      else entry.expense += tx.amount;
      byMonth.set(monthKey, entry);
    }

    return Array.from(byMonth.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12)
      .map((item, idx) => ({
        date: parseMonthToDate(item.month, idx),
        month: item.month,
        income: item.income,
        expense: item.expense,
        net: item.income - item.expense,
      }));
  }, [activeLedger]);

  // 3. Complaint Resolution Volume (Horizontal Bar by Priority)
  const complaintVolumeData = useMemo(() => {
    if (activeComplaints.length === 0) return [];
    const groups: Record<
      "high" | "medium" | "low",
      { priority: string; open: number; inProgress: number; resolved: number }
    > = {
      high: { priority: "High Priority", open: 0, inProgress: 0, resolved: 0 },
      medium: { priority: "Medium Priority", open: 0, inProgress: 0, resolved: 0 },
      low: { priority: "Low Priority", open: 0, inProgress: 0, resolved: 0 },
    };

    for (const c of activeComplaints) {
      const g = groups[c.priority];
      if (c.status === "open") g.open += 1;
      else if (c.status === "in-progress") g.inProgress += 1;
      else g.resolved += 1;
    }

    return Object.values(groups);
  }, [activeComplaints]);

  // 4. Gate Visitor Traffic (by purpose)
  const visitorTrafficData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of activeVisitors) {
      counts.set(v.purpose, (counts.get(v.purpose) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([purpose, count]) => ({ purpose, count }));
  }, [activeVisitors]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Dues Aging Stacked Bar */}
      <Card className={glassCardClass}>
        <CardHeader>
          <CardTitle className="text-base">Dues Aging Breakdown</CardTitle>
          <CardDescription>Pending & overdue maintenance split by 0–30, 31–60, and 60+ days</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {agingData.length === 0 ? (
            <EmptyChart message="No unpaid maintenance dues right now." />
          ) : (
            <>
              <BarChart
                data={agingData as unknown as Record<string, unknown>[]}
                xDataKey="bucket"
                stacked
                aspectRatio="2 / 1"
              >
                <Grid horizontal />
                <Bar dataKey="current" fill="#f59e0b" lineCap={4} />
                <Bar dataKey="overdue31_60" fill="#f97316" lineCap={4} />
                <Bar dataKey="overdue60Plus" fill="#ef4444" lineCap={4} />
                <BarXAxis />
                <YAxis formatValue={formatCompactInr} />
                <ChartTooltip
                  rows={(point) => [
                    { color: "#f59e0b", label: "0–30 Days", value: formatInr(Number(point.current ?? 0)) },
                    { color: "#f97316", label: "31–60 Days", value: formatInr(Number(point.overdue31_60 ?? 0)) },
                    { color: "#ef4444", label: "60+ Days", value: formatInr(Number(point.overdue60Plus ?? 0)) },
                  ]}
                />
              </BarChart>
              <Legend
                className="flex-row flex-wrap gap-4"
                items={[
                  { label: "0–30 Days", value: 0, color: "#f59e0b" },
                  { label: "31–60 Days", value: 0, color: "#f97316" },
                  { label: "60+ Days", value: 0, color: "#ef4444" },
                ]}
              >
                <LegendItem className="flex items-center gap-1.5 text-xs">
                  <LegendMarker />
                  <LegendLabel />
                </LegendItem>
              </Legend>
            </>
          )}
        </CardContent>
      </Card>

      {/* Income vs. Expenses Cash Flow */}
      <Card className={glassCardClass}>
        <CardHeader>
          <CardTitle className="text-base">Income vs. Expenses Cash Flow</CardTitle>
          <CardDescription>Maintenance & donations vs. approved expenses with net surplus/deficit</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {cashFlowData.length === 0 ? (
            <EmptyChart message="No ledger transactions recorded yet." />
          ) : (
            <>
              <ComposedChart
                data={cashFlowData as unknown as Record<string, unknown>[]}
                xDataKey="date"
                aspectRatio="2 / 1"
                insetBarsForXAxis
              >
                <Grid horizontal />
                <SeriesBar dataKey="income" fill="#10b981" />
                <SeriesBar dataKey="expense" fill="#ef4444" />
                <Line dataKey="net" stroke="#2563eb" strokeWidth={2.5} />
                <XAxis />
                <YAxis formatValue={formatCompactInr} />
                <ChartTooltip
                  rows={(point) => [
                    { color: "#10b981", label: "Income", value: formatInr(Number(point.income ?? 0)) },
                    { color: "#ef4444", label: "Expenses", value: formatInr(Number(point.expense ?? 0)) },
                    { color: "#2563eb", label: "Net Surplus", value: formatInr(Number(point.net ?? 0)) },
                  ]}
                />
              </ComposedChart>
              <Legend
                className="flex-row flex-wrap gap-4"
                items={[
                  { label: "Income", value: 0, color: "#10b981" },
                  { label: "Expenses", value: 0, color: "#ef4444" },
                  { label: "Net Surplus", value: 0, color: "#2563eb" },
                ]}
              >
                <LegendItem className="flex items-center gap-1.5 text-xs">
                  <LegendMarker />
                  <LegendLabel />
                </LegendItem>
              </Legend>
            </>
          )}
        </CardContent>
      </Card>

      {/* Complaint Resolution Volume (Horizontal Bar) */}
      <Card className={glassCardClass}>
        <CardHeader>
          <CardTitle className="text-base">Complaint Resolution Volume</CardTitle>
          <CardDescription>Open, In Progress, and Resolved complaints by priority</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {complaintVolumeData.length === 0 ? (
            <EmptyChart message="No complaints filed yet." />
          ) : (
            <>
              <BarChart
                data={complaintVolumeData as unknown as Record<string, unknown>[]}
                xDataKey="priority"
                orientation="horizontal"
                stacked
                aspectRatio="2 / 1"
              >
                <Grid vertical />
                <Bar dataKey="open" fill="#ef4444" lineCap={4} />
                <Bar dataKey="inProgress" fill="#f59e0b" lineCap={4} />
                <Bar dataKey="resolved" fill="#10b981" lineCap={4} />
                <BarYAxis />
                <BarXAxis formatLargeNumbers={false} />
                <ChartTooltip
                  rows={(point) => [
                    { color: "#ef4444", label: "Open", value: String(point.open ?? 0) },
                    { color: "#f59e0b", label: "In Progress", value: String(point.inProgress ?? 0) },
                    { color: "#10b981", label: "Resolved", value: String(point.resolved ?? 0) },
                  ]}
                />
              </BarChart>
              <Legend
                className="flex-row flex-wrap gap-4"
                items={[
                  { label: "Open", value: 0, color: "#ef4444" },
                  { label: "In Progress", value: 0, color: "#f59e0b" },
                  { label: "Resolved", value: 0, color: "#10b981" },
                ]}
              >
                <LegendItem className="flex items-center gap-1.5 text-xs">
                  <LegendMarker />
                  <LegendLabel />
                </LegendItem>
              </Legend>
            </>
          )}
        </CardContent>
      </Card>

      {/* Gate Visitor Traffic */}
      <Card className={glassCardClass}>
        <CardHeader>
          <CardTitle className="text-base">Gate Visitor Traffic</CardTitle>
          <CardDescription>Visitor check-ins grouped by entry purpose</CardDescription>
        </CardHeader>
        <CardContent>
          {visitorTrafficData.length === 0 ? (
            <EmptyChart message="No visitor entries logged at the gate yet." />
          ) : (
            <BarChart
              data={visitorTrafficData as unknown as Record<string, unknown>[]}
              xDataKey="purpose"
              aspectRatio="2 / 1"
            >
              <Grid horizontal />
              <Bar dataKey="count" fill="#2563eb" lineCap={6} />
              <BarXAxis />
              <YAxis />
              <ChartTooltip
                rows={(point) => [
                  { color: "#2563eb", label: "Visitors", value: String(point.count ?? 0) },
                ]}
              />
            </BarChart>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
