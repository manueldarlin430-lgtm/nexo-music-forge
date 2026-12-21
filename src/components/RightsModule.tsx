import { useState } from 'react';
import { Plus, Trash2, ShieldCheck } from 'lucide-react';
import type { MusicProject, RightsRecord } from '../types/music';
import { makeNoteId } from '../data/theory';

interface RightsModuleProps {
  project: MusicProject;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
}

export function RightsModule({ project, onUpdateProject }: RightsModuleProps) {
  const [element, setElement] = useState('');
  const [origin, setOrigin] = useState('');
  const [license, setLicense] = useState('Original / Uso libre');
  const [notes, setNotes] = useState('');

  const addRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!element.trim() || !origin.trim()) return;
    const rec: RightsRecord = {
      id: makeNoteId('rig'),
      element: element.trim(),
      origin: origin.trim(),
      license: license.trim() || 'Por definir',
      notes: notes.trim(),
      date: new Date().toISOString().slice(0, 10),
    };
    onUpdateProject((prev) => ({
      ...prev,
      rights: [rec, ...prev.rights],
      updatedAt: new Date().toISOString(),
    }));
    setElement('');
    setOrigin('');
    setNotes('');
  };

  const removeRecord = (id: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      rights: prev.rights.filter((r) => r.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="border-b border-[#1F2B46] pb-5">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          Derechos y créditos
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Registro transparente de origen y licencias de cada elemento de tu canción.
        </p>
      </div>

      {/* Clear honest scope statement */}
      <section className="flex items-start gap-3.5 rounded-xl border border-teal-500/35 bg-teal-500/10 p-5">
        <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-teal-300" />
        <div className="space-y-1.5 text-sm leading-relaxed text-slate-200">
          <h2 className="font-semibold text-white">
            Aviso claro sobre síntesis y autoría
          </h2>
          <p className="text-xs text-slate-300">
            Los sonidos reproducidos y exportados en NEXO MUSIC FORGE son <strong>instrumentos y percusiones sintetizadas</strong> localmente en el navegador mediante Web Audio API, acompañados de <strong>patrones de composición editables</strong>. Esta aplicación <strong>no</strong> genera canciones completas con voces realistas ni clona voces de artistas o personas.
          </p>
          <p className="text-xs text-slate-400">
            Conserva este registro para saber qué elementos son creación original de Daniel y qué aportaciones externas podrías sumar en el futuro.
          </p>
        </div>
      </section>

      {/* Add new credit record */}
      <form
        onSubmit={addRecord}
        className="space-y-4 rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5"
      >
        <h2 className="text-sm font-semibold text-white">Registrar nuevo elemento o licencia</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Elemento</span>
            <input
              type="text"
              value={element}
              onChange={(e) => setElement(e.target.value)}
              placeholder="Ej: Sample de lluvia, guitarra grabada..."
              required
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Origen / Autor</span>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Ej: Grabación propia de Daniel"
              required
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Licencia</span>
            <input
              type="text"
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              placeholder="Ej: CC0, Obra propia..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1">
            <span className="mb-1 block text-xs text-slate-400">Notas adicionales</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enlace de licencia, condiciones o detalles opcionales..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </label>
          <button
            type="submit"
            className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir registro
          </button>
        </div>
      </form>

      {/* Records Table */}
      <div className="overflow-x-auto rounded-xl border border-[#1F2B46] bg-[#0E1525]">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#1F2B46] text-slate-400">
              <th className="px-4 py-3 font-medium">Elemento</th>
              <th className="px-4 py-3 font-medium">Origen</th>
              <th className="px-4 py-3 font-medium">Licencia</th>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 text-right font-medium">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2B46]">
            {project.rights.map((rec) => (
              <tr key={rec.id} className="align-top hover:bg-[#141D32]/60">
                <td className="px-4 py-3">
                  <p className="font-medium text-white">{rec.element}</p>
                  {rec.notes && (
                    <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
                      {rec.notes}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-300">{rec.origin}</td>
                <td className="px-4 py-3 text-teal-300">{rec.license}</td>
                <td className="px-4 py-3 font-mono text-slate-400 tabular-nums">{rec.date}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => removeRecord(rec.id)}
                    className="rounded p-1.5 text-slate-500 hover:bg-[#141D32] hover:text-rose-400"
                    title="Eliminar registro"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
