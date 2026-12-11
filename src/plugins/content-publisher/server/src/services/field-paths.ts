// services/field-paths.ts
//
// A mapped field can sit inside a component, written as a dotted path such as
// `seo.canonicalURL` or `coverImage.media`. These helpers find a path's attribute in the
// schema, read its value from an entry, and build the `populate` that loads it.

import type { Core } from '@strapi/strapi';
import { contentTypes } from '@strapi/utils';

// `image.image.media` is three levels; deeper than that is not offered or accepted.
export const MAX_DEPTH = 3;

// Attributes Strapi manages itself, which can never be mapped to a platform field.
export const MANAGED = [
  'id',
  'documentId',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'createdBy',
  'updatedBy',
  'locale',
];

// Passwords, reset tokens and anything else marked private, here or in the global
// `api.responses.privateAttributes` config.
const isPrivate = (schema: any, name: string) =>
  schema?.attributes?.[name]?.type === 'password' || contentTypes.isPrivateAttribute(schema, name);

// Private attributes and the ones Strapi manages never leave the server through a mapping:
// not in the dropdowns, not when saving, not when publishing.
export const isMappable = (schema: any, name: string) =>
  !MANAGED.includes(name) && !isPrivate(schema, name);

// Types that must be populated to come back from the Document Service.
const POPULATED = ['relation', 'media', 'component'];

// Only a single component can be walked into: a repeatable one is a list, and a dynamic zone
// can hold any component, so neither has one value to map.
export const canWalkInto = (attribute: any) =>
  attribute?.type === 'component' && !attribute.repeatable;

export const componentSchema = (strapi: Core.Strapi, uid: string): any =>
  (strapi.components as any)?.[uid];

// The attribute a path points at, or null when any step is missing or not mappable.
export const findAttribute = (strapi: Core.Strapi, contentType: any, path: string) => {
  const names = path.split('.');
  if (names.length > MAX_DEPTH) return null;

  let schema = contentType;
  let attribute: any = null;

  for (const [index, name] of names.entries()) {
    // own keys only, so a name like `constructor` never resolves to something inherited
    const attributes = schema?.attributes ?? {};
    attribute = Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    if (!attribute || !isMappable(schema, name)) return null;

    const isLast = index === names.length - 1;
    if (!isLast) {
      if (!canWalkInto(attribute)) return null;
      schema = componentSchema(strapi, attribute.component);
    }
  }

  return attribute;
};

// The schema a nested value follows: a component's, a related type's, or the media file's.
const nestedSchema = (strapi: Core.Strapi, attribute: any, item: any): any => {
  if (attribute.type === 'component') return componentSchema(strapi, attribute.component);
  if (attribute.type === 'dynamiczone') return componentSchema(strapi, item?.__component);
  if (attribute.type === 'relation') return (strapi.contentTypes as any)?.[attribute.target];
  if (attribute.type === 'media') return (strapi.contentTypes as any)?.['plugin::upload.file'];
  return null;
};

// A copy of an entry without its private attributes, at every level that was loaded. The
// Document Service returns private fields; this keeps them out of anything the plugin
// copies or sends, even if a mapping somehow points at one.
export const withoutPrivate = (strapi: Core.Strapi, schema: any, entry: any): any => {
  if (!entry || typeof entry !== 'object' || !schema) return entry;

  const copy: Record<string, any> = {};
  for (const [name, value] of Object.entries(entry)) {
    if (isPrivate(schema, name)) continue;

    const attribute = schema.attributes?.[name];
    if (!attribute || !value || typeof value !== 'object') {
      copy[name] = value;
    } else if (Array.isArray(value)) {
      copy[name] = value.map((item) =>
        withoutPrivate(strapi, nestedSchema(strapi, attribute, item), item)
      );
    } else {
      copy[name] = withoutPrivate(strapi, nestedSchema(strapi, attribute, value), value);
    }
  }
  return copy;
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
