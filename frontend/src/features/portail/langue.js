/* ============================================================================
   NTPRT34 — Langue du shell portail (FR / AR).
   ----------------------------------------------------------------------------
   PÉRIMÈTRE VOLONTAIREMENT ÉTROIT (c'est le cadrage explicite de la tâche) :
   la navigation et la chrome du shell portail, PAS une traduction complète de
   l'application. Un libellé sans traduction arabe retombe sur le français —
   jamais une clé technique affichée à un client.

   La préférence est SERVEUR (`/portail/ma-preference/`, NTPRT34) : elle suit
   le compte d'un appareil à l'autre. Aucun cookie, aucun localStorage — c'est
   littéralement le critère d'acceptation de la tâche.
   ========================================================================== */

export const LANGUE_PAR_DEFAUT = 'fr'
export const LANGUES = ['fr', 'ar']

/** Sens d'écriture de la langue — l'arabe se lit de droite à gauche. */
export function directionLangue(langue) {
  return langue === 'ar' ? 'rtl' : 'ltr'
}

/* Chrome du shell : les seules chaînes que PortalLayout rend lui-même. */
const CHROME = {
  fr: {
    deconnexion: 'Se déconnecter',
    navigation: 'Navigation du portail',
    contenu: 'Aller au contenu',
    langue: 'Langue',
    motDePasse: 'Mon mot de passe',
  },
  ar: {
    deconnexion: 'تسجيل الخروج',
    navigation: 'تصفح البوابة',
    contenu: 'الانتقال إلى المحتوى',
    langue: 'اللغة',
    motDePasse: 'كلمة المرور',
  },
}

/* PT-09 — page publique d'invitation (hors coquille) : toutes ses phrases. Les
   refus du serveur (politique du mot de passe) restent en français. */
const INVITATION = {
  fr: {
    titre: 'Rejoindre l’espace client',
    incomplet: 'Ce lien d’invitation est incomplet. Ouvrez-le depuis l’e-mail reçu.',
    verification: 'Vérification de votre invitation…',
    mort: 'Ce lien d’invitation n’est plus valable : il a expiré, a déjà servi ou a été retiré.',
    suite: 'Demandez une nouvelle invitation à la personne qui vous a invité.',
    dejaCompte: 'Vous avez déjà créé votre compte ? Connectez-vous.',
    panne: 'La vérification n’a pas abouti. Votre connexion est peut-être coupée.',
    reessayer: 'Réessayer',
    consigne: 'Choisissez le mot de passe de votre compte.',
    motDePasse: 'Mot de passe',
    confirmation: 'Confirmez le mot de passe',
    differents: 'Les deux mots de passe ne correspondent pas.',
    creer: 'Créer mon compte',
    cree: 'Compte créé — vous pouvez maintenant vous connecter.',
    identifiant: 'Votre identifiant :',
    echec: 'L’invitation n’a pas pu être acceptée.',
    connexion: 'Se connecter',
  },
  ar: {
    titre: 'الانضمام إلى فضاء الزبون',
    incomplet: 'رابط الدعوة غير كامل. افتحه من البريد الإلكتروني الذي توصلت به.',
    verification: 'جارٍ التحقق من دعوتك…',
    mort: 'رابط الدعوة لم يعد صالحًا: انتهت مدته أو سبق استعماله أو تم سحبه.',
    suite: 'اطلب دعوة جديدة من الشخص الذي دعاك.',
    dejaCompte: 'هل سبق أن أنشأت حسابك؟ سجّل الدخول.',
    panne: 'تعذر التحقق. ربما انقطع الاتصال بالإنترنت.',
    reessayer: 'إعادة المحاولة',
    consigne: 'اختر كلمة المرور لحسابك.',
    motDePasse: 'كلمة المرور',
    confirmation: 'تأكيد كلمة المرور',
    differents: 'كلمتا المرور غير متطابقتين.',
    creer: 'إنشاء حسابي',
    cree: 'تم إنشاء الحساب. يمكنك الآن تسجيل الدخول.',
    identifiant: 'اسم المستخدم الخاص بك:',
    echec: 'تعذر قبول الدعوة.',
    connexion: 'تسجيل الدخول',
  },
}

/** Phrase de la page d'invitation dans `langue`, repli français. */
export function phraseInvitation(langue, cle) {
  return INVITATION[langue]?.[cle] || INVITATION[LANGUE_PAR_DEFAUT][cle] || ''
}

/** Chaîne de chrome dans `langue`, repli français. */
export function chrome(langue, cle) {
  const table = CHROME[langue] || CHROME[LANGUE_PAR_DEFAUT]
  return table[cle] || CHROME[LANGUE_PAR_DEFAUT][cle] || ''
}

/**
 * Libellé d'un élément de nav (ou d'un titre de shell) dans `langue`.
 * `source` est un objet portant `label` (FR, obligatoire) et `labelAr`
 * (facultatif). Sans traduction, on rend le français : un libellé vide serait
 * pire qu'un libellé non traduit.
 */
export function libelle(source, langue) {
  if (!source) return ''
  if (langue === 'ar' && source.labelAr) return source.labelAr
  return source.label || ''
}
