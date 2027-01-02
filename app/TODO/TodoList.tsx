"use client";

import { CalendarDays, Check, Circle, ClipboardList, Pencil, Trash2 } from "lucide-react";
import type { Priority, Todo, TodoCategory } from "./todoData";

const priorityStyles: Record<Priority, string> = {
  Low: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  Medium: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  High: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

function formatDueDate(value: string) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function TodoList({
  todos,
  categories,
  today,
  completedView,
  search,
  onToggle,
  onEdit,
  onDelete,
}: {
  todos: Todo[];
  categories: TodoCategory[];
  today: string;
  completedView: boolean;
  search: string;
  onToggle: (todo: Todo) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (id: string) => void;
}) {
  if (todos.length === 0) {
    return (
      <div className="px-6 py-14 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
          <ClipboardList size={23} />
        </span>
        <h2 className="mt-4 font-semibold">
          {search ? "No matching tasks" : completedView ? "Nothing completed yet" : "You're all caught up"}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {search ? "Try another search." : "Add a task above whenever something needs your attention."}
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {todos.map((todo) => {
        const category = categories.find((item) => item.id === todo.categoryId);
        const done = todo.scope === "daily" ? todo.completedOn === today : todo.completed;
        const dueDate = formatDueDate(todo.dueDate);

        return (
          <li key={todo.id} className="group flex items-center gap-3 px-4 py-4 sm:px-5">
            <button
              type="button"
              onClick={() => onToggle(todo)}
              aria-label={done ? `Mark ${todo.title} incomplete` : `Complete ${todo.title}`}
              aria-pressed={done}
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${
                done
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-slate-300 text-transparent hover:border-red-500 dark:border-slate-600"
              }`}
            >
              {done ? <Check size={14} strokeWidth={3} /> : <Circle size={12} />}
            </button>
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm font-medium ${done ? "text-slate-400 line-through" : ""}`}>
                {todo.title}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                {category && (
                  <span
                    className="rounded-md px-2 py-1"
                    style={{ color: category.color, backgroundColor: `${category.color}18` }}
                  >
                    {category.name}
                  </span>
                )}
                <span className={`rounded-md px-2 py-1 ${priorityStyles[todo.priority]}`}>
                  {todo.priority}
                </span>
                {todo.scope === "daily" ? (
                  <span className="rounded-md bg-red-50 px-2 py-1 text-red-700 dark:bg-red-950 dark:text-red-300">
                    Repeats daily
                  </span>
                ) : (
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Long-term
                  </span>
                )}
                {dueDate && (
                  <span className={`inline-flex items-center gap-1 ${todo.dueDate < today && !done ? "text-red-600" : "text-slate-500"}`}>
                    <CalendarDays size={13} />
                    {todo.dueDate === today ? "Today" : dueDate}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onEdit(todo)}
              aria-label={`Edit ${todo.title}`}
              className="rounded-lg p-2 text-slate-400 opacity-100 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
            >
              <Pencil size={17} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(todo.id)}
              aria-label={`Delete ${todo.title}`}
              className="rounded-lg p-2 text-slate-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
            >
              <Trash2 size={17} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
