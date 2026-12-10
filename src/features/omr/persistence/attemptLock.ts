/**
 * Enforces one active OMR editor per signed-in account in this browser profile.
 * Web Locks are released automatically when a tab closes or its context terminates.
 * Fail closed when unsupported: an unsafe fallback lease can allow two writers.
 */
export type AttemptTabLock = {
  supported: boolean;
  acquired: boolean;
  release: () => void;
};

export async function acquireAttemptTabLock(userId: string): Promise<AttemptTabLock> {
  if (typeof navigator === "undefined" || !navigator.locks) {
    return { supported: false, acquired: false, release: () => undefined };
  }

  let releaseHold: (() => void) | undefined;
  let resolveAcquired: (acquired: boolean) => void = () => undefined;
  const acquiredPromise = new Promise<boolean>(resolve => { resolveAcquired = resolve; });
  const holdPromise = new Promise<void>(resolve => { releaseHold = resolve; });

  void navigator.locks.request(
    `neet-omr-attempt:${userId}`,
    { mode: "exclusive", ifAvailable: true },
    async lock => {
      if (!lock) { resolveAcquired(false); return; }
      resolveAcquired(true);
      await holdPromise;
    },
  ).catch(() => resolveAcquired(false));

  const acquired = await acquiredPromise;
  return {
    supported: true,
    acquired,
    release: () => releaseHold?.(),
  };
}
