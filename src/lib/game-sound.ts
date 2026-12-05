"use client";

/**
 * Hiệu ứng âm thanh nhẹ cho Đấu trường Game dùng Web Audio API thuần
 * (không tải file MP3 ngoài, an toàn khi trình duyệt chặn autoplay).
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "sine",
  gainValue = 0.08
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playGameSound(
  effect: "correct" | "streak" | "wrong" | "finish" | "tick",
  muted: boolean
) {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (effect === "correct") {
      playTone(ctx, 523.25, 0, 0.14, "triangle", 0.09); // C5
      playTone(ctx, 659.25, 0.09, 0.18, "triangle", 0.09); // E5
    } else if (effect === "streak") {
      playTone(ctx, 523.25, 0, 0.11, "triangle", 0.09); // C5
      playTone(ctx, 659.25, 0.08, 0.11, "triangle", 0.09); // E5
      playTone(ctx, 783.99, 0.16, 0.14, "triangle", 0.1); // G5
      playTone(ctx, 1046.5, 0.25, 0.22, "triangle", 0.1); // C6
    } else if (effect === "wrong") {
      playTone(ctx, 260, 0, 0.16, "sawtooth", 0.05);
      playTone(ctx, 195, 0.12, 0.22, "sawtooth", 0.05);
    } else if (effect === "finish") {
      playTone(ctx, 523.25, 0, 0.12, "triangle", 0.09);
      playTone(ctx, 659.25, 0.1, 0.12, "triangle", 0.09);
      playTone(ctx, 783.99, 0.2, 0.14, "triangle", 0.1);
      playTone(ctx, 1046.5, 0.32, 0.32, "triangle", 0.11);
    } else if (effect === "tick") {
      playTone(ctx, 880, 0, 0.05, "sine", 0.03);
    }
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ audio
  }
}
