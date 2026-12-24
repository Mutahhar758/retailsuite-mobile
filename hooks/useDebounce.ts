import { useEffect, useState } from 'react';

/**
 * Debounces a rapidly changing value (e.g. search input) to avoid
 * synchronous filtering or API calls on every keystroke.
 */
export function useDebounce<T>(value: T, delayMs: number = 250): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
