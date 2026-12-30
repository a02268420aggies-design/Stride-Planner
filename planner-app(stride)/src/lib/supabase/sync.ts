import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatLocalDateKey,
  isRecurringInstance,
  loadRecurringTasksFromStorage,
  parseLocalDateParts,
  type RecurringTask,
} from "@/lib/recurringTasks";
import type {
  CategoryItem,
  DayTasks,
  DeletedTask,
  GroceryStoreWeek,
  MasterTask,
  MealEntry,
  MealItem,
  PlannerSnapshot,
  TagItem,
  TaskData,
  TaskItem,
} from "@/lib/plannerTypes";

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: "general", name: "General" },
  { id: "projects", name: "Projects" },
  { id: "goals", name: "Goals" },
  { id: "assignments", name: "Assignments" },
  { id: "personal", name: "Personal" },
];

export const DEFAULT_TAGS: TagItem[] = [
  { id: "tag-goals", name: "Goals", color: "#9C9F84", category_id: "goals" },
  { id: "tag-assignments", name: "Assignments", color: "#000080", category_id: "assignments" },
  { id: "tag-appointments", name: "Appointments", color: "#d97706", category_id: "personal" },
  { id: "tag-projects", name: "Projects", color: "#7c3aed", category_id: "projects" },
];

const emptyDay = (): DayTasks => ({
  items: [],
  meals: [],
  water: 0,
  steps: "",
  step_goal: "10000",
  notes: "",
});

export type TaskRow = {
  id: string;
  user_id: string;
  master_id: string | null;
  text: string;
  date: string | null;
  time: string | null;
  tag_id: string | null;
  notes: string | null;
  completed: boolean;
  is_starred: boolean;
  is_priority: boolean;
  is_goal: boolean;
  in_bank: boolean;
  priority_rank: number | null;
  todo_rank: number | null;
  goal_rank: number | null;
  reminder_time: string | null;
  is_reminder_active: boolean;
  nudge_date: string | null;
  huddle_dismissed: boolean;
  deleted_at: string | null;
  created_at?: string;
};

export type RecurringRow = {
  id: string;
  user_id: string;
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
  completed_dates: string[];
  deleted_dates: string[];
  show_on_week: boolean;
  show_on_month: boolean;
  created_at?: string;
};

export type DayLogRow = {
  user_id: string;
  date: string;
  meals: MealEntry[];
  water: number;
  steps: string;
  step_goal: string;
  notes: string;
  updated_at?: string;
};

type MealBankRow = {
  id: string;
  user_id: string;
  name: string;
  type: MealItem["type"];
  ingredients: string[];
  plan_count: number;
};

type GroceryRow = {
  user_id: string;
  week_key: string;
  items: GroceryStoreWeek["items"];
  dismissed_ghosts: string[];
  updated_at?: string;
};

type WeeklyGoalRow = {
  user_id: string;
  week_key: string;
  goals: string[];
  hits: number[];
  updated_at?: string;
};

type WeeklyJournalRow = {
  user_id: string;
  week_key: string;
  takeaway: string;
  proud: string;
  updated_at?: string;
};

type MonthlyMilestoneRow = {
  user_id: string;
  month_key: string;
  milestones: string[];
  updated_at?: string;
};

export type SerializedTables = {
  categories: Map<string, Record<string, unknown>>;
  tags: Map<string, Record<string, unknown>>;
  tasks: Map<string, Record<string, unknown>>;
  recurring_tasks: Map<string, Record<string, unknown>>;
  day_logs: Map<string, Record<string, unknown>>;
  meal_bank: Map<string, Record<string, unknown>>;
  grocery_store: Map<string, Record<string, unknown>>;
  weekly_goals: Map<string, Record<string, unknown>>;
  weekly_journal: Map<string, Record<string, unknown>>;
  monthly_milestones: Map<string, Record<string, unknown>>;
};

function getTaskText(task: {
  text?: string;
  title?: string;
  name?: string;
  label?: string;
}): string {
  return (task.text || task.title || task.name || task.label || "Untitled").trim() || "Untitled";
}

function toNullableInt(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? Math.round(val) : null;
}

export function buildMasterTaskRow(
  userId: string,
  master: MasterTask,
  deletedAt: string | null = null
): Record<string, unknown> {
  return {
    id: master.id,
    user_id: userId,
    master_id: null,
    text: getTaskText(master),
    date: master.due_date || master.dueDate || null,
    time: master.time || null,
    tag_id: master.tag_id || null,
    notes: master.notes || null,
    completed: false,
    is_starred: Boolean(master.is_priority),
    is_priority: Boolean(master.is_priority),
    is_goal: Boolean(master.is_goal),
    in_bank: true,
    priority_rank: null,
    todo_rank: null,
    goal_rank: null,
    reminder_time: master.reminderTime || null,
    is_reminder_active: Boolean(master.isReminderActive),
    nudge_date: master.nudgeDate || null,
    huddle_dismissed: false,
    deleted_at: deletedAt,
  };
}

export function buildScheduledTaskRow(
  userId: string,
  dateKey: string,
  item: TaskItem,
  overrideId?: string
): Record<string, unknown> {
  return {
    id: overrideId || item.id,
    user_id: userId,
    master_id: item.master_id || null,
    text: getTaskText(item),
    date: dateKey,
    time: item.time || null,
    tag_id: item.tag_id || null,
    notes: item.notes || null,
    completed: Boolean(item.is_done),
    is_starred: Boolean(item.isStarred ?? item.is_priority),
    is_priority: Boolean(item.is_priority),
    is_goal: Boolean(item.is_goal),
    in_bank: false,
    priority_rank: toNullableInt(item.priority_rank),
    todo_rank: toNullableInt(item.todo_rank),
    goal_rank: toNullableInt(item.goal_rank),
    reminder_time: item.reminderTime || null,
    is_reminder_active: Boolean(item.isReminderActive),
    nudge_date: item.nudgeDate || null,
    huddle_dismissed: Boolean(item.huddleDismissed),
    deleted_at: null,
  };
}

export function buildRecurringTaskRow(
  userId: string,
  rt: RecurringTask
): Record<string, unknown> {
  return {
    id: rt.id,
    user_id: userId,
    text: getTaskText(rt),
    tag_id: rt.tag_id || null,
    time: rt.time || null,
    notes: rt.notes || null,
    is_starred: Boolean(rt.isStarred ?? rt.isPriority ?? rt.is_priority),
    is_priority: Boolean(rt.isPriority ?? rt.is_priority ?? rt.isStarred),
    is_goal: Boolean(rt.is_goal),
    start_date: rt.startDate,
    frequency: rt.frequency || "weekly",
    days_of_week: rt.daysOfWeek || [],
    end_date: rt.endDate || null,
    completed_dates: rt.completedDates || [],
    deleted_dates: rt.deletedDates || [],
    show_on_week: rt.showOnWeek ?? true,
    show_on_month: rt.showOnMonth ?? true,
  };
}

export function buildDayLogRow(
  userId: string,
  dateKey: string,
  day: DayTasks,
  updatedAt?: string
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    user_id: userId,
    date: dateKey,
    meals: Array.isArray(day.meals) ? day.meals : [],
    water: Math.round(Number(day.water) || 0),
    steps: String(day.steps ?? ""),
    step_goal: String(day.step_goal || "10000"),
    notes: String(day.notes ?? ""),
  };
  const resolvedUpdatedAt = updatedAt || day.updatedAt;
  if (resolvedUpdatedAt) {
    row.updated_at = resolvedUpdatedAt;
  }
  return row;
}

function hasDayLogContent(day: {
  meals?: unknown[];
  water?: unknown;
  steps?: unknown;
  step_goal?: unknown;
  notes?: unknown;
}): boolean {
  const meals = Array.isArray(day.meals) ? day.meals : [];
  const water = typeof day.water === "number" ? day.water : 0;
  const steps = typeof day.steps === "string" ? day.steps.trim() : "";
  const stepGoal = typeof day.step_goal === "string" ? day.step_goal : "10000";
  const notes = typeof day.notes === "string" ? day.notes.trim() : "";
  return (
    meals.length > 0 ||
    water > 0 ||
    steps !== "" ||
    (stepGoal !== "" && stepGoal !== "10000") ||
    notes !== ""
  );
}

