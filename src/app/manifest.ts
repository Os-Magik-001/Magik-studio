import type { MetadataRoute } from "next";
import { getBrand } from "@/lib/brand-server";

// The studio's app on a phone's home screen: it opens full screen, without the browser's bars,
// under the studio's own name and icon.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = await getBrand();
  return {
    name: brand.product,
    short_name: brand.short,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
