import type { Metadata } from "next";
import { headers } from "next/headers";
import { getBrandingImageMetadata } from "../db/core";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const [requestHeaders, brandingImage] = await Promise.all([
    headers(),
    getBrandingImageMetadata(),
  ]);
  const host =
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  const baseUrl = new URL(`${protocol}://${host}`);
  const title = "OpenEDL";
  const description =
    "Aggregate, normalize, deduplicate, and publish vendor-neutral external dynamic lists.";
  const socialImage = new URL("/og.png", baseUrl);
  const applicationIcon = brandingImage
    ? `/api/branding/image?v=${encodeURIComponent(brandingImage.version)}`
    : "/favicon.svg";

  return {
    metadataBase: baseUrl,
    title,
    description,
    icons: {
      icon: brandingImage
        ? applicationIcon
        : [{ url: applicationIcon, type: "image/svg+xml", sizes: "any" }],
      shortcut: applicationIcon,
    },
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: socialImage, width: 1731, height: 909 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}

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
