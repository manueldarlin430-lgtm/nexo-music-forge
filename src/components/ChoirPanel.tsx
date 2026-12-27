import { useEffect, useState } from 'react';
import { CHOIR_EVENT, loadChoir, saveChoir, type ChoirIntensity, type ChoirMode, type ChoirSettings } from '../audio/choir';

const MODES: Array<{ id: ChoirMode; label: string }> = [
  { id: 'mixto', label: 'Coro mixto' },
  { id: 'hombres', label: 'Coro de hombres' },
  { id: 'mujeres', label: 'Coro de mujeres' },
];

export default function ChoirPanel() {
  const [settings, setSettings] = useState<ChoirSettings>(() => loadChoir());

  useEffect(() => {
    const onChange = () => setSettings(loadChoir());
    window.addEventListener(CHOIR_EVENT, onChange);
    return () => window.removeEventListener(CHOIR_EVENT, onChange);
  }, []);

  const update = (patch: Partial<ChoirSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveChoir(next);
  };

  const btn = (active: boolean) =>
    'min-h-[44px] rounded-lg px-3 py-2 text-sm font-semibold transition ' +
    (active ? 'bg-fuchsia-500 text-white' : 'bg-[#0E1525] text-slate-200 border border-[#1F2B46] hover:border-fuchsia-400');

  return (
    <section className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-white">🎤 Voz que canta</h3>
        <button
          type="button"
          onClick={() => update({ enabled: !settings.enabled })}
          aria-pressed={settings.enabled}
          className={'min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold text-white transition ' + (settings.enabled ? 'bg-fuchsia-500 hover:bg-fuchsia-400' : 'bg-slate-600 hover:bg-slate-500')}
        >
          {settings.enabled ? 'Voz encendida' : 'Encender voz'}
        </button>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-slate-200">
        Un coro épico sigue tu melodía nota a nota y suena con tu música. También sale en el WAV y en el paquete de protección.
      </p>
      <p className="mt-1 text-sm font-medium text-fuchsia-200">Coro que canta sílabas con tu melodía. No es un cantante real.</p>

      <p className="mt-3 text-sm font-medium text-slate-200">Tipo de coro</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button key={m.id} type="button" onClick={() => update({ mode: m.id, enabled: true })} className={btn(settings.mode === m.id)}>
            {m.label}
          </button>
        ))}
      </div>

      <p className="mt-3 text-sm font-medium text-slate-200">Sílaba para cantar</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {['ah', 'oh', 'uh'].map((s) => (
          <button key={s} type="button" onClick={() => update({ syllables: s, enabled: true })} className={btn(settings.syllables.trim().toLowerCase() === s)}>
            {s === 'ah' ? 'Ah' : s === 'oh' ? 'Oh' : 'Uh'}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-medium text-slate-200" htmlFor="nexo-choir-syllables">O escribe tus sílabas con guiones</label>
      <input
        id="nexo-choir-syllables"
        type="text"
        value={settings.syllables}
        onChange={(e) => update({ syllables: e.target.value })}
        placeholder="ah-oh-ah"
        autoComplete="off"
        className="mt-1 w-full rounded-lg border border-[#1F2B46] bg-[#0E1525] px-3.5 py-2.5 text-base text-white placeholder-slate-500 focus:border-fuchsia-400 focus:outline-none"
      />
      <p className="mt-1 text-xs leading-relaxed text-slate-400">Se reparten nota a nota. Si escribes palabras, canta sus vocales como sílabas, no la letra completa como cantante real.</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-200" htmlFor="nexo-choir-volume">Volumen de la voz: {settings.volume}%</label>
          <input id="nexo-choir-volume" type="range" min={0} max={100} value={settings.volume} onChange={(e) => update({ volume: Number(e.target.value) })} className="mt-2 w-full accent-fuchsia-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-200" htmlFor="nexo-choir-echo">Eco de sala: {settings.echo}%</label>
          <input id="nexo-choir-echo" type="range" min={0} max={100} value={settings.echo} onChange={(e) => update({ echo: Number(e.target.value) })} className="mt-2 w-full accent-fuchsia-500" />
        </div>
      </div>

      <p className="mt-3 text-sm font-medium text-slate-200">Intensidad épica</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {(['suave', 'fuerte'] as ChoirIntensity[]).map((level) => (
          <button key={level} type="button" onClick={() => update({ intensity: level })} className={btn(settings.intensity === level)}>
            {level === 'suave' ? 'Suave' : 'Fuerte'}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-300" role="status">
        {settings.enabled
          ? 'La voz está encendida: toca Reproducir y escucha el coro con tu melodía.'
          : 'La voz está apagada: tu música suena sin coro.'}
      </p>
    </section>
  );
}
