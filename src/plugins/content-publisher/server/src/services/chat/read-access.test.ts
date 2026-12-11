// services/chat/read-access.test.ts
//
// The chat only gets the tools the editor's role allows. Checks the tool naming matches
// Strapi's own, that each kind of tool follows the right permission, and that a type the
// role can only partly read gets no read tools (the shared token would return all of it).

import { createRequire } from 'node:module';
import path from 'node:path';
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { describe, expect, it, vi } from 'vitest';

import { canReadEverything, chatAccess, isAllowed, readProblem, toolSlug } from './read-access';
import { PUBLISH, TOOL_LIST_POSTS, TOOL_PUBLISH_POST } from '../../permissions';

// Strapi's own helpers. These files aren't in the packages' exports, so they're loaded by path.
const require = createRequire(__filename);
const packageDir = (name: string) => path.dirname(require.resolve(`${name}/package.json`));
const { slugifyUidForMcpToolName } = require(
  path.join(packageDir('@strapi/content-manager'), 'dist/server/mcp/utils.js')
);
const { getNestedFields } = require(
  path.join(packageDir('@strapi/admin'), 'dist/server/server/src/services/content-type.js')
);

const READ = 'plugin::content-manager.explorer.read';

const strapi: any = {
  contentTypes: {
    'api::blog.blog': {
      attributes: {
        title: { type: 'string' },
        content: { type: 'richtext' },
        seo: { type: 'component', component: 'shared.seo' },
      },
    },
    'api::tutorial.tutorial': { attributes: { title: { type: 'string' } } },
    'api::tag.tag': { attributes: { name: { type: 'string' } } },
  },
  components: { 'shared.seo': { attributes: { metaTitle: { type: 'string' } } } },
  // the real admin::content-type service, which lists a type's fields the way Settings → Roles does
  service: (name: string) => (name === 'admin::content-type' ? { getNestedFields } : undefined),
  log: { debug: vi.fn(), warn: vi.fn() },
};

// A role built the way Strapi builds one: one rule per permission, with the field list Strapi
// saves for it and its condition, if any.
type Permission = { action: string; subject?: string; fields?: string[]; conditions?: object };
const roleWith = (permissions: Permission[]) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);
  permissions.forEach(({ action, subject, fields, conditions }) =>
    (can as any)(action, subject ?? 'all', fields, conditions)
  );
  return build();
};

// "All fields" ticked: Strapi saves every field path, not an empty list
const fullRead = (subject: string, conditions?: object) => ({
  action: READ,
  subject,
  fields: getNestedFields(strapi.contentTypes[subject], { components: strapi.components }),
  conditions,
});

// a role that can read blogs and tags in full (not tutorials), list posts, and nothing else
const editor = roleWith([
  fullRead('api::blog.blog'),
  fullRead('api::tag.tag'),
  { action: TOOL_LIST_POSTS },
]);

describe('toolSlug', () => {
  it('matches the names Strapi gives its MCP tools', () => {
    const uids = ['api::blog.blog', 'api::blog.post', 'plugin::users-permissions.user'];
    uids.forEach((uid) => expect(toolSlug(uid)).toBe(slugifyUidForMcpToolName(uid)));
  });
});

describe('isAllowed', () => {
  const access = chatAccess(strapi, editor);

  it('keeps read tools only for types the role can read', () => {
    expect(isAllowed('list_blog', access)).toBe(true);
    expect(isAllowed('get_tag', access)).toBe(true);
    expect(isAllowed('list_tutorial', access)).toBe(false);
  });

  it('never keeps write tools', () => {
    expect(isAllowed('update_blog', access)).toBe(false);
    expect(isAllowed('delete_blog', access)).toBe(false);
  });

  it('keeps plugin tools only when the role has their AI tools permission', () => {
    expect(isAllowed('content_publisher_list_posts', access)).toBe(true);
    expect(isAllowed('content_publisher_list_platforms', access)).toBe(false);
  });

  it('needs both publish permissions for the publish tool', () => {
    const onlyTool = chatAccess(strapi, roleWith([{ action: TOOL_PUBLISH_POST }]));
    const both = chatAccess(strapi, roleWith([{ action: TOOL_PUBLISH_POST }, { action: PUBLISH }]));
    expect(isAllowed('content_publisher_publish_post', onlyTool)).toBe(false);
    expect(isAllowed('content_publisher_publish_post', both)).toBe(true);
  });
});

