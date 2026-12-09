import type { NormalTaskItem, RecurringTask } from "@/lib/recurringTasks";

export type TagItem = {
  id: string;
  name: string;
  color: string;
  category_id?: string;
};

export type CategoryItem = {
  id: string;
  name: string;
};

export type MasterTask = {
  id: string;
  text?: string;
  title?: string;
  name?: string;
  label?: string;
  is_priority: boolean;
  is_goal?: boolean;
  tag_id?: string;
  due_date?: string;
  dueDate?: string;
  time?: string;
  notes?: string;
  reminderTime?: string;
  isReminderActive?: boolean;
  nudgeDate?: string;
};

export type TaskItem = NormalTaskItem & {
  isRecurringInstance?: boolean;
  recurringRuleId?: string;
  completed?: boolean;
  isStarred?: boolean;
  isPriority?: boolean;
};

export type DeletedTask = MasterTask & {
  deletedAt: string;
};

export type MealType = "B" | "L" | "D" | "S";

export type MealEntry = {
  id: string;
  type: MealType;
  text?: string;
  title?: string;
  name?: string;
  label?: string;
};

export type MealItem = {
  id: string;
  name: string;
  type: MealType;
  ingredients: string[];
  planCount?: number;
};

export type GroceryItem = {
  id: string;
  name: string;
  isGhost: boolean;
  is_bought: boolean;
  sourceMealId?: string;
};

export type GroceryStoreWeek = {
  items: GroceryItem[];
  dismissedGhosts: string[];
};

export type DayTasks = {
  items: TaskItem[];
  meals: MealEntry[];
  water: number;
  steps: string;
  step_goal: string;
  notes: string;
  updatedAt?: string;
};

export type TaskData = Record<string, DayTasks>;

export type PlannerSnapshot = {
  categories: CategoryItem[];
  tags: TagItem[];
  taskBank: MasterTask[];
  deletedTasks: DeletedTask[];
  dataStore: TaskData;
  recurringTasks: RecurringTask[];
  mealBank: MealItem[];
  groceryStore: Record<string, GroceryStoreWeek>;
  weeklyGoals: Record<string, [string, string, string]>;
  weeklyGoalHits: Record<string, [number, number, number]>;
  weeklyJournal: Record<string, { takeaway: string; proud: string }>;
  monthlyMilestones: Record<string, string[]>;
};
