import type { ApiErrorBody, ApiErrorCode, FieldErrors } from "@careerpilot/shared-types";

type ClientErrorCode = ApiErrorCode | "NETWORK_ERROR";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ClientErrorCode,
    message: string,
    readonly fields: FieldErrors = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const UNREACHABLE = "Can't reach CareerPilot. Check your connection and try again.";

const isApiErrorBody = (body: unknown): body is ApiErrorBody =>
  typeof body === "object" &&
  body !== null &&
  "error" in body &&
  typeof body.error === "object" &&
  body.error !== null &&
  "message" in body.error;

const toApiError = async (response: Response): Promise<ApiError> => {
  // The proxy answers with plain text or HTML when the API is down.
  const body: unknown = await response.json().catch(() => null);
  return isApiErrorBody(body)
    ? new ApiError(response.status, body.error.code, body.error.message, body.error.fields)
    : new ApiError(response.status, "INTERNAL_ERROR", UNREACHABLE);
};

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** FormData is sent as it is. Anything else is sent as JSON. */
  body?: unknown;
};

const encodeBody = (body: unknown): Pick<RequestInit, "headers" | "body"> => {
  if (body === undefined) return {};
  // The browser sets the multipart header itself, because it includes the boundary.
  if (body instanceof FormData) return { body };
  return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
};

const sendRequest = async (path: string, { method = "GET", body }: RequestOptions): Promise<Response> => {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { method, ...encodeBody(body) });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", UNREACHABLE);
  }
  if (!response.ok) throw await toApiError(response);
  return response;
};

/** Calls the API from the browser. Throws ApiError on any failure. */
export const apiFetch = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const response = await sendRequest(path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
};

/** Posts to an endpoint that answers with one JSON object per line, and yields each when it arrives. */
export async function* apiStream<T>(path: string, body: unknown): AsyncGenerator<T> {
  const response = await sendRequest(path, { method: "POST", body });
  if (!response.body) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new ApiError(0, "NETWORK_ERROR", UNREACHABLE);
    });
    if (done) break;
    const lines = (buffer + value).split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as T;
  }
}
