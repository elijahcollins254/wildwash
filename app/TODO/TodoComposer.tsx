"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Plus, Save, X } from "lucide-react";
import type { Priority, Todo, TodoCategory, TodoScope } from "./todoData";

export type NewTodoInput = {
  title: string;
  dueDate: string;
  categoryId: string;
  priority: Priority;
  scope: TodoScope;
};

export default function TodoComposer({
  categories,
  editingTodo,
  onAdd,
  onUpdate,
  onCancelEdit,
  onClose,
}: {
  categories: TodoCategory[];
  editingTodo: Todo | null;
  onAdd: (input: NewTodoInput) => void;
  onUpdate: (todoId: string, input: NewTodoInput) => void;
  onCancelEdit: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "general");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [scope, setScope] = useState<TodoScope>("daily");

  useEffect(() => {
    if (editingTodo) {
      setTitle(editingTodo.title);
      setDueDate(editingTodo.dueDate);
      setCategoryId(editingTodo.categoryId);
      setPriority(editingTodo.priority);
      setScope(editingTodo.scope);
      document.getElementById("todo-title")?.focus();
    } else {
      setTitle("");
      setDueDate("");
      setCategoryId("general");
      setPriority("Medium");
      setScope("daily");
    }
  }, [editingTodo]);

  useEffect(() => {
    if (!categories.some((category) => category.id === categoryId)) {
      setCategoryId(categories[0]?.id ?? "general");
    }
  }, [categories, categoryId]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const input: NewTodoInput = {
      title: cleanTitle,
      dueDate: scope === "long-term" ? dueDate : "",
      categoryId: categories.some((category) => category.id === categoryId)
        ? categoryId
        : categories[0].id,
      priority,
      scope,
    };
    if (editingTodo) {
      onUpdate(editingTodo.id, input);
    } else {
      onAdd(input);
      setTitle("");
      setDueDate("");
      setPriority("Medium");
    }
  }

  return (
    <form
      onSubmit={submit}
      className="p-4 sm:p-6"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 id="todo-form-title" className="text-lg font-bold">
            {editingTodo ? "Edit task" : "Add a task"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {editingTodo ? "Update the task details below." : "Choose a daily checklist or a long-term task."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close task form"
          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X size={20} />
        </button>
      </div>
      <label htmlFor="todo-title" className="sr-only">Task name</label>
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
          aria-label={editingTodo ? "Save task changes" : "Add task"}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2"
        >
          {editingTodo ? <Save size={18} /> : <Plus size={18} />}
          <span className="hidden sm:inline">{editingTodo ? "Save changes" : "Add task"}</span>
          <span className="sm:hidden">{editingTodo ? "Save" : "Add"}</span>
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Task timeframe">
        {([
          ["daily", "Daily checklist"],
          ["long-term", "Long-term task"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setScope(value)}
            aria-pressed={scope === value}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              scope === value
                ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {scope === "long-term" && (
          <label className="text-xs font-medium text-slate-500">
            Target date <span className="font-normal">(optional)</span>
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
        )}
        <label className="text-xs font-medium text-slate-500">
          Area
          <select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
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
      {editingTodo && (
        <button
          type="button"
          onClick={onCancelEdit}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <X size={16} />
          Cancel
        </button>
      )}
    </form>
  );
}
