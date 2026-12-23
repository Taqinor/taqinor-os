/**
 * P97-06 — une offre qui ne se signe plus (déjà acceptée, nouvelle version, date passée, refus, retrait) le dit dès le
 * haut de la page : mêmes entrées que `libellesVersSigner`, sans aucune invitation à signer.
 * P97-14 — et « Demander un devis actualisé » écrit vraiment cette demande dans WhatsApp.
 */
import { TAQINOR_WHATSAPP, formatDateLang, parseBackendDate, type OfferState } from '../proposition';

type T3 = Record<'fr' | 'en' | 'ar', string>;

export interface Remplacement { reference: string; url: string | null; enPreparation: boolean }

export interface HorsSignature {
  hero: T3;
  nav: T3;
  taille: T3;
  question: T3;
  /** Ce que le client peut faire maintenant : la version en vigueur, son conseiller, ou un devis actualisé. */
  action: { texte: T3; href: string; externe: boolean };
  /** Le même geste en gros bouton sous le prix ; faux quand « Discuter sur WhatsApp », à côté, le fait déjà. */
  enTete: boolean;
  /** Texte de l'étape « Signature » de « Et après ? » ; `null` : celui d'avant. */
  etape: T3 | null;
}

const lienWa = (message: string): string => `https://wa.me/${TAQINOR_WHATSAPP}?text=${encodeURIComponent(message)}`;
const suffixe = (reference: string): string => (reference.trim() ? ` (réf. ${reference.trim()})` : '');

/** Lien WhatsApp qui DEMANDE un devis actualisé, avec la référence du devis lu. */
export function lienDevisActualise(reference: string): string {
  return lienWa(`Bonjour, pouvez-vous m'envoyer un devis actualisé pour ma proposition Taqinor${suffixe(reference)} ?`);
}

const NAV: T3 = { fr: 'État du devis', en: 'Quote status', ar: 'حالة العرض' };
const TAILLE: T3 = { fr: 'C’est mon devis — voir où il en est', en: 'This is my quote — see its status', ar: 'هذا عرضي — الاطلاع على حالته' };
const QUESTION: T3 = {
  fr: 'Une question sur ce devis ? Parlons-en — sans engagement, et sans appel commercial non sollicité.',
  en: "A question about this quote? Let's talk — no obligation, and no unsolicited sales call.",
  ar: 'سؤال حول هذا العرض؟ لنتحدث — بدون التزام، وبدون مكالمات تجارية غير مرغوبة.',
};
const ACTUALISER: T3 = { fr: 'Demander un devis actualisé', en: 'Request an updated quote', ar: 'طلب عرض محدّث' };
const HEROS: Partial<Record<OfferState, T3>> = {
  expired: {
    fr: 'Voici votre proposition solaire personnalisée. Sa date de validité est passée : demandez un devis actualisé à votre conseiller.',
    en: 'Here is your personalized solar proposal. Its validity date has passed: ask your advisor for an updated quote.',
    ar: 'إليكم عرضكم الشمسي الشخصي. انتهت مدة صلاحيته: اطلبوا من مستشاركم عرضاً محدّثاً.',
  },
  refused: {
    fr: 'Voici votre proposition solaire personnalisée. Ce devis a été marqué comme refusé : si votre projet a évolué, demandez un devis actualisé.',
    en: 'Here is your personalized solar proposal. This quote has been marked as declined: if your project has changed, ask for an updated quote.',
    ar: 'إليكم عرضكم الشمسي الشخصي. تم تسجيل هذا العرض كمرفوض: إن تغيّر مشروعكم، اطلبوا عرضاً محدّثاً.',
  },
  withdrawn: {
    fr: 'Voici votre proposition solaire personnalisée. Ce devis a été retiré : demandez un devis actualisé à votre conseiller.',
    en: 'Here is your personalized solar proposal. This quote has been withdrawn: ask your advisor for an updated quote.',
    ar: 'إليكم عرضكم الشمسي الشخصي. تم سحب هذا العرض: اطلبوا من مستشاركم عرضاً محدّثاً.',
  },
};

