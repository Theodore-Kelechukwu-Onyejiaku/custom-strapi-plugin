// services/publishers/devto.test.ts
//
// Dev.to rejects a whole article if any tag has a space, a dot or other symbols, or if there
// are more than 4 tags, so tags are cleaned before they are sent.

import { describe, expect, it } from 'vitest';
import { devToTags, tagNote } from './devto';

describe('devToTags', () => {
  it('keeps only lowercase letters and numbers', () => {
    expect(devToTags(['Strapi 5', 'rest api', 'next.js'])).toEqual(['strapi5', 'restapi', 'nextjs']);
  });

  it('drops empty and duplicate tags', () => {
    expect(devToTags(['React', 'react', '!!', ''])).toEqual(['react']);
  });

  it('sends at most 4 tags', () => {
    expect(devToTags(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns an empty list when there are no tags', () => {
    expect(devToTags(undefined)).toEqual([]);
  });
});

describe('tagNote', () => {
  it('says which tags were sent when there were more than 4', () => {
    expect(tagNote(['React', 'Strapi 5', 'Next.js', 'rest api', 'GraphQL'])).toBe(
      'Only the first 4 tags were sent: react, strapi5, nextjs, restapi.'
    );
  });

  it('says nothing when 4 or fewer are left after cleanup', () => {
    expect(tagNote(['React', 'react', 'Strapi 5', 'Next.js', 'rest api'])).toBeUndefined();
  });
});
