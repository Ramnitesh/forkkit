export function createRuntimeMetricsSnapshot({ pool, now = Date.now }) {
  const snapshot = {
    timestamp: new Date(now()).toISOString(),
  };

  if (!pool) {
    return {
      ...snapshot,
      database: {
        status: "not_initialized",
      },
    };
  }

  return {
    ...snapshot,
    database: {
      status: "initialized",
      pool: {
        total: Number(pool.totalCount || 0),
        idle: Number(pool.idleCount || 0),
        waiting: Number(pool.waitingCount || 0),
        max: Number(pool.options?.max || 0),
      },
    },
  };
}
