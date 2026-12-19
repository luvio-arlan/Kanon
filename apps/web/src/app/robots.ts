import type { MetadataRoute } from "next";
import { appUrl } from "./app-url";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/sample/", disallow: "/" },
    sitemap: new URL("/sitemap.xml", appUrl).href,
  };
}
