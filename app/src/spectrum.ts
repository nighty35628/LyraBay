// Logarithmic bands from 1,024 samples. Reuse the FFT workspace across frames.
export const bins = 36;
export const frameSize = 1024;
export class Analyzer {
  private real = new Float32Array(frameSize);
  private imag = new Float32Array(frameSize);
  private sin = Float32Array.from({ length: frameSize }, (_, i) =>
    Math.sin((-2 * Math.PI * i) / frameSize),
  );
  private cos = Float32Array.from({ length: frameSize }, (_, i) =>
    Math.cos((-2 * Math.PI * i) / frameSize),
  );
  private levels = new Float32Array(bins);
  read(signal: Float32Array, rate: number) {
    const n = frameSize,
      r = this.real,
      m = this.imag;
    m.fill(0);
    for (let i = 0, j = 0; i < n; i++) {
      r[j] = signal[i] * (0.5 - 0.5 * this.cos[i]);
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
    }
    for (let s = 2; s <= n; s *= 2) {
      for (let i = 0; i < n; i += s) {
        for (let j = 0; j < s / 2; j++) {
          const k = i + j,
            l = k + s / 2,
            q = (j * n) / s;
          const re = r[l] * this.cos[q] - m[l] * this.sin[q],
            im = m[l] * this.cos[q] + r[l] * this.sin[q];
          r[l] = r[k] - re;
          m[l] = m[k] - im;
          r[k] += re;
          m[k] += im;
        }
      }
    }
    const f0 = Math.max(38, rate / n),
      f1 = Math.min(16000, rate * 0.48);
    const edge = (i: number) => Math.max(1, Math.round(((n * f0) / rate) * Math.pow(f1 / f0, i / bins)));
    for (let i = 0; i < bins; i++) {
      let peak = 0;
      for (let j = edge(i), end = Math.max(j + 1, edge(i + 1)); j < end; j++)
        peak = Math.max(peak, r[j] * r[j] + m[j] * m[j]);
      const db = 10 * Math.log10((peak * 16) / (n * n) + 1e-12);
      this.levels[i] = Math.max(0, Math.min(1, (db + 64) / 62));
    }
    return this.levels;
  }
}
