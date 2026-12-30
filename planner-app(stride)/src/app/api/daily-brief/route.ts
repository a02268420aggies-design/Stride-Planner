import { NextResponse } from "next/server";
import { authenticateApiKey, createAdminClient } from "@/lib/supabase/server";
import { fetchAllPaginatedRows } from "@/lib/supabase/sync";
import {
  doesRuleMatchDate,
  formatLocalDateKey,
  parseLocalDateParts,
  type RecurringTask,
} from "@/lib/recurringTasks";

type DbTaskRow = {
  id: string;
  master_id: string | null;
  text: string;
  date: string | null;
  time: string | null;
  tag_id: string | null;
  completed: boolean;
  is_starred: boolean;
  is_priority: boolean;
  in_bank: boolean;
  deleted_at: string | null;
};

type DbRecurringRow = {
  id: string;
  text: string;
  tag_id: string | null;
  time: string | null;
  notes: string | null;
  is_starred: boolean;
  is_priority: boolean;
  is_goal: boolean;
  start_date: string;
  frequency: RecurringTask["frequency"];
  days_of_week: number[] | null;
  end_date: string | null;
  completed_dates: string[] | null;
  deleted_dates: string[] | null;
};

type DbTagRow = {
  id: string;
  name: string;
  category_id: string | null;
};

type DbCategoryRow = {
  id: string;
  name: string;
};

function addDaysToDateKey(dateKey: string, offsetDays: number): string {
  const parts = parseLocalDateParts(dateKey);
  if (!parts) return dateKey;
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offsetDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWeekdayName(dateKey: string): string {
  const parts = parseLocalDateParts(dateKey);
  if (!parts) return "";
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return utc.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

function toRecurringRule(row: DbRecurringRow): RecurringTask {
  return {
    id: row.id,
    text: row.text,
    tag_id: row.tag_id ?? undefined,
    time: row.time ?? undefined,
    notes: row.notes ?? undefined,
    isStarred: row.is_starred,
    isPriority: row.is_priority,
    is_priority: row.is_priority,
    is_goal: row.is_goal,
    startDate: row.start_date,
    frequency: row.frequency || "weekly",
    daysOfWeek: row.days_of_week ?? undefined,
    endDate: row.end_date ?? undefined,
    completedDates: row.completed_dates ?? [],
    deletedDates: row.deleted_dates ?? [],
  };
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedDate = searchParams.get("date");
    const todayKey =
      requestedDate && parseLocalDateParts(requestedDate)
        ? requestedDate
        : formatLocalDateKey(new Date());

    const upcomingKeys = [
      addDaysToDateKey(todayKey, 1),
      addDaysToDateKey(todayKey, 2),
      addDaysToDateKey(todayKey, 3),
    ];
    const windowKeys = [todayKey, ...upcomingKeys];

    const admin = createAdminClient();

    const [allTasks, recurringRaw, tagRows, categoryRows] = await Promise.all([
      fetchAllPaginatedRows<DbTaskRow>((from, to, includeCount) =>
        admin
          .from("tasks")
          .select(
            "id, master_id, text, date, time, tag_id, completed, is_starred, is_priority, in_bank, deleted_at",
            includeCount ? { count: "exact" } : undefined
          )
          .eq("user_id", auth.userId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginatedRows<DbRecurringRow>((from, to, includeCount) =>
        admin
          .from("recurring_tasks")
          .select(
            "id, text, tag_id, time, notes, is_starred, is_priority, is_goal, start_date, frequency, days_of_week, end_date, completed_dates, deleted_dates",
            includeCount ? { count: "exact" } : undefined
          )
          .eq("user_id", auth.userId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginatedRows<DbTagRow>((from, to, includeCount) =>
        admin
          .from("tags")
          .select("id, name, category_id", includeCount ? { count: "exact" } : undefined)
          .eq("user_id", auth.userId)
          .order("id", { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginatedRows<DbCategoryRow>((from, to, includeCount) =>
        admin
          .from("categories")
          .select("id, name", includeCount ? { count: "exact" } : undefined)
          .eq("user_id", auth.userId)
          .order("id", { ascending: true })
          .range(from, to)
      ),
    ]);

    const recurringRules = recurringRaw.map(toRecurringRule);

    const categoriesById = new Map(categoryRows.map((c) => [c.id, c.name]));
    const tagsById = new Map(
      tagRows.map((t) => [
        t.id,
        {
          name: t.name,
          category: t.category_id ? categoriesById.get(t.category_id) ?? null : null,
        },
      ])
    );

    const resolveTagName = (tagId: string | null | undefined): string | null => {
      if (!tagId) return null;
      return tagsById.get(tagId)?.name ?? null;
    };

    const taskBankCount = allTasks.filter((t) => t.in_bank).length;

    const scheduledByDate = new Map<string, DbTaskRow[]>();
    for (const d of windowKeys) scheduledByDate.set(d, []);
    for (const t of allTasks) {
      if (!t.in_bank && t.date && scheduledByDate.has(t.date)) {
        scheduledByDate.get(t.date)!.push(t);
      }
    }

    // Build Today array
    const todayNormal = scheduledByDate.get(todayKey) || [];
    const todayItems: Array<{
      id: string;
      text: string;
      time: string | null;
      tag: string | null;
      isPriority: boolean;
      completed: boolean;
    }> = todayNormal.map((t) => ({
      id: t.id,
      text: t.text,
      time: t.time || null,
      tag: resolveTagName(t.tag_id),
      isPriority: Boolean(t.is_priority || t.is_starred),
      completed: Boolean(t.completed),
    }));

    for (const rule of recurringRules) {
      if (!doesRuleMatchDate(rule, todayKey)) continue;
      if (rule.completedDates.includes(todayKey)) continue;
      if (todayNormal.some((t) => t.master_id === rule.id)) continue;

      todayItems.push({
        id: `recur_${rule.id}_${todayKey}`,
        text: rule.text,
        time: rule.time || null,
        tag: resolveTagName(rule.tag_id),
        isPriority: Boolean(rule.isPriority ?? rule.isStarred ?? rule.is_priority),
        completed: false,
      });
    }

    todayItems.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time) return -1;
      if (b.time) return 1;
      return 0;
    });

    // Build Upcoming array (next 3 days)
    const upcomingItems: Array<{
      date: string;
      day: string;
      text: string;
      time: string | null;
      tag: string | null;
    }> = [];

    for (const futureDate of upcomingKeys) {
      const dayName = getWeekdayName(futureDate);
      const dayNormal = (scheduledByDate.get(futureDate) || []).filter((t) => !t.completed);

      const dayEntries: Array<{
        date: string;
        day: string;
        text: string;
        time: string | null;
        tag: string | null;
      }> = dayNormal.map((t) => ({
        date: futureDate,
        day: dayName,
        text: t.text,
        time: t.time || null,
        tag: resolveTagName(t.tag_id),
      }));

      for (const rule of recurringRules) {
        if (!doesRuleMatchDate(rule, futureDate)) continue;
        if (rule.completedDates.includes(futureDate)) continue;
        if (dayNormal.some((t) => t.master_id === rule.id)) continue;

        dayEntries.push({
          date: futureDate,
          day: dayName,
          text: rule.text,
          time: rule.time || null,
          tag: resolveTagName(rule.tag_id),
        });
      }

      dayEntries.sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return 0;
      });

      upcomingItems.push(...dayEntries);
    }

    return NextResponse.json({
      date: todayKey,
      today: todayItems,
      upcoming: upcomingItems,
      taskBankCount,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
