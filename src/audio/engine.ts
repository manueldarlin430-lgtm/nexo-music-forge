import type { MelodicTrackId, MusicProject, TrackId } from '../types/music';
import { getStepDurationSeconds, getStepsPerBar } from '../data/theory';
import {
  applyMasterEffects,
  createImpulseResponse,
  createMasterFxBus,
  createNoiseBuffer,
  triggerDrumVoice,
  triggerMelodicVoice,
  triggerMetronomeClick,
  type FxBusNodes,
} from './synthVoices';

export interface TransportSnapshot {
  isPlaying: boolean;
  currentStep: number;
  totalSteps: number;
  progress: number; // 0..1
  elapsedSeconds: number;
  totalSeconds: number;
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private fxBus: FxBusNodes | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastReverbDecay = 1.8;

  private project: MusicProject | null = null;
  private loop = true;
  private metronome = false;
  private isPlaying = false;
  private currentStep = 0;
  private nextStepTime = 0;
  private schedulerTimer: number | null = null;
  private onProgress: ((snap: TransportSnapshot) => void) | null = null;
  private onEnded: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      this.noiseBuffer = createNoiseBuffer(this.ctx, 1.0);
    }
    if (!this.fxBus && this.project) {
      this.fxBus = createMasterFxBus(this.ctx, this.project.effects, this.project.bpm);
      this.fxBus.output.connect(this.ctx.destination);
      this.lastReverbDecay = this.project.effects.reverbDecay;
    }
    return this.ctx;
  }

  public setCallbacks(
    onProgress: (snap: TransportSnapshot) => void,
    onEnded?: () => void
  ): void {
    this.onProgress = onProgress;
    this.onEnded = onEnded ?? null;
  }

  public updateProject(project: MusicProject): void {
    this.project = project;
    if (this.ctx && this.fxBus) {
      if (Math.abs(project.effects.reverbDecay - this.lastReverbDecay) > 0.15) {
        this.fxBus.reverb.buffer = createImpulseResponse(this.ctx, project.effects.reverbDecay, 2.2);
        this.lastReverbDecay = project.effects.reverbDecay;
      }
      applyMasterEffects(this.fxBus, project.effects, project.bpm, this.ctx.currentTime);
    }
  }

  public setLoop(loop: boolean): void {
    this.loop = loop;
  }

  public setMetronome(enabled: boolean): void {
    this.metronome = enabled;
  }

  public previewNote(trackId: MelodicTrackId, midi: number, durationSec = 0.45): void {
    if (!this.project) return;
    const ctx = this.ensureContext();
    if (!this.fxBus) return;
    const mixer = this.project.mixer[trackId];
    triggerMelodicVoice(ctx, this.fxBus.input, midi, ctx.currentTime + 0.005, durationSec, 0.82, {
      ...mixer,
      volume: Math.max(0.45, mixer.volume),
    });
  }

  public previewDrum(voiceId: MusicProject['drums'][number]['id'], accent = false): void {
    if (!this.project) return;
    const ctx = this.ensureContext();
    if (!this.fxBus || !this.noiseBuffer) return;
    const track = this.project.drums.find((d) => d.id === voiceId);
    if (!track) return;
    triggerDrumVoice(
      ctx,
      this.fxBus.input,
      voiceId,
      ctx.currentTime + 0.005,
      Math.max(0.5, track.volume),
      track.pitch,
      accent,
      this.noiseBuffer
    );
  }

  public previewChord(midis: number[], trackId: MelodicTrackId = 'chords'): void {
    if (!this.project) return;
    const ctx = this.ensureContext();
    if (!this.fxBus) return;
    const mixer = this.project.mixer[trackId];
    midis.forEach((midi, i) => {
      triggerMelodicVoice(
        ctx,
        this.fxBus!.input,
        midi,
        ctx.currentTime + 0.005 + i * 0.025,
        0.75,
        0.68,
        { ...mixer, volume: Math.max(0.45, mixer.volume) }
      );
    });
  }

  public play(): void {
    if (!this.project) return;
    const ctx = this.ensureContext();
    if (this.isPlaying) return;

    this.isPlaying = true;
    const totalSteps = this.getTotalSteps();
    if (this.currentStep >= totalSteps) {
      this.currentStep = 0;
    }
    this.nextStepTime = ctx.currentTime + 0.05;
    this.emitProgress();

    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
    }
    this.schedulerTimer = window.setInterval(() => this.scheduler(), 25);
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.emitProgress();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.currentStep = 0;
    this.emitProgress();
  }

  public seekToStep(step: number): void {
    const totalSteps = this.getTotalSteps();
    this.currentStep = Math.max(0, Math.min(totalSteps - 1, Math.floor(step)));
    if (this.ctx && this.isPlaying) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }
    this.emitProgress();
  }

  private getTotalSteps(): number {
    if (!this.project) return 64;
    return this.project.bars * getStepsPerBar(this.project.timeSignature);
  }

  private isTrackAudible(trackId: TrackId): boolean {
    if (!this.project) return false;
    const anySolo = (['melody', 'chords', 'bass', 'drums'] as TrackId[]).some(
      (id) => this.project!.mixer[id].solo
    );
    if (anySolo) {
      return this.project.mixer[trackId].solo;
    }
    return !this.project.mixer[trackId].muted;
  }

  private scheduler(): void {
    if (!this.isPlaying || !this.ctx || !this.fxBus || !this.project) return;
    const lookahead = 0.12;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      const totalSteps = this.getTotalSteps();
      if (this.currentStep >= totalSteps) {
        if (this.loop) {
          this.currentStep = 0;
        } else {
          this.stop();
          this.onEnded?.();
          return;
        }
      }

      this.scheduleStep(this.currentStep, this.nextStepTime);
      const stepDuration = getStepDurationSeconds(
        this.project.bpm,
        this.project.timeSignature
      );
      this.emitProgress();
      this.nextStepTime += stepDuration;
      this.currentStep += 1;
    }
  }

  private scheduleStep(stepIndex: number, time: number): void {
    const project = this.project;
    if (!project || !this.ctx || !this.fxBus || !this.noiseBuffer) return;

    const stepsPerBar = getStepsPerBar(project.timeSignature);
    const stepDuration = getStepDurationSeconds(project.bpm, project.timeSignature);
    const stepInBar = stepIndex % stepsPerBar;

    // Metronome
    if (this.metronome) {
      const beatInterval = project.timeSignature === '6/8' ? 2 : 4;
      if (stepInBar % beatInterval === 0) {
        triggerMetronomeClick(this.ctx, this.ctx.destination, time, stepInBar === 0);
      }
    }

    // Melodic tracks
    (['melody', 'chords', 'bass'] as MelodicTrackId[]).forEach((trackId) => {
      if (!this.isTrackAudible(trackId)) return;
      const mixer = project.mixer[trackId];
      const trackNotes = project.notes[trackId];
      for (let i = 0; i < trackNotes.length; i++) {
        const note = trackNotes[i];
        // Trigger if startStep falls in this step bucket
        const noteBucket = Math.floor(note.startStep);
        if (noteBucket === stepIndex) {
          const offset = (note.startStep - noteBucket) * stepDuration;
          triggerMelodicVoice(
            this.ctx!,
            this.fxBus!.input,
            note.midi,
            time + offset,
            note.durationSteps * stepDuration,
            note.velocity,
            mixer
          );
        }
      }
    });

    // Drum track
    if (this.isTrackAudible('drums')) {
      const drumsMixer = project.mixer.drums;
      project.drums.forEach((drumTrack) => {
        if (drumTrack.muted) return;
        const stepObj = drumTrack.steps[stepInBar % drumTrack.steps.length];
        if (stepObj?.active) {
          triggerDrumVoice(
            this.ctx!,
            this.fxBus!.input,
            drumTrack.id,
            time,
            drumTrack.volume * drumsMixer.volume,
            drumTrack.pitch,
            stepObj.accent,
            this.noiseBuffer!,
            drumsMixer.pan
          );
        }
      });
    }
  }

  private emitProgress(): void {
    if (!this.onProgress || !this.project) return;
    const totalSteps = this.getTotalSteps();
    const stepDuration = getStepDurationSeconds(
      this.project.bpm,
      this.project.timeSignature
    );
    const displayStep = this.isPlaying
      ? Math.max(0, Math.min(totalSteps - 1, this.currentStep))
      : Math.max(0, Math.min(totalSteps, this.currentStep));
    this.onProgress({
      isPlaying: this.isPlaying,
      currentStep: displayStep,
      totalSteps,
      progress: totalSteps > 0 ? displayStep / totalSteps : 0,
      elapsedSeconds: displayStep * stepDuration,
      totalSeconds: totalSteps * stepDuration,
    });
  }
}

export const audioEngine = new StudioAudioEngine();
