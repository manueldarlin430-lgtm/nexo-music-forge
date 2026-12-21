import { useState } from 'react';
import { Plus, Trash2, CheckCircle2, Circle } from 'lucide-react';
import type { FutureIdea } from '../types/music';
import { makeNoteId } from '../data/theory';

interface IdeasModuleProps {
  ideas: FutureIdea[];
  onChangeIdeas: (next: FutureIdea[]) => void;
}

export function IdeasModule({ ideas, onChangeIdeas }: IdeasModuleProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FutureIdea['category']>('Audio');
  const [priority, setPriority] = useState<FutureIdea['priority']>('Media');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'todas' | 'Pendiente' | 'En mente' | 'Hecho'>('todas');

  const addIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: FutureIdea = {
      id: makeNoteId('idea'),
      title: title.trim(),
      category,
      priority,
      status: 'Pendiente',
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    onChangeIdeas([item, ...ideas]);
    setTitle('');
    setNotes('');
  };

  const toggleStatus = (id: string) => {
    onChangeIdeas(
      ideas.map((item) => {
        if (item.id !== id) return item;
        const next: FutureIdea['status'] =
          item.status === 'Pendiente'
            ? 'En mente'
            : item.status === 'En mente'
              ? 'Hecho'
              : 'Pendiente';
        return { ...item, status: next };
      })
    );
  };

  const updatePriority = (id: string, nextPriority: FutureIdea['priority']) => {
    onChangeIdeas(ideas.map((i) => (i.id === id ? { ...i, priority: nextPriority } : i)));
  };

  const deleteIdea = (id: string) => {
    onChangeIdeas(ideas.filter((i) => i.id !== id));
  };

  const filtered = ideas.filter((i) => (filter === 'todas' ? true : i.status === filter));

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2B46] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Ideas y actualizaciones
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Lista editable guardada localmente para que Daniel anote funciones futuras, ritmos o mejoras del estudio.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#1F2B46] bg-[#0E1525] p-1">
          {(['todas', 'Pendiente', 'En mente', 'Hecho'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab
                  ? 'bg-[#1F2B46] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab === 'todas' ? 'Todas' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Add idea form */}
      <form
        onSubmit={addIdea}
        className="space-y-4 rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs text-slate-400">Idea o mejora</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Añadir más patrones de bachata y salsa..."
              required
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Categoría</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FutureIdea['category'])}
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white"
            >
              <option value="Audio">Audio</option>
              <option value="Ritmos">Ritmos</option>
              <option value="Interfaz">Interfaz</option>
              <option value="Exportación">Exportación</option>
              <option value="Letras">Letras</option>
              <option value="Otro">Otro</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Prioridad</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as FutureIdea['priority'])}
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white"
            >
              <option value="Alta">Alta</option>
              <option value="Media">Media</option>
              <option value="Baja">Baja</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1">
            <span className="mb-1 block text-xs text-slate-400">Detalle opcional</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cómo debería funcionar esta mejora..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
          <button
            type="submit"
            className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-lg bg-teal-500 px-4 text-xs font-semibold text-slate-950 hover:bg-teal-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Guardar idea
          </button>
        </div>
      </form>

      {/* Ideas list */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-8 text-center text-sm text-slate-400">
          No hay ideas en esta vista todavía.
        </div>
      ) : (
        <div className="divide-y divide-[#1F2B46] overflow-hidden rounded-xl border border-[#1F2B46] bg-[#0E1525]">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 p-4 hover:bg-[#141D32]/50 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => toggleStatus(item.id)}
                  className="mt-0.5 text-slate-400 hover:text-teal-300"
                  title="Cambiar estado"
                >
                  {item.status === 'Hecho' ? (
                    <CheckCircle2 className="h-5 w-5 text-teal-400" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>
                <div>
                  <p
                    className={`text-sm font-semibold ${
                      item.status === 'Hecho' ? 'text-slate-400 line-through' : 'text-white'
                    }`}
                  >
                    {item.title}
                  </p>
                  {item.notes && (
                    <p className="mt-0.5 text-xs text-slate-400">{item.notes}</p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-500">
                    {item.category} · Estado: {item.status}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                <select
                  value={item.priority}
                  onChange={(e) =>
                    updatePriority(item.id, e.target.value as FutureIdea['priority'])
                  }
                  aria-label="Cambiar prioridad"
                  className="rounded-md border border-[#1F2B46] bg-[#070B14] px-2 py-1 text-xs text-slate-200"
                >
                  <option value="Alta">Alta</option>
                  <option value="Media">Media</option>
                  <option value="Baja">Baja</option>
                </select>
                <button
                  type="button"
                  onClick={() => deleteIdea(item.id)}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-[#141D32] hover:text-rose-400"
                  title="Eliminar idea"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
