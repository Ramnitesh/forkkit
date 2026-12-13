"use client";

import { CrashScreen } from "@/components/common/crash-screen";

/* Replaces the root layout when that is what failed. */
export default function GlobalError(props) {
  return (
    <html lang="en">
      <body>
        <CrashScreen {...props} />
      </body>
    </html>
  );
}
