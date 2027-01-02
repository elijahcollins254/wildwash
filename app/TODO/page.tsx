"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  Circle,
  ClipboardList,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

const STORAGE_KEY = "wildwash-business-todos-v1";

type Priority = "Low" | "Medium" | "High";
type Category = "Operations" | "Customers" | "Finance" | "Marketing" | "Team" | "Other";
type Filter = "All tasks" | "Today" | "Upcoming" | "Completed";

type Todo = {
  id: string;
  title: string;
  dueDate: string;
  category: Category;
  priority: Priority;
  completed: boolean;
  createdAt: number;
};

const categories: Category[] = ["Operations", "Customers", "Finance", "Marketing", "Team", "Other"];
const filters: Filter[] = ["All tasks", "Today", "Upcoming", "Completed"];

function isTodoList(value: unknown): value is Todo[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.dueDate === "string" &&
        categories.includes(item.category) &&
        ["Low", "Medium", "High"].includes(item.priority) &&
        typeof item.completed === "boolean" &&
        typeof item.createdAt === "number",
    )
  );
}

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDueDate(value: string) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const priorityStyles: Record<Priority, string> = {
  Low: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Medium: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  High: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export default function TodoPage() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>("All tasks");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [category, setCategory] = useState<Category>("Operations");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!isTodoList(parsed)) {
          throw new Error("Saved task data has an invalid format.");
        }
        setTodos(parsed);
      }
    } catch (error) {
      console.error("Unable to load saved business tasks.", error);
      setStorageError("We couldn't load saved tasks from this browser.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch (error) {
      console.error("Unable to save business tasks.", error);
      setStorageError("Tasks could not be saved in this browser. Check available storage.");
    }
  }, [loaded, todos]);

  const today = localDateString(new Date());
  const openCount = todos.filter((todo) => !todo.completed).length;
  const completedCount = todos.length - openCount;

  const visibleTodos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return todos
      .filter((todo) => {
        if (filter === "Completed") return todo.completed;
        if (todo.completed) return false;
        if (filter === "Today") return todo.dueDate === today;
        if (filter === "Upcoming") return todo.dueDate > today;
        return true;
      })
      .filter((todo) =>
        query
          ? `${todo.title} ${todo.category} ${todo.priority}`.toLowerCase().includes(query)
          : true,
      )
      .sort((a, b) => {
        if (filter === "Completed") return b.createdAt - a.createdAt;
        if (!a.dueDate && !b.dueDate) return b.createdAt - a.createdAt;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate) || b.createdAt - a.createdAt;
      });
  }, [filter, search, today, todos]);

  function addTodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    setTodos((current) => [
      {
        id: crypto.randomUUID(),
        title: cleanTitle,
        dueDate,
        category,
        priority,
        completed: false,
        createdAt: Date.now(),
      },
      ...current,
    ]);
    setTitle("");
    setDueDate("");
    setCategory("Operations");
    setPriority("Medium");
  }

  function toggleTodo(id: string) {
    setTodos((current) =>
      current.map((todo) => (todo.id === id ? { ...todo, completed: !todo.completed } : todo)),
    );
  }

  function deleteTodo(id: string) {
    setTodos((current) => current.filter((todo) => todo.id !== id));
  }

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
              Keep the important things moving, one task at a time.
            </p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
              <span className="block text-2xl font-bold">{openCount}</span>
              <span className="text-xs text-slate-500">To do</span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
              <span className="block text-2xl font-bold">{completedCount}</span>
              <span className="text-xs text-slate-500">Done</span>
            </div>
          </div>
        </header>

        <form
          onSubmit={addTodo}
          className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
        >
          <label htmlFor="todo-title" className="mb-2 block text-sm font-semibold">
            Add a task
          </label>
          <div className="flex gap-2">
            <input
              id="todo-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="What needs to be taken care of?"
              maxLength={180}
              required
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2"
            >
              <Plus size={18} />
              <span className="hidden sm:inline">Add task</span>
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium text-slate-500">
              Due date
              <span className="relative mt-1 block">
                <CalendarDays size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </span>
            </label>
            <label className="text-xs font-medium text-slate-500">
              Area
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as Category)}
                className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {categories.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-500">
              Priority
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as Priority)}
                className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
          </div>
        </form>

        {storageError && (
          <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {storageError}
          </p>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <nav aria-label="Task filters" className="flex gap-1 overflow-x-auto">
              {filters.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  aria-pressed={filter === item}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                    filter === item
                      ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                      : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {item}
                  {item === "All tasks" && <span className="ml-1.5 text-xs opacity-70">{openCount}</span>}
                </button>
              ))}
            </nav>
            <label className="relative block sm:w-56">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks"
                aria-label="Search tasks"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-red-400 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          </div>

          {visibleTodos.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTodos.map((todo) => (
                <li key={todo.id} className="group flex items-center gap-3 px-4 py-4 sm:px-5">
                  <button
                    type="button"
                    onClick={() => toggleTodo(todo.id)}
                    aria-label={todo.completed ? `Mark ${todo.title} incomplete` : `Complete ${todo.title}`}
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${
                      todo.completed
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-slate-300 text-transparent hover:border-red-500 dark:border-slate-600"
                    }`}
                  >
                    {todo.completed ? <Check size={14} strokeWidth={3} /> : <Circle size={12} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${todo.completed ? "text-slate-400 line-through" : ""}`}>
                      {todo.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {todo.category}
                      </span>
                      <span className={`rounded-md px-2 py-1 ${priorityStyles[todo.priority]}`}>
                        {todo.priority}
                      </span>
                      {formatDueDate(todo.dueDate) && (
                        <span className={`inline-flex items-center gap-1 ${todo.dueDate < today && !todo.completed ? "text-red-600" : "text-slate-500"}`}>
                          <CalendarDays size={13} />
                          {todo.dueDate === today ? "Today" : formatDueDate(todo.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTodo(todo.id)}
                    aria-label={`Delete ${todo.title}`}
                    className="rounded-lg p-2 text-slate-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                  >
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                <ClipboardList size={23} />
              </span>
              <h2 className="mt-4 font-semibold">
                {search ? "No matching tasks" : filter === "Completed" ? "Nothing completed yet" : "You're all caught up"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {search ? "Try another search." : "Add a task above whenever something needs your attention."}
              </p>
            </div>
          )}
        </section>
        <p className="mt-4 text-center text-xs text-slate-500">
          Your task list is saved in this browser on this device.
        </p>
      </div>
    </div>
  );
}
