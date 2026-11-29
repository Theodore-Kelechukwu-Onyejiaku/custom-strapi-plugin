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

export const syncTrackingRecords = async (strapi: Core.Strapi) => {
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
