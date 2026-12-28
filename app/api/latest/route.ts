import { NextResponse } from "next/server";

import { getLatestResource } from "@/lib/resources";

export async function GET() {
  try {
    const { items, latest, total } = await getLatestResource();

    return NextResponse.json(
      {
        items,
        latest,
        project: "Syntax Stash",
        total,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
        },
      },
    );
  } catch (error) {
    console.error("GET /api/latest error:", error);
    return NextResponse.json({ error: "Failed to fetch latest resource." }, { status: 500 });
  }
}
