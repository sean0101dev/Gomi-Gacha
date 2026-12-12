import { categoryMeta } from '../i18n/categories.js';
import { pick } from '../i18n/strings.js';

/** Object name ("PET bottle") if the backend sent one, otherwise the category name. */
export function itemLabel(item, lang) {
  return pick(item.label, lang) || pick(categoryMeta(item.category).name, lang);
}
