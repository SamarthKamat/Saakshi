/**
 * Security headers applied to every Worker response. Imported in app/src/server.ts, which wraps
 * every response, redirects and errors included: `return applySecurityHeaders(response)`.
 */
export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  // Framing: the hosting platform injects the canonical `frame-ancestors` allowlist on every
  // response, so this site sets none of its own (browsers intersect CSP headers, so a second list
  // could only subtract from it). X-Frame-Options is deliberately not set either.
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; " +
      "script-src 'self' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "font-src 'self'; " +
      // photos chosen by the worker are previewed from blob: and data: URLs
      "img-src 'self' data: blob: https:; media-src 'self' blob:; " +
      "connect-src 'self' https:; " +
      "worker-src 'self' blob:; " +
      "object-src 'none'; base-uri 'self'; form-action 'self'",
  );
  headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // The copilot listens (microphone), photographs the meter (camera) and records where a photo was
  // taken (geolocation), each only after the browser asks the worker. Nothing else gets these.
  headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()");
  headers.set("X-XSS-Protection", "0");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
