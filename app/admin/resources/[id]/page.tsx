import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ResourceForm } from "@/components/admin/resources/resource-form";
import { db } from "@/lib/db";
import { author, category, resource, resourceAuthor, resourceTag, tag } from "@/lib/db/schema";
import { searchParamsToQuery } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Edit Resource — Syntax Stash Admin",
  robots: {
    follow: false,
    index: false,
  },
};

interface EditPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EditResourcePage({ params, searchParams }: EditPageProps) {
  const { id } = await params;

  const rows = await db
    .select({
      id: resource.id,
      title: resource.title,
      authorBlog: author.blog,
      authorGithub: author.github,
      authorId: resource.authorId,
      authorLinkedin: author.linkedin,
      authorName: author.name,
      authorSlug: author.slug,
      authorTwitter: author.twitter,
      authorWebsite: author.website,
      authorYoutube: author.youtube,
      categoryId: resource.categoryId,
      categoryName: category.name,
      categorySlug: category.slug,
      createdAt: resource.createdAt,
      description: resource.description,
      favicon: resource.favicon,
      github: resource.github,
      iconBg: resource.iconBg,
      ogImage: resource.ogImage,
      ogImageBg: resource.ogImageBg,
      subtitle: resource.subtitle,
      tagName: tag.name,
      updatedAt: resource.updatedAt,
      url: resource.url,
    })
    .from(resource)
    .leftJoin(resourceAuthor, eq(resource.id, resourceAuthor.resourceId))
    .leftJoin(author, eq(resourceAuthor.authorId, author.id))
    .leftJoin(category, eq(resource.categoryId, category.id))
    .leftJoin(resourceTag, eq(resource.id, resourceTag.resourceId))
    .leftJoin(tag, eq(resourceTag.tagId, tag.id))
    .where(eq(resource.id, id));

  if (!rows || rows.length === 0) {
    notFound();
  }

  const first = rows[0];
  const tagsList = Array.from(
    new Set(rows.map((r) => r.tagName).filter((t): t is string => Boolean(t))),
  );
  const authorsList = Array.from(
    new Set(rows.map((r) => r.authorName).filter((a): a is string => Boolean(a))),
  );

  const initialData = {
    ...first,
    authorName: authorsList.length > 0 ? authorsList.join(", ") : first.authorName || null,
    category: first.categoryName || "Generators",
    createdAt: first.createdAt.toISOString(),
    iconBg: first.iconBg || "none",
    ogImageBg: first.ogImageBg || "none",
    tags: tagsList.join(", "),
    updatedAt: first.updatedAt.toISOString(),
  };

  const query = searchParamsToQuery(await searchParams);

  return (
    <ResourceForm
      initialData={initialData}
      mode="edit"
      returnUrl={`/admin/resources${query ? `?${query}` : ""}`}
    />
  );
}
