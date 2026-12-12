"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function isAbortError(error) {
  return (
    error?.name === "AbortError" ||
    error?.code === "ABORT_ERR" ||
    error?.message === "The operation was aborted"
  );
}

export function useAbortableRequest() {
  const controllerRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const abort = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const run = useCallback(async (request) => {
    abort();

    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const nextData = await request(controller.signal);
      if (!controller.signal.aborted) setData(nextData);
      return nextData;
    } catch (requestError) {
      if (!isAbortError(requestError) && !controller.signal.aborted) {
        setError(requestError);
      }
      throw requestError;
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setLoading(false);
      }
    }
  }, [abort]);

  useEffect(() => () => abort(), [abort]);

  return {
    data,
    error,
    loading,
    run,
    abort,
  };
}
