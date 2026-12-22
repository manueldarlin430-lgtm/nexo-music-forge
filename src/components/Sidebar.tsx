import {
  Home,
  Sparkles, Piano,
  Grid3x3,
  Music2,
  FileText,
  Sliders,
  FolderOpen,
  Download,
  ShieldCheck,
  Lightbulb,
  X,
} from 'lucide-react';
import type { ModuleId, MusicProject } from '../types/music';
import { KEY_ROOT_SPANISH, SCALE_DEFINITIONS } from '../data/theory';

interface SidebarProps {
  activeModule: ModuleId;
  onSelect: (id: ModuleId) => void;
  project: MusicProject;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const STUDIO_MODULES: Array<{
  id: ModuleId;
  label: string;
  shortDesc: string;
  icon: typeof Home;
  group: 'crear' | 'estudio' | 'gestion';
}> = [
  { id: 'inicio', label: 'Inicio', shortDesc: 'Proyecto y género', icon: Home, group: 'crear' }, { id: 'intelligence', label: 'Agente Musical', shortDesc: 'Desarmar y rearmar música', icon: Sparkles, group: 'crear' },
  { id: 'composer', label: 'Composer', shortDesc: 'Piano roll y teclado', icon: Piano, group: 'crear' },
  { id: 'rhythm', label: 'Rhythm Engine', shortDesc: 'Batería por pasos', icon: Grid3x3, group: 'crear' },
  { id: 'chords', label: 'Chord & Melody', shortDesc: 'Acordes y escalas', icon: Music2, group: 'estudio' },
  { id: 'lyrics', label: 'Lyric Lab', shortDesc: 'Letras e ideas', icon: FileText, group: 'estudio' },
  { id: 'instruments', label: 'Instrument Lab', shortDesc: 'Mezcla y efectos', icon: Sliders, group: 'estudio' },
  { id: 'library', label: 'Biblioteca', shortDesc: 'Proyectos locales', icon: FolderOpen, group: 'gestion' },
  { id: 'export', label: 'Exportar', shortDesc: 'WAV, MIDI y TXT', icon: Download, group: 'gestion' },
  { id: 'rights', label: 'Derechos', shortDesc: 'Créditos y licencias', icon: ShieldCheck, group: 'gestion' },
  { id: 'ideas', label: 'Ideas', shortDesc: 'Mejoras futuras', icon: Lightbulb, group: 'gestion' },
];

export function Sidebar({
  activeModule,
  onSelect,
  project,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const groups: Array<{ key: 'crear' | 'estudio' | 'gestion'; title: string }> = [
    { key: 'crear', title: 'Composición' },
    { key: 'estudio', title: 'Laboratorio' },
    { key: 'gestion', title: 'Archivo y control' },
  ];

  const handleSelect = (id: ModuleId) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-[#1F2B46] bg-[#0B1120] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Navegación del estudio"
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-[#1F2B46] px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-violet-600 to-teal-500 text-xs font-extrabold text-white">
                N
              </span>
              <span className="truncate font-display text-sm font-bold tracking-tight text-white">
                NEXO MUSIC FORGE
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-white lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active project summary */}
        <div className="border-b border-[#1F2B46] px-5 py-3.5">
          <p className="truncate text-sm font-semibold text-slate-100" title={project.title}>
            {project.title || 'Sin título'}
          </p>
          <p className="mt-1 truncate text-xs text-slate-400 tabular-nums">
            {project.genreLabel}
            <span className="mx-1.5 text-slate-600">·</span>
            {project.bpm} BPM
            <span className="mx-1.5 text-slate-600">·</span>
            {project.timeSignature}
          </p>
          <p className="mt-0.5 truncate text-xs text-teal-400/90">
            {KEY_ROOT_SPANISH[project.keyRoot].split(' ')[0]} {SCALE_DEFINITIONS[project.scale].name}
          </p>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.key}>
              <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-slate-500">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {STUDIO_MODULES.filter((m) => m.group === group.key).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                          active
                            ? 'bg-violet-600/20 text-white'
                            : 'text-slate-300 hover:bg-[#141D32] hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-teal-400' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Quiet studio footer */}
        <div className="border-t border-[#1F2B46] px-5 py-3 text-[11px] text-slate-500">
          Estudio gratuito de Daniel · Guardado local
        </div>
      </aside>
    </>
  );
}
