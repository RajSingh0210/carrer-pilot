import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
const SESSION_COOKIE = "careerpilot_session";

export const fetchFromApi = async (path: string): Promise<Response> => {
  const session = (await cookies()).get(SESSION_COOKIE);
  return fetch(`${apiUrl}/api/v1${path}`, {
    headers: session ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session.value)}` } : {},
    cache: "no-store",
  });
};

/** Loads data for a signed-in page. Other failures are thrown to the nearest error page. */
export const apiGet = async <T>(path: string): Promise<T> => {
  const response = await fetchFromApi(path);
  if (response.status === 401) redirect("/login");
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`GET ${path} failed with status ${response.status}`);
  return (await response.json()) as T;
};
