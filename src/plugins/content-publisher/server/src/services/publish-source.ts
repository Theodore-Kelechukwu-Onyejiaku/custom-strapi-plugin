// services/publish-source.ts
//
// Works out what a tracking record actually points at, and how that entry's attributes map
// onto a platform's fields. Split out of publish.ts because it is the part that had to stop
// assuming every record is a blog.

import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';

import type { Platform, Settings } from '../platforms';
import { ITEM_SUFFIX } from '../platforms';
import { BLOG_UID, LEGACY_MAPS } from './publish-config';
import { populateFor } from './field-paths';
import { publishedVersion } from './tracking';

const { ApplicationError } = errors;

// The attribute paths a mapping reads from. `__item` keys name attributes on a related type,
// which populating the relation already returns.
const mappedPaths = (fieldMap: any): string[] =>
  Object.entries(fieldMap ?? {})
    .filter(([key, name]) => !key.endsWith(ITEM_SUFFIX) && typeof name === 'string' && name)
    .map(([, name]) => name as string);

export const resolveSource = async (
  strapi: Core.Strapi,
  post: any,
  platform: Platform,
  settings: Settings
) => {
  // the tracking record carries the uid and documentId of whatever it tracks
  const uid = post?.contentType;
  const entryId = post?.entryId;

  if (!uid || !entryId) {
    throw new ApplicationError('This record is not linked to an entry.');
  }

  // Blogs fall back to the pre-settings field names so an upgrade keeps working untouched.
  // Any other content type has no such history, so an unmapped one is told rather than
  // quietly publishing a post with every field empty.
  const saved = settings.platforms?.[platform.key]?.[uid];
  const fieldMap = saved ?? (uid === BLOG_UID ? LEGACY_MAPS[platform.key] : undefined);

  // The live (published) version, never the draft: the Document Service returns the draft by
  // default, which would send unpublished edits to the platform. The populate loads what
  // the mapping reads, including media inside components.
  const contentType = (strapi.contentTypes as any)[uid];
  const populate = populateFor(strapi, contentType, mappedPaths(fieldMap));
  const entry = await publishedVersion(strapi, uid, entryId, populate);

  if (!entry) {
    throw new ApplicationError('This entry is not published. Publish it in Strapi first.');
  }

  if (!fieldMap) {
    throw new ApplicationError(
      `No ${platform.label} field mapping saved for ${uid}. Add one in the publishing settings.`
    );
  }

  return { uid, entry, fieldMap };
};
