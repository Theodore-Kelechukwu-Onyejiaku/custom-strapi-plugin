// services/field-paths.ts
//
// A mapped field can sit inside a component, written as a dotted path such as
// `seo.canonicalURL` or `coverImage.media`. These helpers find a path's attribute in the
// schema, read its value from an entry, and build the `populate` that loads it.

import type { Core } from '@strapi/strapi';

// `image.image.media` is three levels; deeper than that is not offered or accepted.
export const MAX_DEPTH = 3;

// Types that must be populated to come back from the Document Service.
const POPULATED = ['relation', 'media', 'component'];

// Only a single component can be walked into: a repeatable one is a list, and a dynamic zone
// can hold any component, so neither has one value to map.
export const canWalkInto = (attribute: any) =>
  attribute?.type === 'component' && !attribute.repeatable;

export const componentSchema = (strapi: Core.Strapi, uid: string): any =>
  (strapi.components as any)?.[uid];

// The attribute a path points at, or null when any step is missing.
export const findAttribute = (strapi: Core.Strapi, contentType: any, path: string) => {
  const names = path.split('.');
  if (names.length > MAX_DEPTH) return null;

  let schema = contentType;
  let attribute: any = null;

  for (const [index, name] of names.entries()) {
    attribute = schema?.attributes?.[name];
    if (!attribute) return null;

    const isLast = index === names.length - 1;
    if (!isLast) {
      if (!canWalkInto(attribute)) return null;
      schema = componentSchema(strapi, attribute.component);
    }
  }

  return attribute;
};

// `readPath(entry, 'seo.canonicalURL')` is `entry.seo.canonicalURL`, or undefined.
export const readPath = (entry: any, path: string) =>
  path.split('.').reduce((value, name) => value?.[name], entry);

// Adds one path to a populate object, e.g. ['coverImage', 'media'] gives
// { coverImage: { populate: { media: true } } }.
const addPath = (target: Record<string, any>, names: string[]) => {
  const [head, ...rest] = names;
  if (rest.length === 0) {
    target[head] = target[head] ?? true;
    return;
  }

  const node = typeof target[head] === 'object' ? target[head] : { populate: {} };
  target[head] = node;
  addPath(node.populate, rest);
};

// Every top-level relation, media and component (what `'*'` loaded), plus the nested media
// and relations the mapping points at. A text leaf is not populated: Strapi rejects that,
// and populating its component already returns it.
export const populateFor = (strapi: Core.Strapi, contentType: any, paths: string[]) => {
  const populate: Record<string, any> = {};

  for (const [name, attribute] of Object.entries<any>(contentType?.attributes ?? {})) {
    if (POPULATED.includes(attribute.type)) populate[name] = true;
  }

  for (const path of paths) {
    const names = path.split('.');
    const leaf = findAttribute(strapi, contentType, path);
    if (names.length < 2 || !leaf) continue;

    addPath(populate, POPULATED.includes(leaf.type) ? names : names.slice(0, -1));
  }

  return populate;
};
