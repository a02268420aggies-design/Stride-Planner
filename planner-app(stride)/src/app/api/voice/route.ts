import { NextResponse } from "next/server";
import { authenticateApiKey, createAdminClient } from "@/lib/supabase/server";
import { fetchAllPaginatedRows } from "@/lib/supabase/sync";
import {
  doesRuleMatchDate,
  formatLocalDateKey,
  parseLocalDateParts,
  type RecurringTask,
} from "@/lib/recurringTasks";
import { parseVoiceCommand, type VoiceIntent } from "@/lib/voiceParser";

type VoiceRequestBody = {
  text?: string;
  transcript?: string;
  command?: string;
  query?: string;
  action?: VoiceIntent;
  date?: string;
  time?: string;
  tag?: string;
  isPriority?: boolean;
  inBank?: boolean;
};

type DbTagRow = {
  id: string;
  name: string;
};

type DbTaskRow = {
  id: string;
  master_id: string | null;
  text: string;
  date: string | null;
  time: string | null;
  tag_id: string | null;
  completed: boolean;
  is_priority: boolean;
  is_starred: boolean;
  in_bank: boolean;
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

function addDaysToDateKey(dateKey: string, offsetDays: number): string {
  const parts = parseLocalDateParts(dateKey);
  if (!parts) return dateKey;
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offsetDays));
  return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, "0")}-${String(
    utc.getUTCDate()
  ).padStart(2, "0")}`;
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: VoiceRequestBody;
    try {
      body = (await request.json()) as VoiceRequestBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const rawInput = (
      body.transcript ||
      body.command ||
      body.text ||
      body.query ||
      ""
    ).trim();

    if (!rawInput && !body.action) {
      return NextResponse.json(
        { error: "Provide a 'transcript', 'command', or 'text' field." },
        { status: 400 }
      );
    }

    const parsed = parseVoiceCommand(rawInput, {
      explicitAction: body.action,
      explicitDate: body.date,
      explicitTime: body.time,
      explicitTag: body.tag,
      explicitPriority: body.isPriority,
      explicitInBank: body.inBank,
    });

    const admin = createAdminClient();
    const { data: tagsData } = await admin
      .from("tags")
      .select("id, name")
      .eq("user_id", auth.userId);
    const userTags = (tagsData || []) as DbTagRow[];
    const tagById = new Map(userTags.map((t) => [t.id, t.name]));

    const matchedTag = parsed.tagQuery
      ? userTags.find(
          (t) =>
            t.name.toLowerCase() === parsed.tagQuery!.toLowerCase() ||
            t.name.toLowerCase().includes(parsed.tagQuery!.toLowerCase())
        )
      : undefined;

    // ─── Intent: QUERY ────────────────────────────────────────────────────────
    if (parsed.intent === "query") {
      const todayKey = formatLocalDateKey(new Date());
      const targetDate = parsed.date || todayKey;

      const [allTasks, recurringRules] = await Promise.all([
        fetchAllPaginatedRows<DbTaskRow>((from, to, includeCount) =>
          admin
            .from("tasks")
            .select(
              "id, master_id, text, date, time, tag_id, completed, is_priority, is_starred, in_bank",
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
      ]);

      if (parsed.queryScope === "bank") {
        const bankItems = allTasks
          .filter((t) => t.in_bank)
          .map((t) => ({
            id: t.id,
            text: t.text,
            tag: t.tag_id ? tagById.get(t.tag_id) ?? null : null,
            isPriority: Boolean(t.is_priority || t.is_starred),
          }));

        return NextResponse.json({
          ok: true,
          intent: "query",
          scope: "bank",
          count: bankItems.length,
          tasks: bankItems,
          summary: `You have ${bankItems.length} ${bankItems.length === 1 ? "task" : "tasks"} in your Task Bank.`,
        });
      }

      const queryDates =
        parsed.queryScope === "upcoming"
          ? [targetDate, addDaysToDateKey(targetDate, 1), addDaysToDateKey(targetDate, 2), addDaysToDateKey(targetDate, 3)]
          : [targetDate];

      const resultTasks: Array<{
        id: string;
        date: string;
        text: string;
        time: string | null;
        tag: string | null;
        isPriority: boolean;
        completed: boolean;
      }> = [];

      for (const d of queryDates) {
        const dayNormal = allTasks.filter((t) => !t.in_bank && t.date === d);
        for (const t of dayNormal) {
          resultTasks.push({
            id: t.id,
            date: d,
            text: t.text,
            time: t.time || null,
            tag: t.tag_id ? tagById.get(t.tag_id) ?? null : null,
            isPriority: Boolean(t.is_priority || t.is_starred),
            completed: Boolean(t.completed),
          });
        }

        for (const row of recurringRules) {
          const rule: RecurringTask = {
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
          if (!doesRuleMatchDate(rule, d)) continue;
          if (dayNormal.some((t) => t.master_id === rule.id)) continue;

          resultTasks.push({
            id: `recur_${rule.id}_${d}`,
            date: d,
            text: rule.text,
            time: rule.time || null,
            tag: rule.tag_id ? tagById.get(rule.tag_id) ?? null : null,
            isPriority: Boolean(rule.isPriority ?? rule.isStarred ?? rule.is_priority),
            completed: rule.completedDates.includes(d),
          });
        }
      }

      const openTasks = resultTasks.filter((t) => !t.completed);
      const summary =
        openTasks.length === 0
          ? `You have no remaining tasks for ${parsed.queryScope === "upcoming" ? "the next few days" : targetDate}.`
          : `You have ${openTasks.length} open ${openTasks.length === 1 ? "task" : "tasks"}${
              parsed.queryScope === "upcoming" ? " coming up" : ` for ${targetDate}`
            }: ${openTasks
              .slice(0, 5)
              .map((t) => (t.time ? `${t.text} at ${t.time}` : t.text))
              .join(", ")}.`;

      return NextResponse.json({
        ok: true,
        intent: "query",
        date: targetDate,
        tasks: resultTasks,
        summary,
      });
    }

    // ─── Intent: COMPLETE ─────────────────────────────────────────────────────
    if (parsed.intent === "complete") {
      const searchPhrase = parsed.taskText.toLowerCase();
      if (!searchPhrase) {
        return NextResponse.json(
          { error: "Specify which task to complete." },
          { status: 400 }
        );
      }

      const targetDate = parsed.date || formatLocalDateKey(new Date());

      const [tasksRes, recurringRes] = await Promise.all([
        admin
          .from("tasks")
          .select("id, text, date, completed, in_bank")
          .eq("user_id", auth.userId)
          .eq("in_bank", false)
          .eq("date", targetDate)
          .is("deleted_at", null),
        admin
          .from("recurring_tasks")
          .select("id, text, start_date, frequency, days_of_week, end_date, completed_dates, deleted_dates")
          .eq("user_id", auth.userId),
      ]);

      const dayTasks = (tasksRes.data || []) as Array<{
        id: string;
        text: string;
        date: string;
        completed: boolean;
      }>;

      const matchedNormal =
        dayTasks.find((t) => !t.completed && t.text.toLowerCase() === searchPhrase) ||
        dayTasks.find((t) => !t.completed && t.text.toLowerCase().includes(searchPhrase)) ||
        dayTasks.find((t) => t.text.toLowerCase().includes(searchPhrase));

      if (matchedNormal) {
        const { error: updateErr } = await admin
          .from("tasks")
          .update({ completed: true })
          .eq("id", matchedNormal.id)
          .eq("user_id", auth.userId);

        if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({
          ok: true,
          intent: "complete",
          task: { id: matchedNormal.id, text: matchedNormal.text, date: targetDate, completed: true },
          summary: `Marked "${matchedNormal.text}" as complete.`,
        });
      }

      const recurringRows = (recurringRes.data || []) as DbRecurringRow[];
      const matchedRule = recurringRows.find((row) => {
        const rule: RecurringTask = {
          id: row.id,
          text: row.text,
          startDate: row.start_date,
          frequency: row.frequency || "weekly",
          daysOfWeek: row.days_of_week ?? undefined,
          endDate: row.end_date ?? undefined,
          completedDates: row.completed_dates ?? [],
          deletedDates: row.deleted_dates ?? [],
        };
        return doesRuleMatchDate(rule, targetDate) && row.text.toLowerCase().includes(searchPhrase);
      });

      if (matchedRule) {
        const nextCompleted = Array.from(
          new Set([...(matchedRule.completed_dates || []), targetDate])
        );
        const { error: updateErr } = await admin
          .from("recurring_tasks")
          .update({ completed_dates: nextCompleted })
          .eq("id", matchedRule.id)
          .eq("user_id", auth.userId);

        if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({
          ok: true,
          intent: "complete",
          task: {
            id: `recur_${matchedRule.id}_${targetDate}`,
            text: matchedRule.text,
            date: targetDate,
            completed: true,
          },
          summary: `Marked recurring task "${matchedRule.text}" complete for ${targetDate}.`,
        });
      }

      return NextResponse.json(
        {
          ok: false,
          intent: "complete",
          error: `No matching task found for "${parsed.taskText}" on ${targetDate}.`,
          summary: `I couldn't find "${parsed.taskText}" on ${targetDate}.`,
        },
        { status: 404 }
      );
    }

    // ─── Intent: ADD ──────────────────────────────────────────────────────────
    if (!parsed.taskText) {
      return NextResponse.json(
        { error: "Could not determine task text from voice command." },
        { status: 400 }
      );
    }

    const nowTs = Date.now();
    const randSuffix = Math.random().toString(36).slice(2, 7);
    const masterId = `m_${nowTs}_${randSuffix}`;

    const bankRow = {
      id: masterId,
      user_id: auth.userId,
      master_id: null,
      text: parsed.taskText,
      date: parsed.date,
      time: parsed.time,
      tag_id: matchedTag?.id ?? null,
      notes: null,
      completed: false,
      is_starred: parsed.isPriority,
      is_priority: parsed.isPriority,
      is_goal: false,
      in_bank: true,
    };

    const rowsToInsert: Array<Record<string, unknown>> = [bankRow];
    let scheduledId: string | null = null;

    if (!parsed.inBank && parsed.date) {
      scheduledId = `t_${nowTs}_${randSuffix}`;
      rowsToInsert.push({
        id: scheduledId,
        user_id: auth.userId,
        master_id: masterId,
        text: parsed.taskText,
        date: parsed.date,
        time: parsed.time,
        tag_id: matchedTag?.id ?? null,
        notes: null,
        completed: false,
        is_starred: parsed.isPriority,
        is_priority: parsed.isPriority,
        is_goal: false,
        in_bank: false,
      });
    }

    const { error: insertError } = await admin.from("tasks").insert(rowsToInsert);
    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    const locationLabel = parsed.inBank
      ? "your Task Bank"
      : `${parsed.date}${parsed.time ? ` at ${parsed.time}` : ""}`;

    return NextResponse.json(
      {
        ok: true,
        intent: "add",
        task: {
          id: scheduledId || masterId,
          masterId,
          text: parsed.taskText,
          date: parsed.date,
          time: parsed.time,
          tag: matchedTag?.name ?? null,
          isPriority: parsed.isPriority,
          inBank: parsed.inBank,
        },
        summary: `Added "${parsed.taskText}" to ${locationLabel}.`,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
