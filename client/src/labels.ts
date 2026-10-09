import { dictionaries } from './i18n';

type Dict = (typeof dictionaries)['en'];

/** Shows a translated subject name for built-in subjects, or the custom text. */
export function subjectLabel(t: Dict, s: string): string {
  return (t.subjects as Record<string, string>)[s] ?? s;
}

export function formatDuration(days: number, lang: string): string {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (days < 1 / 24) return rtf.format(Math.max(1, Math.round(days * 24 * 60)), 'minute');
  if (days < 1) return rtf.format(Math.round(days * 24), 'hour');
  return rtf.format(Math.round(days), 'day');
}

export function formatDate(iso: string, lang: string): string {
  return new Date(iso).toLocaleString(lang === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' });
}
