const RETRYABLE_READ_STATUSES = new Set([502, 503, 504]);

export async function safeJsonFetch(url, options = {}, { fetchImpl = fetch, retryDelaysMs = [750, 1500] } = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const safeRead = method === "GET" || method === "HEAD";
  const attempts = safeRead ? retryDelaysMs.length + 1 : 1;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await fetchImpl(url, options);
    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload?.ok !== false) return payload;

    const canRetry = safeRead && RETRYABLE_READ_STATUSES.has(response.status) && attempt < retryDelaysMs.length;
    if (!canRetry) throw new Error(`${response.status} ${payload?.message || url}`);
    await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
  }

  throw new Error(`Unable to read ${url}`);
}
