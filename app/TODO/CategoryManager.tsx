"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import type { TodoCategory } from "./todoData";

export default function CategoryManager({
  categories,
  taskCounts,
  onAdd,
  onRemove,
}: {
  categories: TodoCategory[];
  taskCounts: Record<string, number>;
  onAdd: (name: string) => string | null;
  onRemove: (categoryId: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = onAdd(name);
    if (result) {
      setError(result);
      return;
    }
    setName("");
    setError("");
  }

  return (
    <section
      aria-labelledby="category-manager-title"
      className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
    >
      <div className="mb-3">
        <h2 id="category-manager-title" className="font-semibold">Business areas</h2>
        <p className="mt-1 text-xs text-slate-500">Create categories that fit the way your business works.</p>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {categories.map((category) => (
          <span
            key={category.id}
            className="inline-flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-xs font-medium"
            style={{ color: category.color, backgroundColor: `${category.color}18` }}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
            {category.name}
            {category.id !== "general" && (
              <button
                type="button"
                onClick={() => onRemove(category.id)}
                aria-label={`Delete ${category.name} category; its tasks will move to General`}
                title="Move tasks to General and delete category"
                className="rounded-full p-1 opacity-70 transition hover:bg-white/70 hover:opacity-100"
              >
                <X size={13} />
              </button>
            )}
            <span className="pr-1 text-[10px] opacity-70">{taskCounts[category.id] ?? 0}</span>
          </span>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <label className="sr-only" htmlFor="new-todo-category">New category name</label>
        <input
          id="new-todo-category"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
          placeholder="Add a business area"
          maxLength={36}
          required
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-red-400 dark:border-slate-700 dark:bg-slate-950"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-200"
        >
          <Plus size={16} />
          Add area
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </section>
  );
}
