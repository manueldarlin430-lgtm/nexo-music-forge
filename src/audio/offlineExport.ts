import type { MelodicTrackId, MusicProject, TrackId } from '../types/music';
import { getStepDurationSeconds, getStepsPerBar } from '../data/theory';
import {
  createMasterFxBus,
  createNoiseBuffer,
  triggerDrumVoice,
  triggerMelodicVoice,
} from './synthVoices';
import { scheduleChoirOffline } from './choir';

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderProjectToWav(
  project: MusicProject,
  loops = 1,
  includeTracks?: Record<TrackId, boolean>
): Promise<{ blob: Blob; durationSeconds: number }> {
  const sampleRate = 44100;
  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const stepDuration = getStepDurationSeconds(project.bpm, project.timeSignature);
  const totalSteps = project.bars * stepsPerBar * Math.max(1, loops);
  const tailSeconds = Math.max(1.2, project.effects.reverbDecay * 0.8);
  const durationSeconds = totalSteps * stepDuration + tailSeconds;

  const offlineCtx = new OfflineAudioContext(
    2,
    Math.ceil(durationSeconds * sampleRate),
    sampleRate
  );
  const fxBus = createMasterFxBus(offlineCtx, project.effects, project.bpm);
  fxBus.output.connect(offlineCtx.destination);
  const noiseBuffer = createNoiseBuffer(offlineCtx, 1.0);

  const anySolo = (['melody', 'chords', 'bass', 'drums'] as TrackId[]).some(
    (id) => project.mixer[id].solo
  );

  const shouldPlay = (id: TrackId): boolean => {
    if (includeTracks && !includeTracks[id]) return false;
    if (anySolo) return project.mixer[id].solo;
    return !project.mixer[id].muted;
  };

  const cycleSteps = project.bars * stepsPerBar;

  for (let loopIdx = 0; loopIdx < Math.max(1, loops); loopIdx++) {
    const loopOffset = loopIdx * cycleSteps * stepDuration;

    // Melodic tracks
    (['melody', 'chords', 'bass'] as MelodicTrackId[]).forEach((trackId) => {
      if (!shouldPlay(trackId)) return;
      const mixer = project.mixer[trackId];
      project.notes[trackId].forEach((note) => {
        if (note.startStep >= cycleSteps) return;
        const startTime = loopOffset + note.startStep * stepDuration + 0.02;
        triggerMelodicVoice(
          offlineCtx,
          fxBus.input,
          note.midi,
          startTime,
          note.durationSteps * stepDuration,
          note.velocity,
          mixer
        );
      });
    });

    // Drums
    if (shouldPlay('drums')) {
      const drumsMixer = project.mixer.drums;
      for (let step = 0; step < cycleSteps; step++) {
        const stepInBar = step % stepsPerBar;
        const startTime = loopOffset + step * stepDuration + 0.02;
        project.drums.forEach((drumTrack) => {
          if (drumTrack.muted) return;
          const stepObj = drumTrack.steps[stepInBar % drumTrack.steps.length];
          if (stepObj?.active) {
            triggerDrumVoice(
              offlineCtx,
              fxBus.input,
              drumTrack.id,
              startTime,
              drumTrack.volume * drumsMixer.volume,
              drumTrack.pitch,
              stepObj.accent,
              noiseBuffer,
              drumsMixer.pan
            );
          }
        });
      }
    }
  }

scheduleChoirOffline(offlineCtx, fxBus.input, project, stepDuration, cycleSteps, loops);
  const rendered = await offlineCtx.startRendering();
  const blob = audioBufferToWavBlob(rendered);
  return { blob, durationSeconds };
}
