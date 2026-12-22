import type {
  DrumVoiceId,
  InstrumentTimbre,
  MasterEffects,
  TrackMixer,
} from '../types/music';
import { midiToFrequency } from '../data/theory';

export interface TimbreOption {
  id: InstrumentTimbre;
  name: string;
  description: string;
}

export const TIMBRE_OPTIONS: TimbreOption[] = [
  { id: 'synth_lead', name: 'Synth Lead', description: 'Brillante y presente para melodías principales.' },
  { id: 'electric_piano', name: 'Piano Eléctrico', description: 'Cálido y redondo, ideal para acordes.' },
  { id: 'warm_pad', name: 'Pad Atmosférico', description: 'Envolvente y suave para armonías largas.' },
  { id: 'pluck', name: 'Pluck Moderno', description: 'Ataque rápido para reguetón, pop y electrónica.' },
  { id: 'nylon_guitar', name: 'Guitarra / Oud', description: 'Cuerda pulsada con filtro cálido y expresivo.' },
  { id: 'marimba', name: 'Marimba / Kalimba', description: 'Madera percusiva para afrobeat e infantil.' },
  { id: 'brass', name: 'Metales / Brass', description: 'Cálido y con fuerza para salsa y merengue.' },
  { id: 'flute', name: 'Flauta / Viento', description: 'Suave y expresivo para jazz, cine y Bollywood.' },
  { id: 'fm_bell', name: 'Campana FM', description: 'Cristalina y nostálgica para lo-fi y hip hop.' },
  { id: 'organ', name: 'Órgano Skank', description: 'Armónico clásico para reggae, cumbia y rock.' },
  { id: 'deep_bass', name: 'Bajo Profundo', description: 'Sólido y limpio para sostener toda la mezcla.' },
  { id: 'acid_bass', name: 'Bajo Resonante', description: 'Con pegada para dembow, rock y electrónica.' },
];

// --- Registro de voces activas -------------------------------------------
// Antes, cada nota creaba nodos (envolvente, filtro, paneo...) que quedaban
// conectados al bus para siempre. Tras unos minutos había miles de nodos
// vivos: el navegador se frisaba, el sonido crujía (interferencia) y a
// veces dejaba de sonar. Ahora cada voz se desconecta al terminar, se
// puede silenciar de golpe al pausar/detener (sin colas que se solapen)
// y hay un tope de voces simultáneas.
interface ActiveVoice {
  ctx: BaseAudioContext;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  fade: GainNode;
  stopped: boolean;
}

const activeVoices = new Set<ActiveVoice>();
const MAX_ACTIVE_VOICES = 96;

function stopVoice(voice: ActiveVoice): void {
  if (voice.stopped) return;
  voice.stopped = true;
  const now = voice.ctx.currentTime;
  try {
    voice.fade.gain.cancelScheduledValues(now);
    voice.fade.gain.setValueAtTime(voice.fade.gain.value, now);
    voice.fade.gain.linearRampToValueAtTime(0, now + 0.04);
  } catch {
    // El contexto ya pudo cerrarse; no hay nada que silenciar.
  }
  voice.sources.forEach((source) => {
    try {
      source.stop(now + 0.06);
    } catch {
      // La fuente ya terminó.
    }
  });
}

/** Silencia de inmediato las voces que suenan o están programadas. */
export function stopAllVoices(ctx?: BaseAudioContext): void {
  Array.from(activeVoices).forEach((voice) => {
    if (!ctx || voice.ctx === ctx) stopVoice(voice);
  });
}

function trackVoice(
  ctx: BaseAudioContext,
  sources: AudioScheduledSourceNode[],
  nodes: AudioNode[],
  fade: GainNode
): void {
  const voice: ActiveVoice = { ctx, sources, nodes, fade, stopped: false };
  let remaining = sources.length;
  const cleanup = () => {
    nodes.forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // Ya estaba desconectado.
      }
    });
    activeVoices.delete(voice);
  };
  if (remaining === 0) {
    cleanup();
    return;
  }
  sources.forEach((source) => {
    source.onended = () => {
      remaining -= 1;
      if (remaining <= 0) cleanup();
    };
  });
  // La exportación offline programa todas las voces por adelantado: no debe
  // contar para el tope ni ser silenciada por stopAllVoices().
  if (typeof AudioContext !== 'undefined' && ctx instanceof AudioContext) {
    activeVoices.add(voice);
    while (activeVoices.size > MAX_ACTIVE_VOICES) {
      const oldest = activeVoices.values().next().value as
        | ActiveVoice
        | undefined;
      if (!oldest || oldest === voice) break;
      activeVoices.delete(oldest);
      stopVoice(oldest);
    }
  }
}

