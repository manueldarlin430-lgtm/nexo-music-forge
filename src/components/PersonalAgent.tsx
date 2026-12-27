import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModuleId, MusicProject, NoteEvent } from '../types/music';
import { WORLD_GENRES } from '../data/genres';
import { applyGenrePresetToProject, createProjectFromGenre } from '../utils/projectFactory';
import { getScaleMidiFromDegree, getStepsPerBar, getStepDurationSeconds, makeNoteId } from '../data/theory';
import { renderProjectToWav } from '../audio/offlineExport'; import { PersonalCodeSettings } from './PersonalCode.tsx'; import { triggerDownload } from '../export/textExport';import { loadChoir, saveChoir } from '../audio/choir';

type Props = { project: MusicProject; onApplyProject: (project: MusicProject) => void; onNavigate: (module: ModuleId) => void; onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void; onPlayPause: () => void; isPlaying: boolean; onSave: () => void };
type Msg = { from: 'tu' | 'agente'; text: string };
const MEMORY_KEY = 'nexo-agente-memoria-v1'; const GEMINI_KEY = 'nexo-gemini-clave-v1'; async function callGemini(key: string, prompt: string): Promise<string> { const models = ['gemini-2.5-flash','gemini-2.0-flash','gemini-2.0-flash-lite']; let last = ''; for (const model of models) { try { const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) }); const data: any = await r.json().catch(() => null); if (!r.ok) { last = String(data?.error?.message || r.status); continue; } const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim(); if (text) return text; last = 'respuesta vacía'; } catch { last = 'sin conexión'; } } throw new Error(last || 'Gemini no respondió'); }
const EXAMPLES = ['Una bachata romántica triste con piano de 30 segundos','Un reguetón alegre para un video corto','Música cristiana tranquila con piano y cuerdas','Un merengue dominicano rápido para bailar','Hazme música para un video de velas','Enséñame qué acordes lleva una salsa','¿Cómo grabo el piano y descargo mi música?','Hazme una letra cristiana de amor'];
const CHANGES = ['Más triste','Más alegre','Más rápida','Más lenta','Ponle más emoción y baja la batería','Quita la batería','Añade piano','Otra versión'];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const allowedBars = [2, 4, 8, 16];
function genreFor(text: string) {
  const t = norm(text);
  const find = (...words: string[]) => WORLD_GENRES.find((g) => words.some((w) => norm(g.id + ' ' + g.name).includes(w)));
  if (/cristiana|adoracion|alabanza|iglesia/.test(t)) return { genre: find('balada') || WORLD_GENRES[0], label: 'Cristiana / adoración' };
  if (/piano/.test(t) && !/bachata|merengue|salsa|dembow|regueton|balada|jazz|rock|electronica|lo-?fi/.test(t)) return { genre: find('balada') || WORLD_GENRES[0], label: 'Piano' };
  const map: [RegExp, string[], string][] = [[/bachata/,['bachata'],'Bachata'],[/merengue/,['merengue'],'Merengue'],[/salsa/,['salsa'],'Salsa'],[/dembow|regueton|reggaeton/,['dembow','regueton','reggaeton'],'Reguetón / dembow'],[/balada/,['balada'],'Balada'],[/jazz/,['jazz'],'Jazz'],[/rock/,['rock'],'Rock'],[/electronica|edm|house|techno/,['electronica','edm','house','dance'],'Electrónica'],[/lo-?fi/,['lo-fi','lofi'],'Lo-fi'],[/cumbia/,['cumbia'],'Cumbia'],[/bolero/,['bolero'],'Bolero'],[/vals/,['vals','waltz'],'Vals'],[/clasica|orquesta/,['clasica','orquestal'],'Clásica']];
  for (const [re, words, label] of map) if (re.test(t)) { const g = find(...words); if (g) return { genre: g, label }; }
  return null;
}
function emotionFor(text: string) { const t = norm(text); if (/triste|melancol|llorar|dolor/.test(t)) return 'triste'; if (/romantic|amor|enamorado/.test(t)) return 'romántica'; if (/tranquil|suave|relaj|calma|velas|dormir/.test(t)) return 'tranquila'; if (/alegr|feliz|fiesta|bailar/.test(t)) return 'alegre'; if (/emocion|epica|fuerte|energia/.test(t)) return 'emocionante'; return ''; }
function durationSeconds(project: MusicProject) { return project.bars * getStepsPerBar(project.timeSignature) * getStepDurationSeconds(project.bpm, project.timeSignature); }
function variedMelody(project: MusicProject, emotion: string): NoteEvent[] {
  const stepsPerBar = getStepsPerBar(project.timeSignature); const notes: NoteEvent[] = []; let degree = emotion === 'triste' ? 4 : 2; let seed = Date.now() % 100000;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let bar = 0; bar < project.bars; bar++) { const rhythm = emotion === 'tranquila' || emotion === 'triste' ? [0,4,8,12] : [0,2,4,6,8,10,12,14]; rhythm.forEach((step, i) => { if (i > 0 && rnd() < 0.12) return; degree = clamp(degree + Math.floor(rnd() * 5) - 2, 0, 9); if (bar === project.bars - 1 && i === rhythm.length - 1) degree = 0; notes.push({ id: makeNoteId('melody'), midi: getScaleMidiFromDegree(project.keyRoot, project.scale, degree, 4), startStep: bar * stepsPerBar + step, durationSteps: emotion === 'tranquila' ? 4 : 2, velocity: 0.82 }); }); }
  return notes;
}
function knowledge(text: string): string | null {
  const t = norm(text);
  if (/grabo el piano|grabar el piano|descargo|descargar|exportar|wav/.test(t) && /como|descarg|grabo|grabar|export/.test(t)) return 'Claro, paso a paso en esta app: 1) Abre Composer. 2) Toca «● Grabar piano». 3) Toca el Piano virtual. 4) Toca «■ Detener grabación». 5) Toca Reproducir para escucharla. 6) Toca Guardar. 7) Para tu video, abre Exportar y toca «Renderizar y descargar WAV». Ese archivo WAV es tu música lista para poner en el video; baja su volumen si hablas encima.';
  if (/acordes.*bachata|bachata.*acordes/.test(t)) return 'Una bachata triste puede ir con Am – F – C – G. Simple: Am suena triste, F da calor, C abre un poco y G empuja para volver a Am. Toca cada acorde un compás (un compás es un pedacito de la canción, como una frase corta) y repite. En Composer puedes ver esos acordes en la pista Acordes.';
  if (/acordes.*salsa|salsa.*acordes/.test(t)) return 'Una salsa sencilla puede usar Am – Dm – E7 – Am, o en tono alegre C – F – G – C. La clave es el ritmo: piano marcando, bajo caminando y percusión empujando. Pídeme «compónme una salsa» y te la creo para que la escuches y la edites.';
  if (/que es bpm|bpm/.test(t)) return 'BPM quiere decir «golpes por minuto»: es la velocidad de la música. 60 BPM es lento, como un reloj; 120 BPM es rápido para bailar. Si me dices «más rápida» o «más lenta», yo cambio el BPM por ti.';
  if (/acorde/.test(t)) return 'Un acorde es tocar varias notas a la vez que suenan bien juntas, como Do–Mi–Sol. Una progresión es el camino de acordes de la canción, por ejemplo Am – F – C – G. Pídeme un género y te muestro acordes reales en la pista Acordes.';
  if (/tonalidad|escala|clave musical/.test(t)) return 'La tonalidad es la «casa» de la canción: las notas que combinan bien. Do mayor suena alegre y claro; La menor suena triste y romántico. Yo elijo la tonalidad según la emoción que me pidas.';
  if (/ritmo|percusion|bateria/.test(t) && /que|como|ensena|explica/.test(t)) return 'El ritmo es el pulso que te hace mover el pie. La percusión (batería, bongó, güira) marca ese pulso. Si la batería tapa la melodía, dime «baja la batería» y la bajo sin borrar nada.';
  if (/melodia/.test(t) && /que|como|ensena/.test(t)) return 'La melodía es la parte que tarareas, la voz principal de la música. Los acordes la acompañan, el bajo da el piso y la percusión da el pulso. En Composer la melodía es la pista Melodía.';
  if (/estructura|intro|verso|coro|puente/.test(t)) return 'Una canción suele ir así: intro (entrada suave), verso (cuenta la historia), coro (la parte fuerte que se repite), puente (cambio corto) y final. Dime «ponle intro» o «ponle final» y lo hago en tu proyecto.';
  if (/mezcla|volumen|se oiga|escuchar bien/.test(t)) return 'Mezclar es acomodar los volúmenes: la melodía debe oírse primero, luego acordes y bajo, y la percusión sin tapar. Dime «baja la batería» o «ponle más emoción» y ajusto solo eso. También puedes afinar en Instrument Lab.';
  if (/derecho|copyright|subir.*red|youtube|tiktok|facebook/.test(t)) return 'En simple: la música que yo compongo aquí es original para ti, no copio canciones ni artistas. Puedes usar tu WAV en tus videos. Ten cuidado si añades música de otra persona, porque las redes pueden bajar el video por derechos.';
  if (/biblioteca|guardar/.test(t) && /como|donde/.test(t)) return 'Toca Guardar arriba y tu proyecto queda en Biblioteca, en este aparato. Para abrirlo luego, entra a Biblioteca y toca tu proyecto. Antes de componer algo nuevo, yo te pregunto para guardar el actual y no perder tu música.';
  if (/composer|cuadricula|piano virtual/.test(t) && /como|que|donde/.test(t)) return 'Composer es donde editas nota por nota en la cuadrícula. Debajo está el Piano virtual: si tocas sin grabar, solo suena; si tocas «● Grabar piano», lo que toques queda guardado en Melodía. También puedes usar las teclas A–K de la computadora.';
  if (/instrument lab|mezcladora|instrumentos/.test(t) && /como|que|donde/.test(t)) return 'En Instrument Lab cambias el sonido de cada pista (piano, guitarra, cuerdas…) y su volumen. También me lo puedes pedir a mí: «añade piano», «quita la batería» o «baja la batería».';
  if (/lyric|letra/.test(t) && /como|donde/.test(t) && !/haz|crea|escribe|compon/.test(t)) return 'Lyric Lab es para escribir la letra. Pídeme «hazme una letra cristiana de amor» y te la preparo ahí. Ojo: el WAV es la música/base con instrumentos, no una voz cantando.';
  if (/noticias|precio|hoy|lista de exitos|ranking/.test(t)) return 'Eso es información de hoy y no la tengo aquí dentro de la app, así que no te la invento. Pero de música sí te ayudo: componer, acordes, ritmo, letra o cómo usar esta app.';
  return null;
}

