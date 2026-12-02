import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatLocalDateKey,
  isRecurringInstance,
  loadRecurringTasksFromStorage,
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

type TaskRow = {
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
};

type RecurringRow = {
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
};

type DayLogRow = {
  user_id: string;
  date: string;
  meals: MealEntry[];
  water: number;
  steps: string;
  step_goal: string;
  notes: string;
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
};

type WeeklyGoalRow = {
  user_id: string;
  week_key: string;
  goals: string[];
  hits: number[];
};

type WeeklyJournalRow = {
  user_id: string;
  week_key: string;
  takeaway: string;
  proud: string;
};

type MonthlyMilestoneRow = {
  user_id: string;
  month_key: string;
  milestones: string[];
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
  return (task.text || task.title || task.name || task.label || "Untitled").trim();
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
    tasks.set(master.id, {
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
      deleted_at: null,
    });
  }

  for (const deleted of snapshot.deletedTasks) {
    tasks.set(deleted.id, {
      id: deleted.id,
      user_id: userId,
      master_id: null,
      text: getTaskText(deleted),
      date: deleted.due_date || deleted.dueDate || null,
      time: deleted.time || null,
      tag_id: deleted.tag_id || null,
      notes: deleted.notes || null,
      completed: false,
      is_starred: Boolean(deleted.is_priority),
      is_priority: Boolean(deleted.is_priority),
      is_goal: Boolean(deleted.is_goal),
      in_bank: true,
      priority_rank: null,
      todo_rank: null,
      goal_rank: null,
      reminder_time: deleted.reminderTime || null,
      is_reminder_active: Boolean(deleted.isReminderActive),
      nudge_date: deleted.nudgeDate || null,
      huddle_dismissed: false,
      deleted_at: deleted.deletedAt || new Date().toISOString(),
    });
  }

  const day_logs = new Map<string, Record<string, unknown>>();
  for (const [dateKey, day] of Object.entries(snapshot.dataStore || {})) {
    if (!day) continue;
    for (const item of day.items || []) {
      if (!item || item.isGhost || isRecurringInstance(item)) continue;
      // Guard against accidental ID collision with a bank master task
      const safeId = tasks.has(item.id) ? `inst_${dateKey}_${item.id}` : item.id;
      tasks.set(safeId, {
        id: safeId,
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
        priority_rank: typeof item.priority_rank === "number" ? item.priority_rank : null,
        todo_rank: typeof item.todo_rank === "number" ? item.todo_rank : null,
        goal_rank: typeof item.goal_rank === "number" ? item.goal_rank : null,
        reminder_time: item.reminderTime || null,
        is_reminder_active: Boolean(item.isReminderActive),
        nudge_date: item.nudgeDate || null,
        huddle_dismissed: Boolean(item.huddleDismissed),
        deleted_at: null,
      });
    }

    const hasLogData =
      (day.meals && day.meals.length > 0) ||
      (day.water && day.water > 0) ||
      (day.steps && day.steps.trim() !== "") ||
      (day.step_goal && day.step_goal !== "10000") ||
      (day.notes && day.notes.trim() !== "");

    if (hasLogData) {
      day_logs.set(dateKey, {
        user_id: userId,
        date: dateKey,
        meals: day.meals || [],
        water: day.water || 0,
        steps: day.steps || "",
        step_goal: day.step_goal || "10000",
        notes: day.notes || "",
      });
    }
  }

  const recurring_tasks = new Map<string, Record<string, unknown>>();
  for (const rt of snapshot.recurringTasks || []) {
    recurring_tasks.set(rt.id, {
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
    });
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
    throw error;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: userId, email: email || null }, { onConflict: "id" })
    .select("api_key")
    .single();

  if (insertError) {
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

  if (error) throw error;
  return data.api_key as string;
}

