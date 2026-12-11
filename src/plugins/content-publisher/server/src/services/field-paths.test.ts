// services/field-paths.test.ts
//
// Fields inside components: listing them for the settings page, reading them from an
// entry, and populating them when the entry is loaded for publishing.

import { describe, expect, it } from 'vitest';
import { findAttribute, populateFor, readPath } from './field-paths';
import { listContentTypes } from './content-types';
import { resolveFields } from './resolve-fields';

const blog = {
  uid: 'api::blog.blog',
  kind: 'collectionType',
  info: { displayName: 'Blog' },
  attributes: {
    title: { type: 'string' },
    seo: { type: 'component', component: 'shared.seo' },
    coverImage: { type: 'component', component: 'shared.image' },
    gallery: { type: 'component', component: 'shared.image', repeatable: true },
    tags: { type: 'relation', target: 'api::tag.tag' },
  },
};

const strapi: any = {
  contentTypes: { 'api::blog.blog': blog },
  components: {
    'shared.seo': { attributes: { canonicalURL: { type: 'string' }, metaImage: { type: 'media' } } },
    'shared.image': { attributes: { media: { type: 'media' }, alt: { type: 'string' } } },
  },
  config: { get: () => 'https://cms.example.com' },
};

// Strapi's isPrivateAttribute reads the global `strapi` for the private-attributes config
(globalThis as any).strapi = { config: { get: (_key: string, fallback: unknown) => fallback } };

describe('findAttribute', () => {
  it('finds a field inside a component', () => {
    expect(findAttribute(strapi, blog, 'seo.canonicalURL')?.type).toBe('string');
  });

  it('does not walk into a repeatable component or a missing field', () => {
    expect(findAttribute(strapi, blog, 'gallery.media')).toBeNull();
    expect(findAttribute(strapi, blog, 'seo.nothing')).toBeNull();
  });
});

describe('listContentTypes', () => {
  it('lists the fields inside single components with dotted names', () => {
    const names = listContentTypes(strapi)[0].attributes.map((one: any) => one.name);
    expect(names).toContain('seo.canonicalURL');
    expect(names).toContain('coverImage.media');
    expect(names).not.toContain('gallery.media');
  });
});

describe('populateFor', () => {
  it('populates nested media but not a nested text field', () => {
    const populate = populateFor(strapi, blog, ['seo.canonicalURL', 'coverImage.media']);
    expect(populate.seo).toBe(true);
    expect(populate.coverImage).toEqual({ populate: { media: true } });
    expect(populate.tags).toBe(true);
  });
});

describe('resolveFields', () => {
  it('reads a dotted text field and a dotted media field', () => {
    const platform: any = {
      fields: [{ key: 'canonical_url' }, { key: 'main_image' }],
    };
    const fieldMap = { canonical_url: 'seo.canonicalURL', main_image: 'coverImage.media' };
    const entry = {
      seo: { canonicalURL: 'https://example.com/post' },
      coverImage: { media: { url: '/uploads/cover.png' } },
    };

    expect(readPath(entry, 'seo.canonicalURL')).toBe('https://example.com/post');
    expect(resolveFields(strapi, 'api::blog.blog', platform, fieldMap, entry)).toEqual({
      canonical_url: 'https://example.com/post',
      main_image: 'https://cms.example.com/uploads/cover.png',
    });
  });
});
