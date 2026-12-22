import type {
  DrumVoiceId,
  KeyRoot,
  MusicProject,
  NoteEvent,
  ScaleType,
  TimeSignature,
} from '../types/music';
import { WORLD_GENRES } from '../data/genres';
import {
  KEY_ROOTS,
  SCALE_DEFINITIONS,
  getStepsPerBar,
  makeNoteId,
  midiToNoteName,
  parseChordSymbol,
} from '../data/theory';
import { createProjectFromGenre } from './projectFactory';

// NEXO MUSIC INTELLIGENCE
// Agente local y gratuito: descompone audio/descripciones/proyectos y
// reconstruye un MusicProject editable. No usa APIs, claves ni red.

export type AnalysisSource = 'audio' | 'descripcion' | 'proyecto';
export type RebuildMode = 'fiel' | 'inspirado' | 'transformado';

export interface MelodyNote {
  stepInBar: number;
  durationSteps: number;
  midi: number;
  velocity: number;
}

export interface BarAnalysis {
  bar: number;
  startSec: number;
  endSec: number;
  chord: string;
  chordConfidence: number;
  energy: number;
  melody: MelodyNote[];
  bassMidi: number | null;
  drumHits: Record<DrumVoiceId, number[]>;
}

export interface SectionAnalysis {
  label: string;
  startBar: number;
  endBar: number;
  energy: number;
}

export interface GenreSuggestion {
  id: string;
  name: string;
  score: number;
}

export interface MusicAnalysis {
  source: AnalysisSource;
  title: string;
  durationSec: number;
  bpm: number;
  bpmConfidence: number;
  timeSignature: TimeSignature;
  keyRoot: KeyRoot;
  scale: ScaleType;
  keyConfidence: number;
  overallConfidence: number;
  energy: number;
  brightness: string;
  stereoWidth: number;
  dynamicRangeDb: number;
  bars: BarAnalysis[];
  sections: SectionAnalysis[];
  drumPattern: Record<DrumVoiceId, number[]>;
  genreSuggestions: GenreSuggestion[];
  notes: string[];
}

export interface RebuildOptions {
  genreId: string;
  mode: RebuildMode;
  transpose: number;
  bars: number;
}

const DRUM_VOICES: DrumVoiceId[] = ['kick', 'snare', 'hihat', 'clap', 'perc1', 'perc2'];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const pcOf = (midi: number) => ((Math.round(midi) % 12) + 12) % 12;
const rootPc = (root: KeyRoot) => Math.max(0, KEY_ROOTS.indexOf(root));
const emptyDrums = (): Record<DrumVoiceId, number[]> => ({
  kick: [], snare: [], hihat: [], clap: [], perc1: [], perc2: [],
});

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seeded(seed: number) {
  let s = seed || 123456789;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519);
    s ^= s >>> 13;
    return ((s >>> 0) % 10000) / 10000;
  };
}

// ---------- FFT iterativa (Cooley-Tukey, radix-2) ----------
function fftMagnitudes(input: Float32Array): Float32Array {
  const n = input.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let j = 0;
    let x = i;
    for (let b = 0; b < Math.log2(n); b++) { j = (j << 1) | (x & 1); x >>= 1; }
    re[j] = input[i];
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cwr - im[i + k + len / 2] * cwi;
        const vi = re[i + k + len / 2] * cwi + im[i + k + len / 2] * cwr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr;
        cwr = nwr;
      }
    }
  }
  const out = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) out[i] = Math.hypot(re[i], im[i]) / n;
  return out;
}

