"use client";

import {
  ArrowsCounterClockwiseIcon,
  BookmarkSimpleIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import FloatingFilterDock, {
  SortOption,
  USER_SORT_OPTIONS,
} from "@/components/floating-filter-dock";
import { ResourceDialog } from "@/components/resource-dialog";
import StashCard from "@/components/stash-card";
import { TagOption } from "@/components/tag-filter-popover";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useBookmarks } from "@/hooks/use-bookmarks";
import { getGitHubStars } from "@/lib/github";
import { RESOURCE_DIALOG_HISTORY_FLAG, RESOURCE_QUERY_PARAM } from "@/lib/resource-links";
import { getResourceId } from "@/lib/utils";
import { isResource, Resource, StashItem } from "@/types";

interface FilterSectionProps {
  initialCategory?: string;
  items: StashItem[];
  categories: string[];
  searchPlaceholder?: string;
  itemLabel?: string;
}

const BATCH_SIZE = 36;
const MAX_VISIBLE_TAGS = 3;

function formatItemCountLabel(count: number, label: string): string {
  if (count === 1) {
    if (label.endsWith("ies")) return label.slice(0, -3) + "y";
    if (label.endsWith("s") || label.endsWith("S")) return label.slice(0, -1);
    return label;
  }
  if (!label.endsWith("s") && !label.endsWith("S")) {
    return label + "s";
  }
  return label;
}

interface FilterParams {
  category: string | null;
  mode: "any" | "all";
  q: string;
  saved: boolean;
  sort: SortOption;
  tags: string[];
}

function FilterUrlSync({
  initialCategory,
  onParamsChange,
  onResourceParamChange,
}: {
  initialCategory?: string;
  onParamsChange: (params: FilterParams) => void;
  onResourceParamChange: (resourceId: string | null) => void;
}) {
  const searchParams = useSearchParams();

  useEffect(() => {
    const saved = searchParams.get("saved") === "true";
    const catParam = searchParams.get("category");
    const category = catParam || initialCategory || null;
    const tagParam = searchParams.get("tag");
    const tags = tagParam ? tagParam.split(",").filter(Boolean) : [];
    const mode = searchParams.get("mode") === "all" ? "all" : "any";
    const sortParam = searchParams.get("sort") as SortOption | null;
    const sort: SortOption =
      sortParam && USER_SORT_OPTIONS.some((o) => o.value === sortParam) ? sortParam : "default";
    const q = searchParams.get("q") || "";
    const resourceId = searchParams.get(RESOURCE_QUERY_PARAM);

    onParamsChange({ category, mode, q, saved, sort, tags });
    onResourceParamChange(resourceId);
  }, [initialCategory, onParamsChange, onResourceParamChange, searchParams]);

  return null;
}

function matchesSearchQuery(tool: StashItem, query: string): boolean {
  if (!query) return true;
  const author = "author" in tool ? tool.author : undefined;
  const subtitle = "subtitle" in tool ? tool.subtitle : undefined;
  const tags = "tags" in tool ? tool.tags : undefined;
  const url = "url" in tool ? tool.url : undefined;
  const github = "github" in tool ? tool.github : undefined;
  const slug = "slug" in tool ? tool.slug : undefined;

  const authorMatches = Array.isArray(author)
    ? author.some((a) => a.toLowerCase().includes(query))
    : author?.toLowerCase().includes(query);

  return Boolean(
    tool.title.toLowerCase().includes(query) ||
    authorMatches ||
    tool.description?.toLowerCase().includes(query) ||
    subtitle?.toLowerCase().includes(query) ||
    url?.toLowerCase().includes(query) ||
    github?.toLowerCase().includes(query) ||
    slug?.toLowerCase().includes(query) ||
    tags?.some((tag: string) => tag.toLowerCase().includes(query)) ||
    tool.category.toLowerCase().includes(query),
  );
}

