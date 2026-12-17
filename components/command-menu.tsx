"use client";

import { StarIcon, ToolboxIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";

import { CardIcon } from "@/components/card-icon";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { formatStarCount, getGitHubStars } from "@/lib/github";
import { iconMap } from "@/lib/icons";
import { internalTools } from "@/lib/tools-data";
import { CommandMenuProps, InternalTool, isInternalTool, Resource, StashItem } from "@/types";

const MAX_RESOURCE_RESULTS = 50;

function truncateWords(text: string = "", maxWords: number = 15) {
  if (!text) return "";
  const words = text.split(/\s+/);
  if (words.length > maxWords) {
    return words.slice(0, maxWords).join(" ") + "...";
  }
  return text;
}

function normalizeSearchText(parts: Array<string | undefined | null>): string {
  return parts.filter(Boolean).join(" ").toLowerCase();
}

function matchesSearchWords(searchText: string, words: string[]): boolean {
  if (words.length === 0) return true;
  for (const word of words) {
    if (!searchText.includes(word)) return false;
  }
  return true;
}

function tokenizeSearch(search: string): string[] {
  const trimmed = search.toLowerCase().trim();
  return trimmed ? trimmed.split(/\s+/) : [];
}

const INDEXED_TOOLS: Array<{ searchText: string; tool: InternalTool }> = internalTools.map(
  (tool) => ({
    searchText: normalizeSearchText([tool.description, tool.title]),
    tool,
  }),
);

function Highlight({ query, text }: { query: string; text: string }) {
  if (!query || query.trim() === "") return <>{text}</>;

  // Escape special regex characters to prevent runtime crashes if a user types strings like "/" or "["
  const escapedQuery = query.trim().replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");

  // Tokenize the query into individual words to support multi-word, out-of-order highlighting
  const words = escapedQuery.split(/\s+/).filter(Boolean);
  if (words.length === 0) return <>{text}</>;

  const searchPattern = words.join("|");

  // Split on boundaries while retaining the original text fragments
  const parts = text.split(new RegExp(`(${searchPattern})`, "gi"));

  const queryWordsLower = words.map((w) => w.toLowerCase());

  return (
    <>
      {parts.map((part, i) =>
        queryWordsLower.includes(part.toLowerCase()) ? (
          /* The high-visibility flashing neon indicator */
          <span key={i} className="bg-primary/20 text-primary font-bold">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

export default function CommandMenu({ open, setOpenAction }: CommandMenuProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [resources, setResources] = useState<Resource[]>([]);
  const [isLoadingResources, setIsLoadingResources] = useState(false);

  useEffect(() => {
    if (!open || resources.length > 0) return;

    const controller = new AbortController();
    setIsLoadingResources(true);

    fetch("/api/resources?minimal=true", { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data.resources && Array.isArray(data.resources)) {
          setResources(data.resources);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error("Failed to load resources in command menu:", err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingResources(false);
      });

    return () => controller.abort();
  }, [open, resources.length]);

  // Register ⌘K / Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpenAction(true);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [setOpenAction]);

  // Precompute searchable text and stars once per resource load so keystrokes stay cheap.
  const indexedResources = useMemo(
    () =>
      resources.map((resource) => ({
        resource,
        searchText: normalizeSearchText([
          Array.isArray(resource.author) ? resource.author.join(" ") : resource.author,
          resource.category,
          resource.description,
          resource.title,
        ]),
        stars: getGitHubStars(resource.github),
      })),
    [resources],
  );

  // Keep the input snappy while the (debounced) results update.
  const deferredSearch = useDeferredValue(search);
  const searchWords = useMemo(() => tokenizeSearch(deferredSearch), [deferredSearch]);

  const filteredTools = useMemo(
    () => INDEXED_TOOLS.filter((item) => matchesSearchWords(item.searchText, searchWords)),
    [searchWords],
  );

  const matchedResources = useMemo(
    () => indexedResources.filter((item) => matchesSearchWords(item.searchText, searchWords)),
    [indexedResources, searchWords],
  );

  const visibleResources = useMemo(
    () => matchedResources.slice(0, MAX_RESOURCE_RESULTS),
    [matchedResources],
  );

  const showToolsGroup = filteredTools.length > 0;
  const showResourcesGroup = visibleResources.length > 0 || isLoadingResources;

  function handleSelect(item: StashItem) {
    setOpenAction(false);
    if (isInternalTool(item)) {
      router.push(`/tools/${item.slug}`);
    } else if ("url" in item && item.url) {
      window.open(item.url, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpenAction}>
      <Command shouldFilter={false}>
        <CommandInput placeholder="> Search Registry..." value={search} onValueChange={setSearch} />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          {showToolsGroup && (
            <CommandGroup heading="Inbuilt Tools">
              {filteredTools.map(({ tool }) => {
                const Icon = (tool.icon && iconMap[tool.icon]) || ToolboxIcon;
                return (
                  <CommandItem
                    key={tool.slug}
                    value={`${tool.title} ${tool.description ?? ""}`}
                    onSelect={() => handleSelect(tool)}
                  >
                    {/* Structural Level Indentation Logic */}
                    {"isSubItem" in tool && tool.isSubItem ? (
                      <div className="border-muted-foreground/40 bg-background text-muted-foreground ml-4 flex h-8 w-8 shrink-0 items-center justify-center border-[1.5px] border-dashed font-mono text-xs">
                        &gt;
                      </div>
                    ) : (
                      <div className="border-border bg-background flex h-10 w-10 shrink-0 items-center justify-center border-2">
                        <Icon weight="bold" className="size-5!" />
                      </div>
                    )}
                    <div className="ml-1 flex min-w-0 flex-1 flex-col">
                      <span className="text-foreground mb-1 block font-mono text-sm font-bold tracking-tight">
                        <Highlight text={tool.title} query={deferredSearch} />
                      </span>
                      <span className="text-muted-foreground/80 block font-mono text-xs leading-relaxed font-medium whitespace-normal">
                        <Highlight
                          text={truncateWords(tool.description, 15)}
                          query={deferredSearch}
                        />
                      </span>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}

          {showToolsGroup && showResourcesGroup && <CommandSeparator />}

          {showResourcesGroup && (
            <CommandGroup heading="Resources">
              {isLoadingResources && resources.length === 0 ? (
                <CommandItem value="__loading_resources__" disabled>
                  <span className="text-muted-foreground px-1 font-mono text-xs">
                    Loading resources...
                  </span>
                </CommandItem>
              ) : (
                visibleResources.map(({ resource: tool, stars }) => (
                  <CommandItem
                    key={tool.url}
                    value={`${tool.title} ${tool.description ?? ""} ${tool.category}${
                      tool.author
                        ? ` ${Array.isArray(tool.author) ? tool.author.join(" ") : tool.author}`
                        : ""
                    }`}
                    onSelect={() => handleSelect(tool)}
                  >
                    {/* Structural Level Indentation Logic */}
                    {"isSubItem" in tool && tool.isSubItem ? (
                      <div className="border-muted-foreground/40 bg-background text-muted-foreground ml-4 flex h-8 w-8 shrink-0 items-center justify-center border-[1.5px] border-dashed font-mono text-xs">
                        &gt;
                      </div>
                    ) : (
                      <CardIcon
                        alt={tool.title}
                        favicon={tool.favicon}
                        className="border-border bg-background flex h-10 w-10 shrink-0 items-center justify-center p-0.5!"
                      />
                    )}
                    <div className="ml-1 flex min-w-0 flex-1 flex-col">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-foreground block truncate font-mono text-sm font-bold tracking-tight">
                          <Highlight text={tool.title} query={deferredSearch} />
                        </span>
                        {stars !== null && (
                          <span
                            className="text-muted-foreground inline-flex shrink-0 items-center gap-1 font-mono text-[11px]"
                            title={`${stars.toLocaleString()} GitHub stars`}
                          >
                            <StarIcon weight="fill" className="text-star size-3" />
                            <span>{formatStarCount(stars)}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-2">
                        <span className="text-muted-foreground/80 mt-1 block font-mono text-xs leading-relaxed font-medium whitespace-normal">
                          {tool.category} |
                        </span>
                        {tool.url && (
                          <span className="flex items-center truncate font-mono text-[10px] font-semibold">
                            {tool.url}
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground/80 mt-1 block font-mono text-xs leading-relaxed font-medium whitespace-normal">
                        <Highlight
                          text={truncateWords(`${tool.description}`, 15)}
                          query={deferredSearch}
                        />
                      </span>
                    </div>
                  </CommandItem>
                ))
              )}
              {matchedResources.length > visibleResources.length && (
                <div className="text-muted-foreground px-4 py-2 font-mono text-[11px]">
                  Showing {visibleResources.length} of {matchedResources.length.toLocaleString()}{" "}
                  matches — keep typing to narrow results.
                </div>
              )}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
