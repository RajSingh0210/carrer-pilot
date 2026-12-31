import "server-only";
import type { CurrentUserResponse, PublicUser } from "@careerpilot/shared-types";
import { redirect } from "next/navigation";
import { cache } from "react";
import { fetchFromApi } from "./api-server";

/**
 * Asks the API who the visitor is, so a stale or forged cookie never counts as signed in.
 * Returns null when signed out and throws when the API is unavailable.
 */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const response = await fetchFromApi("/auth/me");
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Loading the current user failed with status ${response.status}`);
  const { user } = (await response.json()) as CurrentUserResponse;
  return user;
});

export const requireUser = async (): Promise<PublicUser> => (await getCurrentUser()) ?? redirect("/login");
