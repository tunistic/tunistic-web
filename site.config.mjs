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
  nav: [{ id: "home", href: "/", label: "Home" }],
};