export default function PersonalAgent({ project, onApplyProject, onNavigate, onUpdateProject, onPlayPause, isPlaying, onSave }: Props) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Msg[]>([{ from: 'agente', text: 'Hola, soy tu agente personal de música. Dile qué música quieres que te componga, pídeme un cambio o pregúntame de música. Yo la creo aquí mismo, gratis y sin claves.' }]);
  const [memory, setMemory] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(MEMORY_KEY) || '[]'); } catch { return []; } });
  const [pending, setPending] = useState<{ next: MusicProject; summary: string } | null>(null);
  const [lastSummary, setLastSummary] = useState('');
  const [wavInfo, setWavInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceNote, setVoiceNote] = useState(''); const [geminiInput, setGeminiInput] = useState(''); const [hasGeminiKey, setHasGeminiKey] = useState(() => { try { return !!localStorage.getItem(GEMINI_KEY); } catch { return false; } }); const [geminiOk, setGeminiOk] = useState(false); const [geminiBusy, setGeminiBusy] = useState(false); const [geminiMsg, setGeminiMsg] = useState(''); const saveGeminiKey = () => { const v = geminiInput.trim(); if (!v) { setGeminiMsg('Pega tu clave primero.'); return; } try { localStorage.setItem(GEMINI_KEY, v); } catch { setGeminiMsg('Este navegador no dejó guardar la clave.'); return; } setGeminiInput(''); setHasGeminiKey(true); setGeminiOk(false); setGeminiMsg('Clave guardada solo en este aparato. Ahora toca «Probar Gemini».'); }; const deleteGeminiKey = () => { try { localStorage.removeItem(GEMINI_KEY); } catch { /* nada */ } setGeminiInput(''); setHasGeminiKey(false); setGeminiOk(false); setGeminiMsg('Clave borrada de este aparato. El agente usa el cerebro de tu app.'); }; const testGemini = async () => { let key = ''; try { key = localStorage.getItem(GEMINI_KEY) || ''; } catch { key = ''; } if (!key) { setGeminiMsg('Primero pega tu clave y toca «Guardar clave».'); return; } setGeminiBusy(true); try { await callGemini(key, 'Responde solo: OK'); setGeminiOk(true); setGeminiMsg('🟢 Conectado a Gemini. Tu agente ya usa Gemini.'); } catch { setGeminiOk(false); setGeminiMsg('Gemini no respondió con esa clave (puede ser clave incorrecta o cuota gratis acabada). Tu agente sigue con el cerebro de tu app.'); } finally { setGeminiBusy(false); } }; const useSavedKey = () => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (k === GEMINI_KEY || !/gemini/i.test(k)) continue; const v = localStorage.getItem(k) || ''; if (v.length > 20 && !v.includes(' ')) { localStorage.setItem(GEMINI_KEY, v); setHasGeminiKey(true); setGeminiOk(false); setGeminiMsg('Clave reutilizada de este aparato, sin mostrarla. Ahora toca «Probar Gemini».'); return; } } } catch { /* nada */ } setGeminiMsg('No encontré una clave de Gemini guardada en este aparato. Pégala en el campo.'); };
  const lastOrderRef = useRef('');
  const canDictate = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  useEffect(() => { try { localStorage.setItem(MEMORY_KEY, JSON.stringify(memory)); } catch { /* sin memoria */ } }, [memory]);
  const drumCount = useMemo(() => project.drums.reduce((a, d) => a + d.steps.filter(Boolean).length, 0), [project]);
  const say = (text: string) => setMessages((m) => [...m.slice(-30), { from: 'agente', text }]);
  const ask = (text: string) => setMessages((m) => [...m.slice(-30), { from: 'tu', text }]);
  function compose(order: string) {
    const memoryText = memory.join('. ');
    const found = genreFor(order) || genreFor(memoryText) || { genre: WORLD_GENRES.find((g) => g.id === 'bachata') || WORLD_GENRES[0], label: 'Bachata' };
    const emotion = emotionFor(order) || emotionFor(memoryText) || 'romántica';
    let next = createProjectFromGenre(found.genre.id);
    const t = norm(order);
    const bpmMatch = t.match(/(\d{2,3})\s*bpm/);
    let wantedBpm: number | null = null;
    if (bpmMatch) wantedBpm = clamp(parseInt(bpmMatch[1], 10), 40, 220);
    else if (/muy rapid|rapid/.test(t)) wantedBpm = clamp(next.bpm + 14, 40, 220);
    else if (/lent|despacio/.test(t)) wantedBpm = clamp(next.bpm - 14, 40, 220);
    else if (emotion === 'triste' || emotion === 'tranquila') wantedBpm = clamp(next.bpm - 8, 40, 220);
    else if (emotion === 'alegre' || emotion === 'emocionante') wantedBpm = clamp(next.bpm + 6, 40, 220);
    if (wantedBpm) next = { ...next, bpm: wantedBpm };
    let wantedSeconds: number | null = null;
    const minMatch = t.match(/(\d+(?:[.,]\d+)?)\s*minutos?/); const secMatch = t.match(/(\d+)\s*segundos?/);
    if (minMatch) wantedSeconds = parseFloat(minMatch[1].replace(',', '.')) * 60; else if (secMatch) wantedSeconds = parseInt(secMatch[1], 10); else if (/video corto/.test(t)) wantedSeconds = 30;
    let capped = false;
    if (wantedSeconds) { const barSeconds = getStepsPerBar(next.timeSignature) * getStepDurationSeconds(next.bpm, next.timeSignature); const needed = Math.max(2, Math.round(wantedSeconds / barSeconds)); const bars = allowedBars.find((b) => b >= needed) || 16; capped = needed > 16; next = applyGenrePresetToProject({ ...next, bars }, found.genre.id, true); next = { ...next, bars, bpm: wantedBpm || next.bpm }; }
    next = { ...next, notes: { ...next.notes, melody: variedMelody(next, emotion) } };
    const mixer = { ...next.mixer };
    if (/piano/.test(t) || /piano/.test(norm(memoryText))) { mixer.melody = { ...next.mixer.melody, instrument: 'electric_piano' }; mixer.chords = { ...next.mixer.chords, instrument: 'electric_piano' }; }
    if (/guitarra/.test(t)) mixer.chords = { ...next.mixer.chords, instrument: 'nylon_guitar' };
    if (/cuerdas|violin/.test(t)) mixer.chords = { ...next.mixer.chords, instrument: 'warm_pad' };
    if (/trompeta/.test(t)) mixer.melody = { ...next.mixer.melody, instrument: 'brass' };
    if (/sin bateria|sin percusion|no bateria/.test(t)) mixer.drums = { ...mixer.drums, muted: true };
    if (found.label.includes('Cristiana') && emotion === 'tranquila') { mixer.melody = { ...next.mixer.melody, instrument: 'electric_piano' }; if (!/guitarra/.test(t)) mixer.chords = { ...next.mixer.chords, instrument: 'warm_pad' }; }
    const title = `${found.label} ${emotion}`.replace(/\s+/g, ' ').trim();
    next = { ...next, title: title.charAt(0).toUpperCase() + title.slice(1), mixer, updatedAt: new Date().toISOString() };
    const secs = Math.round(durationSeconds(next));
    const summary = `Compuse «${next.title}»: género ${found.label}, emoción ${emotion}, tempo ${next.bpm} BPM (la velocidad), duración aproximada ${secs} segundos (${next.bars} compases). Notas reales: Melodía ${next.notes.melody.length}, Acordes ${next.notes.chords.length}, Bajo ${next.notes.bass.length}, Percusión ${next.drums.reduce((a, d) => a + d.steps.filter(Boolean).length, 0)} golpes.${capped ? ' Pediste más tiempo del que permite el proyecto (16 compases), así que compuse lo máximo posible.' : ''}${/como\s|estilo de/.test(t) ? ' La hice original en ese género y emoción, sin copiar ninguna canción ni artista.' : ''}${/voz|cantando|cancion con voz/.test(t) ? ' Es la base musical con instrumentos, no una voz cantando; si quieres, te preparo la letra en Lyric Lab.' : ''} Cerebro de tu app.`;
    lastOrderRef.current = order; setPending({ next, summary });
    say(`Ya la tengo lista. Antes de cambiar el proyecto abierto («${project.title}»), ¿guardo el actual en Biblioteca y pongo la nueva? Toca «Guardar el actual y componer la nueva» o «Cancelar».`);
  }
  function confirmCompose() { if (!pending) return; onSave(); onApplyProject(pending.next); setLastSummary(pending.summary); say(pending.summary + ' Toca «▶ Escuchar», «Guardar en Biblioteca» o «Descargar WAV». También puedes abrirla en Composer y grabar tu piano encima.'); setPending(null); }
  function update(fn: (p: MusicProject) => MusicProject, message: string) { onUpdateProject((prev) => ({ ...fn(prev), updatedAt: new Date().toISOString() })); say(message); }
  function handleChange(order: string): boolean { const ct = norm(order); if (/letra completa|canta la letra|cantar la letra|cantante real|voz real/.test(ct)) { const c = loadChoir(); saveChoir({ ...c, enabled: true }); say('La verdad en simple: por ahora el coro canta sílabas con tu melodía, no la letra completa como cantante real. Te dejé la voz encendida; la letra completa queda para una etapa posterior probada.'); return true; } if (/(quita|apaga|sin)( la| el)? (voz|coro)|sin coro/.test(ct)) { const c = loadChoir(); saveChoir({ ...c, enabled: false }); say('Listo: quité la voz. Tu música suena sin coro.'); return true; } if (/(sube|aumenta|mas alto|mas alta).*(voz|coro)|(voz|coro).*(sube|mas alto|mas alta)/.test(ct)) { const c = loadChoir(); const volume = Math.min(100, c.volume + 20); saveChoir({ ...c, enabled: true, volume }); say('Listo: subí la voz a ' + volume + '%. Toca Reproducir para escucharla.'); return true; } if (/(baja|reduce|mas bajo|mas baja).*(voz|coro)|(voz|coro).*(baja|mas bajo|mas baja)/.test(ct)) { const c = loadChoir(); const volume = Math.max(0, c.volume - 20); saveChoir({ ...c, enabled: true, volume }); say('Listo: bajé la voz a ' + volume + '%.'); return true; } if (/coro|voz que canta|voz de mujeres|voz de hombres|ponle voz|voz cantando|cantando/.test(ct)) { const c = loadChoir(); const mode = /mujer/.test(ct) ? 'mujeres' as const : /hombre/.test(ct) ? 'hombres' as const : 'mixto' as const; const syllables = /\boh\b/.test(ct) ? 'oh' : /\buh\b/.test(ct) ? 'uh' : /\bah\b/.test(ct) ? 'ah' : c.syllables; saveChoir({ ...c, enabled: true, mode, syllables, intensity: /epic/.test(ct) ? 'fuerte' : c.intensity }); say('Listo: puse ' + (mode === 'mujeres' ? 'coro de mujeres' : mode === 'hombres' ? 'coro de hombres' : 'coro mixto épico') + ' cantando «' + syllables + '» con tu melodía. Toca Reproducir para escucharlo. También sale en el WAV y en el paquete de protección.'); return true; }
    const t = norm(order); const genre = genreFor(order);
    if (/otra version|otra melodia|distinta/.test(t)) { update((p) => ({ ...p, notes: { ...p.notes, melody: variedMelody(p, emotionFor(order) || 'romántica') } }), 'Listo: compuse otra melodía distinta del mismo estilo. Los acordes, el bajo y la percusión quedaron como estaban. Toca «▶ Escuchar».'); return true; }
    if (genre && /cambia.*genero|convierte|pasala a|ponla en|hazla/.test(t)) { update((p) => { const n = applyGenrePresetToProject(p, genre.genre.id, false); return { ...n, title: p.title, bars: Math.max(p.bars, n.bars), notes: { ...n.notes, melody: p.notes.melody } }; }, `Listo: cambié el género a ${genre.label} manteniendo tu melodía. Cambiaron acordes, bajo y percusión al nuevo estilo.`); return true; }
    const did: string[] = [];
    let n: MusicProject = { ...project, mixer: { ...project.mixer }, notes: { ...project.notes } };
    if (/mas rapida|sube.*tempo|acelera/.test(t)) { n.bpm = clamp(n.bpm + 10, 40, 220); did.push(`subí el tempo a ${n.bpm} BPM (más rápida)`); }
    if (/mas lenta|baja.*tempo|despacio/.test(t)) { n.bpm = clamp(n.bpm - 10, 40, 220); did.push(`bajé el tempo a ${n.bpm} BPM (más lenta)`); }
    const bpmMatch = t.match(/(\d{2,3})\s*bpm/); if (bpmMatch && /pon|deja|cambia/.test(t)) { n.bpm = clamp(parseInt(bpmMatch[1], 10), 40, 220); did.push(`dejé el tempo en ${n.bpm} BPM`); }
    if (/mas triste/.test(t)) { n.bpm = clamp(n.bpm - 6, 40, 220); n.scale = 'menor'; did.push('la hice más triste: un poco más lenta y en tono menor (el tono que suena melancólico)'); }
    if (/mas alegre/.test(t)) { n.bpm = clamp(n.bpm + 6, 40, 220); n.scale = 'mayor'; did.push('la hice más alegre: un poco más rápida y en tono mayor (el tono que suena claro y feliz)'); }
    if (/mas emocion|mas fuerza|mas energia/.test(t)) { n.notes.melody = n.notes.melody.map((x) => ({ ...x, velocity: clamp(x.velocity + 0.12, 0, 1) })); n.mixer.melody = { ...n.mixer.melody, volume: clamp(n.mixer.melody.volume + 0.1, 0, 1.5) }; did.push('le puse más emoción: la melodía suena con más fuerza'); }
    if (/quita la bateria|sin bateria|quita la percusion/.test(t)) { n.mixer.drums = { ...n.mixer.drums, muted: true }; did.push('quité la batería (percusión silenciada; la melodía no se borró)'); }
    else if (/baja la bateria|baja la percusion/.test(t)) { n.mixer.drums = { ...n.mixer.drums, volume: clamp(n.mixer.drums.volume * 0.5, 0, 1.5) }; did.push('bajé la batería a la mitad para que se oiga la melodía'); }
    if (/anade bateria|pon bateria|sube la bateria/.test(t)) { n.mixer.drums = { ...n.mixer.drums, muted: false, volume: clamp(Math.max(n.mixer.drums.volume, 0.8), 0, 1.5) }; did.push('puse la batería otra vez'); }
    if (/anade piano|pon piano|con piano/.test(t) && !/quita/.test(t)) { n.mixer.melody = { ...n.mixer.melody, instrument: 'electric_piano' }; n.mixer.chords = { ...n.mixer.chords, instrument: 'electric_piano' }; did.push('añadí piano en melodía y acordes'); }
    if (/quita el piano|sin piano/.test(t)) { n.mixer.melody = { ...n.mixer.melody, instrument: 'pluck' }; did.push('quité el piano de la melodía'); }
    if (/anade guitarra|pon guitarra/.test(t)) { n.mixer.chords = { ...n.mixer.chords, instrument: 'nylon_guitar' }; did.push('añadí guitarra en los acordes'); }
    if (/quita la guitarra|sin guitarra/.test(t)) { n.mixer.chords = { ...n.mixer.chords, instrument: 'electric_piano' }; did.push('quité la guitarra de los acordes'); }
    if (/anade cuerdas|pon cuerdas/.test(t)) { n.mixer.chords = { ...n.mixer.chords, instrument: 'warm_pad' }; did.push('añadí cuerdas en los acordes'); }
    if (/quita las cuerdas|sin cuerdas/.test(t)) { n.mixer.chords = { ...n.mixer.chords, instrument: 'electric_piano' }; did.push('quité las cuerdas de los acordes'); }
    if (/anade trompeta|pon trompeta/.test(t)) { n.mixer.melody = { ...n.mixer.melody, instrument: 'brass' }; did.push('añadí trompeta en la melodía'); }
    if (/quita el bajo|sin bajo/.test(t)) { n.mixer.bass = { ...n.mixer.bass, muted: true }; did.push('quité el bajo (silenciado, sin borrar notas)'); }
    if (/anade bajo|pon bajo|sube el bajo/.test(t)) { n.mixer.bass = { ...n.mixer.bass, muted: false, volume: clamp(Math.max(n.mixer.bass.volume, 0.9), 0, 1.5) }; did.push('puse el bajo otra vez'); }
    if (/mas larga|alargala|extiende/.test(t)) { const nb = allowedBars.find((b) => b > n.bars); if (nb) { n.bars = nb; did.push(`la hice más larga: ahora tiene ${nb} compases`); } else did.push('ya está en lo máximo: 16 compases'); }
    if (/mas corta|acortala/.test(t)) { const prevBars = [...allowedBars].reverse().find((b) => b < n.bars); if (prevBars) { const spb = getStepsPerBar(n.timeSignature); const cut = (arr: NoteEvent[]) => arr.filter((x) => x.startStep < prevBars * spb); n.notes = { melody: cut(n.notes.melody), chords: cut(n.notes.chords), bass: cut(n.notes.bass) }; n.bars = prevBars; did.push(`la hice más corta: ahora tiene ${prevBars} compases (quité solo lo que quedaba después, como pediste)`); } }
    if (/intro/.test(t) && /pon|anade|haz/.test(t)) { const nb = allowedBars.find((b) => b > n.bars); if (nb) { const spb = getStepsPerBar(n.timeSignature); const shift = (arr: NoteEvent[]) => arr.map((x) => ({ ...x, startStep: x.startStep + spb })); const firstChord = n.notes.chords.filter((x) => x.startStep < spb).map((x) => ({ ...x, id: makeNoteId('chords'), startStep: 0, durationSteps: spb, velocity: 0.55 })); n.notes = { melody: shift(n.notes.melody), chords: [...firstChord, ...shift(n.notes.chords)], bass: shift(n.notes.bass) }; n.bars = nb; did.push('puse una intro suave de un compás al principio'); } else did.push('no cabe una intro: ya tienes 16 compases'); }
    if (/final/.test(t) && /pon|anade|haz/.test(t)) { const spb = getStepsPerBar(n.timeSignature); const start = Math.max(0, (n.bars - 1) * spb); n.notes.melody = [...n.notes.melody, { id: makeNoteId('melody'), midi: getScaleMidiFromDegree(n.keyRoot, n.scale, 0, 4), startStep: start, durationSteps: spb, velocity: 0.9 }]; did.push('puse un final con la nota principal en el último compás'); }
    if (!did.length) return false;
    const changed = { ...n, updatedAt: new Date().toISOString() };
    onUpdateProject(() => changed);
    say('Listo: ' + did.join('; ') + '. No cambié lo demás. Toca «▶ Escuchar».');
    return true;
  }
  function makeLyrics(order: string) {
    const t = norm(order); const theme = /cristian|dios|adoracion/.test(t) ? 'cristiana de amor' : /triste/.test(t) ? 'triste' : /video|velas/.test(t) ? 'para tu video' : 'de amor';
    const lyric = theme.includes('cristiana') ? '[Verso]\nTu amor me levanta en la mañana,\ntu luz me acompaña al caminar.\nCuando el corazón se siente débil,\ntu gracia me vuelve a abrazar.\n\n[Coro]\nTe amo, Señor, con todo mi ser,\ntu amor nunca deja de arder.\nEn tu presencia quiero vivir,\ny tu nombre siempre bendecir.' : '[Verso]\nBajo la luz de esta noche clara,\nmi corazón te vuelve a buscar.\nCada recuerdo que llevo dentro\nme hace soñar con regresar.\n\n[Coro]\nQuédate un poco más,\nno dejes que se apague esta luz.\nMi canción nace de tu mirada\ny mi camino vuelve a tu cruz.';
    update((p) => ({ ...p, lyrics: lyric.split(String.fromCharCode(10)+String.fromCharCode(10)).map((part, i) => ({ id: 'agente-' + i + '-' + Date.now(), type: i === 0 ? 'verso' as const : 'coro' as const, label: i === 0 ? 'Verso' : 'Coro', text: part.split(String.fromCharCode(10)).filter((l) => l && !l.startsWith('[')).join(String.fromCharCode(10)) })) }), `Te preparé una letra original ${theme} en Lyric Lab. Ábrela con el botón «Abrir Lyric Lab». Recuerda: el WAV es la música/base, no una voz cantando.`);
  }
  function handle(orderRaw: string, alreadyAsked = false) {
    const order = orderRaw.trim(); if (!order) return; if (!alreadyAsked) ask(order); setInput(''); const t = norm(order);
    if (/recuerda que|acuerdate que|recuerda:/.test(t)) { const clean = order.replace(/^.*?(recuerda que|acuérdate que|recuerda:)\s*/i, '').trim() || order; setMemory((m) => Array.from(new Set([...m, clean]))); say(`Listo, lo recuerdo solo en este aparato: ${clean}. Lo usaré al componer si no me dices otra cosa. Puedes verlo y borrarlo abajo en «Lo que tu agente recuerda de ti».`); return; }
    if (/que recuerdas|lo que recuerdas|tu memoria/.test(t)) { say(memory.length ? 'Esto recuerdo de ti, solo en este aparato: ' + memory.join('; ') + '.' : 'Todavía no recuerdo gustos tuyos. Dime por ejemplo: «Recuerda que me gusta la bachata con piano para mis videos».'); return; }
    if (/letra/.test(t) && /haz|crea|escribe|compon|prepara|quiero/.test(t)) { makeLyrics(order); return; }
    const isQuestion = /^(que|como|cual|cuando|donde|por que|ensename|explicame)/.test(t) || order.includes('?');
    const know = knowledge(order);
    if (know && (isQuestion || /ensena|explica/.test(t))) { say(know + ' (Cerebro de tu app)'); return; }
    if (!/cambia|convierte/.test(t) && /compon|crea|hazme|haz|quiero|ponme|musica para|una bachata|un merengue|una salsa|un regueton|musica cristiana/.test(t)) { compose(order); return; } if (handleChange(order)) return;
    if (/compon|crea|hazme|haz|quiero|ponme|musica para|una bachata|un merengue|una salsa|un regueton|musica cristiana/.test(t)) { compose(order); return; }
    if (know) { say(know + ' (Cerebro de tu app)'); return; }
    say('Te entiendo en parte. Puedo componer música, cambiar la que tienes (más triste, más rápida, quita la batería…), enseñarte acordes y ritmo, hacerte una letra y guiarte en la app. Prueba: «Compónme una bachata triste con piano» o «¿Qué acordes lleva una salsa?» (Cerebro de tu app)');
  }
  async function downloadWav() {
    setBusy(true); setWavInfo('Preparando tu WAV…');
    try { const result = await renderProjectToWav(project, 1, { melody: true, chords: true, bass: true, drums: true }); const name = (project.title || 'mi-musica').replace(/[^a-z0-9áéíóúñ -]/gi, '').trim().replace(/\s+/g, '-') + '.wav'; triggerDownload(result.blob, name); const mb = (result.blob.size / 1024 / 1024).toFixed(2); setWavInfo(`WAV descargado: ${name} · ${mb} MB · ${result.durationSeconds.toFixed(1)} segundos.`); say(`Descargué tu WAV: ${name}, ${mb} MB, ${result.durationSeconds.toFixed(1)} segundos. Ya lo puedes poner en tu video.`); }
    catch { setWavInfo('No pude preparar el WAV aquí. Abre Exportar y toca «Renderizar y descargar WAV».'); }
    setBusy(false);
  }
  function dictate() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setVoiceNote('Este navegador no permite dictar. Escribe tu orden en la caja.'); return; }
    try { const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.onresult = (e: any) => { const text = e.results?.[0]?.[0]?.transcript || ''; if (text) { setInput(text); setVoiceNote('Te escuché. Revisa el texto y toca «Componer mi música» o «Enviar».'); } }; rec.onerror = () => setVoiceNote('No pude escuchar el micrófono. Escribe tu orden en la caja.'); rec.start(); setVoiceNote('Escuchando… habla ahora.'); } catch { setVoiceNote('No pude abrir el micrófono. Escribe tu orden en la caja.'); }
  }
  function speakLast() { const last = [...messages].reverse().find((m) => m.from === 'agente'); if (!last || !canSpeak) { setVoiceNote('Este navegador no permite leer en voz alta.'); return; } const u = new SpeechSynthesisUtterance(last.text); u.lang = 'es-ES'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); }
  async function submit(text: string) { const order = text.trim(); if (!order) return; let key = ''; try { key = localStorage.getItem(GEMINI_KEY) || ''; } catch { key = ''; } if (!key || /recuerda que|letra|grabo el piano|descargo|descargar/.test(norm(order))) { handle(order); return; } ask(order); setInput(''); setGeminiBusy(true); try { const raw = await callGemini(key, 'Eres el agente personal de música de Daniel, en español simple y breve. Proyecto actual: ' + project.title + ', ' + project.genreLabel + ', ' + project.bpm + ' BPM. Responde SOLO un JSON válido sin markdown con esta forma: {"tipo":"componer"|"cambio"|"respuesta","orden":"orden clara en español con género, emoción, BPM, instrumentos y duración si aplica","respuesta":"respuesta breve"}. Si pide crear música nueva usa componer y en orden escribe la orden completa normalizada (ejemplo: Una bachata triste con piano de 30 segundos a 120 BPM). Si pide cambiar la música actual usa cambio. Si pregunta o pide enseñar usa respuesta. Nunca copies canciones ni artistas. Orden de Daniel: ' + order); const clean = raw.replace(/```json|```/g, '').trim(); const parsed: any = JSON.parse(clean.slice(clean.indexOf('{'), clean.lastIndexOf('}') + 1)); setGeminiOk(true); if (parsed?.tipo === 'componer' && typeof parsed.orden === 'string' && parsed.orden.trim()) { compose(parsed.orden); return; } if (parsed?.tipo === 'cambio' && handleChange(order)) return; if (typeof parsed?.respuesta === 'string' && parsed.respuesta.trim()) { say(parsed.respuesta.trim() + ' (Gemini)'); return; } throw new Error('formato'); } catch { setGeminiOk(false); say('Gemini no respondió bien ahora; uso el cerebro de tu app.'); handle(order); } finally { setGeminiBusy(false); } } const secs = Math.round(durationSeconds(project));
  return (
    <section className="rounded-2xl border border-fuchsia-500/30 bg-slate-900/80 p-4 text-slate-100">
      <h2 className="text-2xl font-bold">🎼 Tu agente personal compositor</h2>
      <p className="mt-1 text-sm text-slate-300">Dile qué música quieres y yo te la compongo aquí mismo. También te enseño música y te ayudo con la app, en español simple.</p>
      <p className="mt-1 text-xs text-slate-400">Compone bases musicales con instrumentos de la app; no promete voz cantada realista ni copiar artistas. Cerebro de tu app, gratis y sin claves.</p><p className="mt-2 font-semibold">{geminiOk ? '🟢 Conectado a Gemini' : '🟡 Cerebro de tu app / servidor gratis'}</p><details className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4"><summary className="cursor-pointer font-bold">⚙️ Ajustes: clave de Gemini y código personal</summary><div className="mt-3"><h3 className="font-bold">Clave de Gemini (clave IP)</h3><p className="mt-1 text-sm text-white/80">Pega tu clave una sola vez. Queda guardada solo en este teléfono, no se comparte. Con ella tu agente usa Gemini; sin ella usa el cerebro de tu app y servidores gratis. No mandes tu clave por chat a nadie.</p><label className="mt-3 block text-sm">Tu clave de Gemini<input type="password" autoComplete="off" value={geminiInput} onChange={(e) => setGeminiInput(e.target.value)} placeholder={hasGeminiKey ? 'Clave guardada en este aparato' : 'Pega tu clave aquí'} className="mt-1 w-full rounded-lg bg-white/10 px-3 py-3 text-white" /></label><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={saveGeminiKey} className="rounded-lg bg-fuchsia-600 px-4 py-2 font-semibold">Guardar clave</button><button type="button" onClick={() => void testGemini()} disabled={geminiBusy} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold disabled:opacity-50">{geminiBusy ? 'Probando…' : 'Probar Gemini'}</button><button type="button" onClick={deleteGeminiKey} className="rounded-lg bg-white/10 px-4 py-2 font-semibold">Borrar clave</button><button type="button" onClick={useSavedKey} className="rounded-lg bg-white/10 px-4 py-2 font-semibold">Usar la clave que ya guardé en este teléfono</button><a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="rounded-lg bg-white/10 px-4 py-2 font-semibold underline">Crear clave gratis en Google AI Studio</a></div>{geminiMsg && <p className="mt-2 text-sm text-white/85">{geminiMsg}</p>}</div><PersonalCodeSettings /></details>
      <label className="mt-4 block text-base font-semibold" htmlFor="agente-orden">Dile qué música quieres que te componga</label>
      <p className="text-sm text-slate-400">Pregúntale o pídele música a tu agente</p>
      <textarea id="agente-orden" value={input} onChange={(e) => setInput(e.target.value)} rows={3} placeholder="Ejemplo: Una bachata romántica triste con piano de 30 segundos" className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-base text-white" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => submit(input)} className="flex-1 rounded-xl bg-fuchsia-600 px-5 py-4 text-lg font-bold text-white hover:bg-fuchsia-500">Componer mi música</button>
        <button type="button" onClick={() => submit(input)} className="rounded-xl border border-fuchsia-400/50 px-5 py-4 font-semibold hover:bg-fuchsia-500/20">Enviar</button>
        {canDictate ? <button type="button" onClick={dictate} className="rounded-xl border border-slate-600 px-5 py-4 font-semibold hover:bg-slate-800">🎤 Dictar</button> : <span className="rounded-xl border border-slate-700 px-4 py-4 text-sm text-slate-400">🎤 Este navegador no permite dictar; escribe tu orden.</span>}
        {canSpeak && <button type="button" onClick={speakLast} className="rounded-xl border border-slate-600 px-5 py-4 font-semibold hover:bg-slate-800">🔊 Escuchar respuesta</button>}
      </div>
      {voiceNote && <p className="mt-2 text-sm text-amber-200">{voiceNote}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{EXAMPLES.map((ex) => <button key={ex} type="button" onClick={() => setInput(ex)} className="rounded-full border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800">{ex}</button>)}</div>
      <div className="mt-4 max-h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-950/70 p-3" aria-live="polite">{messages.map((m, i) => <div key={i} className={m.from === 'tu' ? 'ml-8 rounded-xl bg-fuchsia-600/30 px-3 py-2' : 'mr-8 rounded-xl bg-slate-800 px-3 py-2'}><strong>{m.from === 'tu' ? 'Tú: ' : 'Tu agente: '}</strong><span className="whitespace-pre-wrap">{m.text}</span></div>)}</div>
      {pending && (<div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3"><p className="font-semibold">Antes de cambiar tu proyecto abierto, lo guardo en Biblioteca.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={confirmCompose} className="rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950">Guardar el actual y componer la nueva</button><button type="button" onClick={() => { setPending(null); say('Cancelado. Tu proyecto abierto quedó como estaba.'); }} className="rounded-xl border border-slate-500 px-4 py-3 font-semibold">Cancelar</button></div></div>)}
      <div className="mt-4 rounded-xl border border-slate-700 p-3">
        <h3 className="font-bold">Tu música ahora: {project.title}</h3>
        <p className="text-sm text-slate-300">Género {project.genreLabel} · Tempo {project.bpm} BPM · Duración aproximada {secs} segundos · {project.bars} compases</p>
        <p className="text-sm text-slate-300">Melodía {project.notes.melody.length} notas · Acordes {project.notes.chords.length} · Bajo {project.notes.bass.length} · Percusión {project.mixer.drums.muted ? 'silenciada' : drumCount + ' golpes'}</p>
        {lastSummary && <p className="mt-1 text-sm text-teal-200">{lastSummary}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onPlayPause} className="rounded-xl bg-teal-600 px-5 py-3 font-bold text-white hover:bg-teal-500">{isPlaying ? '■ Detener' : '▶ Escuchar'}</button>
          <button type="button" onClick={() => { onSave(); say('Guardé «' + project.title + '» en Biblioteca, en este aparato.'); }} className="rounded-xl border border-teal-400/50 px-5 py-3 font-semibold hover:bg-teal-500/20">Guardar en Biblioteca</button>
          <button type="button" onClick={downloadWav} disabled={busy} className="rounded-xl border border-teal-400/50 px-5 py-3 font-semibold hover:bg-teal-500/20 disabled:opacity-50">{busy ? 'Preparando WAV…' : 'Descargar WAV'}</button>
          <button type="button" onClick={() => onNavigate('composer')} className="rounded-xl border border-slate-500 px-5 py-3 font-semibold hover:bg-slate-800">Abrir en Composer</button>
          <button type="button" onClick={() => onNavigate('lyrics')} className="rounded-xl border border-slate-500 px-5 py-3 font-semibold hover:bg-slate-800">Abrir Lyric Lab</button>
        </div>
        {wavInfo && <p className="mt-2 text-sm text-teal-200">{wavInfo}</p>}
      </div>
      <div className="mt-4"><h3 className="font-bold">Pedir un cambio</h3><div className="mt-2 flex flex-wrap gap-2">{CHANGES.map((c) => <button key={c} type="button" onClick={() => submit(c)} className="rounded-full border border-fuchsia-400/40 px-3 py-2 text-sm hover:bg-fuchsia-500/20">{c}</button>)}</div></div>
      <div className="mt-4 rounded-xl border border-slate-700 p-3">
        <h3 className="font-bold">Lo que tu agente recuerda de ti</h3>
        {memory.length ? <ul className="mt-1 list-disc pl-5 text-sm text-slate-200">{memory.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="text-sm text-slate-400">Todavía no recuerdo gustos tuyos. Dime: «Recuerda que me gusta la bachata con piano para mis videos».</p>}
        <p className="mt-1 text-xs text-slate-500">Solo se guarda en este aparato. Sin cuentas, sin contraseñas y sin enviarlo a ningún servidor.</p>
        {memory.length > 0 && <button type="button" onClick={() => { setMemory([]); try { localStorage.removeItem(MEMORY_KEY); } catch { /* nada */ } say('Borré mi memoria de tus gustos en este aparato.'); }} className="mt-2 rounded-lg border border-rose-400/50 px-3 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-500/20">Borrar memoria</button>}
      </div>
    </section>
  );
}
