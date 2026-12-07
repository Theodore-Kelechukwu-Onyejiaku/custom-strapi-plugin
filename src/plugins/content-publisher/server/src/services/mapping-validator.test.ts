// services/mapping-validator.test.ts
//
// Only the project's own collection types can be published from, and only fields that are
// neither private nor managed by Strapi can be mapped. Checked when saving, again when the
// settings are read, and once more when an entry is copied into a tracking record.

import { describe, expect, it } from 'vitest';

import { getPlatform } from '../platforms';
import { listContentTypes } from './content-types';
import { withoutPrivate } from './field-paths';
import { cleanPlatforms, validateMapping } from './mapping-validator';
import { setContentTypes } from './setting-writes';
import { getSettings } from './settings-store';
import { snapshotOf } from './tracking';

// Strapi's isPrivateAttribute reads the global `strapi` for the private-attributes config
(globalThis as any).strapi = { config: { get: (_key: string, fallback: unknown) => fallback } };

const contentTypes = {
  'api::blog.blog': {
    uid: 'api::blog.blog',
    kind: 'collectionType',
    info: { displayName: 'Blog' },
    attributes: {
      title: { type: 'string' },
      secret: { type: 'string', private: true },
      content: { type: 'richtext' },
      tags: { type: 'relation', target: 'api::tag.tag' },
      owner: { type: 'relation', target: 'admin::user' },
      createdBy: { type: 'relation', target: 'admin::user', private: true },
    },
  },
  'api::tag.tag': {
    uid: 'api::tag.tag',
    kind: 'collectionType',
    info: { displayName: 'Tag' },
    attributes: { name: { type: 'string' }, note: { type: 'text', private: true } },
  },
  'api::homepage.homepage': {
    uid: 'api::homepage.homepage',
    kind: 'singleType',
    attributes: { title: { type: 'string' } },
  },
  'admin::user': {
    uid: 'admin::user',
    kind: 'collectionType',
    attributes: {
      email: { type: 'email' },
      password: { type: 'password', private: true },
      resetPasswordToken: { type: 'string', private: true },
    },
  },
  'plugin::users-permissions.user': {
    uid: 'plugin::users-permissions.user',
    kind: 'collectionType',
    attributes: { email: { type: 'email' } },
  },
};

// A Strapi with an in-memory core store holding `saved` as the plugin's settings.
const makeStrapi = (saved: any = {}): any => {
  let value = saved;
  return {
    contentTypes,
    components: {},
    config: { get: (_key: string, fallback: unknown) => fallback },
    store: () => ({
      get: async () => value,
      set: async ({ value: next }: any) => {
        value = next;
      },
    }),
  };
};

const devTo: any = getPlatform('devTo');
const mapping = (fieldMap: Record<string, string | null>) => ({ 'api::blog.blog': fieldMap });

describe('setContentTypes', () => {
  it("saves the project's own collection types", async () => {
    const saved = await setContentTypes(makeStrapi(), ['api::blog.blog']);
    expect(saved.contentTypes).toEqual(['api::blog.blog']);
  });

  it('refuses admin, plugin and single types', async () => {
    for (const uid of ['admin::user', 'plugin::users-permissions.user', 'api::homepage.homepage']) {
      await expect(setContentTypes(makeStrapi(), [uid])).rejects.toThrow(uid);
    }
  });
});

describe('validateMapping', () => {
  const strapi = makeStrapi();

  it('accepts a mapping of normal fields', () => {
    expect(() =>
      validateMapping(strapi, devTo, mapping({ title: 'title', tags: 'tags', tags__item: 'name' }))
    ).not.toThrow();
  });

  it('refuses a type that is not one of the project’s collection types', () => {
    expect(() => validateMapping(strapi, devTo, { 'admin::user': { title: 'email' } })).toThrow(
      'admin::user'
    );
  });

  it('refuses private and Strapi-managed fields', () => {
    expect(() => validateMapping(strapi, devTo, mapping({ title: 'secret' }))).toThrow('secret');
    expect(() => validateMapping(strapi, devTo, mapping({ tags: 'createdBy' }))).toThrow(
      'createdBy'
    );
  });

  it('refuses a field of a type the platform field does not accept', () => {
    expect(() => validateMapping(strapi, devTo, mapping({ title: 'tags' }))).toThrow('relation');
  });

  it('refuses a private field on the related type, and relations to admin users', () => {
    expect(() =>
      validateMapping(strapi, devTo, mapping({ tags: 'tags', tags__item: 'note' }))
    ).toThrow('note');
    expect(() =>
      validateMapping(strapi, devTo, mapping({ tags: 'owner', tags__item: 'email' }))
    ).toThrow('admin::user');
    expect(() => validateMapping(strapi, devTo, mapping({ tags: 'owner' }))).toThrow(
      'admin::user'
    );
  });

  it('refuses names inherited from Object.prototype', () => {
    expect(() => validateMapping(strapi, devTo, mapping({ title: 'constructor' }))).toThrow();
  });
});

describe('settings saved by an older version', () => {
  const unsafe = {
    contentTypes: ['api::blog.blog', 'admin::user'],
    platforms: {
      devTo: {
        'admin::user': { title: 'resetPasswordToken' },
        'api::blog.blog': { title: 'secret', body_markdown: 'content', tags: 'owner', tags__item: 'email' },
      },
    },
  };

  it('are cleaned when read', async () => {
    const settings = await getSettings(makeStrapi(unsafe));

    expect(settings.contentTypes).toEqual(['api::blog.blog']);
    expect(settings.platforms).toEqual({
      devTo: { 'api::blog.blog': { body_markdown: 'content' } },
    });
  });

  it('never copy a private field into a tracking record title', async () => {
    const strapi = makeStrapi(unsafe);
    const entry = { documentId: 'abc', title: 'Hello', secret: 'reset-token-123' };

    const snapshot = await snapshotOf(strapi, 'api::blog.blog', entry, true);
    expect(snapshot.title).toBe('Hello');
  });

  it('drop unknown platforms and non-object values', () => {
    expect(cleanPlatforms(makeStrapi(), { nope: {}, devTo: 'x' })).toEqual({});
  });
});

describe('withoutPrivate', () => {
  it('removes private fields at the top level and inside relations', () => {
    const strapi = makeStrapi();
    const entry = {
      title: 'Hello',
      secret: 's',
      createdBy: { email: 'admin@example.com' },
      tags: [{ name: 'strapi', note: 'internal' }],
    };

    expect(withoutPrivate(strapi, contentTypes['api::blog.blog'], entry)).toEqual({
      title: 'Hello',
      tags: [{ name: 'strapi' }],
    });
  });
});

describe('listContentTypes', () => {
  it("offers only the project's collection types, without private or managed fields", () => {
    const listed = listContentTypes(makeStrapi());

    expect(listed.map((one: any) => one.uid)).toEqual(['api::blog.blog', 'api::tag.tag']);
    expect(listed[0].attributes.map((one: any) => one.name)).toEqual([
      'title',
      'content',
      'tags',
      'owner',
    ]);
  });
});
