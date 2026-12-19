import PlatformShell from "@/components/platform/layout/platform-shell";

export const metadata = {
  icons: {
    icon: "/platform-icon.png?v=2",
    shortcut: "/platform-icon.png?v=2",
    apple: "/platform-apple-icon.png?v=1",
  },
};

export default function PlatformLayout({ children }) {
  return <PlatformShell>{children}</PlatformShell>;
}
