<p align="left"><img src="https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/logo.png" width="72" alt="Content Publisher"></p>

# Content Publisher

Publish Strapi content to **Dev.to**, **Medium**, **Bluesky**, **LinkedIn** and
**Facebook** from the admin panel, and keep track of where each entry ended up.

You choose which collection types are publishable, map each platform's fields onto your own
attributes, and publish from either the plugin's page or the Content Manager's edit view.

The plugin is free and every feature works without a paid service. The optional AI chat
uses your own Anthropic API key; nothing else needs it.

![How Content Publisher fits together: the admin pages and the chat all go through one publish path on the server, which sends to each platform](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/overview.png)

## Prerequisites

- Strapi **5.54 or later** (built and tested on 5.60)
- Node.js **20 to 26**, the same versions Strapi 5 supports. Use 22 or later: Node 20 is past
  end of life.
- An account on each platform you want to publish to, with an API key or app

## Install

```bash
npm install strapi-plugin-content-publisher
# or
yarn add strapi-plugin-content-publisher
```

Enable it in `config/plugins.ts`:

```ts
export default {
  'content-publisher': { enabled: true },
};
```

## Environment variables

Every secret the plugin uses goes in your Strapi project's **root `.env` file**. There is
deliberately no way to type or paste them into the admin panel. Restart Strapi after changing
`.env`.

Only `ENCRYPTION_KEY` is always required. Add the lines for the platforms you use, and the
chat lines only if you want the chat.

```bash
# .env

# Required: encrypts the LinkedIn and Facebook sign-in tokens before they are stored
ENCRYPTION_KEY=<a random string>

# Dev.to
DEVTO_API_KEY=

# Medium
MEDIUM_USER_ID=
MEDIUM_API_TOKEN=

# Bluesky
BLUESKY_IDENTIFIER=          # your handle, for example you.bsky.social
BLUESKY_APP_PASSWORD=        # an app password (xxxx-xxxx-xxxx-xxxx), never your account password

# LinkedIn (then click "Connect LinkedIn" in the publishing settings)
LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=

# Facebook Page (then click "Connect Facebook" in the publishing settings)
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=

# Optional: the AI chat
ANTHROPIC_API_KEY=
STRAPI_MCP_TOKEN=
# ANTHROPIC_MODEL=claude-sonnet-5-5   # default: claude-haiku-4-5
```

