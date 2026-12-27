import { useRef, useState } from 'react';
import {
  FolderOpen,
  Copy,
  Trash2,
  Download,
  Upload,
  Plus,
  Pencil,
  Check,
  Search,
} from 'lucide-react';
import type { MusicProject } from '../types/music';
import {
  exportProjectToJsonBlob,
  parseImportedProjectJson,
  safeFileName,
  triggerDownload,
} from '../export/textExport';
import ProtectionPanel from './ProtectionPanel';

interface LibraryModuleProps {
  projects: MusicProject[];
  activeProjectId: string;
  onOpenProject: (id: string) => void;
  onDuplicateProject: (project: MusicProject) => void;
  onRenameProject: (id: string, title: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (project: MusicProject) => void;
  onCreateNew: () => void;
}

export function LibraryModule({
  projects,
  activeProjectId,
  onOpenProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onImportProject,
  onCreateNew,
}: LibraryModuleProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.genreLabel.toLowerCase().includes(q) ||
      p.mood.toLowerCase().includes(q)
    );
  });

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const imported = parseImportedProjectJson(text);
      onImportProject(imported);
      setStatusMsg(`Proyecto "${imported.title}" importado correctamente.`);
      window.setTimeout(() => setStatusMsg(null), 3000);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'No se pudo leer el archivo JSON.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2B46] pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Biblioteca local
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Todos tus proyectos se guardan localmente en este navegador (IndexedDB y respaldo en localStorage). También puedes respaldarlos en JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3.5 text-xs font-medium text-slate-200 hover:border-teal-400/60 hover:text-white whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Abrir archivo JSON
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Nuevo proyecto
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/15 px-3.5 py-2.5 text-xs font-medium text-teal-200">
          <Check className="h-4 w-4" />
          {statusMsg}
        </div>
      )}

      {importError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
          {importError}
        </div>
      )}
<ProtectionPanel project={projects.find(p => p.id === activeProjectId) || projects[0]} />
      
      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por título, género o ambiente..."
          className="w-full rounded-lg border border-[#1F2B46] bg-[#0E1525] py-2.5 pl-9 pr-3.5 text-sm text-white placeholder-slate-500 focus:border-teal-400"
        />
      </div>

      {/* Projects list */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-10 text-center">
          <p className="text-sm text-slate-300">No se encontraron proyectos con ese filtro.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-xs font-medium text-teal-400 hover:underline"
          >
            Mostrar todos
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#1F2B46] bg-[#0E1525]">
          <div className="divide-y divide-[#1F2B46]">
            {filtered.map((proj) => {
              const isCurrent = proj.id === activeProjectId;
              const isEditing = editingId === proj.id;
              const isConfirmingDelete = confirmDeleteId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center ${
                    isCurrent ? 'bg-violet-600/10' : 'hover:bg-[#141D32]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && editingTitle.trim()) {
                              onRenameProject(proj.id, editingTitle.trim());
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="w-full max-w-xs rounded-md border border-teal-400 bg-[#070B14] px-2.5 py-1 text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTitle.trim()) {
                              onRenameProject(proj.id, editingTitle.trim());
                            }
                            setEditingId(null);
                          }}
                          className="rounded-md bg-teal-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
                        >
                          Guardar
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-display text-sm font-semibold text-white">
                          {proj.title}
                        </h3>
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-teal-400">
                            · Abierto ahora
                          </span>
                        )}
                      </div>
                    )}

                    <p className="mt-1 text-xs text-slate-400 tabular-nums">
                      {proj.genreLabel} · {proj.bpm} BPM · {proj.keyRoot} · {proj.timeSignature} ·{' '}
                      {proj.bars} compases · Actualizado {formatDate(proj.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/25"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Abrir
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(proj.id);
                        setEditingTitle(proj.title);
                      }}
                      className="rounded-lg border border-[#1F2B46] bg-[#141D32] p-2 text-slate-300 hover:text-white"
                      title="Renombrar"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj)}
                      className="rounded-lg border border-[#1F2B46] bg-[#141D32] p-2 text-slate-300 hover:text-white"
                      title="Duplicar"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const blob = exportProjectToJsonBlob(proj);
                        triggerDownload(blob, safeFileName(proj.title, 'json'));
                      }}
                      className="rounded-lg border border-[#1F2B46] bg-[#141D32] p-2 text-slate-300 hover:text-teal-300"
                      title="Descargar proyecto JSON"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#1F2B46] px-2 py-1.5 text-xs text-slate-300"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(proj.id)}
                        className="rounded-lg border border-[#1F2B46] bg-[#141D32] p-2 text-slate-400 hover:border-rose-500/50 hover:text-rose-400"
                        title="Eliminar proyecto"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