export function serializeSnapshotToTables(
  userId: string,
  snapshot: PlannerSnapshot
): SerializedTables {
  const categories = new Map<string, Record<string, unknown>>();
  for (const cat of snapshot.categories) {
    categories.set(cat.id, {
      id: cat.id,
      user_id: userId,
      name: cat.name,
    });
  }

  const tags = new Map<string, Record<string, unknown>>();
  for (const tag of snapshot.tags) {
    tags.set(tag.id, {
      id: tag.id,
      user_id: userId,
      name: tag.name,
      color: tag.color,
      category_id: tag.category_id || "general",
    });
  }

  const tasks = new Map<string, Record<string, unknown>>();

  for (const master of snapshot.taskBank) {
    tasks.set(master.id, buildMasterTaskRow(userId, master, null));
  }

  for (const deleted of snapshot.deletedTasks) {
    tasks.set(
      deleted.id,
      buildMasterTaskRow(userId, deleted, deleted.deletedAt || new Date().toISOString())
    );
  }

  const day_logs = new Map<string, Record<string, unknown>>();
  for (const [dateKey, day] of Object.entries(snapshot.dataStore || {})) {
    if (!day) continue;
    let scheduledCount = 0;
    for (let idx = 0; idx < (day.items || []).length; idx++) {
      const item = day.items[idx];
      if (!item || item.isGhost || isRecurringInstance(item)) continue;
      scheduledCount++;
      const baseId = item.id && typeof item.id === "string" ? item.id : `inst_${dateKey}_${idx}`;
      let safeId = tasks.has(baseId) ? `inst_${dateKey}_${baseId}` : baseId;
      let suffix = 1;
      while (tasks.has(safeId)) {
        safeId = `inst_${dateKey}_${baseId}_${suffix++}`;
      }
      tasks.set(safeId, buildScheduledTaskRow(userId, dateKey, item, safeId));
    }

    const isCalendarDay = Boolean(parseLocalDateParts(dateKey));
    if ((isCalendarDay && scheduledCount > 0) || hasDayLogContent(day)) {
      day_logs.set(dateKey, buildDayLogRow(userId, dateKey, day));
    }
  }

  const recurring_tasks = new Map<string, Record<string, unknown>>();
  for (const rt of snapshot.recurringTasks || []) {
    recurring_tasks.set(rt.id, buildRecurringTaskRow(userId, rt));
  }

  const meal_bank = new Map<string, Record<string, unknown>>();
  for (const meal of snapshot.mealBank || []) {
    meal_bank.set(meal.id, {
      id: meal.id,
      user_id: userId,
      name: meal.name,
      type: meal.type,
      ingredients: meal.ingredients || [],
      plan_count: meal.planCount || 0,
    });
  }

  const grocery_store = new Map<string, Record<string, unknown>>();
  for (const [weekKey, weekData] of Object.entries(snapshot.groceryStore || {})) {
    if (!weekData) continue;
    grocery_store.set(weekKey, {
      user_id: userId,
      week_key: weekKey,
      items: weekData.items || [],
      dismissed_ghosts: weekData.dismissedGhosts || [],
    });
  }

  const weekly_goals = new Map<string, Record<string, unknown>>();
  const allGoalWeeks = new Set([
    ...Object.keys(snapshot.weeklyGoals || {}),
    ...Object.keys(snapshot.weeklyGoalHits || {}),
  ]);
  for (const weekKey of allGoalWeeks) {
    weekly_goals.set(weekKey, {
      user_id: userId,
      week_key: weekKey,
      goals: snapshot.weeklyGoals?.[weekKey] || ["", "", ""],
      hits: snapshot.weeklyGoalHits?.[weekKey] || [0, 0, 0],
    });
  }

  const weekly_journal = new Map<string, Record<string, unknown>>();
  for (const [weekKey, journal] of Object.entries(snapshot.weeklyJournal || {})) {
    if (!journal) continue;
    weekly_journal.set(weekKey, {
      user_id: userId,
      week_key: weekKey,
      takeaway: journal.takeaway || "",
      proud: journal.proud || "",
    });
  }

  const monthly_milestones = new Map<string, Record<string, unknown>>();
  for (const [monthKey, milestones] of Object.entries(snapshot.monthlyMilestones || {})) {
    if (!milestones) continue;
    monthly_milestones.set(monthKey, {
      user_id: userId,
      month_key: monthKey,
      milestones,
    });
  }

  return {
    categories,
    tags,
    tasks,
    recurring_tasks,
    day_logs,
    meal_bank,
    grocery_store,
    weekly_goals,
    weekly_journal,
    monthly_milestones,
  };
}

