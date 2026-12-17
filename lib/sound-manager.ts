/**
 * Web Audio API 기반 레트로 8비트/픽셀 효과음 매니저
 * 외부 오디오 파일 없이 브라우저 내장 AudioContext로 모든 효과음을 합성합니다.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastClackTime = 0;
  private eerieNodes: {
    stop: () => void;
  } | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopEerieBgm();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * 0. SPIN 버튼 클릭 시 맑고 경쾌한 아케이드 차임벨 '띠-롱!' 소리
   */
  public playSpinStart(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 첫 음 (C6: 1046.5Hz, 0.08초 감쇠)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(1046.5, now);
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.09);

    // 두 번째 음 (G6: 1567.98Hz, 0.06초 뒤 겹쳐서 0.18초 감쇠)
    const start2 = now + 0.06;
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(1567.98, start2);
    gain2.gain.setValueAtTime(0.22, start2);
    gain2.gain.exponentialRampToValueAtTime(0.001, start2 + 0.18);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(start2);
    osc2.stop(start2 + 0.19);
  }

  /**
   * 1. 동전 투입 소리 (짤그락): 1200Hz -> 1800Hz -> 2400Hz 짧은 금속성 톤
   */
  public playCoinInsert(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const freqs = [1200, 1800, 2400];
    const now = ctx.currentTime;

    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.07);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.075);
    });
  }

  /**
   * 2-1. 룰렛 회전 중 짧은 틱틱 소리
   */
  public playSpinTick(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "square";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.025);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.035);
  }

  /**
   * 2-2. 각 열이 멈출 때 묵직한 낮은 톤의 '탁!' 소리
   */
  public playReelStop(colIndex = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    const baseFreq = 160 + colIndex * 18;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * 3. 먹는 소리 (마인크래프트 '칵-칵-칵!' 느낌):
   * White Noise 버퍼 + Bandpass 필터로 0.06초 파열음을 0.1초 간격 3회 재생
   * comboIndex가 올라갈수록 피치가 조금씩 상승합니다.
   */
  public playEat(comboIndex = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const sampleRate = ctx.sampleRate;
    const burstDuration = 0.06;
    const bufferSize = Math.floor(sampleRate * burstDuration);
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const pitchBoost = Math.min(comboIndex, 6) * 220;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1100 + pitchBoost + i * 180, start);
      filter.Q.setValueAtTime(2.2, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + burstDuration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      source.start(start);
      source.stop(start + burstDuration);
    }
  }

  /**
   * 3-2. 술 마시는 소리 ('꿀꺽-꿀꺽-꿀꺽' 액체 넘김 사운드 3회):
   * 낮은 음역에서 위로 말려 올라가는 사인파 피치 스윕으로 3번 재생
   */
  public playGulp(comboIndex = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const pitchBoost = Math.min(comboIndex, 5) * 35;
    const now = ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      const baseLow = 170 + i * 20 + pitchBoost;
      const peakHigh = 430 + i * 35 + pitchBoost;

      // 꿀-꺽! 하는 목넘김 피치 곡선
      osc.frequency.setValueAtTime(baseLow, start);
      osc.frequency.exponentialRampToValueAtTime(peakHigh, start + 0.045);
      osc.frequency.exponentialRampToValueAtTime(baseLow * 1.15, start + 0.095);

      gain.gain.setValueAtTime(0.01, start);
      gain.gain.linearRampToValueAtTime(0.26, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.105);
    }
  }

  /**
   * 3-2b. 토끼가 당근을 먹는 소리 ('아삭-아삭-아삭' 경쾌한 파열음 3회):
   * 고역대 Bandpass(2400Hz~3200Hz) 화이트 노이즈로 바삭한 식감 구현
   */
  public playCrunch(comboIndex = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const sampleRate = ctx.sampleRate;
    const burstDuration = 0.05;
    const bufferSize = Math.floor(sampleRate * burstDuration);
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const pitchBoost = Math.min(comboIndex, 5) * 180;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.11;
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2500 + pitchBoost + i * 240, start);
      filter.Q.setValueAtTime(1.6, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, start);
      gain.gain.exponentialRampToValueAtTime(0.005, start + burstDuration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      source.start(start);
      source.stop(start + burstDuration);
    }
  }

  /**
   * 3-3. 보물상자 열기 소리: 짧은 금속 '찰칵!' 후 C6 -> E6 -> G6 -> C7 아르페지오
   */
  public playChestOpen(comboIndex = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 짧은 금속 찰칵!
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(2200, now);
    clickOsc.frequency.exponentialRampToValueAtTime(850, now + 0.045);
    clickGain.gain.setValueAtTime(0.22, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.055);

    // 밝고 경쾌한 상행 아르페지오 (C6 -> E6 -> G6 -> C7)
    const mult = 1 + Math.min(comboIndex, 4) * 0.04;
    const notes = [1046.5, 1318.51, 1567.98, 2093.0];
    notes.forEach((freq, idx) => {
      const start = now + 0.06 + idx * 0.055;
      const dur = idx === notes.length - 1 ? 0.22 : 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq * mult, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    });
  }

  /**
   * 4. 골드 획득 소리: 경쾌한 8비트 코인 획득음 (띠링!)
   */
  public playGoldDing(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [987.77, 1318.51]; // B5 -> E6

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const dur = idx === 0 ? 0.07 : 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + dur + 0.01);
    });
  }

  /**
   * 보너스 패턴 / 스테이지 클리어 팡파르
   */
  public playStageClear(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.21);
    });
  }

  /**
   * 게임 오버 하강음
   */
  public playGameOver(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  /**
   * 골드 부족 경고음
   */
  public playErrorBuzz(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [180, 140].forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.09);
    });
  }

  /**
   * 뽑기 집게 하강 기계 모터음 ('우이잉~')
   */
  public playCraneMotor(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.35);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  /**
   * 집게가 캡슐을 움켜쥐는 '딸깍!' 소리
   */
  public playClawGrab(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /**
   * 캡슐 개봉 팡파르 ('띠리링!')
   */
  public playGachaOpen(isSpecial = false): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = isSpecial
      ? [783.99, 987.77, 1174.66, 1567.98]
      : [659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  /**
   * ROYAL FLUSH! 세트 완성 축하 대팡파르
   */
  public playRoyalFlush(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const dur = idx === notes.length - 1 ? 0.45 : 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * 플라스틱 캡슐끼리/바닥에 부딪히는 '또각/딱!' 소리 (과도한 중첩 방지 쓰로틀링 포함)
   */
  public playCapsuleClack(intensity = 0.7): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const nowMs = performance.now();
    if (nowMs - this.lastClackTime < 45) return;
    this.lastClackTime = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const baseFreq = 950 + Math.random() * 480;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);

    const vol = Math.min(0.14, Math.max(0.03, intensity * 0.12));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /**
   * 집게 좌우 이동 시 서보 모터 '지이이잉' 소리
   */
  public playClawMoveBuzz(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.linearRampToValueAtTime(144, now + 0.08);

    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * 집게 하강 시 UFO 같은 '위잉-위잉!' 워블 사운드
   */
  public playCraneUfoPulse(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(580, now + 0.11);
    osc.frequency.linearRampToValueAtTime(340, now + 0.22);

    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  /**
   * 뽑기 버튼 클릭 시 경쾌한 '뾱!' 소리
   */
  public playButtonPop(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(820, now + 0.055);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * ??? NPC 웅얼거리는 저음 보이스 블립
   */
  public playReaperMumble(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    const freq = 92 + Math.random() * 42;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.linearRampToValueAtTime(freq * 0.85, now + 0.045);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * 캡슐 뽑기방 해금 묵직한 효과음
   */
  public playUnlockChime(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [261.63, 392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const dur = idx === notes.length - 1 ? 0.35 : 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * 대화 넘길 때 '뿍!' 하는 레트로 버튼음
   */
  public playDialogueNext(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.045);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * ??? NPC 등장 시 음산한 Web Audio 배경음 시작 (저음 드론 + 불길한 단조 아르페지오)
   */
  public startEerieBgm(): void {
    if (this.muted || this.eerieNodes) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.6);
    masterGain.connect(ctx.destination);

    // 1. 어두운 저음 드론 (C2: 65.4Hz + 약간의 디튠)
    const drone1 = ctx.createOscillator();
    const drone2 = ctx.createOscillator();
    const droneFilter = ctx.createBiquadFilter();
    drone1.type = "sawtooth";
    drone2.type = "triangle";
    drone1.frequency.setValueAtTime(65.41, ctx.currentTime);
    drone2.frequency.setValueAtTime(65.9, ctx.currentTime);
    droneFilter.type = "lowpass";
    droneFilter.frequency.setValueAtTime(210, ctx.currentTime);

    drone1.connect(droneFilter);
    drone2.connect(droneFilter);
    droneFilter.connect(masterGain);
    drone1.start();
    drone2.start();

    // 2. 음산한 감7화음/단조 아르페지오 루프 (C3 -> Eb3 -> Gb3 -> B2)
    const eerieNotes = [130.81, 155.56, 185.0, 123.47];
    let step = 0;
    const intervalId = setInterval(() => {
      if (this.muted) return;
      const now = ctx.currentTime;
      const freq = eerieNotes[step % eerieNotes.length];
      step += 1;

      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    }, 780);

    this.eerieNodes = {
      stop: () => {
        clearInterval(intervalId);
        try {
          drone1.stop();
          drone2.stop();
          masterGain.disconnect();
        } catch {
          // ignore already stopped
        }
      },
    };
  }

  public stopEerieBgm(): void {
    if (this.eerieNodes) {
      this.eerieNodes.stop();
      this.eerieNodes = null;
    }
  }
}

export const soundManager = new SoundManager();
