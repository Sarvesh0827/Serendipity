import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Serendipity — Opportunity Broker",
  description:
    "An agent that brokers non-obvious, complementary introductions across a community.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
