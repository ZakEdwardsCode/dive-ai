import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";

const siteDescription =
  "Dive is a clean, calm AI chat that turns every prompt into a short cinematic journey — out through your router, under the sea, into a GPU hall and home again.";

// Used to resolve relative Open Graph / Twitter image URLs. Set this to your
// public origin when deploying (for example https://dive.example.com).
const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Dive — Ask anything. Watch it travel.",
  description: siteDescription,
  applicationName: "Dive",
  keywords: ["AI chat", "AI wrapper", "Dive", "visualization", "open source"],
  authors: [{ name: "Zak Edwards", url: "https://github.com/ZakEdwardsCode" }],
  openGraph: {
    title: "Dive — Ask anything. Watch it travel.",
    description: siteDescription,
    siteName: "Dive",
    type: "website",
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 630,
        alt: "Dive's arrival scene: a prompt lands back at the home router as the answer arrives.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dive — Ask anything. Watch it travel.",
    description: siteDescription,
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
