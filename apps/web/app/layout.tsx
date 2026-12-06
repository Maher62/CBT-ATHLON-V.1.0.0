import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CBT Multi-Kampus",
  description: "Platform Computer Based Test multi-kampus dengan mode offline.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
