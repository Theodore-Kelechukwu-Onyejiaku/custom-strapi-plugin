// services/backfill.ts
//
// Reconciles tracking records with the configured collection types: lifecycles miss entries
// that existed before a type was ticked, and never fix a record that drifted. Idempotent;
// runs on boot and whenever the selection changes.

import type { Core } from '@strapi/strapi';

import { POST_UID } from './publish-config';
import { getSettings } from './settings-store';
import { onEntryChanged, onEntryRemoved } from './tracking-sync';

const PAGE_SIZE = 100;

// Every row, read a page at a time so no type is cut off. A stable sort keeps pages apart.
const readAll = async (read: (start: number) => Promise<any[]>) => {
  const all: any[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const page = await read(start);
    all.push(...page);
    if (page.length < PAGE_SIZE) return all;
  }
};

const entriesOf = (strapi: Core.Strapi, uid: string) =>
  readAll((start) =>
    strapi.documents(uid as any).findMany({ start, limit: PAGE_SIZE, sort: 'id:asc' })
  );

const recordsOf = (strapi: Core.Strapi, uid: string) =>
  readAll((start) =>
    strapi.documents(POST_UID).findMany({
      filters: { contentType: { $eq: uid } },
      start,
      limit: PAGE_SIZE,
      sort: 'id:asc',
    })
  );

// The types 1.1.2 and older hid from the settings page: Strapi internals and accounts.
// A record for one of them could only come from a request crafted by hand.
const LEGACY_HIDDEN_PREFIXES = [
  'admin::',
  'strapi::',
  'plugin::upload.',
  'plugin::i18n.',
  'plugin::review-workflows.',
  'plugin::content-releases.',
  'plugin::users-permissions.',
  'plugin::content-publisher.',
];

export const isLegacyHidden = (uid: unknown) =>
  typeof uid === 'string' && LEGACY_HIDDEN_PREFIXES.some((prefix) => uid.startsWith(prefix));

// Older versions did not check the type on the server, so a crafted request could track an
// admin user and copy one of its fields (an email) into the record's title. Those records
// are deleted so that copy does not linger. Records of other plugin types, which the settings
// page did offer, are kept with their published URLs; they are just no longer synced.
const removeInternalRecords = async (strapi: Core.Strapi) => {
  const all = await readAll((start) =>
    strapi.documents(POST_UID).findMany({ start, limit: PAGE_SIZE, sort: 'id:asc' })
  );

  const internal = all.filter((record) => isLegacyHidden(record.contentType));
  for (const record of internal) {
    await strapi.documents(POST_UID).delete({ documentId: record.documentId });
  }

  if (internal.length > 0) {
    strapi.log.warn(
      `[content-publisher] Removed ${internal.length} tracking record(s) for Strapi's internal types.`
    );
  }
};

export const syncTrackingRecords = async (strapi: Core.Strapi) => {
  await removeInternalRecords(strapi);

  const { contentTypes } = await getSettings(strapi);
  let touched = 0;

  for (const uid of contentTypes) {
    if (!(strapi.contentTypes as any)[uid]) continue;

    // every document, draft or not: onEntryChanged decides what the record should say
    for (const entry of await entriesOf(strapi, uid)) {
      await onEntryChanged(strapi, uid, entry);
      touched += 1;
    }

    // records whose entry has since been deleted outright; onEntryRemoved keeps the rest
    for (const record of await recordsOf(strapi, uid)) {
      await onEntryRemoved(strapi, uid, record.entryId);
    }
  }

  if (touched > 0) {
    strapi.log.info(`[content-publisher] Reconciled ${touched} tracked entries.`);
  }
  return touched;
};