interface Frame {
  time: number;
  rms: number;
  chroma: number[];
  bassChroma: number[];
  centroid: number;
  lowRatio: number;
  highRatio: number;
  onset: number;
  melodyMidi: number | null;
  melodyStrength: number;
}

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlate(a: number[], b: number[]): number {
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0; let da = 0; let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

function detectKey(chroma: number[]): { keyRoot: KeyRoot; scale: ScaleType; confidence: number } {
  const scored: Array<{ root: number; scale: ScaleType; score: number }> = [];
  for (let root = 0; root < 12; root++) {
    const rotated = Array.from({ length: 12 }, (_, i) => chroma[(root + i) % 12]);
    scored.push({ root, scale: 'mayor', score: correlate(rotated, MAJOR_PROFILE) });
    scored.push({ root, scale: 'menor', score: correlate(rotated, MINOR_PROFILE) });
  }
  scored.sort((a, b) => b.score - a.score);
  const margin = scored[0].score - scored[1].score;
  return {
    keyRoot: KEY_ROOTS[scored[0].root],
    scale: scored[0].scale,
    confidence: clamp(0.45 + margin * 1.6 + Math.max(0, scored[0].score) * 0.25, 0.3, 0.95),
  };
}

const CHORD_TEMPLATES: Array<{ suffix: string; intervals: number[] }> = [
  { suffix: '', intervals: [0, 4, 7] },
  { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: '7', intervals: [0, 4, 7, 10] },
  { suffix: 'm7', intervals: [0, 3, 7, 10] },
  { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: 'sus4', intervals: [0, 5, 7] },
];

function detectChord(chroma: number[], bassChroma: number[]): { chord: string; confidence: number } {
  const scored: Array<{ chord: string; score: number }> = [];
  for (let root = 0; root < 12; root++) {
    for (const tpl of CHORD_TEMPLATES) {
      let inside = 0;
      for (const iv of tpl.intervals) inside += chroma[(root + iv) % 12];
      const score = inside / Math.sqrt(tpl.intervals.length) + bassChroma[root] * 0.55;
      scored.push({ chord: KEY_ROOTS[root] + tpl.suffix, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const confidence = clamp(0.35 + (scored[0].score - scored[1].score) * 2.2, 0.25, 0.92);
  return { chord: scored[0].chord, confidence };
}

function suggestGenres(bpm: number, timeSignature: TimeSignature, scale: ScaleType, energy: number): GenreSuggestion[] {
  return WORLD_GENRES.map((g) => {
    const bpmScore = Math.max(0, 1 - Math.abs(g.bpm - bpm) / 70);
    const score = bpmScore * 0.62 + (g.timeSignature === timeSignature ? 0.2 : 0) +
      (g.scale === scale ? 0.1 : 0) + energy * 0.08;
    return { id: g.id, name: g.name, score: Math.round(clamp(score, 0, 1) * 100) / 100 };
  }).sort((a, b) => b.score - a.score).slice(0, 3);
}

function buildSections(bars: BarAnalysis[]): SectionAnalysis[] {
  if (!bars.length) return [];
  const energies = bars.map((b) => b.energy).sort((a, b) => a - b);
  const low = energies[Math.floor(energies.length * 0.33)] ?? 0;
  const high = energies[Math.floor(energies.length * 0.72)] ?? 1;
  const labels = bars.map((b, i) => {
    if (i === 0 && b.energy <= low && bars.length > 4) return 'Intro';
    if (i === bars.length - 1 && bars.length > 4) return 'Final';
    if (b.energy >= high) return 'Coro';
    if (b.energy <= low) return 'Verso';
    return 'Pre-coro';
  });
  const sections: SectionAnalysis[] = [];
  labels.forEach((label, i) => {
    const last = sections[sections.length - 1];
    if (last && last.label === label) {
      last.endBar = i + 1;
      last.energy = Math.max(last.energy, bars[i].energy);
    } else {
      sections.push({ label, startBar: i + 1, endBar: i + 1, energy: bars[i].energy });
    }
  });
  return sections;
}

function aggregateDrumPattern(bars: BarAnalysis[], stepsPerBar: number): Record<DrumVoiceId, number[]> {
  const pattern = emptyDrums();
  for (const voice of DRUM_VOICES) {
    for (let step = 0; step < stepsPerBar; step++) {
      const count = bars.filter((b) => b.drumHits[voice].includes(step)).length;
      const threshold = bars.length <= 2 ? 1 : Math.max(2, Math.ceil(bars.length * 0.32));
      if (count >= threshold) pattern[voice].push(step);
    }
  }
  if (!pattern.kick.length) pattern.kick = stepsPerBar === 16 ? [0, 8] : [0, 6];
  if (!pattern.snare.length) pattern.snare = stepsPerBar === 16 ? [4, 12] : [6];
  if (!pattern.hihat.length) pattern.hihat = stepsPerBar === 16 ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 3, 6, 9];
  return pattern;
}

// ---------- Análisis de audio (100% local) ----------
export async function analyzeAudioFile(
  file: File,
  onProgress?: (pct: number, stage: string) => void,
): Promise<MusicAnalysis> {
  onProgress?.(4, 'Decodificando audio en tu navegador');
  const buffer = await file.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(buffer.slice(0));
  } finally {
    void ctx.close().catch(() => undefined);
  }
  const sampleRate = audio.sampleRate;
  const durationSec = audio.duration;
  const analyzeSec = Math.min(durationSec, 180);
  const totalSamples = Math.floor(analyzeSec * sampleRate);
  const mono = new Float32Array(totalSamples);
  let peak = 0;
  let stereoDiff = 0;
  let stereoCount = 0;
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const data = audio.getChannelData(ch);
    for (let i = 0; i < totalSamples; i++) {
      mono[i] += data[i] / audio.numberOfChannels;
      if (ch === 0) peak = Math.max(peak, Math.abs(data[i]));
    }
  }
  if (audio.numberOfChannels > 1) {
    const left = audio.getChannelData(0);
    const right = audio.getChannelData(1);
    for (let i = 0; i < totalSamples; i += 97) {
      stereoDiff += Math.abs(left[i] - right[i]);
      stereoCount++;
    }
  }
  const stereoWidth = stereoCount ? clamp((stereoDiff / stereoCount) * 2.4, 0, 1) : 0;

  const frameSize = 4096;
  const hop = 2048;
  const hopSec = hop / sampleRate;
  const frames: Frame[] = [];
  let prevMag: Float32Array | null = null;
  const windowed = new Float32Array(frameSize);
  for (let start = 0, idx = 0; start + frameSize <= totalSamples; start += hop, idx++) {
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const v = mono[start + i];
      sumSq += v * v;
      windowed[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1)));
    }
    const rms = Math.sqrt(sumSq / frameSize);
    const mag = fftMagnitudes(windowed);
    const chroma = new Array(12).fill(0);
    const bassChroma = new Array(12).fill(0);
    let weightedFreq = 0; let magSum = 0; let low = 0; let high = 0; let total = 0;
    let peakBin = -1; let peakMag = 0; let rangeSum = 0; let rangeCount = 0;
    for (let bin = 1; bin < mag.length; bin++) {
      const freq = (bin * sampleRate) / frameSize;
      const m = mag[bin];
      total += m;
      if (freq < 150) low += m;
      if (freq > 6000) high += m;
      if (freq >= 40 && freq <= 5000) { weightedFreq += freq * m; magSum += m; }
      if (freq >= 50 && freq <= 4000) {
        const midi = 69 + 12 * Math.log2(freq / 440);
        chroma[pcOf(midi)] += m;
        if (freq <= 260) bassChroma[pcOf(midi)] += m;
      }
      if (freq >= 160 && freq <= 1400) {
        rangeSum += m; rangeCount++;
        if (m > peakMag) { peakMag = m; peakBin = bin; }
      }
    }
    const chromaSum = chroma.reduce((s, v) => s + v, 0) || 1;
    const bassSum = bassChroma.reduce((s, v) => s + v, 0) || 1;
    let onset = 0;
    if (prevMag) {
      for (let bin = 1; bin < mag.length; bin++) onset += Math.max(0, mag[bin] - prevMag[bin]);
    }
    prevMag = mag;
    const peakFreq = peakBin > 0 ? (peakBin * sampleRate) / frameSize : 0;
    const prominence = rangeCount ? peakMag / (rangeSum / rangeCount + 1e-9) : 0;
    let melodyMidi: number | null = null;
    if (peakFreq > 0 && prominence > 5 && rms > 0.008) {
      melodyMidi = Math.round(69 + 12 * Math.log2(peakFreq / 440));
      while (melodyMidi > 84) melodyMidi -= 12;
      while (melodyMidi < 57) melodyMidi += 12;
    }
    frames.push({
      time: start / sampleRate,
      rms,
      chroma: chroma.map((v) => v / chromaSum),
      bassChroma: bassChroma.map((v) => v / bassSum),
      centroid: magSum ? weightedFreq / magSum : 0,
      lowRatio: total ? low / total : 0,
      highRatio: total ? high / total : 0,
      onset,
      melodyMidi,
      melodyStrength: clamp(prominence / 18, 0, 1),
    });
    if (idx % 160 === 0) {
      onProgress?.(8 + Math.round((start / Math.max(1, totalSamples)) * 62), 'Escuchando ritmo, armonía y melodía');
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (frames.length < 8) throw new Error('El audio es demasiado corto o silencioso para descomponerlo.');

  onProgress?.(74, 'Calculando tempo, compás y tonalidad');
  const onsetMean = frames.reduce((s, f) => s + f.onset, 0) / frames.length;
  const envelope = frames.map((f) => f.onset - onsetMean);
  let bestBpm = 100; let bestScore = -Infinity; let secondScore = -Infinity;
  for (let bpm = 50; bpm <= 180; bpm++) {
    const lag = Math.round(60 / bpm / hopSec);
    if (lag < 2 || lag >= envelope.length) continue;
    let score = 0;
    for (let i = lag; i < envelope.length; i++) score += envelope[i] * envelope[i - lag];
    score /= envelope.length - lag;
    score *= Math.exp(-((Math.log2(bpm / 105)) ** 2) * 0.55);
    if (score > bestScore) { secondScore = bestScore; bestScore = score; bestBpm = bpm; }
    else if (score > secondScore) secondScore = score;
  }
  const bpmConfidence = clamp(0.42 + (bestScore - secondScore) * 900, 0.35, 0.93);
  const beatSec = 60 / bestBpm;
  let beatOffset = 0; let bestPhase = -Infinity;
  for (let off = 0; off < beatSec; off += hopSec) {
    let score = 0;
    for (let t = off; t < analyzeSec; t += beatSec) {
      const f = frames[Math.min(frames.length - 1, Math.round(t / hopSec))];
      score += f ? f.onset : 0;
    }
    if (score > bestPhase) { bestPhase = score; beatOffset = off; }
  }
  const beatOnsets: number[] = [];
  for (let t = beatOffset; t < analyzeSec; t += beatSec) {
    const f = frames[Math.min(frames.length - 1, Math.round(t / hopSec))];
    beatOnsets.push(f ? f.onset : 0);
  }
  const accentRatio = (beatsPerBar: number) => {
    const first: number[] = []; const rest: number[] = [];
    beatOnsets.forEach((v, i) => (i % beatsPerBar === 0 ? first : rest).push(v));
    const mf = first.reduce((s, v) => s + v, 0) / Math.max(1, first.length);
    const mr = rest.reduce((s, v) => s + v, 0) / Math.max(1, rest.length);
    return mr > 0 ? mf / mr : 1;
  };
  const timeSignature: TimeSignature = accentRatio(3) > accentRatio(4) * 1.18 && accentRatio(3) > 1.25 ? '3/4' : '4/4';
  const beatsPerBar = timeSignature === '4/4' ? 4 : 3;
  const stepsPerBar = getStepsPerBar(timeSignature);
  const barSec = beatSec * beatsPerBar;
  const barCount = clamp(Math.floor((analyzeSec - beatOffset) / barSec), 1, 64);

  const globalChroma = new Array(12).fill(0);
  let rmsSum = 0; let centroidSum = 0; let weightSum = 0;
  for (const f of frames) {
    rmsSum += f.rms;
    centroidSum += f.centroid * f.rms;
    weightSum += f.rms;
    f.chroma.forEach((v, i) => { globalChroma[i] += v * f.rms; });
  }
  const key = detectKey(globalChroma);
  const scalePcs = new Set(SCALE_DEFINITIONS[key.scale].intervals.map((iv) => (rootPc(key.keyRoot) + iv) % 12));
  const avgRms = rmsSum / frames.length;
  const maxBarRms = Math.max(...frames.map((f) => f.rms), 0.001);
  const onsetThreshold = onsetMean * 1.7;

  onProgress?.(86, 'Separando acordes, bajo, melodía y percusión por compás');
  const bars: BarAnalysis[] = [];
  for (let bar = 0; bar < barCount; bar++) {
    const startSec = beatOffset + bar * barSec;
    const endSec = startSec + barSec;
    const inBar = frames.filter((f) => f.time >= startSec && f.time < endSec);
    const chroma = new Array(12).fill(0);
    const bassChroma = new Array(12).fill(0);
    let barRms = 0;
    for (const f of inBar) {
      barRms += f.rms;
      f.chroma.forEach((v, i) => { chroma[i] += v * f.rms; });
      f.bassChroma.forEach((v, i) => { bassChroma[i] += v * f.rms; });
    }
    const cs = chroma.reduce((s, v) => s + v, 0) || 1;
    const bs = bassChroma.reduce((s, v) => s + v, 0) || 1;
    const detected = detectChord(chroma.map((v) => v / cs), bassChroma.map((v) => v / bs));
    const bassPc = bassChroma.indexOf(Math.max(...bassChroma));
    const stepSec = barSec / stepsPerBar;
    const stepMidi: Array<number | null> = [];
    for (let step = 0; step < stepsPerBar; step++) {
      const s0 = startSec + step * stepSec;
      const candidates = inBar.filter((f) => f.time >= s0 && f.time < s0 + stepSec && f.melodyMidi !== null && f.rms > avgRms * 0.55);
      if (!candidates.length) { stepMidi.push(null); continue; }
      const counts = new Map<number, number>();
      candidates.forEach((f) => counts.set(f.melodyMidi as number, (counts.get(f.melodyMidi as number) || 0) + f.melodyStrength));
      let midi = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      if (!scalePcs.has(pcOf(midi))) {
        for (const delta of [-1, 1, -2, 2]) {
          if (scalePcs.has(pcOf(midi + delta))) { midi += delta; break; }
        }
      }
      stepMidi.push(midi);
    }
    const melody: MelodyNote[] = [];
    for (let step = 0; step < stepsPerBar; step++) {
      const midi = stepMidi[step];
      if (midi === null) continue;
      const last = melody[melody.length - 1];
      if (last && last.midi === midi && last.stepInBar + last.durationSteps === step) last.durationSteps += 1;
      else melody.push({ stepInBar: step, durationSteps: 1, midi, velocity: 0.78 });
    }
    const drumHits = emptyDrums();
    for (const f of inBar) {
      if (f.onset < onsetThreshold) continue;
      const step = clamp(Math.round((f.time - startSec) / stepSec), 0, stepsPerBar - 1);
      const voice: DrumVoiceId = f.lowRatio > 0.34 ? 'kick' : f.highRatio > 0.16 || f.centroid > 4200 ? 'hihat' : 'snare';
      if (!drumHits[voice].includes(step)) drumHits[voice].push(step);
    }
    DRUM_VOICES.forEach((v) => drumHits[v].sort((a, b) => a - b));
    bars.push({
      bar: bar + 1,
      startSec,
      endSec,
      chord: detected.chord,
      chordConfidence: detected.confidence,
      energy: clamp(inBar.length ? barRms / inBar.length / maxBarRms : 0, 0.05, 1),
      melody: melody.slice(0, 16),
      bassMidi: 36 + bassPc,
      drumHits,
    });
  }
  const avgCentroid = weightSum ? centroidSum / weightSum : 0;
  const energy = clamp(avgRms * 5.2, 0.08, 1);
  const notes = [
    'Análisis local con FFT, croma, onsets y reglas musicales; el audio no salió de tu navegador.',
    'La melodía y la percusión son una reconstrucción editable de la mezcla, no stems aislados perfectos.',
  ];
  if (durationSec > analyzeSec) notes.push('Se analizaron los primeros 3 minutos para mantener el agente rápido y gratuito.');
  onProgress?.(100, 'Descomposición lista');
  return {
    source: 'audio',
    title: file.name.replace(/\.[^.]+$/, '') || 'Música subida',
    durationSec,
    bpm: bestBpm,
    bpmConfidence,
    timeSignature,
    keyRoot: key.keyRoot,
    scale: key.scale,
    keyConfidence: key.confidence,
    overallConfidence: clamp((bpmConfidence + key.confidence) / 2, 0.3, 0.94),
    energy,
    brightness: avgCentroid > 3200 ? 'Brillante' : avgCentroid > 1700 ? 'Cálido y presente' : 'Oscuro / cálido',
    stereoWidth,
    dynamicRangeDb: avgRms > 0 ? Math.round(clamp(20 * Math.log10(Math.max(peak, avgRms) / avgRms), 0, 42)) : 0,
    bars,
    sections: buildSections(bars),
    drumPattern: aggregateDrumPattern(bars, stepsPerBar),
    genreSuggestions: suggestGenres(bestBpm, timeSignature, key.scale, energy),
    notes,
  };
}

// ---------- Análisis desde descripción ----------
const SPANISH_NOTES: Record<string, KeyRoot> = {
  do: 'C', 'do#': 'C#', re: 'D', 're#': 'D#', mi: 'E', fa: 'F', 'fa#': 'F#',
  sol: 'G', 'sol#': 'G#', la: 'A', 'la#': 'A#', si: 'B',
};

export function analyzeDescription(text: string): MusicAnalysis {
  const clean = text.trim();
  if (clean.length < 8) throw new Error('Describe un poco más la música: género, emoción, tempo o instrumentos.');
  const lower = clean.toLowerCase();
  const genre = WORLD_GENRES.find((g) => lower.includes(g.name.toLowerCase()) || g.subgenres.some((s) => lower.includes(s.toLowerCase())))
    || WORLD_GENRES.find((g) => lower.includes(g.id));
  const bpmMatch = lower.match(/(\d{2,3})\s*bpm/);
  const bpm = bpmMatch ? clamp(parseInt(bpmMatch[1], 10), 50, 200) : genre?.bpm ?? 100;
  let keyRoot: KeyRoot = genre?.keyRoot ?? 'C';
  let scale: ScaleType = genre?.scale ?? 'mayor';
  for (const [name, root] of Object.entries(SPANISH_NOTES)) {
    if (new RegExp(`\\b${name}\\s+(mayor|menor)`).test(lower)) {
      keyRoot = root;
      scale = lower.includes(`${name} menor`) ? 'menor' : 'mayor';
      break;
    }
  }
  if (/triste|melanc|nostálg|nostalg|llanto|dolor/.test(lower)) scale = 'menor';
  if (/alegre|fiesta|bailable|feliz|energ/.test(lower) && !/triste|melanc/.test(lower)) scale = 'mayor';
  const timeSignature: TimeSignature = /3\/4|vals|valse/.test(lower) ? '3/4' : genre?.timeSignature ?? '4/4';
  const stepsPerBar = getStepsPerBar(timeSignature);
  const explicitChords = [...clean.matchAll(/\b([A-G](?:#|b)?(?:maj7|m7|m|7|dim|sus4)?)\b/g)].map((m) => m[1]);
  const progression = explicitChords.length >= 2 ? explicitChords.slice(0, 8) : genre ? genre.chordProgression.map((c) => transposeChord(c, rootPc(keyRoot) - rootPc(genre.keyRoot))) : ['C', 'G', 'Am', 'F'];
  const energy = /suave|íntim|intim|balada|acústic|acustic/.test(lower) ? 0.38 : /fiesta|bailable|energ|fuerte|club/.test(lower) ? 0.88 : 0.64;
  const rand = seeded(hashText(clean));
  const intervals = SCALE_DEFINITIONS[scale].intervals;
  const tonic = 69 + ((rootPc(keyRoot) - 9 + 12) % 12);
  const barSec = (60 / bpm) * (timeSignature === '4/4' ? 4 : 3);
  const bars: BarAnalysis[] = Array.from({ length: 8 }, (_, bar) => {
    const chord = progression[bar % progression.length];
    const parsed = parseChordSymbol(chord);
    const motifSteps = stepsPerBar === 16 ? [0, 2, 4, 7, 8, 10, 12] : [0, 2, 4, 6, 8, 10];
    let degree = bar === 0 ? 0 : Math.floor(rand() * 4);
    const melody = motifSteps.filter(() => rand() > 0.18).map((step) => {
      degree = clamp(degree + Math.floor(rand() * 5) - 2, 0, intervals.length + 2);
      const midi = tonic + intervals[degree % intervals.length] + 12 * Math.floor(degree / intervals.length);
      return { stepInBar: step, durationSteps: 1.8, midi: midi > 84 ? midi - 12 : midi, velocity: 0.8 };
    });
    return {
      bar: bar + 1,
      startSec: bar * barSec,
      endSec: (bar + 1) * barSec,
      chord,
      chordConfidence: explicitChords.length >= 2 ? 0.9 : 0.72,
      energy: clamp(energy + (bar >= 4 ? 0.14 : -0.06), 0.1, 1),
      melody,
      bassMidi: 36 + parsed.rootPc,
      drumHits: genre ? { ...emptyDrums(), ...genre.drumPatterns } : emptyDrums(),
    };
  });
  return {
    source: 'descripcion',
    title: clean.slice(0, 54),
    durationSec: barSec * 8,
    bpm,
    bpmConfidence: bpmMatch ? 0.95 : 0.68,
    timeSignature,
    keyRoot,
    scale,
    keyConfidence: 0.74,
    overallConfidence: 0.74,
    energy,
    brightness: /brillante|electr|club|pop/.test(lower) ? 'Brillante' : 'Cálido y presente',
    stereoWidth: 0.55,
    dynamicRangeDb: 12,
    bars,
    sections: [
      { label: 'Intro', startBar: 1, endBar: 2, energy: energy * 0.7 },
      { label: 'Verso', startBar: 3, endBar: 4, energy },
      { label: 'Coro', startBar: 5, endBar: 8, energy: clamp(energy + 0.15, 0, 1) },
    ],
    drumPattern: genre ? { ...emptyDrums(), ...genre.drumPatterns } : aggregateDrumPattern(bars, stepsPerBar),
    genreSuggestions: genre
      ? [{ id: genre.id, name: genre.name, score: 0.92 }, ...suggestGenres(bpm, timeSignature, scale, energy).filter((g) => g.id !== genre.id).slice(0, 2)]
      : suggestGenres(bpm, timeSignature, scale, energy),
    notes: ['Descomposición creada desde tu descripción con reglas musicales locales y gratuitas.'],
  };
}

// ---------- Análisis del proyecto actual ----------
export function analyzeProject(project: MusicProject): MusicAnalysis {
  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const barSec = (60 / project.bpm) * (project.timeSignature === '4/4' ? 4 : 3);
  const bars: BarAnalysis[] = Array.from({ length: project.bars }, (_, bar) => {
    const chord = project.chordProgression[bar % Math.max(1, project.chordProgression.length)] || 'C';
    const melody = project.notes.melody
      .filter((n) => Math.floor(n.startStep / stepsPerBar) === bar)
      .map((n) => ({ stepInBar: n.startStep % stepsPerBar, durationSteps: n.durationSteps, midi: n.midi, velocity: n.velocity }));
    const bassNote = project.notes.bass.find((n) => Math.floor(n.startStep / stepsPerBar) === bar);
    const drumHits = emptyDrums();
    project.drums.forEach((track) => {
      drumHits[track.id] = track.steps.map((stepObj, step) => (stepObj.active ? step : -1)).filter((s) => s >= 0);
    });
    const density = melody.length + project.notes.chords.filter((n) => Math.floor(n.startStep / stepsPerBar) === bar).length / 3;
    return {
      bar: bar + 1,
      startSec: bar * barSec,
      endSec: (bar + 1) * barSec,
      chord,
      chordConfidence: 0.97,
      energy: clamp(0.35 + density / 14, 0.15, 1),
      melody,
      bassMidi: bassNote ? bassNote.midi : 36 + parseChordSymbol(chord).rootPc,
      drumHits,
    };
  });
  const drumPattern = emptyDrums();
  project.drums.forEach((track) => {
    drumPattern[track.id] = track.steps.map((stepObj, step) => (stepObj.active ? step : -1)).filter((s) => s >= 0);
  });
  return {
    source: 'proyecto',
    title: project.title,
    durationSec: barSec * project.bars,
    bpm: project.bpm,
    bpmConfidence: 0.99,
    timeSignature: project.timeSignature,
    keyRoot: project.keyRoot,
    scale: project.scale,
    keyConfidence: 0.99,
    overallConfidence: 0.97,
    energy: 0.65,
    brightness: 'Según los timbres del proyecto',
    stereoWidth: 0.6,
    dynamicRangeDb: 12,
    bars,
    sections: buildSections(bars),
    drumPattern,
    genreSuggestions: suggestGenres(project.bpm, project.timeSignature, project.scale, 0.65),
    notes: ['Descomposición exacta del proyecto abierto: notas, acordes, bajo y batería editables.'],
  };
}

// ---------- Rearmado ----------
function transposeChord(chord: string, semitones: number): string {
  const match = chord.match(/^([A-G]#?)(.*)$/);
  if (!match) return chord;
  const pc = KEY_ROOTS.indexOf(match[1] as KeyRoot);
  if (pc < 0) return chord;
  return KEY_ROOTS[(pc + semitones % 12 + 12) % 12] + match[2];
}

function chordNotes(chord: string, bar: number, stepsPerBar: number, lively: boolean): NoteEvent[] {
  const parsed = parseChordSymbol(chord);
  let rootMidi = 60 + parsed.rootPc;
  if (rootMidi > 65) rootMidi -= 12;
  const notes: NoteEvent[] = [];
  const hits = lively ? [0, Math.floor(stepsPerBar / 2)] : [0];
  for (const hit of hits) {
    for (const interval of parsed.intervals) {
      notes.push({
        id: makeNoteId('ch'),
        midi: rootMidi + interval,
        startStep: bar * stepsPerBar + hit,
        durationSteps: (lively ? stepsPerBar / 2 : stepsPerBar) - 0.25,
        velocity: hit === 0 ? 0.56 : 0.44,
      });
    }
  }
  return notes;
}

function bassNotes(rootMidi: number, bar: number, stepsPerBar: number): NoteEvent[] {
  const steps = stepsPerBar === 16 ? [0, 8, 12] : [0, 6, 9];
  return steps.map((step, i) => ({
    id: makeNoteId('ba'),
    midi: clamp(rootMidi + (i === 2 ? 7 : 0), 31, 52),
    startStep: bar * stepsPerBar + step,
    durationSteps: i === 2 ? 2.6 : 3.6,
    velocity: i === 0 ? 0.9 : 0.74,
  }));
}

export function rebuildProject(analysis: MusicAnalysis, options: RebuildOptions): MusicProject {
  const genre = WORLD_GENRES.find((g) => g.id === options.genreId) || WORLD_GENRES[0];
  const mode = options.mode;
  const bars = [4, 8, 16].includes(options.bars) ? options.bars : 8;
  const timeSignature = mode === 'transformado' ? genre.timeSignature : analysis.timeSignature;
  const stepsPerBar = getStepsPerBar(timeSignature);
  const transpose = clamp(Math.round(options.transpose), -11, 11);
  const keyRoot = KEY_ROOTS[(rootPc(analysis.keyRoot) + transpose % 12 + 12) % 12];
  const scale = mode === 'transformado' ? genre.scale : analysis.scale;
  const bpm = mode === 'transformado' ? genre.bpm : analysis.bpm;

  const frequentChords = [...analysis.bars.reduce((map, b) => map.set(b.chord, (map.get(b.chord) || 0) + 1), new Map<string, number>()).entries()]
    .sort((a, b) => b[1] - a[1]).map(([chord]) => chord);
  const genreShift = rootPc(keyRoot) - rootPc(genre.keyRoot);
  const progressionForBar = (bar: number): string => {
    if (mode === 'transformado') return transposeChord(genre.chordProgression[bar % genre.chordProgression.length], genreShift);
    if (mode === 'inspirado') {
      const loop = frequentChords.slice(0, 4).length ? frequentChords.slice(0, 4) : [analysis.bars[0]?.chord || 'C'];
      return transposeChord(loop[bar % loop.length], transpose);
    }
    return transposeChord(analysis.bars[bar % analysis.bars.length].chord, transpose);
  };

  const melody: NoteEvent[] = [];
  const chords: NoteEvent[] = [];
  const bass: NoteEvent[] = [];
  const intervals = SCALE_DEFINITIONS[scale].intervals;
  const tonic = 69 + ((rootPc(keyRoot) - 9 + 12) % 12);
  for (let bar = 0; bar < bars; bar++) {
    const chord = progressionForBar(bar);
    chords.push(...chordNotes(chord, bar, stepsPerBar, mode !== 'fiel'));
    const sourceBar = analysis.bars[bar % analysis.bars.length];
    const bassRoot = mode === 'fiel' && sourceBar.bassMidi !== null
      ? sourceBar.bassMidi + transpose
      : 36 + parseChordSymbol(chord).rootPc;
    bass.push(...bassNotes(bassRoot, bar, stepsPerBar));
    if (mode === 'transformado') {
      for (const item of genre.melodyPattern) {
        if (item.step >= stepsPerBar) continue;
        let midi = tonic + intervals[item.offset % intervals.length] + 12 * Math.floor(item.offset / intervals.length);
        if (midi > 84) midi -= 12;
        melody.push({
          id: makeNoteId('ml'), midi,
          startStep: bar * stepsPerBar + item.step,
          durationSteps: item.dur,
          velocity: item.vel ?? 0.8,
        });
      }
    } else {
      const motifBar = mode === 'inspirado' ? analysis.bars[bar % Math.min(2, analysis.bars.length)] : sourceBar;
      for (const note of motifBar.melody) {
        if (note.stepInBar >= stepsPerBar) continue;
        melody.push({
          id: makeNoteId('ml'),
          midi: clamp(note.midi + transpose, 48, 88),
          startStep: bar * stepsPerBar + note.stepInBar,
          durationSteps: Math.min(note.durationSteps, stepsPerBar - note.stepInBar),
          velocity: note.velocity,
        });
      }
      if (!motifBar.melody.length) {
        melody.push({ id: makeNoteId('ml'), midi: tonic, startStep: bar * stepsPerBar, durationSteps: 3.5, velocity: 0.75 });
      }
    }
  }

  const base = createProjectFromGenre(genre.id, {
    title: `${analysis.title} — ${mode === 'fiel' ? 'reconstruida' : mode === 'inspirado' ? 'nueva versión' : genre.name}`,
    bpm,
    keyRoot,
    scale,
    timeSignature,
    bars,
    mood: genre.mood,
    topic: `Rearmada por NEXO MUSIC INTELLIGENCE desde ${analysis.source}`,
  });
  const patternSource: Record<DrumVoiceId, number[]> = mode === 'fiel'
    ? analysis.drumPattern
    : mode === 'inspirado'
      ? { ...genre.drumPatterns, kick: analysis.drumPattern.kick.length ? analysis.drumPattern.kick : genre.drumPatterns.kick, snare: analysis.drumPattern.snare.length ? analysis.drumPattern.snare : genre.drumPatterns.snare }
      : genre.drumPatterns;
  const genericNames: Record<DrumVoiceId, string> = { kick: 'Bombo', snare: 'Caja', hihat: 'Hi-hat', clap: 'Palma', perc1: 'Percusión 1', perc2: 'Percusión 2' };
  const now = new Date().toISOString();
  const progression = Array.from({ length: Math.min(bars, 8) }, (_, bar) => progressionForBar(bar));
  return {
    ...base,
    id: `nexo-intelligence-${Date.now()}`,
    genreId: genre.id,
    genreLabel: genre.name,
    subgenre: genre.defaultSubgenre,
    bpm,
    keyRoot,
    scale,
    timeSignature,
    bars,
    chordProgression: progression,
    notes: { melody, chords, bass },
    drums: base.drums.map((track) => {
      const active = new Set((patternSource[track.id] || []).filter((s) => s < stepsPerBar));
      if (!active.size && track.id === 'kick') active.add(0);
      return {
        ...track,
        name: mode === 'fiel' ? genericNames[track.id] : genre.drumNames[track.id],
        steps: Array.from({ length: stepsPerBar }, (_, step) => ({ active: active.has(step), accent: active.has(step) && step % 4 === 0 })),
 
      };
    }),
    rhymingNotes: analysisSummary(analysis),
    createdAt: now,
    updatedAt: now,
  };
}

export function analysisSummary(analysis: MusicAnalysis): string {
  const chords = analysis.bars.map((b) => b.chord).join(' · ');
  const sections = analysis.sections.map((s) => `${s.label} (compases ${s.startBar}-${s.endBar})`).join(', ');
  const melodyCount = analysis.bars.reduce((sum, b) => sum + b.melody.length, 0);
  return [
    `NEXO MUSIC INTELLIGENCE — ${analysis.title}`,
    `Tempo: ${analysis.bpm} BPM · Compás: ${analysis.timeSignature} · Tonalidad: ${analysis.keyRoot} ${analysis.scale}`,
    `Confianza general: ${Math.round(analysis.overallConfidence * 100)}% · Energía: ${Math.round(analysis.energy * 100)}% · Timbre: ${analysis.brightness}`,
    `Acordes por compás: ${chords}`,
    `Melodía reconstruida: ${melodyCount} notas editables · Secciones: ${sections}`,
    `Géneros cercanos: ${analysis.genreSuggestions.map((g) => g.name).join(', ')}`,
    ...analysis.notes,
  ].join('\n');
}

export function melodyPreview(analysis: MusicAnalysis, limit = 24): string {
  return analysis.bars.flatMap((b) => b.melody.map((n) => midiToNoteName(n.midi))).slice(0, limit).join(' ');
}