export function tablesToSnapshot(tables: SerializedTables): PlannerSnapshot {
  const rawCategories = Array.from(tables.categories.values()) as Array<{
    id: string;
    name: string;
  }>;
  const rawTags = Array.from(tables.tags.values()) as Array<{
    id: string;
    name: string;
    color: string;
    category_id: string | null;
  }>;
  const rawTasks = Array.from(tables.tasks.values()) as TaskRow[];
  const rawRecurring = Array.from(tables.recurring_tasks.values()) as RecurringRow[];
  const rawDayLogs = Array.from(tables.day_logs.values()) as DayLogRow[];
  const rawMealBank = Array.from(tables.meal_bank.values()) as MealBankRow[];
  const rawGrocery = Array.from(tables.grocery_store.values()) as GroceryRow[];
  const rawWeeklyGoals = Array.from(tables.weekly_goals.values()) as WeeklyGoalRow[];
  const rawWeeklyJournal = Array.from(tables.weekly_journal.values()) as WeeklyJournalRow[];
  const rawMilestones = Array.from(tables.monthly_milestones.values()) as MonthlyMilestoneRow[];

  const categories: CategoryItem[] =
    rawCategories.length > 0
      ? rawCategories.some((c) => c.id === "general")
        ? rawCategories.map((c) => ({ id: c.id, name: c.name }))
        : [{ id: "general", name: "General" }, ...rawCategories.map((c) => ({ id: c.id, name: c.name }))]
      : [...DEFAULT_CATEGORIES];

  const tags: TagItem[] =
    rawTags.length > 0
      ? rawTags.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          category_id: t.category_id || "general",
        }))
      : [...DEFAULT_TAGS];

  const taskBank: MasterTask[] = [];
  const deletedTasks: DeletedTask[] = [];
  const dataStore: TaskData = {};

  for (const row of rawTasks) {
    if (row.in_bank) {
      const master: MasterTask = {
        id: row.id,
        text: row.text,
        is_priority: Boolean(row.is_priority),
        is_goal: Boolean(row.is_goal),
        tag_id: row.tag_id || undefined,
        due_date: row.date || undefined,
        time: row.time || undefined,
        notes: row.notes || undefined,
        reminderTime: row.reminder_time || undefined,
        isReminderActive: Boolean(row.is_reminder_active),
        nudgeDate: row.nudge_date || undefined,
      };
      if (row.deleted_at) {
        deletedTasks.push({ ...master, deletedAt: row.deleted_at });
      } else {
        taskBank.push(master);
      }
    } else if (!row.deleted_at && row.date) {
      if (!dataStore[row.date]) {
        dataStore[row.date] = emptyDay();
      }
      const item: TaskItem = {
        id: row.id,
        master_id: row.master_id || row.id,
        text: row.text,
        is_done: Boolean(row.completed),
        isStarred: Boolean(row.is_starred),
        is_priority: Boolean(row.is_priority),
        is_goal: Boolean(row.is_goal),
        priority_rank: row.priority_rank ?? undefined,
        todo_rank: row.todo_rank ?? undefined,
        goal_rank: row.goal_rank ?? undefined,
        tag_id: row.tag_id || undefined,
        due_date: row.date,
        time: row.time || undefined,
        notes: row.notes || undefined,
        reminderTime: row.reminder_time || undefined,
        isReminderActive: Boolean(row.is_reminder_active),
        nudgeDate: row.nudge_date || undefined,
        huddleDismissed: Boolean(row.huddle_dismissed),
      };
      dataStore[row.date].items.push(item);
    }
  }

  for (const log of rawDayLogs) {
    if (!dataStore[log.date]) {
      dataStore[log.date] = emptyDay();
    }
    dataStore[log.date].meals = Array.isArray(log.meals) ? log.meals : [];
    dataStore[log.date].water = typeof log.water === "number" ? log.water : 0;
    dataStore[log.date].steps = log.steps || "";
    dataStore[log.date].step_goal = log.step_goal || "10000";
    dataStore[log.date].notes = log.notes || "";
    if (log.updated_at) {
      dataStore[log.date].updatedAt = log.updated_at;
    }
  }

  const recurringTasks: RecurringTask[] = rawRecurring.map((r) => ({
    id: r.id,
    text: r.text,
    tag_id: r.tag_id || undefined,
    time: r.time || undefined,
    notes: r.notes || undefined,
    isStarred: Boolean(r.is_starred),
    isPriority: Boolean(r.is_priority),
    is_priority: Boolean(r.is_priority),
    is_goal: Boolean(r.is_goal),
    startDate: r.start_date,
    frequency: r.frequency || "weekly",
    daysOfWeek: Array.isArray(r.days_of_week) ? r.days_of_week : undefined,
    endDate: r.end_date || undefined,
    completedDates: Array.isArray(r.completed_dates) ? r.completed_dates : [],
    deletedDates: Array.isArray(r.deleted_dates) ? r.deleted_dates : [],
    showOnWeek: r.show_on_week ?? true,
    showOnMonth: r.show_on_month ?? true,
  }));

  const mealBank: MealItem[] = rawMealBank.map((m) => ({
    id: m.id,
    name: m.name,
    type: m.type,
    ingredients: Array.isArray(m.ingredients) ? m.ingredients : [],
    planCount: m.plan_count || 0,
  }));

  const groceryStore: Record<string, GroceryStoreWeek> = {};
  for (const g of rawGrocery) {
    groceryStore[g.week_key] = {
      items: Array.isArray(g.items) ? g.items : [],
      dismissedGhosts: Array.isArray(g.dismissed_ghosts) ? g.dismissed_ghosts : [],
    };
  }

  const weeklyGoals: Record<string, [string, string, string]> = {};
  const weeklyGoalHits: Record<string, [number, number, number]> = {};
  for (const wg of rawWeeklyGoals) {
    weeklyGoals[wg.week_key] = [
      wg.goals?.[0] || "",
      wg.goals?.[1] || "",
      wg.goals?.[2] || "",
    ];
    weeklyGoalHits[wg.week_key] = [
      wg.hits?.[0] || 0,
      wg.hits?.[1] || 0,
      wg.hits?.[2] || 0,
    ];
  }

  const weeklyJournal: Record<string, { takeaway: string; proud: string }> = {};
  for (const wj of rawWeeklyJournal) {
    weeklyJournal[wj.week_key] = {
      takeaway: wj.takeaway || "",
      proud: wj.proud || "",
    };
  }

  const monthlyMilestones: Record<string, string[]> = {};
  for (const mm of rawMilestones) {
    monthlyMilestones[mm.month_key] = Array.isArray(mm.milestones)
      ? mm.milestones
      : ["", "", "", "", ""];
  }

  return {
    categories,
    tags,
    taskBank,
    deletedTasks,
    dataStore,
    recurringTasks,
    mealBank,
    groceryStore,
    weeklyGoals,
    weeklyGoalHits,
    weeklyJournal,
    monthlyMilestones,
  };
}

export async function ensureUserProfile(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<string | null> {
  const { data: existing, error } = await supabase
    .from("profiles")
    .select("api_key")
    .eq("id", userId)
    .maybeSingle();

  if (existing?.api_key) {
    return existing.api_key as string;
  }

  if (error) {
    console.error("[Stride Sync] ensureUserProfile select error:", error);
    throw error;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: userId, email: email || null }, { onConflict: "id" })
    .select("api_key")
    .single();

  if (insertError) {
    console.error("[Stride Sync] ensureUserProfile upsert error:", insertError);
    throw insertError;
  }

  return (inserted?.api_key as string) ?? null;
}

export function generateRandomApiKeyHex(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function regenerateUserApiKey(
  supabase: SupabaseClient,
  userId: string
): Promise<string> {
  const nextKey = generateRandomApiKeyHex();
  const { data, error } = await supabase
    .from("profiles")
    .update({ api_key: nextKey })
    .eq("id", userId)
    .select("api_key")
    .single();

  if (error) {
    console.error("[Stride Sync] regenerateUserApiKey error:", error);
    throw error;
  }
  return data.api_key as string;
}

const SUPABASE_PAGE_SIZE = 1000;
const UPSERT_CHUNK_SIZE = 500;
const DELETE_CHUNK_SIZE = 200;

export type PaginatedQueryResult<T> = {
  data: T[] | null;
  error: unknown;
  count?: number | null;
};

/**
 * Fetches all rows from a PostgREST query by paging through `.range(from, to)`
 * until every matching row has been retrieved (avoiding the 1,000-row cap).
 */
export async function fetchAllPaginatedRows<T>(
  buildPageQuery: (
    from: number,
    to: number,
    includeCount: boolean
  ) => PromiseLike<PaginatedQueryResult<T>>,
  pageSize = SUPABASE_PAGE_SIZE
): Promise<T[]> {
  const allRows: T[] = [];
  let from = 0;
  let totalCount: number | null = null;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error, count } = await buildPageQuery(from, to, from === 0);
    if (error) {
      throw error;
    }

    const batch = data ?? [];
    allRows.push(...batch);

    if (typeof count === "number") {
      totalCount = count;
    }

    if (batch.length === 0) {
      break;
    }
    if (totalCount !== null) {
      if (allRows.length >= totalCount) {
        break;
      }
    } else if (batch.length < pageSize) {
      break;
    }

    from += batch.length;
  }

  return allRows;
}

type TableOrderSpec = {
  column: string;
  ascending: boolean;
};

async function fetchUserTableRows<T>(
  supabase: SupabaseClient,
  table: string,
  userId: string,
  orders: TableOrderSpec[]
): Promise<T[]> {
  return fetchAllPaginatedRows<T>((from, to, includeCount) => {
    let query = supabase
      .from(table)
      .select("*", includeCount ? { count: "exact" } : undefined)
      .eq("user_id", userId);
    for (const ord of orders) {
      query = query.order(ord.column, { ascending: ord.ascending });
    }
    return query.range(from, to);
  });
}

