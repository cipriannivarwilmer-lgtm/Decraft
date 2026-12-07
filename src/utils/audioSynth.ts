// Lightweight Web Audio API synthesizer for timeline background music clips

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private intervalId: number | null = null;
  private step = 0;
  private activePreset: 'ambient' | 'lofi' | 'spark' | null = null;

  private ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0.08;
      this.gainNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setVolume(volumePercent: number, muted: boolean) {
    if (!this.gainNode || !this.ctx) return;
    const normalized = muted ? 0 : Math.max(0, Math.min(1, volumePercent / 100));
    this.gainNode.gain.setTargetAtTime(normalized * 0.12, this.ctx.currentTime, 0.04);
  }

  start(preset: 'ambient' | 'lofi' | 'spark', volumePercent: number, muted: boolean) {
    if (this.activePreset === preset && this.intervalId !== null) {
      this.setVolume(volumePercent, muted);
      return;
    }
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.gainNode) return;

    this.activePreset = preset;
    this.setVolume(volumePercent, muted);

    const scales: Record<'ambient' | 'lofi' | 'spark', number[]> = {
      ambient: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63],
      lofi: [220.0, 261.63, 329.63, 349.23, 329.63, 293.66],
      spark: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0],
    };

    const playNote = () => {
      if (!this.ctx || !this.gainNode) return;
      const notes = scales[preset];
      const freq = notes[this.step % notes.length]!;
      this.step += 1;

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = preset === 'lofi' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      env.gain.setValueAtTime(0.001, this.ctx.currentTime);
      env.gain.exponentialRampToValueAtTime(0.7, this.ctx.currentTime + 0.08);
      env.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.65);

      osc.connect(env);
      env.connect(this.gainNode);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.7);
    };

    playNote();
    this.intervalId = window.setInterval(playNote, 680);
  }

  stop() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.activePreset = null;
  }
}

export const ambientAudio = new AmbientAudioEngine();
