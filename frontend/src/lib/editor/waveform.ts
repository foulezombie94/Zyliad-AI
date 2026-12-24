const cache = new Map<string, number[]>();

export async function waveformPeaks(url: string, buckets = 80): Promise<number[]> {
  const cached = cache.get(url);
  if (cached) return cached;
  try {
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const context = new AudioContext();
    const audio = await context.decodeAudioData(buffer.slice(0));
    const channel = audio.getChannelData(0);
    const size = Math.max(1, Math.floor(channel.length / buckets));
    const peaks: number[] = [];
    for (let index = 0; index < buckets; index += 1) {
      let max = 0;
      const start = index * size;
      for (let offset = 0; offset < size; offset += 1) {
        max = Math.max(max, Math.abs(channel[start + offset] ?? 0));
      }
      peaks.push(max);
    }
    await context.close();
    cache.set(url, peaks);
    return peaks;
  } catch {
    return Array.from({ length: buckets }, () => 0.15);
  }
}

export function drawWaveform(canvas: HTMLCanvasElement, peaks: number[], color = "#2563eb") {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  const bar = width / Math.max(1, peaks.length);
  peaks.forEach((peak, index) => {
    const h = Math.max(2, peak * height);
    ctx.fillRect(index * bar, (height - h) / 2, Math.max(1, bar - 0.5), h);
  });
}
