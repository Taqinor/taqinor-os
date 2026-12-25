// Textes de la page publique d'un acte (/acte/:token), dans la langue du lien
// reçu par le client : français, ou arabe quand l'acte a été envoyé dans sa
// traduction. L'arabe est à faire relire par un arabophone, comme les actes.

import { fuseauMaroc } from '../../../lib/dateLocale'

export const TEXTES = {
  fr: {
    chargement: 'Chargement du document…',
    reference: (ref) => `Réf. ${ref}`,
    pour: (client) => `Document établi pour ${client}`,
    telecharger: 'Télécharger le PDF',
    apercuChargement: 'Affichage du document…',
    apercuIndisponible:
      'Le document ne s’affiche pas sur cet appareil : utilisez « Télécharger le PDF » pour le lire.',
    titreSigner: 'Signer ce document',
    introSigner: 'Lisez le document en entier, puis signez ci-dessous.',
    nom: 'Votre nom et prénom',
    signature: 'Votre signature',
    aideSignature: 'Tracez votre signature avec le doigt dans le cadre.',
    zoneSignature: 'Zone de signature — tracez avec le doigt ou la souris',
    effacer: 'Effacer',
    signatureVide: 'Le cadre est vide.',
    consentement: 'J’ai lu ce document et je le signe.',
    bouton: 'Signer le document',
    envoi: 'Signature en cours…',
    manqueNom: 'Écrivez votre nom et prénom.',
    manqueSignature: 'Tracez votre signature dans le cadre.',
    manqueConsentement: 'Cochez la case « J’ai lu ce document » pour signer.',
    signeLe: (date, nom) => (nom
      ? `Document signé le ${date} par ${nom}.`
      : `Document signé le ${date}.`),
    modes: {
      distance: 'Signature faite à distance, depuis ce lien.',
      papier: 'Signature faite sur papier.',
      sur_place: 'Signature faite sur place.',
    },
    merci: 'Merci, votre signature est enregistrée. Vous pouvez télécharger le document signé.',
    remis: 'Ce document vous est remis : pensez à l’enregistrer.',
    dejaSigne: 'Ce document est déjà signé.',
    modifie: 'Ce document a été mis à jour depuis votre lecture : relisez-le, puis signez.',
    aVerifier: 'Vérifiez votre nom, votre signature et la case cochée, puis réessayez.',
    tropDeTentatives: 'Trop de tentatives. Patientez une minute, puis réessayez.',
    reseau: 'Connexion impossible. Vérifiez votre réseau, puis réessayez.',
    echec: 'La signature n’a pas pu être enregistrée. Réessayez.',
    panne: 'Le document n’a pas pu être chargé. Vérifiez votre réseau, puis rechargez la page.',
    recharger: 'Recharger',
  },
  ar: {
    chargement: 'جارٍ تحميل الوثيقة…',
    reference: (ref) => `المرجع ${ref}`,
    pour: (client) => `وثيقة مُعدّة لفائدة ${client}`,
    telecharger: 'تحميل الوثيقة (PDF)',
    apercuChargement: 'جارٍ عرض الوثيقة…',
    apercuIndisponible:
      'تعذّر عرض الوثيقة على هذا الجهاز: استعملوا زر «تحميل الوثيقة» لقراءتها.',
    titreSigner: 'توقيع الوثيقة',
    introSigner: 'المرجو قراءة الوثيقة كاملة، ثم التوقيع أسفله.',
    nom: 'الاسم الكامل',
    signature: 'توقيعكم',
    aideSignature: 'ارسموا توقيعكم بالإصبع داخل الإطار.',
    zoneSignature: 'إطار التوقيع — ارسموا بالإصبع أو بالفأرة',
    effacer: 'مسح',
    signatureVide: 'الإطار فارغ.',
    consentement: 'قرأتُ هذه الوثيقة وأوقّعها.',
    bouton: 'توقيع الوثيقة',
    envoi: 'جارٍ تسجيل التوقيع…',
    manqueNom: 'المرجو كتابة الاسم الكامل.',
    manqueSignature: 'المرجو رسم التوقيع داخل الإطار.',
    manqueConsentement: 'المرجو وضع علامة على «قرأتُ هذه الوثيقة» قبل التوقيع.',
    signeLe: (date, nom) => (nom
      ? `تم توقيع الوثيقة بتاريخ ${date} من طرف ${nom}.`
      : `تم توقيع الوثيقة بتاريخ ${date}.`),
    modes: {
      distance: 'تم التوقيع عن بُعد عبر هذا الرابط.',
      papier: 'تم التوقيع على الورق.',
      sur_place: 'تم التوقيع بعين المكان.',
    },
    merci: 'شكراً، تم تسجيل توقيعكم. يمكنكم تحميل الوثيقة الموقّعة.',
    remis: 'هذه الوثيقة مسلَّمة لكم: يُستحسن حفظها.',
    dejaSigne: 'هذه الوثيقة موقّعة من قبل.',
    modifie: 'تم تحديث الوثيقة بعد قراءتكم لها: أعيدوا قراءتها ثم وقّعوا.',
    aVerifier: 'تحققوا من الاسم والتوقيع والعلامة، ثم أعيدوا المحاولة.',
    tropDeTentatives: 'محاولات كثيرة. انتظروا دقيقة ثم أعيدوا المحاولة.',
    reseau: 'تعذّر الاتصال. تحققوا من الشبكة ثم أعيدوا المحاولة.',
    echec: 'تعذّر تسجيل التوقيع. أعيدوا المحاولة.',
    panne: 'تعذّر تحميل الوثيقة. تحققوا من الشبكة ثم أعيدوا تحميل الصفحة.',
    recharger: 'إعادة التحميل',
  },
}

// Lien refusé : le jeton ne se lit plus, donc sa langue non plus — les deux.
export const LIEN_MORT = {
  fr: 'Ce lien a expiré ou n’est plus valide. Demandez un nouveau lien à votre installateur.',
  ar: 'انتهت صلاحية هذا الرابط أو لم يعد صالحاً. المرجو طلب رابط جديد من الشركة.',
}

/** Horodatage ISO → « 4 décembre 2026 à 10:32 », dans la langue de la page. */
export function dateEtHeure(iso, langue) {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(langue === 'ar' ? 'ar-MA' : 'fr-FR', {
    dateStyle: 'long', timeStyle: 'short', timeZone: fuseauMaroc(d),
  }).format(d)
}

/** Le message d'un refus de signature, dans la langue de la page. */
export function messageDuRefus(err, t) {
  const statut = err?.response?.status
  const code = err?.response?.data?.code
  if (!err?.response) return t.reseau
  if (statut === 429) return t.tropDeTentatives
  if (code === 'deja_signe') return t.dejaSigne
  if (code === 'document_modifie') return t.modifie
  if (code === 'etat_invalide') return t.remis
  if (statut === 400) return t.aVerifier
  return t.echec
}
