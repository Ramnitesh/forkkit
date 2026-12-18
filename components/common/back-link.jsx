"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { cn } from "@/lib/utils";

const style =
  "mb-4 flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground";

/* The back control for detail screens: an arrow and the name of the screen it returns to. */
export function BackLink({ href, onClick, children, className = "" }) {
  const content = (
    <>
      <ArrowLeft className="h-4 w-4" /> {children}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cn(style, className)}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={cn(style, className)}>
      {content}
    </button>
  );
}
