// services/settings-store.ts
//
// Where the settings live and how they are merged. Settings sit in Strapi's core store
// rather than a content type — the same place upload and i18n keep theirs — because they
// are admin-only configuration, not content.

import type { Core } from '@strapi/strapi';
import { EMPTY_SETTINGS } from '../platforms';
import type { Settings } from '../platforms';
import { isPublishable } from './content-types';
import { cleanPlatforms } from './mapping-validator';

const store = (strapi: Core.Strapi) =>
  strapi.store({ type: 'plugin', name: 'content-publisher', key: 'settings' });

// The settings exactly as stored, filled in with defaults so callers never see null. Not
// checked: only saving builds on this, so nothing is lost while a mapping is invalid.
//
// `credentials` is dropped: older versions saved API keys pasted into the admin panel there.
// Keys now come from .env only, so those are never read, and the next save removes them.
export const getStoredSettings = async (strapi: Core.Strapi): Promise<Settings> => {
  const saved = ((await store(strapi).get({})) ?? {}) as Partial<Settings> & {
    credentials?: unknown;
  };
  const { credentials, ...rest } = saved;
  return { ...EMPTY_SETTINGS, ...rest };
};

// The settings everything else uses. Content types and mappings are checked again on every
// read, with the same rules as saving (mapping-validator.ts). Anything that breaks them — an
// admin or plugin type, a private field, a field that was renamed — is left out here but kept
// in the store, so it works again once it is valid (for example, the field is renamed back).
export const getSettings = async (strapi: Core.Strapi): Promise<Settings> => {
  const stored = await getStoredSettings(strapi);
  const contentTypes = Array.isArray(stored.contentTypes) ? stored.contentTypes : [];

  return {
    ...stored,
    contentTypes: contentTypes.filter((uid) => isPublishable(strapi, uid)),
    platforms: cleanPlatforms(strapi, stored.platforms),
  };
};

// Merges a patch into what is stored, so saving one part never clobbers another, then
// returns the checked settings.
export const saveSettings = async (strapi: Core.Strapi, patch: Partial<Settings>) => {
  const next: Settings = { ...(await getStoredSettings(strapi)), ...patch };
  await store(strapi).set({ value: next });
  return getSettings(strapi);
};
