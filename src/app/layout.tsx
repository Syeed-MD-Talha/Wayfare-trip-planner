import type { Metadata } from "next";
import { Anton, Inter } from "next/font/google";
import "./globals.css";

// Variable Inter (no fixed weights), so the theme's in-between Medium (560)
// renders as set.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

// Condensed poster face for headlines, numbers and stamps.
const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Wayfare – trip plans you can use, not read",
  description: "A trip planner where every answer is a working screen: itinerary, budget, checklists and one-tap replanning. Built with OpenUI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {process.env.NEXT_PUBLIC_WAYFARE_DEVTOOLS !== "1" ? (
          // Tell OpenUI its Inspect panel is already mounted, so it skips auto-mounting it.
          <script
            dangerouslySetInnerHTML={{ __html: 'globalThis[Symbol.for("openui.devtools.autoMount")]=true;' }}
          />
        ) : null}
      </head>
      <body className={`${inter.className} ${inter.variable} ${anton.variable}`}>{children}</body>
    </html>
  );
}
