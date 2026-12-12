export async function withTransaction(pool, action) {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const result = await action(client);

    await client.query("COMMIT");
    transactionStarted = false;

    return result;
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    throw error;
  } finally {
    client.release();
  }
}

/*
 * Runs `action` atomically on `target`. A pool gets its own transaction, since
 * each of its queries can take a different connection. A client is assumed to
 * be inside the caller's transaction already. Only a pool has `totalCount`.
 */
export function inTransaction(target, action) {
  return typeof target.totalCount === "number"
    ? withTransaction(target, action)
    : action(target);
}