/** Un devis déjà accepté : l'en-tête le dit, avec la date seulement si elle est servie et lisible. */
function libellesAccepte(dateServie: string | null | undefined, suivi: string): Omit<HorsSignature, 'nav' | 'taille' | 'question'> {
  const date = parseBackendDate(dateServie);
  const le = (lang: keyof T3, mot: string): string => (date ? ` ${mot}${formatDateLang(date, lang)}` : '');
  return {
    hero: {
      fr: `Voici votre proposition solaire personnalisée. Vous l’avez acceptée${le('fr', 'le ')} : il n’y a plus rien à signer.`,
      en: `Here is your personalized solar proposal. You accepted it${le('en', 'on ')}: there is nothing left to sign.`,
      ar: `إليكم عرضكم الشمسي الشخصي. لقد وافقتم عليه${le('ar', 'بتاريخ ')}: لم يعد هناك ما توقعونه.`,
    },
    action: { texte: { fr: 'Suivre mon chantier', en: 'Track my project', ar: 'تتبع ورشتي' }, href: suivi, externe: false },
    enTete: true,
    etape: {
      fr: `C’est fait : vous avez accepté ce devis${le('fr', 'le ')}.`,
      en: `Done: you accepted this quote${le('en', 'on ')}.`,
      ar: `تم ذلك: لقد وافقتم على هذا العرض${le('ar', 'بتاريخ ')}.`,
    },
  };
}

/** `null` tant que l'offre est à signer : la page garde ses libellés d'avant. */
export function libellesHorsSignature(
  etat: OfferState,
  remplacement: Remplacement | null,
  reference: string,
  acceptation: { date: string | null | undefined; suivi: string },
): HorsSignature | null {
  const commun = { nav: NAV, taille: TAILLE, question: QUESTION };
  if (remplacement) {
    const { url, enPreparation, reference: suivante } = remplacement;
    return {
      ...commun,
      hero: enPreparation
        ? {
            fr: 'Une nouvelle version de ce devis est en préparation. Vous pouvez relire celle-ci ci-dessous ; votre conseiller vous enverra la nouvelle.',
            en: 'A new version of this quote is being prepared. You can still read this one below; your advisor will send you the new one.',
            ar: 'نسخة جديدة من هذا العرض قيد الإعداد. يمكنكم قراءة هذه النسخة أدناه؛ وسيرسل لكم مستشاركم النسخة الجديدة.',
          }
        : {
            fr: `Cette proposition a été remplacée par ${suivante}. Vous pouvez encore la relire ci-dessous.`,
            en: `This proposal has been replaced by ${suivante}. You can still read it below.`,
            ar: `تم استبدال هذا العرض بالعرض ${suivante}. لا يزال بإمكانكم قراءته أدناه.`,
          },
      action: url
        ? { texte: { fr: 'Voir la proposition en vigueur', en: 'View the current proposal', ar: 'عرض العرض الساري' }, href: url, externe: false }
        : {
            texte: { fr: 'Écrire à mon conseiller', en: 'Write to my advisor', ar: 'مراسلة مستشاري' },
            href: lienWa(`Bonjour, je voudrais savoir où en est la nouvelle version de ma proposition Taqinor${suffixe(reference)}.`),
            externe: true,
          },
      enTete: url !== null,
      etape: {
        fr: 'La signature se fera sur la nouvelle version, quand vous l’aurez reçue.',
        en: 'You will sign the new version, once you have received it.',
        ar: 'يتم التوقيع على النسخة الجديدة، بعد توصلكم بها.',
      },
    };
  }
  if (etat === 'accepted') return { ...commun, ...libellesAccepte(acceptation.date, acceptation.suivi) };
  const hero = HEROS[etat];
  if (!hero) return null;
  return { ...commun, hero, action: { texte: ACTUALISER, href: lienDevisActualise(reference), externe: true }, enTete: true, etape: null };
}
