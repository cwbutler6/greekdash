import { useCallback, useRef } from 'react';

/**
 * Runs one task at a time and ignores calls made while it is going, so a double
 * click can't save twice. A disabled button alone is a moment too late for that.
 * The task reports its own errors.
 */
export function useSingleRun() {
  const isRunning = useRef(false);

  return useCallback(async (task: () => Promise<unknown>) => {
    if (isRunning.current) return;
    isRunning.current = true;
    try {
      await task();
    } catch {
      // Already shown by the task
    } finally {
      isRunning.current = false;
    }
  }, []);
}