export function createImpulseResponse(
  ctx: BaseAudioContext,
  duration = 1.8,
  decay = 2.2
): AudioBuffer {
  const safeDuration = Math.max(0.4, Math.min(4.0, duration));
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * safeDuration);
  const impulse = ctx.createBuffer(2, length, rate);

  // La envolvente es igual en ambos canales: se calcula una sola vez para
  // no bloquear el hilo principal al mover el control de reverberación.
  const envelope = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    envelope[i] = Math.pow(1 - i / length, decay);
  }
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      channelData[i] = (Math.random() * 2 - 1) * envelope[i];
    }
  }
  return impulse;
}

export function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export interface FxBusNodes {
  input: GainNode;
  output: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filter: BiquadFilterNode;
  delay: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  reverb: ConvolverNode;
  reverbWet: GainNode;
  masterGain: GainNode;
  dryGain: GainNode;
}

export function createMasterFxBus(
  ctx: BaseAudioContext,
  effects: MasterEffects,
  bpm: number
): FxBusNodes {
  const input = ctx.createGain();
  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 120;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1200;
  eqMid.Q.value = 1.0;

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';
  eqHigh.frequency.value = 6000;

  const filter = ctx.createBiquadFilter();
  filter.type = effects.filterType;

  const dryGain = ctx.createGain();
  dryGain.gain.value = 1;

  const delay = ctx.createDelay(2.0);
  const delayFeedback = ctx.createGain();
  const delayWet = ctx.createGain();

  const reverb = ctx.createConvolver();
  reverb.buffer = createImpulseResponse(ctx, effects.reverbDecay, 2.2);
  const reverbWet = ctx.createGain();

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;

  const masterGain = ctx.createGain();

  // Main series chain
  input.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(filter);

  // Dry path
  filter.connect(dryGain);
  dryGain.connect(compressor);

  // Delay send
  filter.connect(delay);
  delay.connect(delayFeedback);
  delayFeedback.connect(delay);
  delay.connect(delayWet);
  delayWet.connect(compressor);

  // Reverb send
  filter.connect(reverb);
  reverb.connect(reverbWet);
  reverbWet.connect(compressor);

  compressor.connect(masterGain);

  const bus: FxBusNodes = {
    input,
    output: masterGain,
    eqLow,
    eqMid,
    eqHigh,
    filter,
    delay,
    delayFeedback,
    delayWet,
    reverb,
    reverbWet,
    masterGain,
    dryGain,
  };

  applyMasterEffects(bus, effects, bpm, ctx.currentTime);
  return bus;
}

export function applyMasterEffects(
  bus: FxBusNodes,
  effects: MasterEffects,
  bpm: number,
  now: number
): void {
  const safeBpm = Math.max(40, Math.min(240, bpm || 120));
  const beatSec = 60 / safeBpm;
  const delaySec = Math.max(0.05, Math.min(1.8, beatSec * effects.delayTimeBeats));

  bus.eqLow.gain.setTargetAtTime(effects.eqLow, now, 0.02);
  bus.eqMid.gain.setTargetAtTime(effects.eqMid, now, 0.02);
  bus.eqHigh.gain.setTargetAtTime(effects.eqHigh, now, 0.02);

  bus.filter.type = effects.filterType;
  bus.filter.frequency.setTargetAtTime(
    Math.max(120, Math.min(19000, effects.filterFrequency)),
    now,
    0.02
  );
  bus.filter.Q.setTargetAtTime(Math.max(0.4, Math.min(12, effects.filterQ)), now, 0.02);

  bus.delay.delayTime.setTargetAtTime(delaySec, now, 0.04);
  bus.delayFeedback.gain.setTargetAtTime(
    Math.max(0, Math.min(0.75, effects.delayFeedback)),
    now,
    0.02
  );
  bus.delayWet.gain.setTargetAtTime(Math.max(0, Math.min(0.85, effects.delayMix)), now, 0.02);

  bus.reverbWet.gain.setTargetAtTime(Math.max(0, Math.min(0.9, effects.reverbMix)), now, 0.02);
  bus.masterGain.gain.setTargetAtTime(
    Math.max(0, Math.min(1.2, effects.masterVolume)),
    now,
    0.02
  );
}

