// Límite de peticiones por clave (IP o cuenta) en la memoria de cada instancia, durante una ventana. Solo servidor.
// La IP solo se usa aquí, un minuto: nunca se guarda.

export function createRateLimiter(windowMs = 60_000) {
  const recent = new Map<string, number[]>();
  return function isRateLimited(key: string, max: number): boolean {
    const now = Date.now();
    const hits = (recent.get(key) ?? []).filter((at) => now - at < windowMs);
    hits.push(now);
    recent.set(key, hits);
    if (recent.size > 5_000) {
      for (const [k, times] of recent) if (times.every((at) => now - at >= windowMs)) recent.delete(k);
    }
    return hits.length > max;
  };
}

/** La IP de quien llama (detrás de la CDN de Vercel). */
export const clientIp = (request: Request): string => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