export async function fetchAllPlannerData(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<{
  snapshot: PlannerSnapshot;
  cloudTables: SerializedTables;
  apiKey: string | null;
  isCloudEmpty: boolean;
}> {
  const [
    apiKey,
    rawCategories,
    rawTags,
    rawTasks,
    rawRecurring,
    rawDayLogs,
    rawMealBank,
    rawGrocery,
    rawWeeklyGoals,
    rawWeeklyJournal,
    rawMilestones,
  ] = await Promise.all([
    ensureUserProfile(supabase, userId, email),
    fetchUserTableRows<{ id: string; name: string }>(supabase, "categories", userId, [
      { column: "id", ascending: true },
    ]),
    fetchUserTableRows<{
      id: string;
      name: string;
      color: string;
      category_id: string | null;
    }>(supabase, "tags", userId, [{ column: "id", ascending: true }]),
    fetchUserTableRows<TaskRow>(supabase, "tasks", userId, [
      { column: "created_at", ascending: false },
      { column: "id", ascending: true },
    ]),
    fetchUserTableRows<RecurringRow>(supabase, "recurring_tasks", userId, [
      { column: "created_at", ascending: false },
      { column: "id", ascending: true },
    ]),
    fetchUserTableRows<DayLogRow>(supabase, "day_logs", userId, [
      { column: "date", ascending: false },
    ]),
    fetchUserTableRows<MealBankRow>(supabase, "meal_bank", userId, [
      { column: "id", ascending: true },
    ]),
    fetchUserTableRows<GroceryRow>(supabase, "grocery_store", userId, [
      { column: "week_key", ascending: false },
    ]),
    fetchUserTableRows<WeeklyGoalRow>(supabase, "weekly_goals", userId, [
      { column: "week_key", ascending: false },
    ]),
    fetchUserTableRows<WeeklyJournalRow>(supabase, "weekly_journal", userId, [
      { column: "week_key", ascending: false },
    ]),
    fetchUserTableRows<MonthlyMilestoneRow>(supabase, "monthly_milestones", userId, [
      { column: "month_key", ascending: false },
    ]),
  ]);

  const hasCustomCategories = rawCategories.some(
    (c) => !DEFAULT_CATEGORIES.some((dc) => dc.id === c.id && dc.name === c.name)
  );
  const hasCustomTags = rawTags.some(
    (t) => !DEFAULT_TAGS.some((dt) => dt.id === t.id && dt.name === t.name && dt.color === t.color)
  );

  const isCloudEmpty =
    !hasCustomCategories &&
    !hasCustomTags &&
    rawTasks.length === 0 &&
    rawRecurring.length === 0 &&
    rawDayLogs.length === 0 &&
    rawMealBank.length === 0 &&
    rawGrocery.length === 0 &&
    rawWeeklyGoals.length === 0 &&
    rawWeeklyJournal.length === 0 &&
    rawMilestones.length === 0;

  const cloudTables: SerializedTables = {
    categories: new Map(
      rawCategories.map((c) => [c.id, { id: c.id, user_id: userId, name: c.name }])
    ),
    tags: new Map(
      rawTags.map((t) => [
        t.id,
        {
          id: t.id,
          user_id: userId,
          name: t.name,
          color: t.color,
          category_id: t.category_id || "general",
        },
      ])
    ),
    tasks: new Map(
      rawTasks.map((t) => [
        t.id,
        {
          id: t.id,
          user_id: userId,
          master_id: t.master_id ?? null,
          text: t.text,
          date: t.date ?? null,
          time: t.time ?? null,
          tag_id: t.tag_id ?? null,
          notes: t.notes ?? null,
          completed: Boolean(t.completed),
          is_starred: Boolean(t.is_starred),
          is_priority: Boolean(t.is_priority),
          is_goal: Boolean(t.is_goal),
          in_bank: Boolean(t.in_bank),
          priority_rank: t.priority_rank ?? null,
          todo_rank: t.todo_rank ?? null,
          goal_rank: t.goal_rank ?? null,
          reminder_time: t.reminder_time ?? null,
          is_reminder_active: Boolean(t.is_reminder_active),
          nudge_date: t.nudge_date ?? null,
          huddle_dismissed: Boolean(t.huddle_dismissed),
          deleted_at: t.deleted_at ?? null,
        },
      ])
    ),
    recurring_tasks: new Map(
      rawRecurring.map((r) => [
        r.id,
        {
          id: r.id,
          user_id: userId,
          text: r.text,
          tag_id: r.tag_id ?? null,
          time: r.time ?? null,
          notes: r.notes ?? null,
          is_starred: Boolean(r.is_starred),
          is_priority: Boolean(r.is_priority),
          is_goal: Boolean(r.is_goal),
          start_date: r.start_date,
          frequency: r.frequency || "weekly",
          days_of_week: Array.isArray(r.days_of_week) ? r.days_of_week : [],
          end_date: r.end_date ?? null,
          completed_dates: Array.isArray(r.completed_dates) ? r.completed_dates : [],
          deleted_dates: Array.isArray(r.deleted_dates) ? r.deleted_dates : [],
          show_on_week: r.show_on_week ?? true,
          show_on_month: r.show_on_month ?? true,
        },
      ])
    ),
    day_logs: new Map(
      rawDayLogs.map((l) => [
        l.date,
        {
          user_id: userId,
          date: l.date,
          meals: Array.isArray(l.meals) ? l.meals : [],
          water: typeof l.water === "number" ? l.water : 0,
          steps: l.steps || "",
          step_goal: l.step_goal || "10000",
          notes: l.notes || "",
          updated_at: l.updated_at,
        },
      ])
    ),
    meal_bank: new Map(
      rawMealBank.map((m) => [
        m.id,
        {
          id: m.id,
          user_id: userId,
          name: m.name,
          type: m.type,
          ingredients: Array.isArray(m.ingredients) ? m.ingredients : [],
          plan_count: m.plan_count || 0,
        },
      ])
    ),
    grocery_store: new Map(
      rawGrocery.map((g) => [
        g.week_key,
        {
          user_id: userId,
          week_key: g.week_key,
          items: Array.isArray(g.items) ? g.items : [],
          dismissed_ghosts: Array.isArray(g.dismissed_ghosts) ? g.dismissed_ghosts : [],
          updated_at: g.updated_at,
        },
      ])
    ),
    weekly_goals: new Map(
      rawWeeklyGoals.map((wg) => [
        wg.week_key,
        {
          user_id: userId,
          week_key: wg.week_key,
          goals: Array.isArray(wg.goals) ? wg.goals : ["", "", ""],
          hits: Array.isArray(wg.hits) ? wg.hits : [0, 0, 0],
          updated_at: wg.updated_at,
        },
      ])
    ),
    weekly_journal: new Map(
      rawWeeklyJournal.map((wj) => [
        wj.week_key,
        {
          user_id: userId,
          week_key: wj.week_key,
          takeaway: wj.takeaway || "",
          proud: wj.proud || "",
          updated_at: wj.updated_at,
        },
      ])
    ),
    monthly_milestones: new Map(
      rawMilestones.map((mm) => [
        mm.month_key,
        {
          user_id: userId,
          month_key: mm.month_key,
          milestones: Array.isArray(mm.milestones) ? mm.milestones : ["", "", "", "", ""],
          updated_at: mm.updated_at,
        },
      ])
    ),
  };

  const snapshot = tablesToSnapshot(cloudTables);

  return {
    snapshot,
    cloudTables,
    apiKey,
    isCloudEmpty,
  };
}

export type LocalStorageSummary = {
  hasData: boolean;
  taskCount: number;
  bankCount: number;
  recurringCount: number;
  tagCount: number;
  categoryCount: number;
  mealCount: number;
  snapshot: PlannerSnapshot;
};

function safeParseJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function readLocalPlannerSnapshot(): LocalStorageSummary {
  const todayKey = formatLocalDateKey(new Date());
  const rawCategories = safeParseJson<CategoryItem[]>("stride-categories", []);
  const rawTags = safeParseJson<TagItem[]>("stride-tags", []);
  const taskBank = safeParseJson<MasterTask[]>("stride-task-bank", []);
  const deletedTasks = safeParseJson<DeletedTask[]>("stride-deleted-tasks", []);
  const rawDataStore = safeParseJson<TaskData>("stride-data-store", {});
  const recurringTasks = loadRecurringTasksFromStorage(todayKey);
  const mealBank = safeParseJson<MealItem[]>("stride-meal-bank", []);
  const groceryStore = safeParseJson<Record<string, GroceryStoreWeek>>("stride-grocery-store", {});
  const weeklyGoals = safeParseJson<Record<string, [string, string, string]>>("stride-weekly-goals", {});
  const weeklyGoalHits = safeParseJson<Record<string, [number, number, number]>>("stride-weekly-goal-hits", {});
  const weeklyJournal = safeParseJson<Record<string, { takeaway: string; proud: string }>>("stride-weekly-journal", {});
  const monthlyMilestones = safeParseJson<Record<string, string[]>>("stride-monthly-milestones", {});

  const dataStore: TaskData = {};
  let scheduledTaskCount = 0;
  let dayContentCount = 0;

  for (const [dateKey, rawDay] of Object.entries(rawDataStore || {})) {
    if (!rawDay || typeof rawDay !== "object") continue;
    const rawItems = Array.isArray(rawDay.items) ? rawDay.items : [];
    const normalizedItems: TaskItem[] = [];
    for (let idx = 0; idx < rawItems.length; idx++) {
      const item = rawItems[idx];
      if (!item || item.isGhost || isRecurringInstance(item)) continue;
      scheduledTaskCount++;
      normalizedItems.push({
        ...item,
        id: item.id && typeof item.id === "string" ? item.id : `local_${dateKey}_${idx}`,
        master_id: item.master_id || item.id || `local_${dateKey}_${idx}`,
        due_date: item.due_date || item.dueDate || dateKey,
      });
    }

    const day: DayTasks = {
      items: normalizedItems,
      meals: Array.isArray(rawDay.meals) ? rawDay.meals : [],
      water: typeof rawDay.water === "number" ? rawDay.water : 0,
      steps: typeof rawDay.steps === "string" ? rawDay.steps : "",
      step_goal: typeof rawDay.step_goal === "string" && rawDay.step_goal ? rawDay.step_goal : "10000",
      notes: typeof rawDay.notes === "string" ? rawDay.notes : "",
      updatedAt: rawDay.updatedAt,
    };

    if (normalizedItems.length > 0 || hasDayLogContent(day)) {
      dataStore[dateKey] = day;
      if (hasDayLogContent(day)) {
        dayContentCount++;
      }
    }
  }

  const categories = rawCategories.length > 0 ? rawCategories : [...DEFAULT_CATEGORIES];
  const tags = rawTags.length > 0 ? rawTags : [...DEFAULT_TAGS];

  const hasCustomCategories = rawCategories.some(
    (c) => !DEFAULT_CATEGORIES.some((dc) => dc.id === c.id && dc.name === c.name)
  );
  const hasCustomTags = rawTags.some(
    (t) => !DEFAULT_TAGS.some((dt) => dt.id === t.id && dt.name === t.name && dt.color === t.color)
  );

  const hasData =
    scheduledTaskCount > 0 ||
    taskBank.length > 0 ||
    deletedTasks.length > 0 ||
    recurringTasks.length > 0 ||
    mealBank.length > 0 ||
    dayContentCount > 0 ||
    Object.keys(groceryStore).length > 0 ||
    Object.keys(weeklyGoals).length > 0 ||
    Object.keys(weeklyJournal).length > 0 ||
    Object.keys(monthlyMilestones).length > 0 ||
    hasCustomCategories ||
    hasCustomTags;

  return {
    hasData,
    taskCount: scheduledTaskCount,
    bankCount: taskBank.length,
    recurringCount: recurringTasks.length,
    tagCount: tags.length,
    categoryCount: categories.length,
    mealCount: mealBank.length,
    snapshot: {
      categories,
      tags,
      taskBank,
      deletedTasks,
      dataStore,
      recurringTasks,
      mealBank,
      groceryStore,
      weeklyGoals,
      weeklyGoalHits,
      weeklyJournal,
      monthlyMilestones,
    },
  };
}

export function prepareImportSnapshot(
  userId: string,
  snapshot: PlannerSnapshot
): PlannerSnapshot {
  const userPrefix = userId.slice(0, 8);
  const taskIdMap = new Map<string, string>();
  const usedIds = new Set<string>();
  let fallbackCounter = 0;

  const prefixId = (rawId: unknown): string => {
    const oldId =
      typeof rawId === "string" && rawId.trim() !== ""
        ? rawId.trim()
        : `local_${Date.now()}_${++fallbackCounter}`;
    if (taskIdMap.has(oldId)) return taskIdMap.get(oldId)!;
    const nextId = oldId.startsWith(`${userPrefix}_`) ? oldId : `${userPrefix}_${oldId}`;
    taskIdMap.set(oldId, nextId);
    return nextId;
  };

  const reserveUniqueId = (preferredId: string, dateKey?: string): string => {
    let candidate = preferredId;
    if (usedIds.has(candidate) && dateKey) {
      candidate = `inst_${dateKey}_${preferredId}`;
    }
    let suffix = 1;
    while (usedIds.has(candidate)) {
      candidate = `${preferredId}_${suffix++}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  const taskBank = (snapshot.taskBank || []).map((t) => {
    const id = reserveUniqueId(prefixId(t.id));
    return { ...t, id };
  });

  const deletedTasks = (snapshot.deletedTasks || []).map((t) => {
    const id = reserveUniqueId(prefixId(t.id));
    return { ...t, id };
  });

  const importNow = new Date().toISOString();
  const dataStore: TaskData = {};
  for (const [dateKey, day] of Object.entries(snapshot.dataStore || {})) {
    if (!day) continue;
    const mappedItems: TaskItem[] = [];
    for (let idx = 0; idx < (day.items || []).length; idx++) {
      const item = day.items[idx];
      if (!item || item.isGhost || isRecurringInstance(item)) continue;
      const mappedMasterId = item.master_id ? prefixId(item.master_id) : prefixId(item.id);
      const baseItemId = prefixId(item.id || `day_${dateKey}_${idx}`);
      const uniqueItemId = reserveUniqueId(baseItemId, dateKey);
      mappedItems.push({
        ...item,
        id: uniqueItemId,
        master_id: mappedMasterId,
        due_date: dateKey,
      });
    }

    dataStore[dateKey] = {
      ...day,
      items: mappedItems,
      meals: Array.isArray(day.meals) ? day.meals : [],
      water: typeof day.water === "number" ? day.water : 0,
      steps: typeof day.steps === "string" ? day.steps : "",
      step_goal: day.step_goal || "10000",
      notes: typeof day.notes === "string" ? day.notes : "",
      updatedAt: day.updatedAt || importNow,
    };
  }

  const recurringTasks = (snapshot.recurringTasks || []).map((rt) => ({
    ...rt,
    id: rt.id.startsWith(`${userPrefix}_`) ? rt.id : `${userPrefix}_${rt.id}`,
  }));

  return {
    ...snapshot,
    taskBank,
    deletedTasks,
    dataStore,
    recurringTasks,
  };
}

export function mergePlannerSnapshots(
  primary: PlannerSnapshot,
  incoming: PlannerSnapshot
): PlannerSnapshot {
  const mergeById = <T extends { id: string }>(base: T[], added: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of base) map.set(item.id, item);
    for (const item of added) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  const mergedStore: TaskData = {};
  const allDates = new Set([
    ...Object.keys(primary.dataStore || {}),
    ...Object.keys(incoming.dataStore || {}),
  ]);

  for (const dKey of allDates) {
    const pDay = primary.dataStore?.[dKey];
    const iDay = incoming.dataStore?.[dKey];
    if (pDay && !iDay) {
      mergedStore[dKey] = pDay;
    } else if (!pDay && iDay) {
      mergedStore[dKey] = iDay;
    } else if (pDay && iDay) {
      const pHasContent = hasDayLogContent(pDay);
      const iHasContent = hasDayLogContent(iDay);
      const pTs = pDay.updatedAt ? Date.parse(pDay.updatedAt) : NaN;
      const iTs = iDay.updatedAt ? Date.parse(iDay.updatedAt) : NaN;

      let chosenLog = pDay;
      if (!pHasContent && iHasContent) {
        chosenLog = iDay;
      } else if (pHasContent && iHasContent && Number.isFinite(iTs) && (!Number.isFinite(pTs) || iTs > pTs)) {
        chosenLog = iDay;
      }

      mergedStore[dKey] = {
        items: mergeById(pDay.items || [], iDay.items || []),
        meals: chosenLog.meals.length > 0 ? chosenLog.meals : (pDay.meals.length > 0 ? pDay.meals : iDay.meals),
        water: Math.max(pDay.water || 0, iDay.water || 0),
        steps: chosenLog.steps || pDay.steps || iDay.steps,
        step_goal:
          chosenLog.step_goal !== "10000"
            ? chosenLog.step_goal
            : pDay.step_goal !== "10000"
            ? pDay.step_goal
            : iDay.step_goal || "10000",
        notes: chosenLog.notes || pDay.notes || iDay.notes,
        updatedAt: chosenLog.updatedAt || pDay.updatedAt || iDay.updatedAt,
      };
    }
  }

  return {
    categories: mergeById(primary.categories || [], incoming.categories || []),
    tags: mergeById(primary.tags || [], incoming.tags || []),
    taskBank: mergeById(primary.taskBank || [], incoming.taskBank || []),
    deletedTasks: mergeById(primary.deletedTasks || [], incoming.deletedTasks || []),
    dataStore: mergedStore,
    recurringTasks: mergeById(primary.recurringTasks || [], incoming.recurringTasks || []),
    mealBank: mergeById(primary.mealBank || [], incoming.mealBank || []),
    groceryStore: { ...(incoming.groceryStore || {}), ...(primary.groceryStore || {}) },
    weeklyGoals: { ...(incoming.weeklyGoals || {}), ...(primary.weeklyGoals || {}) },
    weeklyGoalHits: { ...(incoming.weeklyGoalHits || {}), ...(primary.weeklyGoalHits || {}) },
    weeklyJournal: { ...(incoming.weeklyJournal || {}), ...(primary.weeklyJournal || {}) },
    monthlyMilestones: { ...(incoming.monthlyMilestones || {}), ...(primary.monthlyMilestones || {}) },
  };
}

function stripTimestampField(row: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!row) return undefined;
  if (!("updated_at" in row) && !("created_at" in row)) return row;
  const copy = { ...row };
  delete copy.updated_at;
  delete copy.created_at;
  return copy;
}

function rowsContentEqual(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown> | undefined
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return JSON.stringify(stripTimestampField(a)) === JSON.stringify(stripTimestampField(b));
}

function getRowTimestampMs(row: Record<string, unknown> | undefined): number {
  if (!row) return NaN;
  const raw = row.updated_at ?? row.created_at;
  if (typeof raw !== "string" || !raw) return NaN;
  return Date.parse(raw);
}

async function applyTableMutations(
  supabase: SupabaseClient,
  table: string,
  keyCol: string,
  userId: string,
  conflictTarget: string,
  upserts: Record<string, unknown>[],
  deletes: string[],
  withUpdatedAt = false
): Promise<boolean> {
  if (upserts.length === 0 && deletes.length === 0) {
    return false;
  }

  if (upserts.length > 0) {
    const nowIso = new Date().toISOString();
    const payload = withUpdatedAt
      ? upserts.map((r) => ({ ...r, updated_at: r.updated_at || nowIso }))
      : upserts;
    for (let i = 0; i < payload.length; i += UPSERT_CHUNK_SIZE) {
      const chunk = payload.slice(i, i + UPSERT_CHUNK_SIZE);
      const { error } = await supabase
        .from(table)
        .upsert(chunk, { onConflict: conflictTarget });
      if (error) {
        console.error(`[Stride Sync] Upsert error on ${table}:`, error);
        throw error;
      }
    }
  }

  if (deletes.length > 0) {
    for (let i = 0; i < deletes.length; i += DELETE_CHUNK_SIZE) {
      const chunk = deletes.slice(i, i + DELETE_CHUNK_SIZE);
      const { error } = await supabase
        .from(table)
        .delete()
        .eq("user_id", userId)
        .in(keyCol, chunk);
      if (error) {
        console.error(`[Stride Sync] Delete error on ${table}:`, error);
        throw error;
      }
    }
  }

  return true;
}

async function syncSingleKeyTable(
  supabase: SupabaseClient,
  table: string,
  keyCol: string,
  userId: string,
  prevMap: Map<string, Record<string, unknown>>,
  nextMap: Map<string, Record<string, unknown>>,
  conflictTarget: string,
  withUpdatedAt = false,
  skipDeletes = false
): Promise<boolean> {
  const upserts: Record<string, unknown>[] = [];
  for (const [key, row] of nextMap.entries()) {
    const prev = prevMap.get(key);
    if (!prev || !rowsContentEqual(prev, row)) {
      upserts.push(row);
    }
  }

  const deletes: string[] = [];
  if (!skipDeletes) {
    for (const key of prevMap.keys()) {
      if (!nextMap.has(key)) {
        deletes.push(key);
      }
    }
  }

  return applyTableMutations(
    supabase,
    table,
    keyCol,
    userId,
    conflictTarget,
    upserts,
    deletes,
    withUpdatedAt
  );
}

export async function syncTableDiffs(
  supabase: SupabaseClient,
  userId: string,
  prevTables: SerializedTables,
  nextTables: SerializedTables,
  explicitDeletedTaskIds?: Set<string>
): Promise<boolean> {
  const localHasNoTasksOrLogs =
    nextTables.tasks.size === 0 && nextTables.day_logs.size === 0;
  const prevHasTasksOrLogs =
    prevTables.tasks.size > 0 || prevTables.day_logs.size > 0;
  const preventEmptyTasksOverwrite =
    localHasNoTasksOrLogs &&
    prevHasTasksOrLogs &&
    (!explicitDeletedTaskIds || explicitDeletedTaskIds.size === 0);

  const results = await Promise.all([
    syncSingleKeyTable(supabase, "categories", "id", userId, prevTables.categories, nextTables.categories, "user_id,id"),
    syncSingleKeyTable(supabase, "tags", "id", userId, prevTables.tags, nextTables.tags, "user_id,id"),
    syncSingleKeyTable(supabase, "tasks", "id", userId, prevTables.tasks, nextTables.tasks, "id", false, preventEmptyTasksOverwrite),
    syncSingleKeyTable(supabase, "recurring_tasks", "id", userId, prevTables.recurring_tasks, nextTables.recurring_tasks, "id"),
    syncSingleKeyTable(supabase, "day_logs", "date", userId, prevTables.day_logs, nextTables.day_logs, "user_id,date", true, preventEmptyTasksOverwrite),
    syncSingleKeyTable(supabase, "meal_bank", "id", userId, prevTables.meal_bank, nextTables.meal_bank, "user_id,id"),
    syncSingleKeyTable(supabase, "grocery_store", "week_key", userId, prevTables.grocery_store, nextTables.grocery_store, "user_id,week_key", true),
    syncSingleKeyTable(supabase, "weekly_goals", "week_key", userId, prevTables.weekly_goals, nextTables.weekly_goals, "user_id,week_key", true),
    syncSingleKeyTable(supabase, "weekly_journal", "week_key", userId, prevTables.weekly_journal, nextTables.weekly_journal, "user_id,week_key", true),
    syncSingleKeyTable(supabase, "monthly_milestones", "month_key", userId, prevTables.monthly_milestones, nextTables.monthly_milestones, "user_id,month_key", true),
  ]);

  return results.some(Boolean);
}

/**
 * Pushes only local table diffs to Supabase without refetching all tables or
 * overwriting optimistic local state.
 */
export async function pushLocalSnapshotDiffs(
  supabase: SupabaseClient,
  userId: string,
  prevTables: SerializedTables,
  currentSnapshot: PlannerSnapshot,
  explicitDeletedTaskIds?: Set<string>
): Promise<{
  nextTables: SerializedTables;
  hadChanges: boolean;
}> {
  const nextTables = serializeSnapshotToTables(userId, currentSnapshot);
  const hadChanges = await syncTableDiffs(
    supabase,
    userId,
    prevTables,
    nextTables,
    explicitDeletedTaskIds
  );
  return { nextTables, hadChanges };
}

export function formatSupabaseError(
  err: unknown,
  fallback = "Supabase request failed"
): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object") {
    const e = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    const parts: string[] = [];
    if (typeof e.message === "string" && e.message.trim()) {
      parts.push(e.message.trim());
    }
    if (typeof e.details === "string" && e.details.trim()) {
      parts.push(e.details.trim());
    }
    if (typeof e.hint === "string" && e.hint.trim()) {
      parts.push(`Hint: ${e.hint.trim()}`);
    }
    if (parts.length > 0) {
      return typeof e.code === "string" && e.code
        ? `[${e.code}] ${parts.join(" — ")}`
        : parts.join(" — ");
    }
  }
  return fallback;
}

export async function upsertDailyTaskAndLog(
  supabase: SupabaseClient,
  userId: string,
  params: {
    dateKey: string;
    day: DayTasks;
    scheduledTasks?: Array<{ dateKey: string; item: TaskItem }>;
    masterTask?: MasterTask;
    extraDayLogs?: Array<{ dateKey: string; day: DayTasks }>;
    extraTag?: TagItem;
    extraCategory?: CategoryItem;
  }
): Promise<{
  upsertedTaskRows: Record<string, unknown>[];
  upsertedDayLogRows: Record<string, unknown>[];
}> {
  if (params.extraCategory) {
    const { error: catErr } = await supabase.from("categories").upsert(
      [
        {
          id: params.extraCategory.id,
          user_id: userId,
          name: params.extraCategory.name,
        },
      ],
      { onConflict: "user_id,id" }
    );
    if (catErr) {
      console.error("[Stride Sync] Failed to upsert category:", catErr);
      throw catErr;
    }
  }

  if (params.extraTag) {
    const { error: tagErr } = await supabase.from("tags").upsert(
      [
        {
          id: params.extraTag.id,
          user_id: userId,
          name: params.extraTag.name,
          color: params.extraTag.color,
          category_id: params.extraTag.category_id || "general",
        },
      ],
      { onConflict: "user_id,id" }
    );
    if (tagErr) {
      console.error("[Stride Sync] Failed to upsert tag:", tagErr);
      throw tagErr;
    }
  }

  const upsertedTaskRows: Record<string, unknown>[] = [];
  const seenTaskIds = new Set<string>();

  if (params.masterTask) {
    const mRow = buildMasterTaskRow(userId, params.masterTask, null);
    upsertedTaskRows.push(mRow);
    seenTaskIds.add(params.masterTask.id);
  }

  for (const entry of params.scheduledTasks || []) {
    if (!entry.item || entry.item.isGhost || isRecurringInstance(entry.item)) continue;
    const rowId = seenTaskIds.has(entry.item.id)
      ? `inst_${entry.dateKey}_${entry.item.id}`
      : entry.item.id;
    seenTaskIds.add(rowId);
    upsertedTaskRows.push(buildScheduledTaskRow(userId, entry.dateKey, entry.item, rowId));
  }

  if (upsertedTaskRows.length > 0) {
    const { error: taskErr } = await supabase
      .from("tasks")
      .upsert(upsertedTaskRows, { onConflict: "id" });
    if (taskErr) {
      console.error("[Stride Sync] Failed to upsert task(s):", taskErr);
      throw taskErr;
    }
  }

  const nowIso = new Date().toISOString();
  const dayLogMap = new Map<string, DayTasks>();
  dayLogMap.set(params.dateKey, params.day);
  for (const extra of params.extraDayLogs || []) {
    dayLogMap.set(extra.dateKey, extra.day);
  }

  const upsertedDayLogRows: Record<string, unknown>[] = [];
  for (const [dKey, dVal] of dayLogMap.entries()) {
    const isCalendarDay = Boolean(parseLocalDateParts(dKey));
    const hasScheduledItems = (dVal?.items || []).some(
      (i) => i && !i.isGhost && !isRecurringInstance(i)
    );
    if ((isCalendarDay && hasScheduledItems) || hasDayLogContent(dVal)) {
      upsertedDayLogRows.push(buildDayLogRow(userId, dKey, dVal, nowIso));
    }
  }

  if (upsertedDayLogRows.length > 0) {
    const { error: logErr } = await supabase
      .from("day_logs")
      .upsert(upsertedDayLogRows, { onConflict: "user_id,date" });
    if (logErr) {
      console.error("[Stride Sync] Failed to upsert day_logs:", logErr);
      throw logErr;
    }
  }

  return { upsertedTaskRows, upsertedDayLogRows };
}

export async function deleteTaskRowsImmediate(
  supabase: SupabaseClient,
  userId: string,
  taskIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(taskIds.filter((id) => typeof id === "string" && id.trim() !== "")));
  if (uniqueIds.length === 0) return [];

  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("user_id", userId)
    .in("id", uniqueIds);

  if (error) {
    console.error("[Stride Sync] Failed to delete task(s):", error);
    throw error;
  }

  return uniqueIds;
}

export async function upsertRecurringTaskRow(
  supabase: SupabaseClient,
  userId: string,
  rule: RecurringTask
): Promise<Record<string, unknown>> {
  const row = buildRecurringTaskRow(userId, rule);
  const { error } = await supabase
    .from("recurring_tasks")
    .upsert([row], { onConflict: "id" });
  if (error) {
    console.error("[Stride Sync] Failed to upsert recurring_task:", error);
    throw error;
  }
  return row;
}

type MergeTableOptions = {
  isTimestamped?: boolean;
  isDayLog?: boolean;
  preventEmptyOverwrite?: boolean;
  explicitDeletes?: Set<string>;
};

function mergeSingleTableThreeWay(
  prevMap: Map<string, Record<string, unknown>>,
  localMap: Map<string, Record<string, unknown>>,
  cloudMap: Map<string, Record<string, unknown>>,
  options: MergeTableOptions = {}
): {
  merged: Map<string, Record<string, unknown>>;
  upserts: Record<string, unknown>[];
  deletes: string[];
  pulledFromCloud: boolean;
} {
  const merged = new Map<string, Record<string, unknown>>();
  const upserts: Record<string, unknown>[] = [];
  const deletes: string[] = [];
  let pulledFromCloud = false;

  const localIsCompletelyEmpty = localMap.size === 0 && cloudMap.size > 0;
  const allKeys = new Set([...prevMap.keys(), ...localMap.keys(), ...cloudMap.keys()]);

  for (const key of allKeys) {
    const prev = prevMap.get(key);
    const local = localMap.get(key);
    const cloud = cloudMap.get(key);

    if (local && !cloud) {
      if (prev && rowsContentEqual(local, prev)) {
        // Removed on another device; do not resurrect.
        pulledFromCloud = true;
      } else {
        merged.set(key, local);
        upserts.push(local);
      }
      continue;
    }

    if (!local && cloud) {
      if (!prev) {
        // Added on another device -> pull into local.
        merged.set(key, cloud);
        pulledFromCloud = true;
      } else if (options.isDayLog) {
        // Never delete existing day_logs simply because local state became empty.
        merged.set(key, cloud);
        pulledFromCloud = true;
      } else if (
        options.preventEmptyOverwrite &&
        localIsCompletelyEmpty &&
        !options.explicitDeletes?.has(key)
      ) {
        // Guard: empty local state must never wipe existing Supabase records.
        merged.set(key, cloud);
        pulledFromCloud = true;
      } else if (!rowsContentEqual(cloud, prev)) {
        // Cloud was modified on another device -> keep cloud rather than deleting.
        merged.set(key, cloud);
        pulledFromCloud = true;
      } else {
        // Intentionally deleted locally and unchanged on cloud.
        deletes.push(key);
      }
      continue;
    }

    if (local && cloud) {
      if (rowsContentEqual(local, cloud)) {
        merged.set(key, cloud);
        continue;
      }

      if (options.isDayLog) {
        const localEmpty = !hasDayLogContent(local);
        const cloudHasData = hasDayLogContent(cloud);
        const prevHadData = prev ? hasDayLogContent(prev) : false;

        if (localEmpty && cloudHasData && !prevHadData) {
          // Empty local day_logs shell must never overwrite existing cloud day_logs data.
          merged.set(key, cloud);
          pulledFromCloud = true;
          continue;
        }
      }

      if (prev && rowsContentEqual(local, prev)) {
        // Only cloud changed.
        merged.set(key, cloud);
        pulledFromCloud = true;
      } else if (prev && rowsContentEqual(cloud, prev)) {
        // Only local changed.
        merged.set(key, local);
        upserts.push(local);
      } else if (options.isTimestamped || options.isDayLog) {
        // Both differ (or no baseline): compare updated_at timestamps.
        const localTs = getRowTimestampMs(local);
        const cloudTs = getRowTimestampMs(cloud);

        if (Number.isFinite(cloudTs) && (!Number.isFinite(localTs) || cloudTs > localTs)) {
          merged.set(key, cloud);
          pulledFromCloud = true;
        } else if (Number.isFinite(localTs) && (!Number.isFinite(cloudTs) || localTs > cloudTs)) {
          merged.set(key, local);
          upserts.push(local);
        } else if (options.isDayLog) {
          // Equal or missing timestamps: merge non-empty fields safely.
          const mergedDayRow: Record<string, unknown> = {
            ...cloud,
            meals:
              Array.isArray(local.meals) && local.meals.length > 0
                ? local.meals
                : Array.isArray(cloud.meals)
                ? cloud.meals
                : [],
            water: Math.max(Number(local.water) || 0, Number(cloud.water) || 0),
            steps: String(local.steps || cloud.steps || ""),
            step_goal:
              local.step_goal && local.step_goal !== "10000"
                ? local.step_goal
                : cloud.step_goal || "10000",
            notes: String(local.notes || cloud.notes || ""),
            updated_at: new Date().toISOString(),
          };
          merged.set(key, mergedDayRow);
          if (!rowsContentEqual(mergedDayRow, cloud)) {
            upserts.push(mergedDayRow);
          }
          if (!rowsContentEqual(mergedDayRow, local)) {
            pulledFromCloud = true;
          }
        } else {
          merged.set(key, cloud);
          pulledFromCloud = true;
        }
      } else {
        // Non-timestamped table conflict: preserve local edit if explicitly changed, else cloud.
        merged.set(key, local);
        upserts.push(local);
      }
    }
  }

  return { merged, upserts, deletes, pulledFromCloud };
}

export async function safeSyncSnapshotWithCloud(
  supabase: SupabaseClient,
  userId: string,
  prevTables: SerializedTables,
  currentSnapshot: PlannerSnapshot,
  explicitDeletedTaskIds?: Set<string>
): Promise<{
  mergedSnapshot: PlannerSnapshot;
  syncedTables: SerializedTables;
  didPullCloudChanges: boolean;
}> {
  const { cloudTables } = await fetchAllPlannerData(supabase, userId);
  const localTables = serializeSnapshotToTables(userId, currentSnapshot);

  const localHasNoTasksOrLogs =
    localTables.tasks.size === 0 && localTables.day_logs.size === 0;
  const cloudHasTasksOrLogs =
    cloudTables.tasks.size > 0 || cloudTables.day_logs.size > 0;
  const preventEmptyTasksOverwrite =
    localHasNoTasksOrLogs &&
    cloudHasTasksOrLogs &&
    (!explicitDeletedTaskIds || explicitDeletedTaskIds.size === 0);

  const catRes = mergeSingleTableThreeWay(
    prevTables.categories,
    localTables.categories,
    cloudTables.categories
  );
  const tagRes = mergeSingleTableThreeWay(
    prevTables.tags,
    localTables.tags,
    cloudTables.tags
  );
  const taskRes = mergeSingleTableThreeWay(
    prevTables.tasks,
    localTables.tasks,
    cloudTables.tasks,
    {
      preventEmptyOverwrite: preventEmptyTasksOverwrite,
      explicitDeletes: explicitDeletedTaskIds,
    }
  );
  const recurRes = mergeSingleTableThreeWay(
    prevTables.recurring_tasks,
    localTables.recurring_tasks,
    cloudTables.recurring_tasks,
    { preventEmptyOverwrite: localTables.recurring_tasks.size === 0 }
  );
  const dayLogRes = mergeSingleTableThreeWay(
    prevTables.day_logs,
    localTables.day_logs,
    cloudTables.day_logs,
    { isDayLog: true, preventEmptyOverwrite: true }
  );
  const mealRes = mergeSingleTableThreeWay(
    prevTables.meal_bank,
    localTables.meal_bank,
    cloudTables.meal_bank,
    { preventEmptyOverwrite: localTables.meal_bank.size === 0 }
  );
  const groceryRes = mergeSingleTableThreeWay(
    prevTables.grocery_store,
    localTables.grocery_store,
    cloudTables.grocery_store,
    { isTimestamped: true, preventEmptyOverwrite: true }
  );
  const goalsRes = mergeSingleTableThreeWay(
    prevTables.weekly_goals,
    localTables.weekly_goals,
    cloudTables.weekly_goals,
    { isTimestamped: true, preventEmptyOverwrite: true }
  );
  const journalRes = mergeSingleTableThreeWay(
    prevTables.weekly_journal,
    localTables.weekly_journal,
    cloudTables.weekly_journal,
    { isTimestamped: true, preventEmptyOverwrite: true }
  );
  const milestoneRes = mergeSingleTableThreeWay(
    prevTables.monthly_milestones,
    localTables.monthly_milestones,
    cloudTables.monthly_milestones,
    { isTimestamped: true, preventEmptyOverwrite: true }
  );

  await Promise.all([
    applyTableMutations(supabase, "categories", "id", userId, "user_id,id", catRes.upserts, catRes.deletes),
    applyTableMutations(supabase, "tags", "id", userId, "user_id,id", tagRes.upserts, tagRes.deletes),
    applyTableMutations(supabase, "tasks", "id", userId, "id", taskRes.upserts, taskRes.deletes),
    applyTableMutations(supabase, "recurring_tasks", "id", userId, "id", recurRes.upserts, recurRes.deletes),
    applyTableMutations(supabase, "day_logs", "date", userId, "user_id,date", dayLogRes.upserts, dayLogRes.deletes, true),
    applyTableMutations(supabase, "meal_bank", "id", userId, "user_id,id", mealRes.upserts, mealRes.deletes),
    applyTableMutations(supabase, "grocery_store", "week_key", userId, "user_id,week_key", groceryRes.upserts, groceryRes.deletes, true),
    applyTableMutations(supabase, "weekly_goals", "week_key", userId, "user_id,week_key", goalsRes.upserts, goalsRes.deletes, true),
    applyTableMutations(supabase, "weekly_journal", "week_key", userId, "user_id,week_key", journalRes.upserts, journalRes.deletes, true),
    applyTableMutations(supabase, "monthly_milestones", "month_key", userId, "user_id,month_key", milestoneRes.upserts, milestoneRes.deletes, true),
  ]);

  const syncedTables: SerializedTables = {
    categories: catRes.merged,
    tags: tagRes.merged,
    tasks: taskRes.merged,
    recurring_tasks: recurRes.merged,
    day_logs: dayLogRes.merged,
    meal_bank: mealRes.merged,
    grocery_store: groceryRes.merged,
    weekly_goals: goalsRes.merged,
    weekly_journal: journalRes.merged,
    monthly_milestones: milestoneRes.merged,
  };

  const didPullCloudChanges =
    catRes.pulledFromCloud ||
    tagRes.pulledFromCloud ||
    taskRes.pulledFromCloud ||
    recurRes.pulledFromCloud ||
    dayLogRes.pulledFromCloud ||
    mealRes.pulledFromCloud ||
    groceryRes.pulledFromCloud ||
    goalsRes.pulledFromCloud ||
    journalRes.pulledFromCloud ||
    milestoneRes.pulledFromCloud;

  const mergedSnapshot = tablesToSnapshot(syncedTables);

  return {
    mergedSnapshot,
    syncedTables,
    didPullCloudChanges,
  };
}
