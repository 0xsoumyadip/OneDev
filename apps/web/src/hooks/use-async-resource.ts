import { useCallback, useEffect, useRef, useState } from "react";
import type { DependencyList } from "react";

interface ResourceState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function toMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong";
}

/**
 * Loads async data on mount and whenever `deps` change. `reload()` refreshes
 * silently so polling and manual refreshes do not blank out existing content.
 */
export function useAsyncResource<T>(
  loader: () => Promise<T>,
  deps: DependencyList,
): ResourceState<T> & { reload: () => Promise<void> } {
  const [state, setState] = useState<ResourceState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  const requestId = useRef(0);

  // The loader closure is intentionally keyed by the caller-provided deps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(
    async (silent: boolean) => {
      const id = ++requestId.current;

      if (!silent) {
        setState({ data: null, loading: true, error: null });
      }

      try {
        const data = await loader();
        if (id !== requestId.current) return;
        setState({ data, loading: false, error: null });
      } catch (error) {
        if (id !== requestId.current) return;
        setState((previous) => ({
          ...previous,
          loading: false,
          error: toMessage(error),
        }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  useEffect(() => {
    void load(false);
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = useCallback(async () => {
    await load(true);
  }, [load]);

  return { ...state, reload };
}
