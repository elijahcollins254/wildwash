"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCheck, ListTodo, Plus, Search, Settings2 } from "lucide-react";
import CategoryManager from "./CategoryManager";
import TodoComposer, { type NewTodoInput } from "./TodoComposer";
import TodoList from "./TodoList";
import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORIES,
  STORAGE_KEY,
  emptyTodoData,
  localDateString,
  makeId,
  parseTodoData,
  type Todo,
  type TodoData,
  type TodoScope,
} from "./todoData";

type TaskView = TodoScope | "completed";

const taskViews: { id: TaskView; label: string }[] = [
  { id: "daily", label: "Daily checklist" },
  { id: "long-term", label: "Long-term" },
  { id: "completed", label: "Completed" },
];

export default function TodoPage() {
  const [data, setData] = useState<TodoData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [persistenceReady, setPersistenceReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [view, setView] = useState<TaskView>("daily");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [manageCategories, setManageCategories] = useState(false);
  const [today, setToday] = useState("");
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [showTodoForm, setShowTodoForm] = useState(false);

  useEffect(() => {
    const updateToday = () => setToday(localDateString());
    updateToday();
    const interval = window.setInterval(updateToday, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      setData(saved ? parseTodoData(saved) : emptyTodoData());
      setPersistenceReady(true);
    } catch (error) {
      console.error("Unable to load saved business tasks.", error);
      setStorageError("Saved tasks couldn't be read. Existing browser data has been left unchanged.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded || !persistenceReady || !data) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setStorageError("");
    } catch (error) {
      console.error("Unable to save business tasks.", error);
      setStorageError("Tasks couldn't be saved in this browser. Check available storage.");
    }
  }, [data, loaded, persistenceReady]);

  const todos = data?.todos ?? [];
  const categories = data?.categories ?? DEFAULT_CATEGORIES;
  const dailyTodos = todos.filter((todo) => todo.scope === "daily");
  const dailyDone = dailyTodos.filter((todo) => todo.completedOn === today).length;
  const longTermOpen = todos.filter((todo) => todo.scope === "long-term" && !todo.completed).length;
  const completedCount = todos.filter((todo) =>
    todo.scope === "daily" ? todo.completedOn === today : todo.completed,
  ).length;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const todo of todos) {
      if (todo.scope === "daily" ? todo.completedOn !== today : !todo.completed) {
        counts[todo.categoryId] = (counts[todo.categoryId] ?? 0) + 1;
      }
    }
    return counts;
  }, [today, todos]);

  const visibleTodos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return todos
      .filter((todo) => {
        const isCompleted = todo.scope === "daily"
          ? todo.completedOn === today
          : todo.completed;
        if (view === "completed" ? !isCompleted : todo.scope !== view) return false;
        if (view === "long-term" && isCompleted) return false;
        if (categoryId && todo.categoryId !== categoryId) return false;
        if (query) {
          const category = categories.find((item) => item.id === todo.categoryId);
          const searchable = `${todo.title} ${category?.name ?? ""} ${todo.priority}`.toLowerCase();
          if (!searchable.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (view === "completed") return b.createdAt - a.createdAt;
        if (view === "daily") return b.createdAt - a.createdAt;
        if (!a.dueDate && !b.dueDate) return b.createdAt - a.createdAt;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate) || b.createdAt - a.createdAt;
      });
  }, [categories, categoryId, search, today, todos, view]);

  function addTodo(input: NewTodoInput) {
    if (!data || !data.categories.some((category) => category.id === input.categoryId)) return;
    const todo: Todo = {
      ...input,
      id: makeId(),
      completed: false,
      completedOn: null,
      createdAt: Date.now(),
    };
    setData((current) => current && { ...current, todos: [todo, ...current.todos] });
    setView(input.scope);
    setCategoryId("");
    setSearch("");
    setShowTodoForm(false);
  }

  function updateTodo(todoId: string, input: NewTodoInput) {
    if (!data || !data.categories.some((category) => category.id === input.categoryId)) return;
    setData((current) => current && ({
      ...current,
      todos: current.todos.map((todo) => {
        if (todo.id !== todoId) return todo;
        const scopeChanged = todo.scope !== input.scope;
        return {
          ...todo,
          ...input,
          ...(scopeChanged ? { completed: false, completedOn: null } : {}),
        };
      }),
    }));
    setEditingTodo(null);
    setShowTodoForm(false);
  }

  function openTodoForm() {
    setEditingTodo(null);
    setShowTodoForm(true);
  }

  function closeTodoForm() {
    setEditingTodo(null);
    setShowTodoForm(false);
  }

  function editTodo(todo: Todo) {
    setEditingTodo(todo);
    setShowTodoForm(true);
  }

  function toggleTodo(todo: Todo) {
    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        todos: current.todos.map((item) => {
          if (item.id !== todo.id) return item;
          if (item.scope === "daily") {
            return { ...item, completedOn: item.completedOn === today ? null : today };
          }
          const completed = !item.completed;
          return { ...item, completed, completedOn: completed ? today : null };
        }),
      };
    });
  }

  function deleteTodo(id: string) {
    setData((current) => current && {
      ...current,
      todos: current.todos.filter((todo) => todo.id !== id),
    });
    setEditingTodo((current) => current?.id === id ? null : current);
  }

  function addCategory(name: string) {
    const cleanName = name.trim();
    if (!cleanName) return "Enter a category name.";
    if (data?.categories.some((category) => category.name.toLowerCase() === cleanName.toLowerCase())) {
      return "A category with that name already exists.";
    }
    if (!data) return "Categories are still loading.";
    const category = {
      id: makeId(),
      name: cleanName,
      color: CATEGORY_COLORS[data.categories.length % CATEGORY_COLORS.length],
    };
    setData((current) => current && {
      ...current,
      categories: [...current.categories, category],
    });
    return null;
  }

  function removeCategory(id: string) {
    if (!data || id === "general") return;
    const general = data.categories.find((category) => category.id === "general")
      ?? DEFAULT_CATEGORIES[0];
    setData((current) => current && {
      categories: current.categories.filter((category) => category.id !== id),
      todos: current.todos.map((todo) =>
        todo.categoryId === id ? { ...todo, categoryId: general.id } : todo,
      ),
    });
    if (categoryId === id) setCategoryId("");
  }

  const selectedCategory = categories.find((category) => category.id === categoryId);
  const activeView = taskViews.find((item) => item.id === view);
  const viewTitle = selectedCategory?.name ?? activeView?.label ?? "Tasks";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
              Wild Wash · Business
            </p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your tasks</h1>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Keep daily routines and bigger business goals moving.
            </p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
              <span className="block text-2xl font-bold">{dailyDone}/{dailyTodos.length}</span>
              <span className="text-xs text-slate-500">Daily done</span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
              <span className="block text-2xl font-bold">{longTermOpen}</span>
              <span className="text-xs text-slate-500">Long-term open</span>
            </div>
          </div>
        </header>

        {storageError && (
          <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {storageError}
          </p>
        )}

        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Task views" className="flex gap-1 overflow-x-auto">
            {taskViews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                aria-pressed={view === item.id}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                  view === item.id
                    ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                    : "text-slate-500 hover:bg-white dark:hover:bg-slate-900"
                }`}
              >
                {item.id === "completed" ? <CheckCheck size={16} /> : <ListTodo size={16} />}
                {item.label}
                {item.id === "daily" && <span className="text-xs opacity-70">{dailyTodos.length}</span>}
                {item.id === "long-term" && <span className="text-xs opacity-70">{longTermOpen}</span>}
                {item.id === "completed" && <span className="text-xs opacity-70">{completedCount}</span>}
              </button>
            ))}
          </nav>
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks"
                aria-label="Search tasks"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-red-400 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <button
              type="button"
              onClick={() => setManageCategories((open) => !open)}
              aria-expanded={manageCategories}
              aria-controls="todo-category-manager"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Settings2 size={16} />
              <span className="hidden sm:inline">Areas</span>
            </button>
            <button
              type="button"
              onClick={openTodoForm}
              aria-label="Add task"
              title="Add task"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2"
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        {showTodoForm && loaded && data && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4">
            <div role="dialog" aria-modal="true" aria-labelledby="todo-form-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-xl sm:rounded-2xl">
              <TodoComposer
                categories={categories}
                editingTodo={editingTodo}
                onAdd={addTodo}
                onUpdate={updateTodo}
                onCancelEdit={closeTodoForm}
                onClose={closeTodoForm}
              />
            </div>
          </div>
        )}

        {manageCategories && loaded && data && (
          <div id="todo-category-manager">
            <CategoryManager
              categories={categories}
              taskCounts={categoryCounts}
              onAdd={addCategory}
              onRemove={removeCategory}
            />
          </div>
        )}

        <nav aria-label="Filter by business area" className="mb-4 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryId("")}
            aria-pressed={!categoryId}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${
              !categoryId
                ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            All areas
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setCategoryId(category.id)}
              aria-pressed={categoryId === category.id}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${
                categoryId === category.id
                  ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {category.name}
              <span className="ml-1.5 opacity-60">{categoryCounts[category.id] ?? 0}</span>
            </button>
          ))}
        </nav>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 dark:border-slate-800 sm:px-5">
            <div>
              <h2 className="text-sm font-bold">{viewTitle}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {view === "daily"
                  ? "Daily checklist progress starts fresh each day."
                  : view === "long-term"
                    ? "Ongoing projects, plans, and goals."
                    : "Tasks marked complete."}
              </p>
            </div>
            <span className="text-sm text-slate-400">{visibleTodos.length}</span>
          </div>
          {!loaded ? (
            <p role="status" className="px-5 py-12 text-center text-sm text-slate-500">Loading saved tasks…</p>
          ) : !data ? (
            <p role="status" className="px-5 py-12 text-center text-sm text-slate-500">
              Tasks are unavailable because saved data could not be loaded.
            </p>
          ) : (
            <TodoList
              todos={visibleTodos}
              categories={categories}
              today={today}
              completedView={view === "completed"}
              search={search}
              onToggle={toggleTodo}
              onEdit={editTodo}
              onDelete={deleteTodo}
            />
          )}
        </section>
        <p className="mt-4 text-center text-xs text-slate-500">
          Daily checklists repeat automatically and save your completion for today. Tasks are saved in this browser on this device.
        </p>
      </div>
    </div>
  );
}
