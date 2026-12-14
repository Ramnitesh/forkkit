# Security Best Practices

- Never put private keys or signing secrets in `NEXT_PUBLIC_*` variables.
- Never rely on frontend permission checks as authorization.
- Always scope tenant-sensitive queries by tenant and, where applicable, outlet.
- Parameterize SQL; never concatenate request values into SQL text.
- Use dedicated database clients for all transactions.
- Lock mutable financial rows when settlement can occur concurrently.
- Validate file type, size, dimensions, and storage outcome.
- Keep webhook verification and idempotency independent of success response.
- Add security tests to CI before structural refactoring.
- Preserve existing API contracts unless explicit approval is recorded.