export function triggerMelodicVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  startTime: number,
  durationSec: number,
  velocity: number,
  mixer: TrackMixer
): void {
  const shiftedMidi = Math.max(20, Math.min(108, midi + mixer.octaveShift * 12));
  const freq = midiToFrequency(shiftedMidi);
  const safeDur = Math.max(0.06, durationSec * mixer.durationScale);
  // Ataque acotado a la nota: si superaba su duración, la envolvente
  // quedaba fuera de orden y producía clics.
  const attack = Math.min(safeDur * 0.5, Math.max(0.004, mixer.attack));
  const release = Math.max(0.03, mixer.release);
  const endTime = startTime + safeDur + release;
  const amp = Math.max(0.001, Math.min(0.85, velocity * mixer.volume * 0.34));

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + attack);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp * 0.65), startTime + Math.min(safeDur, attack + 0.12));
  env.gain.setValueAtTime(Math.max(0.0001, amp * 0.65), startTime + safeDur);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, mixer.pan)), startTime);

  const fade = ctx.createGain();
  filter.connect(env);
  env.connect(panner);
  panner.connect(fade);
  fade.connect(destination);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const subGain = ctx.createGain();

  const stopAt = endTime + 0.03;

  switch (mixer.timbre) {
    case 'electric_piano':
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      subGain.gain.setValueAtTime(0.22, startTime);
      subGain.gain.exponentialRampToValueAtTime(0.02, startTime + safeDur * 0.8);
      filter.frequency.setValueAtTime(Math.min(5200, freq * 6), startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'warm_pad':
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc1.detune.setValueAtTime(-6, startTime);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, startTime);
      osc2.detune.setValueAtTime(6, startTime);
      subGain.gain.setValueAtTime(0.45, startTime);
      filter.frequency.setValueAtTime(Math.min(2200, freq * 4), startTime);
      filter.Q.setValueAtTime(1.1, startTime);
      osc1.connect(subGain);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'pluck':
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, startTime);
      osc2.detune.setValueAtTime(5, startTime);
      subGain.gain.setValueAtTime(0.55, startTime);
      filter.frequency.setValueAtTime(Math.min(7000, freq * 10), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.5), startTime + Math.min(0.28, safeDur));
      filter.Q.setValueAtTime(2.0, startTime);
      osc1.connect(subGain);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'nylon_guitar':
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, startTime);
      subGain.gain.setValueAtTime(0.32, startTime);
      filter.frequency.setValueAtTime(Math.min(4200, freq * 7), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.8), startTime + 0.35);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'marimba':
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 4, startTime);
      subGain.gain.setValueAtTime(0.25, startTime);
      subGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.09);
      filter.frequency.setValueAtTime(Math.min(6000, freq * 8), startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'brass':
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, startTime);
      osc2.detune.setValueAtTime(7, startTime);
      subGain.gain.setValueAtTime(0.5, startTime);
      filter.frequency.setValueAtTime(Math.max(400, freq * 1.4), startTime);
      filter.frequency.linearRampToValueAtTime(Math.min(4800, freq * 6.5), startTime + Math.min(0.12, attack + 0.08));
      filter.Q.setValueAtTime(1.5, startTime);
      osc1.connect(subGain);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'flute':
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      subGain.gain.setValueAtTime(0.12, startTime);
      filter.frequency.setValueAtTime(Math.min(3600, freq * 4), startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'fm_bell': {
      const modGain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 3.01, startTime);
      modGain.gain.setValueAtTime(freq * 1.8, startTime);
      modGain.gain.exponentialRampToValueAtTime(1, startTime + Math.min(0.45, safeDur));
      osc2.connect(modGain);
      modGain.connect(osc1.frequency);
      filter.frequency.setValueAtTime(7500, startTime);
      osc1.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;
    }

    case 'organ':
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      subGain.gain.setValueAtTime(0.16, startTime);
      filter.frequency.setValueAtTime(Math.min(4400, freq * 6), startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'deep_bass':
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, startTime);
      subGain.gain.setValueAtTime(0.35, startTime);
      filter.frequency.setValueAtTime(Math.min(950, freq * 4.5), startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;

    case 'acid_bass':
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      filter.frequency.setValueAtTime(Math.min(2600, freq * 9), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.6), startTime + Math.min(0.24, safeDur));
      filter.Q.setValueAtTime(4.8, startTime);
      osc1.connect(filter);
      osc1.start(startTime);
      osc1.stop(stopAt);
      trackVoice(
        ctx,
        [osc1],
        [osc1, osc2, subGain, filter, env, panner, fade],
        fade
      );
      return;

    case 'synth_lead':
    default:
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 1.004, startTime);
      subGain.gain.setValueAtTime(0.26, startTime);
      filter.frequency.setValueAtTime(Math.min(5800, freq * 7), startTime);
      filter.Q.setValueAtTime(1.6, startTime);
      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;
  }
  trackVoice(
    ctx,
    [osc1, osc2],
    [osc1, osc2, subGain, filter, env, panner, fade],
    fade
  );
}

