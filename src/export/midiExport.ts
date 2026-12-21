import type { DrumVoiceId, MelodicTrackId, MusicProject, TrackId } from '../types/music';
import { getStepsPerBar } from '../data/theory';

function encodeVLQ(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function uint32BE(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function uint16BE(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function strBytes(s: string): number[] {
  return Array.from(s).map((c) => c.charCodeAt(0) & 0x7f);
}

interface MidiRawEvent {
  tick: number;
  order: number;
  bytes: number[];
}

function buildTrackChunk(events: MidiRawEvent[], trackName: string): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data: number[] = [];

  // Track name meta event
  const nameBytes = strBytes(trackName);
  data.push(0x00, 0xff, 0x03, ...encodeVLQ(nameBytes.length), ...nameBytes);

  let lastTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, Math.round(ev.tick - lastTick));
    data.push(...encodeVLQ(delta), ...ev.bytes);
    lastTick = Math.round(ev.tick);
  }

  // End of track
  data.push(0x00, 0xff, 0x2f, 0x00);

  return [...strBytes('MTrk'), ...uint32BE(data.length), ...data];
}

const DRUM_GM_MAP: Record<DrumVoiceId, number> = {
  kick: 36, // Bass Drum 1
  snare: 38, // Acoustic Snare
  hihat: 42, // Closed Hi-Hat
  clap: 39, // Hand Clap
  perc1: 63, // Open Hi Conga
  perc2: 56, // Cowbell
};

export function exportProjectToMidiBlob(
  project: MusicProject,
  includeTracks?: Record<TrackId, boolean>
): Blob {
  const ticksPerQuarter = 480;
  const ticksPerStep = ticksPerQuarter / 4; // 16th note = 120 ticks
  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const totalSteps = project.bars * stepsPerBar;

  const tracksData: number[][] = [];

  // Track 0: Tempo & Time Signature
  const microsecondsPerQuarter = Math.round(60_000_000 / Math.max(40, Math.min(240, project.bpm)));
  const [numStr, denStr] = project.timeSignature.split('/');
  const numerator = Number(numStr) || 4;
  const denominatorPow = Math.log2(Number(denStr) || 4);
  const tempoEvents: MidiRawEvent[] = [
    {
      tick: 0,
      order: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (microsecondsPerQuarter >>> 16) & 0xff,
        (microsecondsPerQuarter >>> 8) & 0xff,
        microsecondsPerQuarter & 0xff,
      ],
    },
    {
      tick: 0,
      order: 1,
      bytes: [0xff, 0x58, 0x04, numerator, denominatorPow, 24, 8],
    },
  ];
  tracksData.push(buildTrackChunk(tempoEvents, project.title || 'NEXO Tempo'));

  const channelMap: Record<MelodicTrackId, number> = {
    melody: 0,
    chords: 1,
    bass: 2,
  };

  (['melody', 'chords', 'bass'] as MelodicTrackId[]).forEach((trackId) => {
    if (includeTracks && !includeTracks[trackId]) return;
    const ch = channelMap[trackId];
    const octaveShift = project.mixer[trackId].octaveShift * 12;
    const events: MidiRawEvent[] = [];

    project.notes[trackId].forEach((note) => {
      if (note.startStep >= totalSteps) return;
      const midi = Math.max(0, Math.min(127, note.midi + octaveShift));
      const vel = Math.max(15, Math.min(127, Math.round(note.velocity * 110)));
      const startTick = note.startStep * ticksPerStep;
      const endTick = Math.min(
        totalSteps * ticksPerStep,
        (note.startStep + Math.max(0.25, note.durationSteps)) * ticksPerStep
      );
      events.push({ tick: startTick, order: 2, bytes: [0x90 | ch, midi, vel] });
      events.push({ tick: endTick, order: 1, bytes: [0x80 | ch, midi, 0] });
    });

    tracksData.push(buildTrackChunk(events, project.mixer[trackId].name));
  });

  if (!includeTracks || includeTracks.drums) {
    const drumEvents: MidiRawEvent[] = [];
    for (let step = 0; step < totalSteps; step++) {
      const stepInBar = step % stepsPerBar;
      const startTick = step * ticksPerStep;
      project.drums.forEach((drumTrack) => {
        if (drumTrack.muted) return;
        const st = drumTrack.steps[stepInBar % drumTrack.steps.length];
        if (st?.active) {
          const noteNum = DRUM_GM_MAP[drumTrack.id] ?? 36;
          const vel = Math.max(
            30,
            Math.min(127, Math.round(drumTrack.volume * (st.accent ? 118 : 88)))
          );
          drumEvents.push({ tick: startTick, order: 2, bytes: [0x99, noteNum, vel] });
          drumEvents.push({ tick: startTick + ticksPerStep * 0.5, order: 1, bytes: [0x89, noteNum, 0] });
        }
      });
    }
    tracksData.push(buildTrackChunk(drumEvents, 'Percusion'));
  }

  const header = [
    ...strBytes('MThd'),
    ...uint32BE(6),
    ...uint16BE(1), // format 1
    ...uint16BE(tracksData.length),
    ...uint16BE(ticksPerQuarter),
  ];

  const allBytes = new Uint8Array([...header, ...tracksData.flat()]);
  return new Blob([allBytes], { type: 'audio/midi' });
}
