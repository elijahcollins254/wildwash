export type Priority = "Low" | "Medium" | "High";
export type TodoScope = "daily" | "long-term";

export type TodoCategory = {
  id: string;
  name: string;
  color: string;
};

export type Todo = {
  id: string;
  title: string;
  dueDate: string;
  categoryId: string;
  priority: Priority;
  scope: TodoScope;
  completed: boolean;
  completedOn: string | null;
  createdAt: number;
};

export type TodoData = {
  categories: TodoCategory[];
  todos: Todo[];
};

export const STORAGE_KEY = "wildwash-business-todos-v1";

export const CATEGORY_COLORS = [
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0891b2",
  "#4f46e5",
  "#9333ea",
  "#db2777",
];

export const DEFAULT_CATEGORIES: TodoCategory[] = [
  { id: "general", name: "General", color: "#64748b" },
  { id: "operations", name: "Operations", color: "#dc2626" },
  { id: "customers", name: "Customers", color: "#0891b2" },
  { id: "finance", name: "Finance", color: "#16a34a" },
  { id: "marketing", name: "Marketing", color: "#9333ea" },
  { id: "team", name: "Team", color: "#ea580c" },
];

export function emptyTodoData(): TodoData {
  return {
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    todos: [],
  };
}

export function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isPriority(value: unknown): value is Priority {
  return value === "Low" || value === "Medium" || value === "High";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateString(value: string) {
  if (value === "") return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return date.toISOString().slice(0, 10) === value;
}

function readCurrentData(value: unknown): TodoData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Saved business task data has an invalid format.");
  }

  const candidate = value as { categories?: unknown; todos?: unknown };
  if (!Array.isArray(candidate.categories) || !Array.isArray(candidate.todos)) {
    throw new Error("Saved business task data is missing required collections.");
  }

  const categories = candidate.categories as unknown[];
  if (
    categories.length === 0 ||
    !categories.every(
      (category) =>
        isRecord(category) &&
        typeof category.id === "string" &&
        category.id.length > 0 &&
        typeof category.name === "string" &&
        category.name.trim().length > 0 &&
        typeof category.color === "string" &&
        /^#[\da-f]{6}$/i.test(category.color),
    )
  ) {
    throw new Error("Saved business task categories have an invalid format.");
  }

  const typedCategories = categories as TodoCategory[];
  const categoryIds = new Set(typedCategories.map((category) => category.id));
  if (
    categoryIds.size !== typedCategories.length ||
    !categoryIds.has("general")
  ) {
    throw new Error("Saved business task categories have duplicate IDs or are missing General.");
  }
  const seenCategoryNames = new Set<string>();
  const todos = candidate.todos as unknown[];
  if (
    !todos.every(
      (todo) =>
        isRecord(todo) &&
        typeof todo.id === "string" &&
        todo.id.length > 0 &&
        typeof todo.title === "string" &&
        todo.title.trim().length > 0 &&
        typeof todo.dueDate === "string" &&
        isDateString(todo.dueDate) &&
        typeof todo.categoryId === "string" &&
        categoryIds.has(todo.categoryId) &&
        isPriority(todo.priority) &&
        (todo.scope === "daily" || todo.scope === "long-term") &&
        typeof todo.completed === "boolean" &&
        (todo.completedOn === null ||
          (typeof todo.completedOn === "string" && isDateString(todo.completedOn))) &&
        typeof todo.createdAt === "number" &&
        Number.isFinite(todo.createdAt),
    )
  ) {
    throw new Error("Saved business tasks have an invalid format.");
  }
  const todoIds = new Set((todos as Todo[]).map((todo) => todo.id));
  if (todoIds.size !== todos.length) {
    throw new Error("Saved business tasks contain duplicate IDs.");
  }

  const normalizedCategories = typedCategories.map((category) => ({
    ...category,
    name: category.name.trim(),
  }));
  for (const category of normalizedCategories) {
    const normalizedName = category.name.toLowerCase();
    if (seenCategoryNames.has(normalizedName)) {
      throw new Error("Saved business task categories contain duplicate names.");
    }
    seenCategoryNames.add(normalizedName);
  }

  return { categories: normalizedCategories, todos: todos as Todo[] };
}

function migrateLegacyTodos(value: unknown): TodoData {
  if (!Array.isArray(value)) {
    throw new Error("Saved business tasks have an invalid format.");
  }

  const data = emptyTodoData();
  const categoriesByName = new Map(data.categories.map((category) => [category.name.toLowerCase(), category]));
  const taskIds = new Set<string>();

  for (const legacy of value) {
    if (!isRecord(legacy)) {
      throw new Error("A saved business task has an invalid format.");
    }

    const old = legacy;
    const titleValue = old.title;
    if (typeof titleValue !== "string" || titleValue.trim().length === 0) {
      throw new Error("A saved business task has an invalid format.");
    }
    const title = titleValue.trim();
    const categoryName = typeof old.category === "string" && old.category.trim()
      ? old.category.trim()
      : "General";
    let category = categoriesByName.get(categoryName.toLowerCase());
    if (!category) {
      category = {
        id: makeId(),
        name: categoryName,
        color: CATEGORY_COLORS[data.categories.length % CATEGORY_COLORS.length],
      };
      data.categories.push(category);
      categoriesByName.set(categoryName.toLowerCase(), category);
    }

    const completed = old.completed === true;
    let id = typeof old.id === "string" && old.id ? old.id : makeId();
    if (taskIds.has(id)) id = makeId();
    taskIds.add(id);
    data.todos.push({
      id,
      title,
      dueDate: typeof old.dueDate === "string" && isDateString(old.dueDate) ? old.dueDate : "",
      categoryId: category.id,
      priority: isPriority(old.priority) ? old.priority : "Medium",
      scope: "long-term",
      completed,
      completedOn: completed ? localDateString() : null,
      createdAt: typeof old.createdAt === "number" && Number.isFinite(old.createdAt) ? old.createdAt : Date.now(),
    });
  }

  return data;
}

export function parseTodoData(raw: string): TodoData {
  const parsed: unknown = JSON.parse(raw);
  if (Array.isArray(parsed)) return migrateLegacyTodos(parsed);
  return readCurrentData(parsed);
}
