/** Downloads a file with progress, and stops at once when asked to. */
export async function fetchBytes(url: string, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<Blob> {
  const response = await fetch(url, { signal });
  // Many hosts answer a missing file with the homepage and a success code.
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${url} answered ${response.status}`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      bytes += value.byteLength;
      onBytes(bytes);
    }
  }
  return new Blob(chunks);
}
