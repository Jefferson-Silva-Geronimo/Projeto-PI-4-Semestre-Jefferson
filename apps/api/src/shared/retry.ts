/** Repete a operação quando o Postgres aborta por conflito de serialização (P2034). */
export async function withRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const code =
        typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
      if (code !== 'P2034' || attempt === attempts) throw error;
    }
  }
  throw lastError;
}