| Variable | Where to get it |
| --- | --- |
| `ENCRYPTION_KEY` | Any random string. New Strapi projects already have one. See below. |
| `DEVTO_API_KEY` | Dev.to: Settings → Extensions → API Keys |
| `MEDIUM_USER_ID`, `MEDIUM_API_TOKEN` | Medium: Settings → Integration tokens |
| `BLUESKY_IDENTIFIER`, `BLUESKY_APP_PASSWORD` | Your handle, plus Bluesky: Settings → Privacy and Security → App Passwords |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | Your app at linkedin.com/developers |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | Your app at developers.facebook.com |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `STRAPI_MCP_TOKEN` | Strapi: Settings → Administration Panel → Admin Tokens. See [Publishing assistant](#publishing-assistant-optional-chat). |
| `ANTHROPIC_MODEL` | Optional. The chat's default model; editors can still pick another in the chat. |

> Bluesky wants an *app password* (`xxxx-xxxx-xxxx-xxxx`), never your account password. It is
> revocable and cannot change your account.

### The encryption key

The LinkedIn and Facebook sign-in tokens are encrypted before they are stored, using
Strapi's own encryption service. `config/admin.ts` must read the key:

```ts
export default ({ env }) => ({
  // ...existing config
  secrets: {
    encryptionKey: env('ENCRYPTION_KEY'),
  },
});
```

Without it the plugin **refuses** to store a token rather than storing it in plain text. New
Strapi projects generate this value already.

### LinkedIn and Facebook redirect URLs

LinkedIn and Facebook send you back to Strapi after you sign in. Add these redirect URLs to
your LinkedIn and Facebook apps, with your Strapi server's address in front:

```text
<your Strapi URL>/content-publisher/connect/linkedIn/callback
<your Strapi URL>/content-publisher/connect/facebook/callback
```

For example `http://localhost:1337/content-publisher/connect/linkedIn/callback` while
developing. Strapi builds these from its `url` setting in `config/server.ts`, so set that to
your public address in production.

## Setup

Go to **Content Publisher → Publishing settings**.

1. **Collection types**: pick what you publish from. Entries that already exist are picked
   up straight away, not just ones created afterwards.

   ![Choosing the collection types to publish from in the publishing settings](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/settings-collection-types.png)

2. **Platforms**: open a platform to check its credentials and map its fields.

The settings page shows each credential as **Set in .env** or **Missing**, never the value or
any part of it. Use **Test connection** to check them without publishing anything.

### Field mapping

Each platform declares the fields its API expects, and you choose which of your attributes
feeds each one. Dropdowns are filtered by type, so a cover image field only offers media
attributes. Relations get a second dropdown for the attribute holding the text: pick `tags`,
then `name`.

Only your own collection types (`api::…`) can be published from. Private fields (passwords,
tokens, anything marked private) and fields Strapi manages (`id`, `createdBy`, timestamps …)
are never offered, and the server refuses them if sent directly.

![The Medium platform opened in the settings: its two credentials show "Set in .env", and each Medium field has a dropdown of the Blog type's attributes](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/settings-field-mapping.png)

A collection type with no mapping is told so at publish time rather than quietly sending a
post with empty fields.

## Publishing

**From the plugin page**: a table of every published entry, showing which platforms each one
has reached. Publish to one platform or to everywhere remaining at once.

![The publishing table, with each entry's platforms and a Publish menu per row](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/publishing-table.png)

**From the Content Manager**: a panel in the edit view of any configured collection type.

![The "Publish to" panel in the Content Manager's edit view, showing 2 of 5 platforms published](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/edit-view-panel.png)

Only entries that are **published in Strapi** are listed. Drafts are not offered, and moving
an entry back to draft hides it without losing the record of where it was already published.

## Permissions

Five actions, under *Settings → Roles*:

| Action | Grants |
| --- | --- |
| `Access the publishing table` | the menu link, the publishing table, the edit-view panel and the chat (read-only) |
| `Publish posts to platforms` | publishing from the table, the edit view and the chat; needs the table permission too |
| `Delete posts from the publishing table` | deleting tracking records; needs the table permission too |
| `Access the publishing settings` | viewing the settings page |
| `Change the publishing settings` | choosing collection types, saving field mappings, turning platforms on or off, testing connections, and connecting LinkedIn and Facebook (API keys stay in `.env`) |

![The Content Publisher permissions on a role, under General and AI tools](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/permissions-role.png)

A role with only *Access the publishing table* sees where everything is published but
cannot publish or delete.

The chat follows each editor's role too. It can only look up content types the role can
read in full in the Content Manager, and only use the plugin tools ticked for that role under
**AI tools**. Publishing from the chat needs both *Publish posts to platforms* and
*Publish a post*. Existing roles need the AI tools ticked before the chat can use them.

"In full" means every entry and every field. The chat looks content up with the shared
`STRAPI_MCP_TOKEN`, so a role limited to its own entries (*Is creator*), to some locales or
to some fields cannot look up that content type in the chat at all. Otherwise the chat
would show it more than the Content Manager does. A localized type works when every locale
is ticked for the role.

After adding a field or a locale, tick it on each role (or re-save the role), or the chat
stops looking up that type for it. Strapi's debug log says which type was left out and why.

Under **AI tools**, one action per MCP tool, so an admin token or role can be given each
tool on its own (for example the two list tools without publishing):

| Action | Tool |
| --- | --- |
| `List posts` | `content_publisher_list_posts` |
| `List platforms` | `content_publisher_list_platforms` |
| `Publish a post` | `content_publisher_publish_post` |

![An admin token given only the List posts and List platforms AI tools](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/permissions-ai-tools.png)

Settings are kept separate from the table on purpose: seeing what you can publish should not
imply seeing where it goes or which credentials exist. New actions are not granted to existing
roles automatically. Super Admin has them, everyone else needs them ticked.

## Public API (read-only)

Two content-api routes let a frontend show where an entry was published, for example
"Also on Dev.to / Medium" links under a blog post, or a canonical link.

| Route | Returns |
| --- | --- |
| `GET /api/content-publisher/posts?_q=&page=&pageSize=` | Published entries and their platform links, paginated (max 100 per page) |
| `GET /api/content-publisher/posts/by-entry?contentType=api::blog.blog&entryId=<documentId>` | One entry's links, or 404 if it is not published |

```json
{
  "data": {
    "title": "Understanding Strapi 5's Document Service API",
    "contentType": "api::blog.blog",
    "entryId": "x8k2…",
    "published": { "devTo": "https://dev.to/…", "medium": null, "bluesky": "https://bsky.app/…", "linkedIn": null, "facebook": null }
  }
}
```

They are **off until you grant them**: *Settings → Users & Permissions → Roles → Public →
Content-publisher → Posts*, tick `find` and/or `findByEntry`. Or tick them on an API token
instead to keep them private to your frontend's server.

![The Public role with the Content-publisher find and findByEntry actions ticked](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/public-api-permissions.png)

Only published entries and their links are returned; drafts and internal fields never are.
Publishing, deleting and settings stay admin-only, with no content-api route.

## Adding a platform

1. Describe the API's fields in `server/src/platforms/<name>.ts`.
2. Add it to `PLATFORMS` in `server/src/platforms/index.ts`.
3. Write the request in `server/src/services/publishers/` and add it to `senders` in
   `server/src/services/publish-post.ts`. The publish route, controller and MCP tool take
   any platform key, so they need no change.

The settings page builds itself from that definition, so no admin code changes.

## Known limitations

- **Medium's write API is archived.** It only ever supported creating posts (no updates, no
  deletes, no stats) and may reject requests outright. Test the connection before relying
  on it.
- **Bluesky posts are capped** at 300 graphemes and 3,000 UTF-8 bytes. Longer text is trimmed
  on a grapheme boundary, and a link card points back at the original.
- **One tracked entry per document.** Localised entries are not yet handled separately.

## Publishing assistant (optional chat)

The chat is optional. Without its variables the rest of the plugin works the same.

A floating chat button on the plugin's pages lets editors ask what has been published where,
and publish posts by asking. Every publish waits for the editor to click **Publish** in the
chat. It runs on the Vercel AI SDK and Claude, and works through Strapi's built-in MCP
server, so it uses the same publish logic as the table.

![The publishing assistant open over the publishing table, with suggested questions](https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/chat.png)

To turn it on:

1. Add `ANTHROPIC_API_KEY` and `STRAPI_MCP_TOKEN` to `.env` (see
   [Environment variables](#environment-variables)) and restart Strapi.
2. Turn MCP on in `config/server.ts` (`mcp: { enabled: true }`).
3. Give the admin token the three **AI tools** permissions under Content Publisher, and
   Content Manager **read** on your publishable types.

`STRAPI_MCP_TOKEN` stays in your own `.env`. The plugin only sends it to your Strapi's own
`/mcp` endpoint, never to Anthropic or any other service.

<img src="https://raw.githubusercontent.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/main/src/plugins/content-publisher/docs/images/chat-approval.png" width="360" alt="The chat asking for approval before publishing a post to Dev.to, with Publish and Cancel buttons">

## Troubleshooting and FAQ

### My post reached Bluesky as plain text, with no link card

The link card (link, heading, summary and image) is only added when the **Link** field has
a value. If Link isn't mapped, or this entry's mapped field is empty, the post goes out as
text only, without an error. Map Link to a field that holds a full URL, such as
`canonicalUrl` or `seo.canonicalURL`, and fill it in on the entry.

### The Bluesky card has no image

Bluesky caps a card image at 1 MB, so a larger image is left off. The post still goes out,
and a warning is written to the Strapi server log. Use an image under 1 MB.

### Dev.to says a tag "contains non-alphanumeric or prohibited unicode characters"

Dev.to only accepts tags made of letters and numbers, and at most 4 per post. From 1.1.2
the plugin cleans tags before sending them: `Strapi 5` is sent as `strapi5`, `Next.js` as
`nextjs`, and only the first 4 are kept. The message after publishing says which 4 were
sent. On 1.1.0 or earlier, update the plugin or rename the tags.

### A field I want to map isn't in the dropdown

Each dropdown only lists attributes of the types that platform field accepts, so a cover
image field only shows media. From 1.1.0, fields inside a component are listed too, with
dotted names such as `seo › canonicalURL`. Repeatable components and dynamic zones are not
listed, because they hold a list rather than one value.

### "No Dev.to field mapping saved for api::article.article"

That platform has no mapping for this collection type yet. Open **Settings → Content
Publisher**, pick the platform and the type, map the fields and save.

### "This entry is not published. Publish it in Strapi first."

Only the published version of an entry is sent, never a draft. Publish the entry in the
Content Manager, then publish it to the platform.

### "… is already on Dev.to"

Each entry is published to each platform once, so a second click doesn't create a
duplicate. To post it again, delete the post on the platform, then delete the entry's row
in the publishing table. That only removes the plugin's record of where it went; the entry
itself isn't touched. The row comes back with no links the next time the entry is saved or
Strapi restarts.

### "Dev.to is missing DEVTO_API_KEY. Add it to the .env file and restart Strapi."

The platform's keys are read from `.env` only, when Strapi starts. Add the variable from
[Environment variables](#environment-variables), then restart Strapi.

### "Dev.to is turned off in the publishing settings."

Turn the platform back on in **Settings → Content Publisher**.

### LinkedIn or Facebook says it's "not connected" or the connection "has expired"

Click **Connect LinkedIn** or **Connect Facebook** in the publishing settings again. If the
sign-in popup shows a redirect error, add the redirect URL from
[LinkedIn and Facebook redirect URLs](#linkedin-and-facebook-redirect-urls) to your app.
"Could not decrypt the token" means `ENCRYPTION_KEY` changed since you connected: connect
again.

### Images are missing on Dev.to or Medium while I test locally

Uploads stored by Strapi are sent as `<your Strapi URL>/uploads/...`. Dev.to and Medium
fetch the image from that address themselves, so they can't reach `localhost`. Test images
from a public Strapi URL, or use an upload provider such as S3 or Cloudinary.

### The chat asks for `ANTHROPIC_API_KEY` or `STRAPI_MCP_TOKEN`, or can't publish

Check the three steps under [Publishing assistant](#publishing-assistant-optional-chat):
both variables in `.env` and Strapi restarted, MCP turned on in `config/server.ts`, and the
admin token given the **AI tools** permissions and Content Manager **read** on your types.

## Reporting issues

Found a bug or want a feature? Open an issue at
[github.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/issues](https://github.com/Theodore-Kelechukwu-Onyejiaku/custom-strapi-plugin/issues).
Include your Strapi and Node.js versions, the platform involved, and the error message
shown in the admin or the Strapi logs. Please don't paste API keys or tokens.

## License

MIT
