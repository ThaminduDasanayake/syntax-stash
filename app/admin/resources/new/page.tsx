import type { Metadata } from "next";

import { ResourceForm } from "@/components/admin/resources/resource-form";
import { searchParamsToQuery } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Add New Resource — Syntax Stash Admin",
  robots: {
    follow: false,
    index: false,
  },
};

interface NewResourcePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function NewResourcePage({ searchParams }: NewResourcePageProps) {
  const query = searchParamsToQuery(await searchParams);

  return (
    <ResourceForm mode="create" returnUrl={`/admin/resources${query ? `?${query}` : ""}`} />
  );
}
