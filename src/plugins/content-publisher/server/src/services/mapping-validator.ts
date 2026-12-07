// services/mapping-validator.ts
//
// Checks a platform mapping before it reaches the core store. The store accepts any JSON,
// so without this a stale or mistyped attribute name saves happily and only fails later,
// at publish time, with an error that points nowhere near the real cause.
//
// The same rules run again whenever settings are read (cleanPlatforms), so a mapping saved
// by an older version that broke them is ignored rather than used.

import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { ITEM_SUFFIX, getPlatform } from '../platforms';
import type { Platform, PlatformMap } from '../platforms';
import { getContentType, isPublishable } from './content-types';
import { findAttribute } from './field-paths';

const { ValidationError } = errors;

const isObject = (value: unknown) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// A relation field stores two values: `tags` names the relation on the collection type,
// and `tags__item` names the attribute on the *related* type that holds the text. So an
// item key is checked against the target, not against the type being published.
const itemProblem = (strapi: Core.Strapi, contentType: any, relationName: unknown, name: string) => {
  const relation =
    typeof relationName === 'string' ? findAttribute(strapi, contentType, relationName) : null;

  // no relation picked for this field, so the item is never read
  if (relation?.type !== 'relation') return null;

  if (!isPublishable(strapi, relation.target)) {
    return `"${relationName}" points at ${relation.target}, which cannot be published from`;
  }
  if (!findAttribute(strapi, getContentType(strapi, relation.target), name)) {
    return `"${name}" does not exist on ${relation.target} or cannot be mapped`;
  }
  return null;
};

// What is wrong with one `key: name` pair of a field map, or null when it is fine.
const entryProblem = (
  strapi: Core.Strapi,
  platform: Platform,
  uid: string,
  fieldMap: Record<string, unknown>,
  key: string,
  name: unknown
) => {
  // unmapped optional fields are stored as null and need no checking
  if (name === null || name === '') return null;
  if (typeof name !== 'string') return `"${key}" must be an attribute name`;

  const isItem = key.endsWith(ITEM_SUFFIX);
  const fieldKey = isItem ? key.slice(0, -ITEM_SUFFIX.length) : key;
  const field = platform.fields.find((one) => one.key === fieldKey);

  if (!field) return `"${fieldKey}" is not a ${platform.label} field`;

  const contentType = getContentType(strapi, uid);
  if (isItem) return itemProblem(strapi, contentType, fieldMap[fieldKey], name);

  // findAttribute already refuses private and Strapi-managed attributes
  const attribute = findAttribute(strapi, contentType, name);
  if (!attribute) return `"${name}" does not exist on ${uid} or cannot be mapped`;

  if (!field.accepts.includes(attribute.type)) {
    return `"${name}" is a ${attribute.type} field, which ${platform.label} "${field.label}" does not accept`;
  }
  if (attribute.type === 'relation' && !isPublishable(strapi, attribute.target)) {
    return `"${name}" points at ${attribute.target}, which cannot be published from`;
  }
  return null;
};

export const validateMapping = (strapi: Core.Strapi, platform: Platform, value: unknown) => {
  if (!isObject(value)) {
    throw new ValidationError('The mapping must be an object keyed by content type uid');
  }

  for (const [uid, fieldMap] of Object.entries(value as Record<string, any>)) {
    if (!isPublishable(strapi, uid)) {
      throw new ValidationError(`"${uid}" is not one of this project's collection types`);
    }
    if (fieldMap !== null && !isObject(fieldMap)) {
      throw new ValidationError(`The mapping for ${uid} must be an object`);
    }

    for (const [key, name] of Object.entries(fieldMap ?? {})) {
      const problem = entryProblem(strapi, platform, uid, fieldMap, key, name);
      if (problem) throw new ValidationError(problem);
    }
  }
};

// The saved mappings with anything that breaks the rules above left out: unknown platforms,
// content types that cannot be published from, and fields that cannot be mapped.
export const cleanPlatforms = (strapi: Core.Strapi, platforms: unknown) => {
  const cleaned: Record<string, PlatformMap> = {};
  if (!isObject(platforms)) return cleaned;

  for (const [platformKey, mapping] of Object.entries(platforms as Record<string, any>)) {
    const platform = getPlatform(platformKey);
    if (!platform || !isObject(mapping)) continue;

    cleaned[platformKey] = {};
    for (const [uid, fieldMap] of Object.entries(mapping as Record<string, any>)) {
      if (!isPublishable(strapi, uid) || !isObject(fieldMap)) continue;

      cleaned[platformKey][uid] = Object.fromEntries(
        Object.entries(fieldMap).filter(
          ([key, name]) => !entryProblem(strapi, platform, uid, fieldMap, key, name)
        )
      ) as Record<string, string | null>;
    }
  }
  return cleaned;
};
