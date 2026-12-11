// services/chat/read-access.ts
//
// The chat reaches Strapi's MCP server with one shared admin token, so on its own it could
// use every tool that token can. This works out what the editor's own role allows, so the
// chat only gets the tools the Super Admin gave that role. A content type the role can only
// partly read gets no read tools at all, because the token would return all of it.

import type { Core } from '@strapi/strapi';

import { PUBLISH, TOOL_LIST_PLATFORMS, TOOL_LIST_POSTS, TOOL_PUBLISH_POST } from '../../permissions';

const CONTENT_MANAGER_READ = 'plugin::content-manager.explorer.read';
const PUBLISH_TOOL = 'content_publisher_publish_post';

// each plugin tool's own permission, under Plugins → Content Publisher → AI tools
const PLUGIN_TOOLS: Record<string, string> = {
  content_publisher_list_posts: TOOL_LIST_POSTS,
  content_publisher_list_platforms: TOOL_LIST_PLATFORMS,
  [PUBLISH_TOOL]: TOOL_PUBLISH_POST,
};

export type ChatAccess = {
  canPublish: boolean;
  // tool slugs of the content types the role can read, e.g. "blog" for list_blog
  readable: string[];
  // the plugin's own tools the role was given
  pluginTools: string[];
};

// Strapi's own naming for its MCP tools: api::blog.blog → "blog",
// plugin::users-permissions.user → "plugin-users-permissions_user"
export const toolSlug = (uid: string) => {
  const [namespace, name] = uid.split('::');
  const parts = name.split('.').map((part) => part.toLowerCase());
  if (namespace === 'api') return parts[0] === parts[1] ? parts[0] : parts.join('_');
  return `${namespace.toLowerCase()}-${parts.join('_')}`;
};

// getNestedFields is internal to Strapi, so an upgrade could rename it. Warned about once,
// not on every chat message.
let warnedNoFields = false;

// Every field path of a type, exactly as Strapi lists them when "all fields" is ticked for a
// role in Settings → Roles. Null when that service is not there to ask.
const allFields = (strapi: Core.Strapi, uid: string): string[] | null => {
  const contentTypeService: any = strapi.service('admin::content-type');
  const fields = contentTypeService?.getNestedFields?.((strapi.contentTypes as any)[uid], {
    components: strapi.components,
  });
  if (Array.isArray(fields)) return fields;

  if (!warnedNoFields) {
    warnedNoFields = true;
    strapi.log?.warn?.(
      '[content-publisher] admin::content-type.getNestedFields is missing, so the chat cannot read any content type.'
    );
  }
  return null;
};

// Every locale code of the project. Empty without i18n, or when asking for them fails.
export const allLocaleCodes = async (strapi: Core.Strapi): Promise<string[]> => {
  try {
    const locales = await (strapi.plugin('i18n') as any)?.service('locales')?.find();
    return Array.isArray(locales) ? locales.map((locale: any) => locale.code) : [];
  } catch {
    return [];
  }
};

// i18n adds `{ $and: [{ locale: { $in: [codes] } }] }` to every permission on a localized
// type, even when every locale is ticked. That exact shape, with every locale in it, is no
// limit at all. Anything more (Is creator, another operator) or a locale missing is a limit.
// With no locale codes known the answer is no, or a role limited to `fr` would pass.
export const isAllLocales = (conditions: any, localeCodes: string[]) => {
  const clauses = conditions?.$and;
  if (Object.keys(conditions ?? {}).length !== 1) return false;
  if (!Array.isArray(clauses) || clauses.length !== 1) return false;

  const clause = clauses[0] ?? {};
  if (Object.keys(clause).length !== 1 || Object.keys(clause.locale ?? {}).length !== 1) {
    return false;
  }
  const ticked = clause.locale.$in;
  if (!Array.isArray(ticked) || localeCodes.length === 0) return false;
  return localeCodes.every((code) => ticked.includes(code));
};

// Why the role cannot read a type in full, or null when it can. The read tools use the
// shared token, which sees every entry and field, so any limit on the role leaves it out:
// - a "cannot" rule,
// - a condition, such as "Is creator" or some locales only (all locales is fine),
// - a field the role may not read.
// When in doubt (an ability or service missing) the answer is no.
export const readProblem = (
  strapi: Core.Strapi,
  userAbility: any,
  uid: string,
  localeCodes: string[]
): string | null => {
  if (!userAbility?.can(CONTENT_MANAGER_READ, uid)) return 'the role cannot read it';
  if (typeof userAbility.possibleRulesFor !== 'function') return 'the role cannot be checked';

  const rules = userAbility.possibleRulesFor(CONTENT_MANAGER_READ, uid);
  if (rules.some((rule: any) => rule.inverted)) return 'a "cannot" rule narrows the read';
  if (rules.some((rule: any) => rule.conditions && !isAllLocales(rule.conditions, localeCodes))) {
    return 'the read is limited by a condition (own entries only, some locales …)';
  }

  const fields = allFields(strapi, uid);
  if (!fields) return 'its fields cannot be listed';
  const missing = fields.filter((field) => !userAbility.can(CONTENT_MANAGER_READ, uid, field));
  if (missing.length > 0) return `fields not ticked for the role: ${missing.join(', ')}`;
  return null;
};

export const canReadEverything = (
  strapi: Core.Strapi,
  userAbility: any,
  uid: string,
  localeCodes: string[] = []
) => readProblem(strapi, userAbility, uid, localeCodes) === null;

// The types the chat can read for this role. A type the role can open in the Content Manager
// but the chat leaves out is logged with the reason, so a missing tool can be explained.
const readableTypes = (strapi: Core.Strapi, userAbility: any, localeCodes: string[]) =>
  Object.keys(strapi.contentTypes).filter((uid) => {
    if (!userAbility?.can(CONTENT_MANAGER_READ, uid)) return false;

    const problem = readProblem(strapi, userAbility, uid, localeCodes);
    if (problem) {
      strapi.log?.debug?.(`[content-publisher] The chat leaves out ${uid}: ${problem}.`);
    }
    return !problem;
  });

// Read-only Content Manager tools (list_blog, get_tag …) for the types the role can read,
// plus the plugin tools the role was given. Writes such as update_* or delete_* are always
// left out, and so are user accounts, so the chat only ever changes something through the
// approved publish tool.
export const isAllowed = (name: string, access: ChatAccess) => {
  if (name === PUBLISH_TOOL) return access.canPublish && access.pluginTools.includes(name);
  if (name in PLUGIN_TOOLS) return access.pluginTools.includes(name);
  // "list_blog" → "blog"
  const slug = name.match(/^(list|get)_(.+)$/)?.[2];
  return Boolean(slug) && !name.includes('users-permissions') && access.readable.includes(slug);
};

// localeCodes: every locale of the project (allLocaleCodes), fetched once per request
export const chatAccess = (
  strapi: Core.Strapi,
  userAbility: any,
  localeCodes: string[] = []
): ChatAccess => {
  const can = (action: string, subject?: string) => Boolean(userAbility?.can(action, subject));

  return {
    canPublish: can(PUBLISH),
    readable: readableTypes(strapi, userAbility, localeCodes).map(toolSlug),
    pluginTools: Object.keys(PLUGIN_TOOLS).filter((name) => can(PLUGIN_TOOLS[name])),
  };
};
