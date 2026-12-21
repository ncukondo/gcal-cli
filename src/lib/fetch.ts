import { request } from "gaxios";

/**
 * `fetch` for the few requests made outside the googleapis clients. Node's own
 * `fetch` ignores HTTPS_PROXY and NO_PROXY; gaxios, which those clients use,
 * follows them. Only a string body and plain-object headers are supported.
 */
export const proxyFetch = (async (url: string, init: RequestInit = {}): Promise<Response> => {
  const response = await request<string>({
    url,
    method: (init.method ?? "GET") as "GET" | "POST",
    headers: init.headers as Record<string, string>,
    data: init.body,
    responseType: "text",
    // Like `fetch`, resolve whatever the status is.
    validateStatus: () => true,
  });
  // A Response with a status such as 204 must not have a body, not even "".
  return new Response(response.data || null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}) as typeof globalThis.fetch;
