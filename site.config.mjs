// Site-wide settings. The build substitutes these into every page as {{TOKENS}}.
//
// Placeholders on purpose: TUN-3 owns the brand (name treatment, voice, design) and the
// hosting/domain work owns the address. Change them here, once, and every page follows.

export default {
  // Working name for the site; shown in <title>, the header and the footer.
  siteName: "Tunistic Capital",

  // Canonical origin: https, no trailing slash. Used in the build and in the README.
  siteUrl: "https://tunistic.com",

  // {{API_VERSION}} in pages. There is no API yet, so this is a placeholder string, not a promise.
  apiVersion: "0.0.0-placeholder",

  // Header navigation. Add a page here once it exists, so no link can go stale.
  nav: [
    { id: "home", href: "/", label: "Home" },
    { id: "about", href: "/about/", label: "About" },
    { id: "approach", href: "/approach/", label: "Approach" },
    { id: "contact", href: "/contact/", label: "Contact" },
  ],

  // SEO and metadata defaults. Pages can override most of this in their front-matter
  // (see the README); anything left empty here is simply not emitted.
  seo: {
    language: "en",
    locale: "en_US",

    // Default social card, copied from src/static/. A 1200×630 PNG placeholder until TUN-3
    // has real brand art. A page can point at another image with `"image"` in its front-matter.
    socialImage: "/og-image.png",
    socialImageAlt: "Tunistic Capital",
    socialImageWidth: 1200,
    socialImageHeight: 630,
    twitterCard: "summary_large_image",

    // twitter:site handle, with or without the "@". Empty = the tag is omitted.
    twitterSite: "",

    // Organization structured data. Empty values are omitted; fill them once TUN-3 decides
    // on the brand's public profiles and logo.
    organization: {
      logo: "",
      sameAs: [],
    },

    // Extra paths robots.txt should keep crawlers out of. There are none today.
    robotsDisallow: [],
  },
};
