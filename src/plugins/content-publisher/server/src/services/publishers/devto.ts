import axios from 'axios';

import { publishFailed } from './errors';

// Short summary for the description field. The mapped attribute may be empty or missing.
const excerpt = (text: unknown, max = 140): string => {
  if (typeof text !== 'string' || text.length === 0) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

// Dev.to accepts at most 4 tags, each lowercase letters and numbers only, and rejects the
// whole article otherwise. So "Strapi 5" becomes "strapi5" and "Next.js" becomes "nextjs".
const MAX_TAGS = 4;

// Every cleaned tag, before the limit, so the caller can tell when some were left off.
const cleanTags = (tags: unknown): string[] => {
  const list = Array.isArray(tags) ? tags : [];
  const cleaned = list
    .map((tag) => String(tag ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter((tag) => tag.length > 0);

  return [...new Set(cleaned)];
};

export const devToTags = (tags: unknown): string[] => cleanTags(tags).slice(0, MAX_TAGS);

// Shown with the success message, so dropped tags are not a surprise on Dev.to.
export const tagNote = (tags: unknown): string | undefined => {
  if (cleanTags(tags).length <= MAX_TAGS) return undefined;
  return `Only the first ${MAX_TAGS} tags were sent: ${devToTags(tags).join(', ')}.`;
};

// `values` is keyed by the field keys declared in platforms/devto.ts, already resolved
// through the editor's mapping — nothing here knows which attribute a value came from.
export const sendToDevTo = async (
  values: Record<string, any>,
  secrets: Record<string, string | undefined>
): Promise<{ url: string; note?: string }> => {
  const article = {
    title: values.title,
    body_markdown: values.body_markdown,
    published: true,
    series: null,
    main_image: values.main_image,
    canonical_url: values.canonical_url,
    description: excerpt(values.description),
    tags: devToTags(values.tags),
    organization_id: null,
  };

  try {
    const response = await axios.post(
      'https://dev.to/api/articles',
      { article },
      {
        headers: {
          'Content-Type': 'application/json',
          'api-key': secrets.DEVTO_API_KEY,
        },
      }
    );

    return { url: response.data?.url, note: tagNote(values.tags) };
  } catch (error) {
    return publishFailed('Dev.to', error);
  }
};