export async function fetchAllPlannerData(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<{
  snapshot: PlannerSnapshot;
  apiKey: string | null;
  isCloudEmpty: boolean;
}> {
  const [
    apiKey,
    categoriesRes,
    tagsRes,
    tasksRes,
    recurringRes,
    dayLogsRes,
    mealBankRes,
    groceryRes,
    weeklyGoalsRes,
    weeklyJournalRes,
    monthlyMilestonesRes,
  ] = await Promise.all([
    ensureUserProfile(supabase, userId, email),
    supabase.from("categories").select("*").eq("user_id", userId),
    supabase.from("tags").select("*").eq("user_id", userId),
    supabase.from("tasks").select("*").eq("user_id", userId),
    supabase.from("recurring_tasks").select("*").eq("user_id", userId),
    supabase.from("day_logs").select("*").eq("user_id", userId),
    supabase.from("meal_bank").select("*").eq("user_id", userId),
    supabase.from("grocery_store").select("*").eq("user_id", userId),
    supabase.from("weekly_goals").select("*").eq("user_id", userId),
    supabase.from("weekly_journal").select("*").eq("user_id", userId),
    supabase.from("monthly_milestones").select("*").eq("user_id", userId),
  ]);

  const errors = [
    categoriesRes.error,
    tagsRes.error,
    tasksRes.error,
    recurringRes.error,
    dayLogsRes.error,
    mealBankRes.error,
    groceryRes.error,
    weeklyGoalsRes.error,
    weeklyJournalRes.error,
    monthlyMilestonesRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw errors[0]!;
  }

  const rawCategories = (categoriesRes.data || []) as Array<{ id: string; name: string }>;
  const rawTags = (tagsRes.data || []) as Array<{
    id: string;
    name: string;
    color: string;
    category_id: string | null;
  }>;
  const rawTasks = (tasksRes.data || []) as TaskRow[];
  const rawRecurring = (recurringRes.data || []) as RecurringRow[];
  const rawDayLogs = (dayLogsRes.data || []) as DayLogRow[];
  const rawMealBank = (mealBankRes.data || []) as MealBankRow[];
  const rawGrocery = (groceryRes.data || []) as GroceryRow[];
  const rawWeeklyGoals = (weeklyGoalsRes.data || []) as WeeklyGoalRow[];
  const rawWeeklyJournal = (weeklyJournalRes.data || []) as WeeklyJournalRow[];
  const rawMilestones = (monthlyMilestonesRes.data || []) as MonthlyMilestoneRow[];

  const isCloudEmpty =
    rawCategories.length === 0 &&
    rawTags.length === 0 &&
    rawTasks.length === 0 &&
    rawRecurring.length === 0 &&
    rawDayLogs.length === 0 &&
    rawMealBank.length === 0;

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
  const dataStore = safeParseJson<TaskData>("stride-data-store", {});
  const recurringTasks = loadRecurringTasksFromStorage(todayKey);
  const mealBank = safeParseJson<MealItem[]>("stride-meal-bank", []);
  const groceryStore = safeParseJson<Record<string, GroceryStoreWeek>>("stride-grocery-store", {});
  const weeklyGoals = safeParseJson<Record<string, [string, string, string]>>("stride-weekly-goals", {});
  const weeklyGoalHits = safeParseJson<Record<string, [number, number, number]>>("stride-weekly-goal-hits", {});
  const weeklyJournal = safeParseJson<Record<string, { takeaway: string; proud: string }>>("stride-weekly-journal", {});
  const monthlyMilestones = safeParseJson<Record<string, string[]>>("stride-monthly-milestones", {});

  let scheduledTaskCount = 0;
  let dayContentCount = 0;
  for (const day of Object.values(dataStore)) {
    if (!day) continue;
    scheduledTaskCount += (day.items || []).filter((i) => i && !i.isGhost && !isRecurringInstance(i)).length;
    if ((day.meals && day.meals.length > 0) || day.water > 0 || (day.steps && day.steps.trim()) || (day.notes && day.notes.trim())) {
      dayContentCount++;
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
  const getTaskId = (oldId: string) => {
    if (taskIdMap.has(oldId)) return taskIdMap.get(oldId)!;
    const nextId = oldId.startsWith(`${userPrefix}_`) ? oldId : `${userPrefix}_${oldId}`;
    taskIdMap.set(oldId, nextId);
    return nextId;
  };

  const taskBank = snapshot.taskBank.map((t) => ({
    ...t,
    id: getTaskId(t.id),
  }));

  const deletedTasks = snapshot.deletedTasks.map((t) => ({
    ...t,
    id: getTaskId(t.id),
  }));

  const dataStore: TaskData = {};
  for (const [dateKey, day] of Object.entries(snapshot.dataStore)) {
    if (!day) continue;
    dataStore[dateKey] = {
      ...day,
      items: (day.items || []).map((item) => ({
        ...item,
        id: getTaskId(item.id),
        master_id: item.master_id ? getTaskId(item.master_id) : item.master_id,
      })),
    };
  }

  const recurringTasks = snapshot.recurringTasks.map((rt) => ({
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

async function syncSingleKeyTable(
  supabase: SupabaseClient,
  table: string,
  keyCol: string,
  userId: string,
  prevMap: Map<string, Record<string, unknown>>,
  nextMap: Map<string, Record<string, unknown>>,
  conflictTarget: string
) {
  const upserts: Record<string, unknown>[] = [];
  for (const [key, row] of nextMap.entries()) {
    const prev = prevMap.get(key);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(row)) {
      upserts.push(row);
    }
  }

  const deletes: string[] = [];
  for (const key of prevMap.keys()) {
    if (!nextMap.has(key)) {
      deletes.push(key);
    }
  }

  if (upserts.length > 0) {
    const { error } = await supabase
      .from(table)
      .upsert(upserts, { onConflict: conflictTarget });
    if (error) throw error;
  }

  if (deletes.length > 0) {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("user_id", userId)
      .in(keyCol, deletes);
    if (error) throw error;
  }
}

export async function syncTableDiffs(
  supabase: SupabaseClient,
  userId: string,
  prevTables: SerializedTables,
  nextTables: SerializedTables
): Promise<void> {
  await Promise.all([
    syncSingleKeyTable(supabase, "categories", "id", userId, prevTables.categories, nextTables.categories, "user_id,id"),
    syncSingleKeyTable(supabase, "tags", "id", userId, prevTables.tags, nextTables.tags, "user_id,id"),
    syncSingleKeyTable(supabase, "tasks", "id", userId, prevTables.tasks, nextTables.tasks, "id"),
    syncSingleKeyTable(supabase, "recurring_tasks", "id", userId, prevTables.recurring_tasks, nextTables.recurring_tasks, "id"),
    syncSingleKeyTable(supabase, "day_logs", "date", userId, prevTables.day_logs, nextTables.day_logs, "user_id,date"),
    syncSingleKeyTable(supabase, "meal_bank", "id", userId, prevTables.meal_bank, nextTables.meal_bank, "user_id,id"),
    syncSingleKeyTable(supabase, "grocery_store", "week_key", userId, prevTables.grocery_store, nextTables.grocery_store, "user_id,week_key"),
    syncSingleKeyTable(supabase, "weekly_goals", "week_key", userId, prevTables.weekly_goals, nextTables.weekly_goals, "user_id,week_key"),
    syncSingleKeyTable(supabase, "weekly_journal", "week_key", userId, prevTables.weekly_journal, nextTables.weekly_journal, "user_id,week_key"),
    syncSingleKeyTable(supabase, "monthly_milestones", "month_key", userId, prevTables.monthly_milestones, nextTables.monthly_milestones, "user_id,month_key"),
  ]);
}