export function triggerDrumVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  voiceId: DrumVoiceId,
  startTime: number,
  volume: number,
  pitchMultiplier: number,
  accent: boolean,
  noiseBuffer: AudioBuffer,
  pan = 0
): void {
  const safeVol = Math.max(0.001, Math.min(1, volume * (accent ? 1.18 : 0.85)));
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), startTime);
  const fade = ctx.createGain();
  panner.connect(fade);
  fade.connect(destination);

  switch (voiceId) {
    case 'kick': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150 * pitchMultiplier, startTime);
      osc.frequency.exponentialRampToValueAtTime(44 * pitchMultiplier, startTime + 0.14);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(safeVol * 0.9, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.32);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(startTime);
      osc.stop(startTime + 0.35);
      trackVoice(ctx, [osc], [osc, gain, panner, fade], fade);
      break;
    }

    case 'snare': {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1100 * pitchMultiplier, startTime);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, startTime);
      nGain.gain.exponentialRampToValueAtTime(safeVol * 0.52, startTime + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(panner);
      noise.start(startTime);
      noise.stop(startTime + 0.2);

      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190 * pitchMultiplier, startTime);
      osc.frequency.exponentialRampToValueAtTime(95 * pitchMultiplier, startTime + 0.08);
      oGain.gain.setValueAtTime(0.0001, startTime);
      oGain.gain.exponentialRampToValueAtTime(safeVol * 0.45, startTime + 0.003);
      oGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);
      osc.connect(oGain);
      oGain.connect(panner);
      osc.start(startTime);
      osc.stop(startTime + 0.13);
      trackVoice(
        ctx,
        [noise, osc],
        [noise, filter, nGain, osc, oGain, panner, fade],
        fade
      );
      break;
    }

    case 'hihat': {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6500 * pitchMultiplier, startTime);
      const gain = ctx.createGain();
      const decay = accent ? 0.11 : 0.055;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(safeVol * 0.28, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(panner);
      noise.start(startTime);
      noise.stop(startTime + decay + 0.02);
      trackVoice(ctx, [noise], [noise, hp, gain, panner, fade], fade);
      break;
    }

    case 'clap': {
      const clapSources: AudioScheduledSourceNode[] = [];
      const clapNodes: AudioNode[] = [panner, fade];
      [0, 0.014, 0.028].forEach((offset, idx) => {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400 * pitchMultiplier, startTime + offset);
        bp.Q.setValueAtTime(1.8, startTime + offset);
        const gain = ctx.createGain();
        const peak = idx === 2 ? safeVol * 0.48 : safeVol * 0.28;
        gain.gain.setValueAtTime(0.0001, startTime + offset);
        gain.gain.exponentialRampToValueAtTime(peak, startTime + offset + 0.003);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          startTime + offset + (idx === 2 ? 0.16 : 0.04)
        );
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(panner);
        noise.start(startTime + offset);
        noise.stop(startTime + offset + 0.18);
        clapSources.push(noise);
        clapNodes.push(noise, bp, gain);
      });
      trackVoice(ctx, clapSources, clapNodes, fade);
      break;
    }

    case 'perc1': {
      // Conga / tambora / bongo body
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280 * pitchMultiplier, startTime);
      osc.frequency.exponentialRampToValueAtTime(145 * pitchMultiplier, startTime + 0.13);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(safeVol * 0.62, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.19);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(startTime);
      osc.stop(startTime + 0.21);
      trackVoice(ctx, [osc], [osc, gain, panner, fade], fade);
      break;
    }

    case 'perc2': {
      // Cowbell / rim / clave / woodblock
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc1.type = 'square';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(760 * pitchMultiplier, startTime);
      osc2.frequency.setValueAtTime(520 * pitchMultiplier, startTime);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 * pitchMultiplier, startTime);
      bp.Q.setValueAtTime(2.5, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(safeVol * 0.34, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
      osc1.connect(bp);
      osc2.connect(bp);
      bp.connect(gain);
      gain.connect(panner);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + 0.11);
      osc2.stop(startTime + 0.11);
      trackVoice(
        ctx,
        [osc1, osc2],
        [osc1, osc2, bp, gain, panner, fade],
        fade
      );
      break;
    }
  }
}

export function triggerMetronomeClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  isDownbeat: boolean
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(isDownbeat ? 1280 : 880, startTime);
  const fade = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(
    isDownbeat ? 0.24 : 0.14,
    startTime + 0.003
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
  osc.connect(gain);
  gain.connect(fade);
  fade.connect(destination);
  osc.start(startTime);
  osc.stop(startTime + 0.055);
  trackVoice(ctx, [osc], [osc, gain, fade], fade);
}
