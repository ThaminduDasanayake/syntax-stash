import { siteConfig } from "@/lib/site-config";
import { getResourceId } from "@/lib/utils";

export const RESOURCE_QUERY_PARAM = "resource";
export const RESOURCE_DIALOG_HISTORY_FLAG = "__syntaxStashResourceDialog";

type ResourceLike = {
  id?: string;
  title?: string;
  url?: string;
};

export function getResourceSharePath(target: string | ResourceLike): string {
  const id = typeof target === "string" ? target : getResourceId(target);
  if (!id) return "/";

  const params = new URLSearchParams({ [RESOURCE_QUERY_PARAM]: id });
  return `/?${params.toString()}`;
}

export function getResourceShareUrl(target: string | ResourceLike): string {
  const path = getResourceSharePath(target);
  const base = typeof window !== "undefined" ? window.location.origin : siteConfig.url;

  return new URL(path, base).toString();
}
