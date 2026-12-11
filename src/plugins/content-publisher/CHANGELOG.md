# Changelog

All notable changes to `strapi-plugin-content-publisher`. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [3.0.0] - 2026-12-11

2.0.0 was never released: that number was used on npm by mistake on 2026-11-29 and can't
be reused.

### Changed — breaking

- **Plugin collection types (`plugin::…`) can no longer be published from.** Their existing
  tracking records and published URLs are kept, but they are no longer synced.
- **Some saved mappings stop being used:** private fields, fields Strapi manages, and
  relations to types that cannot be published from (`author` → Users & Permissions user).
  They are ignored, not deleted, and there is no warning: check each platform's mapping after
  upgrading. Saving a platform's mapping replaces that platform's ignored fields.

### Security

- **Settings are validated on the server, not only in the settings page.** Only the
  project's own collection types (`api::…`) can be published from. Private fields and fields
  Strapi manages (`createdBy`, timestamps …) cannot be mapped, and a mapped field must be a
  type the platform field accepts. Settings that break these rules are ignored while they
  do, but kept in the store.
- The settings page no longer offers relations to types the server refuses.
- Tracking records of Strapi's internal types (`admin::`, `strapi::`,
  `plugin::users-permissions.` …), which only a crafted request could create, are deleted on
  the next start. Back up the database before upgrading.
- Private fields are removed from entries before they are copied into the publishing table
  or sent to a platform. A title copied from a private field becomes empty on the next sync.
- **The chat only reads content types the editor can read in full.** A role whose read
  access is limited (own entries only, some locales, some fields) no longer gets the chat's
  read tools for that type, since those tools run with the shared `STRAPI_MCP_TOKEN`.
  Localized types work when every locale is ticked. After adding a field or a locale, tick
  it on each role, or the chat leaves that type out; the debug log says why.

## [1.1.2] - 2026-12-06

1.1.1 was never published: the version was bumped twice before publishing.

### Fixed

- **Dev.to no longer rejects posts over their tags.** Tags are sent lowercase, with only
  letters and numbers, and at most 4, as Dev.to requires. `Strapi 5` is sent as `strapi5`
  and `Next.js` as `nextjs`. The tags in Strapi stay as they are.
- When a post has more than 4 tags, the success message says which 4 were sent to Dev.to,
  in the admin panel and in the MCP tool's reply.

### Documentation

- A "Troubleshooting and FAQ" section in the README: Bluesky posts without a link card,
  Dev.to tags, fields missing from the dropdowns, and each publish error with its fix.

## [1.1.0] - 2026-12-06

### Added

- **Map fields inside components.** The field mapping now lists the fields of single
  components with dotted names, such as `seo.canonicalURL` or `coverImage.media`, so a
  canonical URL or cover image kept in a component can be mapped to any platform
  ([#3](https://github.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/issues/3)).
  Up to 3 levels deep; repeatable components and dynamic zones are not listed.

### Changed

- An entry loaded for publishing now also populates the media and relations its mapping
  points at inside components. It used `populate: '*'`, which stops one level down.

## [1.0.1] - 2026-12-04

### Documentation

- Screenshots of the admin pages and the chat in the README.
- All environment variables in one README section, with where to get each one.
- The LinkedIn and Facebook redirect URLs to add to your apps.
- Corrected the 1.0.0 notes below: the 2.0.0 note, translations, Strapi versions and the audit.

## [1.0.0] - 2026-11-30

First public release.

A 2.0.0 was on npm for a few minutes on 2026-11-29 and then removed. 1.0.0 is the version to
install.

### Publishing

- **Publish to Dev.to, Medium, Bluesky, LinkedIn and Facebook** from the Strapi admin, one
  platform at a time or everywhere remaining at once.
- **Any collection type.** Tick the types to publish from in the publishing settings, then
  map each platform's fields (title, body, cover image, tags …) to that type's attributes.
- **The publishing table** lists every published entry with where it has gone, with search,
  filters, sorting, pagination and delete. A panel in the Content Manager's edit view does
  the same for the open entry.
- **Drafts are never published**, and a published entry is always sent as its live version,
  never with unsaved edits.
- Each platform can be turned off, and its credentials tested without publishing anything.

### Accounts and keys

- **API keys live in `.env` only** (Dev.to, Medium, Bluesky). The admin panel only shows
  whether each one is set.
- **LinkedIn and Facebook connect with a sign-in popup.** Their tokens are encrypted with
  Strapi's encryption service before they are stored, so `ENCRYPTION_KEY` is required.

### Permissions

- Separate permissions for viewing the publishing table, publishing, deleting, viewing the
  settings and changing them, under Settings → Roles → Plugins → Content Publisher.
- Each MCP tool has its own permission under **AI tools**, so an admin token or role only
  sees the tools it was given.

### AI chat (optional)

- A chat window that lists posts, checks platforms and publishes, using Claude through your
  own Anthropic API key. Every publish waits for the editor to approve it.
- The chat only gets the tools the editor's own role allows.
- Editors can pick Claude Haiku 4.5, Haiku 5.5, Sonnet 5.5 or Opus 5.5. The default is
  `ANTHROPIC_MODEL`, or Claude Haiku 4.5.
- The plugin's tools are added to Strapi's built-in MCP server (`/mcp`), so Claude Desktop,
  Cursor and other MCP clients can use them too.

### Public API

- `GET /api/content-publisher/posts` and `GET /api/content-publisher/posts/by-entry` return
  published entries and their platform links, for "Also on Dev.to" links on a frontend.
  Off until granted under Users & Permissions or on an API token.

### Also

- Plugin config is checked at startup: an unknown key under `'content-publisher'` stops
  Strapi with an error instead of being ignored.
- Built and tested against Strapi 5.60.0. `package.json` accepts Strapi 5.54 and later.
- `npm audit --omit=dev` reported no vulnerabilities at release.