describe('canReadEverything', () => {
  const blog = 'api::blog.blog';

  it('is true when every entry and every field can be read', () => {
    expect(canReadEverything(strapi, roleWith([fullRead(blog)]), blog)).toBe(true);
  });

  it('is false for "own entries only" (Is creator)', () => {
    const author = roleWith([fullRead(blog, { 'createdBy.id': 1 })]);
    expect(canReadEverything(strapi, author, blog)).toBe(false);
    expect(chatAccess(strapi, author).readable).not.toContain('blog');
  });

  describe('on a localized type', () => {
    // the condition i18n adds to every permission on a localized type (engine.willRegisterPermission)
    const i18nLimit = (codes: string[]) => ({ $and: [{ locale: { $in: codes } }] });
    const project = ['en', 'fr'];

    it('is true when every locale is ticked, which i18n still adds as a condition', () => {
      const allLocales = roleWith([fullRead(blog, i18nLimit(['fr', 'en']))]);
      expect(canReadEverything(strapi, allLocales, blog, project)).toBe(true);
      expect(chatAccess(strapi, allLocales, project).readable).toContain('blog');
    });

    it('is false when only some locales are ticked', () => {
      const french = roleWith([fullRead(blog, i18nLimit(['fr']))]);
      expect(canReadEverything(strapi, french, blog, project)).toBe(false);
    });

    it('is false when the project locales are unknown', () => {
      const french = roleWith([fullRead(blog, i18nLimit(['fr']))]);
      expect(canReadEverything(strapi, french, blog, [])).toBe(false);
    });

    it('is false for "Is creator" on top of all locales', () => {
      const conditions = { $and: [{ $or: [{ 'createdBy.id': 1 }] }, { locale: { $in: project } }] };
      const author = roleWith([fullRead(blog, conditions)]);
      expect(canReadEverything(strapi, author, blog, project)).toBe(false);
    });
  });

  it('logs why a type the role can open is left out, naming a field added later', () => {
    // `excerpt` was added to Blog after the role was saved, so the role does not have it
    const fields = getNestedFields(strapi.contentTypes[blog], { components: strapi.components });
    const withExcerpt = {
      ...strapi,
      contentTypes: {
        ...strapi.contentTypes,
        [blog]: { attributes: { ...strapi.contentTypes[blog].attributes, excerpt: { type: 'text' } } },
      },
      log: { debug: vi.fn(), warn: vi.fn() },
    };
    const role = roleWith([{ action: READ, subject: blog, fields }]);

    expect(readProblem(withExcerpt, role, blog, [])).toContain('excerpt');
    expect(chatAccess(withExcerpt, role).readable).not.toContain('blog');
    expect(withExcerpt.log.debug).toHaveBeenCalledWith(expect.stringContaining('excerpt'));
  });

  it('is false when some fields are not ticked, including inside a component', () => {
    const noContent = roleWith([{ action: READ, subject: blog, fields: ['title', 'seo.metaTitle'] }]);
    const noSeo = roleWith([{ action: READ, subject: blog, fields: ['title', 'content'] }]);
    expect(canReadEverything(strapi, noContent, blog)).toBe(false);
    expect(canReadEverything(strapi, noSeo, blog)).toBe(false);
  });

  it('is false when a "cannot" rule narrows the read', () => {
    const { can, cannot, build } = new AbilityBuilder(createMongoAbility);
    (can as any)(READ, blog);
    (cannot as any)(READ, blog, { title: 'Secret' });
    expect(canReadEverything(strapi, build(), blog)).toBe(false);
  });

  it('is false when the field list cannot be checked, and warns about it once', () => {
    const noService = { ...strapi, service: () => undefined, log: { warn: vi.fn() } };
    const role = roleWith([fullRead(blog)]);

    expect(canReadEverything(noService, role, blog)).toBe(false);
    expect(canReadEverything(noService, role, blog)).toBe(false);
    expect(noService.log.warn).toHaveBeenCalledTimes(1);
  });
});
