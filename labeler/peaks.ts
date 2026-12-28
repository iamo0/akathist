export function peaks(samples: Float32Array, buckets: number) {
  const size = samples.length / buckets;
  return Array.from({ length: buckets }, (_, at) => {
    const part = samples.subarray(
      Math.floor(at * size),
      Math.floor((at + 1) * size),
    );
    let min = 0;
    let max = 0;
    if (part.length > 0) {
      min = part[0] ?? 0;
      max = min;
    }
    for (const value of part) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    return { min, max };
  });
}
