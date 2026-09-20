import { NextResponse } from "next/server";
import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { seedIfEmpty } from "@/lib/seed";

export async function POST() {
  const result = await seedIfEmpty();

  return NextResponse.json(result);
}