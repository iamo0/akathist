export interface Clock {
  now(): number;
}

export function createFakeClock(): Clock & { set(time: number): void } {
  let current = 0;
  return {
    now: () => current,
    set: (time) => {
      current = time;
    },
  };
}
