import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-slate-400 focus-visible:border-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/15 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-destructive/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100 read-only:cursor-default read-only:bg-slate-50 read-only:text-slate-600 file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-slate-700",
        type === "file" && "cursor-pointer items-center py-0 file:h-full file:cursor-pointer file:py-0 file:leading-none",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Input.displayName = "Input"

export { Input }
