// services/content-types.ts
//
// Builds the list of collection types the settings page offers, with their attributes, so
// the page can render real dropdowns instead of free-text fields.

import type { Core } from '@strapi/strapi';
import { MAX_DEPTH, canWalkInto, componentSchema, isMappable } from './field-paths';

// Only the project's own content types (`api::…`) can be published from. Strapi's internals
// and plugin types (admin users, API tokens, Users & Permissions accounts …) hold accounts
// and secrets, not content, so they are refused when saving, not just hidden in the UI.
export const isApiUid = (uid: unknown) => typeof uid === 'string' && uid.startsWith('api::');

// `target` is carried through for relations: the settings page needs it to offer the
// attributes of the *related* type once a relation is picked.
// A single component also lists its own attributes with dotted names (`seo.canonicalURL`),
// so a value kept inside a component can be mapped too.
// A relation to a type that cannot be published from (an admin user …) is left out, the
// same as the server refuses it when saving.
const toAttributes = (strapi: Core.Strapi, schema: any, prefix = '', depth = 1): any[] =>
  Object.entries(schema?.attributes ?? {})
    .filter(
      ([name, attribute]) =>
        isMappable(schema, name) && !pointsAtUnpublishable(strapi, attribute)
    )
    .flatMap(([name, attribute]: [string, any]) => {
      const fullName = `${prefix}${name}`;
      const own = {
        name: fullName,
        type: attribute.type,
        ...(attribute.target ? { target: attribute.target } : {}),
      };

      if (!canWalkInto(attribute) || depth >= MAX_DEPTH) return [own];

      const component = componentSchema(strapi, attribute.component);
      return [own, ...toAttributes(strapi, component, `${fullName}.`, depth + 1)];
    });

export const getContentType = (strapi: Core.Strapi, uid: string): any =>
  isApiUid(uid) && Object.prototype.hasOwnProperty.call(strapi.contentTypes, uid)
    ? strapi.contentTypes[uid as keyof typeof strapi.contentTypes]
    : undefined;

// A collection type of the project's own, the only kind that can be published from.
export const isPublishable = (strapi: Core.Strapi, uid: unknown) =>
  getContentType(strapi, uid as string)?.kind === 'collectionType';

// A relation whose related type cannot be published from, so it can never be mapped.
export const pointsAtUnpublishable = (strapi: Core.Strapi, attribute: any) =>
  attribute?.type === 'relation' && !isPublishable(strapi, attribute.target);

export const listContentTypes = (strapi: Core.Strapi) =>
  Object.values(strapi.contentTypes)
    .filter((contentType: any) => isPublishable(strapi, contentType.uid))
    .map((contentType: any) => ({
      uid: contentType.uid,
      displayName: contentType.info?.displayName ?? contentType.uid,
      attributes: toAttributes(strapi, contentType),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
