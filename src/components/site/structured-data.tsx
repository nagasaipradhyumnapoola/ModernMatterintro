import { ABOUT, EMAIL, OFFER, PHONE } from "./content";
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_SPACED, SITE_URL } from "@/lib/site";

/** The same facts the page shows, in the form search engines and AI assistants read. */
export function StructuredData() {
  const agency = { "@id": `${SITE_URL}/#agency` };
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        ...agency,
        name: SITE_NAME,
        alternateName: SITE_NAME_SPACED,
        url: `${SITE_URL}/`,
        logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/icon-512.png`, width: 512, height: 512 },
        image: `${SITE_URL}/opengraph-image.png`,
        description: ABOUT.body,
        slogan: ABOUT.tagline,
        email: EMAIL,
        telephone: PHONE,
        address: { "@type": "PostalAddress", addressLocality: "Chennai", addressRegion: "Tamil Nadu", addressCountry: "IN" },
        areaServed: [{ "@type": "City", name: "Chennai" }, { "@type": "Country", name: "India" }],
        contactPoint: { "@type": "ContactPoint", contactType: "sales", email: EMAIL, telephone: PHONE },
        brand: { "@type": "Brand", name: "TableAssist", description: "QR menus, ordering, billing and the kitchen, all in one place for your restaurant." },
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Services",
          itemListElement: OFFER.map((s) => ({
            "@type": "Offer",
            itemOffered: { "@type": "Service", name: s.name, description: s.text, provider: agency },
          })),
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: SITE_NAME,
        alternateName: SITE_NAME_SPACED,
        url: `${SITE_URL}/`,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
        publisher: agency,
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
