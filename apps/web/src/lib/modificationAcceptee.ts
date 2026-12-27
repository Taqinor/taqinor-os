// APOD76 (D-APOD-3) — « Modifié le … après acceptation », les mots du PDF.
import { formatDateLang, parseBackendDate, type PropLang } from './proposition';

/**
 * La phrase en fr/en/ar, ou `null` (clé absente, `null`, date illisible). Le
 * serveur date en UTC : le jour dit est celui du Maroc, le même que sur le PDF.
 */
export function modificationApresAcceptation(p: object): Record<PropLang, string> | null {
  const marque = (p as { modifie_apres_acceptation?: { date?: unknown } | null }).modifie_apres_acceptation;
  const raw = marque?.date;
  if (typeof raw !== 'string') return null;
  const instant = new Date(raw);
  const dt = parseBackendDate(
    raw.includes('T') && !Number.isNaN(instant.getTime())
      ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(instant)
      : raw,
  );
  return dt && {
    fr: `Modifié le ${formatDateLang(dt, 'fr')} après acceptation`,
    en: `Modified on ${formatDateLang(dt, 'en')} after acceptance`,
    ar: `تم التعديل في ${formatDateLang(dt, 'ar')} بعد القبول`,
  };
}
