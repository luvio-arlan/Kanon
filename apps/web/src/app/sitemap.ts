import { SAMPLE_DOSSIER_SLUGS } from "@kanon/core";
import type { MetadataRoute } from "next";
import { appUrl } from "./app-url";
export default function sitemap(): MetadataRoute.Sitemap {
  return SAMPLE_DOSSIER_SLUGS.map((slug) => ({ url: new URL(`/sample/${slug}`, appUrl).href }));
}
