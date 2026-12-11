// services/backfill.test.ts
//
// On every start the backfill deletes tracking records of Strapi's internal types, which an
// older version let a crafted request create. Records of other plugin types were real
// publishing records, so they and their published URLs must survive.

import { describe, expect, it } from 'vitest';

import { isLegacyHidden, syncTrackingRecords } from './backfill';

// A Strapi whose tracking table holds `records`, with no content types ticked.
const makeStrapi = (records: any[]): any => {
  let rows = [...records];
  return {
    rows: () => rows,
    contentTypes: {},
    components: {},
    log: { info: () => {}, warn: () => {} },
    store: () => ({ get: async () => ({}), set: async () => {} }),
    documents: () => ({
      findMany: async ({ start }: any) => (start === 0 ? rows : []),
      delete: async ({ documentId }: any) => {
        rows = rows.filter((row) => row.documentId !== documentId);
      },
    }),
  };
};

describe('syncTrackingRecords', () => {
  it("deletes records of Strapi's internal types only", async () => {
    const strapi = makeStrapi([
      { documentId: 'a', contentType: 'admin::user', title: 'admin@example.com' },
      { documentId: 'b', contentType: 'plugin::users-permissions.user', title: 'x' },
      { documentId: 'c', contentType: 'plugin::blog.post', devToLink: 'https://dev.to/p' },
      { documentId: 'd', contentType: 'api::blog.blog', mediumLink: 'https://medium.com/p' },
      { documentId: 'e', contentType: null, devToLink: 'https://dev.to/q' },
    ]);

    await syncTrackingRecords(strapi);

    expect(strapi.rows().map((row: any) => row.documentId)).toEqual(['c', 'd', 'e']);
    expect(strapi.rows()[0].devToLink).toBe('https://dev.to/p');
  });
});

describe('isLegacyHidden', () => {
  it('matches the types 1.1.2 hid, not other plugin or api types', () => {
    expect(isLegacyHidden('admin::user')).toBe(true);
    expect(isLegacyHidden('plugin::upload.file')).toBe(true);
    expect(isLegacyHidden('plugin::blog.post')).toBe(false);
    expect(isLegacyHidden('api::blog.blog')).toBe(false);
    expect(isLegacyHidden(undefined)).toBe(false);
  });
});
