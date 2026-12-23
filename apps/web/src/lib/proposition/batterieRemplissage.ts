// P97-15 — « Au-delà de N batteries, votre toit ne les remplirait pas » : la suite de la phrase s'accorde avec le N servi.
type Tri = { fr: string; en: string; ar: string };

/** Ce qui suit le nombre de batteries que le toit remplit chaque jour. */
export function suiteAuDelaDesBatteries(n: number): Tri {
  if (n === 1) {
    return {
      fr: 'batterie, votre toit ne remplirait pas les suivantes tous les jours : ce repère est donné à titre d’information, hors de la plage que nous recommandons.',
      en: 'battery, your roof would not fill the next ones every day: this marker is shown for information only, outside the range we recommend.',
      ar: 'بطارية، لن يملأ سطحكم البطاريات الإضافية كل يوم: هذا المؤشر للعلم فقط، خارج النطاق الذي نوصي به.',
    };
  }
  return {
    fr: 'batteries, votre toit ne les remplirait pas tous les jours : ce repère est donné à titre d’information, hors de la plage que nous recommandons.',
    en: 'batteries, your roof would not fill them every day: this marker is shown for information only, outside the range we recommend.',
    ar: 'بطاريات، لن يملأها سطحكم كل يوم: هذا المؤشر للعلم فقط، خارج النطاق الذي نوصي به.',
  };
}