export function FilterSection({
  categories,
  initialCategory,
  itemLabel = "Items",
  items,
  searchPlaceholder = "Search...",
}: FilterSectionProps) {
  const pathname = usePathname();
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const resourceNotFoundToastRef = useRef<string | null>(null);

  const [visibleLimit, setVisibleLimit] = useState(BATCH_SIZE);
  const [activeDialogResource, setActiveDialogResource] = useState<Resource | null>(null);
  const [dialogOriginRect, setDialogOriginRect] = useState<DOMRect | null>(null);

  const allResourceItems = useMemo(() => items.filter(isResource), [items]);

  const { bookmarkedSet } = useBookmarks();

  const [savedOnly, setSavedOnly] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(initialCategory || null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [matchMode, setMatchMode] = useState<"any" | "all">("any");
  const [activeSort, setActiveSort] = useState<SortOption>("default");
  const [searchQuery, setSearchQuery] = useState("");

  const handleUrlSync = useCallback((params: FilterParams) => {
    setSavedOnly(params.saved);
    setActiveCategory(params.category);
    setSelectedTags(params.tags);
    setMatchMode(params.mode);
    setActiveSort(params.sort);
    setSearchQuery(params.q);
  }, []);

  const updateResourceUrl = useCallback(
    (resourceId: string | null, mode: "push" | "replace" = "replace") => {
      if (typeof window === "undefined") return;

      const params = new URLSearchParams(window.location.search);
      if (resourceId) {
        params.set(RESOURCE_QUERY_PARAM, resourceId);
      } else {
        params.delete(RESOURCE_QUERY_PARAM);
      }

      const queryString = params.toString();
      const nextUrl = queryString ? `${pathname}?${queryString}` : pathname;
      const currentState = (window.history.state ?? {}) as Record<string, unknown>;
      const nextState: Record<string, unknown> = { ...currentState };

      if (!resourceId) {
        delete nextState[RESOURCE_DIALOG_HISTORY_FLAG];
      } else if (mode === "push") {
        nextState[RESOURCE_DIALOG_HISTORY_FLAG] = true;
      }

      if (mode === "push") {
        window.history.pushState(nextState, "", nextUrl);
      } else {
        window.history.replaceState(nextState, "", nextUrl);
      }
    },
    [pathname],
  );

  const handleResourceParamChange = useCallback(
    (resourceId: string | null) => {
      if (!resourceId) {
        setActiveDialogResource(null);
        setDialogOriginRect(null);
        return;
      }

      const match = allResourceItems.find((item) => getResourceId(item) === resourceId);
      if (!match) {
        setActiveDialogResource(null);
        setDialogOriginRect(null);
        if (resourceNotFoundToastRef.current !== resourceId) {
          resourceNotFoundToastRef.current = resourceId;
          toast.error("That resource is no longer available.");
        }
        updateResourceUrl(null, "replace");
        return;
      }

      resourceNotFoundToastRef.current = null;
      setActiveDialogResource((current) => {
        if (current && getResourceId(current) === getResourceId(match)) return current;
        return match;
      });
    },
    [allResourceItems, updateResourceUrl],
  );

  const openResourceDialog = useCallback(
    (resource: Resource, rect?: DOMRect) => {
      setActiveDialogResource(resource);
      setDialogOriginRect(rect ?? null);
      updateResourceUrl(getResourceId(resource), "push");
    },
    [updateResourceUrl],
  );

  const closeResourceDialog = useCallback(() => {
    setActiveDialogResource(null);
    setDialogOriginRect(null);

    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has(RESOURCE_QUERY_PARAM)) return;

    const state = window.history.state as Record<string, unknown> | null;
    if (state?.[RESOURCE_DIALOG_HISTORY_FLAG]) {
      window.history.back();
    } else {
      updateResourceUrl(null, "replace");
    }
  }, [updateResourceUrl]);

  const handleDialogResourceNavigate = useCallback(
    (resource: Resource) => {
      setActiveDialogResource(resource);
      updateResourceUrl(getResourceId(resource), "replace");
    },
    [updateResourceUrl],
  );

  // Defer heavy list filtering so typing input response is instantaneous (0ms lag)
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Sync state to URL without full page reload
  const syncUrl = useCallback(
    (
      cat: string | null,
      tags: string[],
      mode: "any" | "all",
      query: string,
      saved?: boolean,
      sort?: SortOption,
      dispatchPopstate: boolean = true,
    ) => {
      const isSaved = saved !== undefined ? saved : savedOnly;
      const currentSort = sort !== undefined ? sort : activeSort;

      setSavedOnly(isSaved);
      setActiveCategory(cat);
      setSelectedTags(tags);
      setMatchMode(mode);
      setActiveSort(currentSort);
      setSearchQuery(query);

      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);

      if (isSaved) {
        params.set("saved", "true");
      } else {
        params.delete("saved");
      }

      if (cat && !initialCategory) {
        params.set("category", cat);
      } else {
        params.delete("category");
      }

      if (tags.length > 0) {
        params.set("tag", tags.join(","));
      } else {
        params.delete("tag");
      }

      if (mode === "all" && tags.length > 1) {
        params.set("mode", "all");
      } else {
        params.delete("mode");
      }

      if (query.trim()) {
        params.set("q", query.trim());
      } else {
        params.delete("q");
      }

      if (currentSort && currentSort !== "default") {
        params.set("sort", currentSort);
      } else {
        params.delete("sort");
      }

      const queryString = params.toString();
      const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
      window.history.replaceState(null, "", newUrl);
      if (dispatchPopstate) {
        window.dispatchEvent(new Event("popstate"));
      }
    },
    [activeSort, initialCategory, pathname, savedOnly],
  );

  // Calculate available tags and their counts scoped to current category
  const availableTags: TagOption[] = useMemo(() => {
    let scopedItems = activeCategory
      ? items.filter((tool) => tool.category === activeCategory)
      : items;

    if (savedOnly) {
      scopedItems = scopedItems.filter((tool) => bookmarkedSet.has(getResourceId(tool)));
    }

    const counts = new Map<string, number>();
    for (const tool of scopedItems) {
      if ("tags" in tool && tool.tags) {
        for (const tag of tool.tags) {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
    }

    return Array.from(counts.entries())
      .map(([name, count]) => ({ count, name }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [activeCategory, bookmarkedSet, items, savedOnly]);

  const handleCategoryClick = (category: string | null) => {
    const nextCategory = category === null || activeCategory === category ? null : category;
    syncUrl(nextCategory, selectedTags, matchMode, searchQuery, savedOnly, activeSort);
  };

  const handleToggleTag = (tag: string) => {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((t) => t !== tag)
      : [...selectedTags, tag];
    syncUrl(activeCategory, next, matchMode, searchQuery, savedOnly, activeSort);
  };

  const handleClearTags = () => {
    setShowAllTags(false);
    syncUrl(activeCategory, [], matchMode, searchQuery, savedOnly, activeSort);
  };

  const handleMatchModeChange = (mode: "any" | "all") => {
    syncUrl(activeCategory, selectedTags, mode, searchQuery, savedOnly, activeSort);
  };

  const handleSortChange = (sort: SortOption) => {
    syncUrl(activeCategory, selectedTags, matchMode, searchQuery, savedOnly, sort);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    searchDebounceRef.current = setTimeout(() => {
      syncUrl(activeCategory, selectedTags, matchMode, value, savedOnly, activeSort, false);
    }, 300);
  };

  const handleClearSearch = () => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    setSearchQuery("");
    syncUrl(activeCategory, selectedTags, matchMode, "", savedOnly, activeSort);
  };

  const handleResetAll = () => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    setSearchQuery("");
    setVisibleLimit(BATCH_SIZE);
    syncUrl(initialCategory || null, [], "any", "", false, "default");
  };

  const filteredItems = useMemo(() => {
    const query = deferredSearchQuery.toLowerCase().trim();

    const filtered = items.filter((tool) => {
      // Saved filter
      if (savedOnly) {
        const id = getResourceId(tool);
        if (!bookmarkedSet.has(id)) return false;
      }

      // Category filter
      if (activeCategory && tool.category !== activeCategory) {
        return false;
      }

      // Tag filter
      if (selectedTags.length > 0) {
        const itemTags = ("tags" in tool ? tool.tags : undefined) || [];
        if (matchMode === "all") {
          const matchesAll = selectedTags.every((t) => itemTags.includes(t));
          if (!matchesAll) return false;
        } else {
          const matchesAny = selectedTags.some((t) => itemTags.includes(t));
          if (!matchesAny) return false;
        }
      }

      // Search filter
      if (!matchesSearchQuery(tool, query)) return false;

      return true;
    });

    const itemsCopy = [...filtered];

    if (activeSort === "newest") {
      return itemsCopy.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        if (dateB !== dateA) return dateB - dateA;
        return a.title.localeCompare(b.title);
      });
    }

    if (activeSort === "stars") {
      return itemsCopy.sort((a, b) => {
        const starsA = "github" in a && a.github ? (getGitHubStars(a.github) ?? -1) : -1;
        const starsB = "github" in b && b.github ? (getGitHubStars(b.github) ?? -1) : -1;
        if (starsB !== starsA) return starsB - starsA;
        return a.title.localeCompare(b.title);
      });
    }

    if (activeSort === "alpha-asc") {
      return itemsCopy.sort((a, b) => a.title.localeCompare(b.title));
    }

    if (activeSort === "alpha-desc") {
      return itemsCopy.sort((a, b) => b.title.localeCompare(a.title));
    }

    // Default / Curated sort: category order (matching categories list), then title (A → Z)
    return itemsCopy.sort((a, b) => {
      if (a.category !== b.category) {
        const indexA = categories.indexOf(a.category);
        const indexB = categories.indexOf(b.category);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        return a.category.localeCompare(b.category);
      }
      return a.title.localeCompare(b.title);
    });
  }, [
    activeCategory,
    activeSort,
    bookmarkedSet,
    categories,
    deferredSearchQuery,
    items,
    matchMode,
    savedOnly,
    selectedTags,
  ]);

  // Reset pagination limit during render when search or filter parameters change
  const currentFilterKey = `${deferredSearchQuery}|${activeCategory}|${selectedTags.join(",")}|${matchMode}|${savedOnly}|${activeSort}|${items.length}`;
  const [prevFilterKey, setPrevFilterKey] = useState(currentFilterKey);

  if (currentFilterKey !== prevFilterKey) {
    setPrevFilterKey(currentFilterKey);
    setVisibleLimit(BATCH_SIZE);
  }

  const hasMore = visibleLimit < filteredItems.length;

  const handleLoadMore = useCallback(() => {
    setVisibleLimit((prev) => Math.min(prev + BATCH_SIZE, filteredItems.length));
  }, [filteredItems.length]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [handleLoadMore, hasMore]);

  // Precompute category totals: respects search, tags, and saved filters, but NOT filtered by activeCategory
  const categoryTotals = useMemo(() => {
    const query = deferredSearchQuery.toLowerCase().trim();

    const totals = new Map<string, number>();
    for (const tool of items) {
      // Saved filter
      if (savedOnly) {
        const id = getResourceId(tool);
        if (!bookmarkedSet.has(id)) continue;
      }

      // Tag filter
      if (selectedTags.length > 0) {
        const itemTags = ("tags" in tool ? tool.tags : undefined) || [];
        if (matchMode === "all") {
          const matchesAll = selectedTags.every((t) => itemTags.includes(t));
          if (!matchesAll) continue;
        } else {
          const matchesAny = selectedTags.some((t) => itemTags.includes(t));
          if (!matchesAny) continue;
        }
      }

      // Search filter
      if (query && !matchesSearchQuery(tool, query)) continue;

      totals.set(tool.category, (totals.get(tool.category) || 0) + 1);
    }
    return totals;
  }, [bookmarkedSet, deferredSearchQuery, items, matchMode, savedOnly, selectedTags]);

  // Only slice items up to visibleLimit for DOM rendering
  const visibleItems = useMemo(() => {
    return filteredItems.slice(0, visibleLimit);
  }, [filteredItems, visibleLimit]);

  // Group visible items by category, strictly preserving category sequence
  const groupedItems = useMemo(() => {
    const map: Record<string, StashItem[]> = {};
    for (const tool of visibleItems) {
      if (!map[tool.category]) map[tool.category] = [];
      map[tool.category].push(tool);
    }

    const sortedCategories = Object.keys(map).sort((a, b) => {
      const indexA = categories.indexOf(a);
      const indexB = categories.indexOf(b);
      if (indexA !== -1 && indexB !== -1) return indexA - indexB;
      return a.localeCompare(b);
    });

    const result: Record<string, StashItem[]> = {};
    for (const cat of sortedCategories) {
      result[cat] = map[cat];
    }
    return result;
  }, [categories, visibleItems]);

  const totalCategoryMatches = useMemo(() => {
    let sum = 0;
    for (const count of categoryTotals.values()) {
      sum += count;
    }
    return sum;
  }, [categoryTotals]);

  return (
    <>
      <Suspense fallback={null}>
        <FilterUrlSync
          initialCategory={initialCategory}
          onParamsChange={handleUrlSync}
          onResourceParamChange={handleResourceParamChange}
        />
      </Suspense>
      <div className="card-body pb-32">
        <div className="section-inner">
          {/* Active Filter Chips Bar (Shown when tags or active sort are applied) */}
          {(selectedTags.length > 0 || activeSort !== "default") && (
            <div className="border-border/60 bg-surface/30 mb-6 flex w-full max-w-full items-start justify-between gap-2.5 rounded-xl border-[1.5px] p-2.5 sm:mb-8 sm:items-center sm:gap-4 sm:p-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 py-0.5 sm:gap-2">
                <span className="text-mono-2xs text-muted-foreground shrink-0 font-bold tracking-wider uppercase">
                  Active Filters:
                </span>
                {activeSort !== "default" && (
                  <Button
                    size="xs"
                    variant="outline"
                    className="group text-mono-2xs border-primary/30 bg-primary/10 text-foreground hover:border-primary/60 hover:bg-primary/20 shrink-0 rounded-lg px-2 py-0.5"
                    onClick={() => handleSortChange("default")}
                    aria-label="Reset sort"
                  >
                    <span className="text-primary font-semibold">
                      Sort: {USER_SORT_OPTIONS.find((s) => s.value === activeSort)?.label}
                    </span>
                    <XIcon weight="bold" className="group-hover:text-destructive size-3" />
                  </Button>
                )}

                {(showAllTags || selectedTags.length <= MAX_VISIBLE_TAGS
                  ? selectedTags
                  : selectedTags.slice(0, MAX_VISIBLE_TAGS)
                ).map((tag) => (
                  <Button
                    key={tag}
                    size="xs"
                    variant="outline"
                    className="group text-mono-2xs border-brand-purple/30 bg-brand-purple/10 text-foreground hover:border-brand-purple/60 hover:bg-brand-purple/20 shrink-0 rounded-lg px-2 py-0.5"
                    onClick={() => handleToggleTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                  >
                    <span className="text-brand-purple font-semibold">#{tag}</span>
                    <XIcon weight="bold" className="group-hover:text-destructive size-3" />
                  </Button>
                ))}

                {selectedTags.length > MAX_VISIBLE_TAGS && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setShowAllTags((prev) => !prev)}
                    className="text-mono-2xs border-border/70 bg-card hover:bg-accent/10 hover:border-border text-muted-foreground hover:text-foreground shrink-0 rounded-lg px-2 py-0.5 font-mono transition-colors"
                    aria-expanded={showAllTags}
                    aria-label={
                      showAllTags
                        ? "Show fewer tags"
                        : `Show ${selectedTags.length - MAX_VISIBLE_TAGS} more tags`
                    }
                  >
                    {showAllTags ? "Show less" : `+${selectedTags.length - MAX_VISIBLE_TAGS} more`}
                  </Button>
                )}

                {selectedTags.length > 1 && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => handleMatchModeChange(matchMode === "any" ? "all" : "any")}
                    className="text-mono-2xs border-border/70 bg-card shrink-0 rounded-lg px-2 py-0.5"
                    title="Click to toggle match mode"
                  >
                    <ArrowsCounterClockwiseIcon weight="bold" />
                    Mode: <span className="text-primary font-bold">{matchMode.toUpperCase()}</span>
                  </Button>
                )}
              </div>

              {selectedTags.length > 0 && (
                <Button
                  variant="clear"
                  size="xs"
                  onClick={handleClearTags}
                  className="text-mono-2xs text-destructive shrink-0 pt-0.5 font-mono font-semibold hover:underline sm:pt-0"
                >
                  Clear tags ({selectedTags.length})
                </Button>
              )}
            </div>
          )}
          {filteredItems.length === 0 ? (
            savedOnly ? (
              <EmptyState
                variant="default"
                icon={<BookmarkSimpleIcon weight="fill" className="size-6" />}
                title="No saved resources yet"
                description="Click the bookmark icon on any resource card to save it here for fast offline access."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      syncUrl(
                        activeCategory,
                        selectedTags,
                        matchMode,
                        searchQuery,
                        false,
                        activeSort,
                      )
                    }
                    className="font-mono text-xs uppercase"
                  >
                    View all resources
                  </Button>
                }
              />
            ) : (
              <EmptyState
                variant="default"
                icon={<MagnifyingGlassIcon className="size-6" />}
                title={`No ${itemLabel.toLowerCase()} found`}
                description="No resources matched your active filters or search criteria."
                action={
                  selectedTags.length > 0 ||
                  searchQuery ||
                  activeCategory ||
                  activeSort !== "default" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleResetAll}
                      className="font-mono text-xs uppercase"
                    >
                      Reset all filters
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : activeSort !== "default" && !activeCategory ? (
            /* When sorting across all categories: render a unified, ranked continuous feed */
            <div className="cat-section w-full">
              <div className="cat-divider flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex w-full flex-col gap-1 sm:w-auto sm:flex-1 sm:flex-row sm:items-center sm:gap-4">
                  <h2 className="font-mono text-lg font-extrabold tracking-widest uppercase sm:text-xl">
                    {USER_SORT_OPTIONS.find((s) => s.value === activeSort)?.label || "Ranked"}
                  </h2>
                  <span className="bg-border/80 hidden h-px flex-1 sm:block" />
                </div>

                <div className="flex w-full items-center gap-3 sm:w-auto">
                  <span className="text-mono-xs sm:text-mono-sm text-muted-foreground shrink-0 font-mono">
                    {filteredItems.length} {formatItemCountLabel(filteredItems.length, itemLabel)}
                  </span>
                  <span className="bg-border/80 h-px flex-1 sm:hidden" />
                </div>
              </div>
              <div className="card-grid">
                {visibleItems.map((item, idx) => (
                  <StashCard
                    key={"url" in item ? item.url : item.slug}
                    index={idx}
                    item={item}
                    onTagClickAction={handleToggleTag}
                    onCardClick={(clickedItem, rect) => {
                      if (isResource(clickedItem)) {
                        openResourceDialog(clickedItem, rect ?? undefined);
                      }
                    }}
                  />
                ))}
              </div>
            </div>
          ) : (
            Object.entries(groupedItems).map(([category, catItems]) => {
              const count = categoryTotals.get(category) ?? catItems.length;

              return (
                <div key={category} className="cat-section w-full">
                  <div className="cat-divider flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                    <div className="flex w-full flex-col gap-1 sm:w-auto sm:flex-1 sm:flex-row sm:items-center sm:gap-4">
                      <h2 className="font-mono text-lg font-extrabold tracking-widest uppercase sm:text-xl">
                        {category}
                      </h2>
                      <span className="bg-border/80 hidden h-px flex-1 sm:block" />
                    </div>

                    <div className="flex w-full items-center gap-3 sm:w-auto">
                      <span className="text-mono-xs sm:text-mono-sm text-muted-foreground shrink-0 font-mono">
                        {count} {formatItemCountLabel(count, itemLabel)}
                      </span>
                      <span className="bg-border/80 h-px flex-1 sm:hidden" />
                    </div>
                  </div>
                  <div className="card-grid">
                    {catItems.map((item, idx) => (
                      <StashCard
                        key={"url" in item ? item.url : item.slug}
                        index={idx}
                        item={item}
                        onTagClickAction={handleToggleTag}
                        onCardClick={(clickedItem, rect) => {
                          if (isResource(clickedItem)) {
                            openResourceDialog(clickedItem, rect ?? undefined);
                          }
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })
          )}

          {hasMore && (
            <div ref={sentinelRef} className="flex flex-col items-center justify-center py-10">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLoadMore}
                className="border-border/80 bg-card hover:bg-muted hover:text-foreground rounded-xl border-[1.5px] font-mono text-xs tracking-wider uppercase transition-all"
              >
                Load more ({filteredItems.length - visibleLimit} remaining)
              </Button>
            </div>
          )}
        </div>
      </div>

      <FloatingFilterDock
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onClearSearch={handleClearSearch}
        activeCategory={activeCategory}
        initialCategory={initialCategory}
        categories={categories}
        categoryTotals={categoryTotals}
        onCategoryChange={handleCategoryClick}
        availableTags={availableTags}
        selectedTags={selectedTags}
        onToggleTag={handleToggleTag}
        onClearTags={handleClearTags}
        matchMode={matchMode}
        onMatchModeChange={handleMatchModeChange}
        filteredCount={filteredItems.length}
        totalCount={totalCategoryMatches || items.length}
        onResetAll={handleResetAll}
        searchPlaceholder={searchPlaceholder}
        itemLabel={itemLabel}
        activeSort={activeSort}
        onSortChange={handleSortChange}
      />

      <Dialog
        open={!!activeDialogResource}
        onOpenChange={(open) => {
          if (!open) {
            closeResourceDialog();
          }
        }}
      >
        {activeDialogResource && (
          <ResourceDialog
            resource={activeDialogResource}
            originRect={dialogOriginRect}
            allResources={allResourceItems}
            onResourceNavigateAction={handleDialogResourceNavigate}
            onTagClickAction={(tag) => {
              setActiveDialogResource(null);
              setDialogOriginRect(null);
              updateResourceUrl(null, "replace");
              handleToggleTag(tag);
            }}
          />
        )}
      </Dialog>
    </>
  );
}
