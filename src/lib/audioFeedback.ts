/**
 * Audio & Indonesian voice coaching helper for classroom PID & laptop usage.
 * Includes realistic synthesized volleyball contact thump and coaching cooldown.
 */
export class AudioCoach {
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private audioCtx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  speak(text: string, enabled: boolean, force = false) {
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = Date.now();
    const minCooldown = force ? 900 : text === this.lastSpokenText ? 4800 : 3200;
    if (now - this.lastSpokenAt < minCooldown) return;

    this.lastSpokenText = text;
    this.lastSpokenAt = now;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.rate = 1.05;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) {
        utterance.voice = idVoice;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors in restricted browsers
    }
  }

  /**
   * Realistic leather volleyball contact pop/thump using a short pitched sine sweep.
   */
  playBallHit(quality: 'ideal' | 'weak' | 'miss', enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      if (quality === 'miss') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
        return;
      }

      // Volleyball "thump" body
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(quality === 'ideal' ? 240 : 180, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.09);
      gain.gain.setValueAtTime(quality === 'ideal' ? 0.28 : 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);

      // Clean bright ping for ideal contact
      if (quality === 'ideal') {
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(660, now + 0.03);
        chime.frequency.exponentialRampToValueAtTime(880, now + 0.12);
        cg.gain.setValueAtTime(0.001, now + 0.03);
        cg.gain.exponentialRampToValueAtTime(0.1, now + 0.05);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        chime.connect(cg);
        cg.connect(ctx.destination);
        chime.start(now + 0.03);
        chime.stop(now + 0.22);
      }
    } catch {
      // ignore autoplay blocks
    }
  }

  chimeSuccess(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [587.33, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.001, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.24);
      });
    } catch {
      // ignore autoplay blocks
    }
  }

  stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // noop
      }
    }
  }
}
