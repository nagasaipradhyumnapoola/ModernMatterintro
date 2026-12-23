import type { MetadataRoute } from "next";

import { LAST_EDITED, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, lastModified: LAST_EDITED }];
}
