// services/setting-writes.ts
//
// The non-credential settings writes. Each returns the checked settings; setting.ts is
// what passes them through presentSettings before they reach the admin panel.

import type { Core } from '@strapi/strapi';
import { errors } from '@strapi/utils';
import { isPublishable } from './content-types';
import { getSettings, getStoredSettings, saveSettings } from './settings-store';
import { validateMapping } from './mapping-validator';
import type { Platform } from '../platforms';

const { ValidationError } = errors;

export const setContentTypes = async (strapi: Core.Strapi, uids: unknown) => {
  if (!Array.isArray(uids) || uids.some((uid) => typeof uid !== 'string')) {
    throw new ValidationError('contentTypes must be an array of content type uids');
  }

  const missing = uids.find((uid) => !isPublishable(strapi, uid));
  if (missing) {
    throw new ValidationError(`"${missing}" is not one of this project's collection types`);
  }
  return saveSettings(strapi, { contentTypes: uids });
};

export const updatePlatform = async (strapi: Core.Strapi, platform: Platform, value: unknown) => {
  validateMapping(strapi, platform, value);
  // the stored mappings, so another platform's invalid mapping is kept as it is
  const { platforms } = await getStoredSettings(strapi);
  return saveSettings(strapi, { platforms: { ...platforms, [platform.key]: value as any } });
};

export const setEnabled = async (strapi: Core.Strapi, platform: Platform, value: unknown) => {
  if (typeof value !== 'boolean') {
    throw new ValidationError('enabled must be true or false');
  }
  const { enabled } = await getSettings(strapi);
  return saveSettings(strapi, { enabled: { ...enabled, [platform.key]: value } });
};
