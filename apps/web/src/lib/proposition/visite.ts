/**
 * CADV135 — « Visite d'abord, signature après » (fondateur, 12/12/2026) : la logique PURE de la
 * visite technique sur la page /proposition. Contrat : `contract_samples/proposal_data.json`
 * (`ajout_cadv127_visite_client`) et `contract_samples/proposal_visite.json`.
 *
 * - `visite_client` ABSENT (ERP pas encore déployé, le site part seul à la fusion) se lit
 *   « signature ouverte » : la page reste exactement celle d'avant.
 * - Le client DEMANDE une visite (1 à 3 créneaux souhaités), il ne réserve rien : le
 *   conseiller confirme la date.
 * - Jours proposés : ceux que le serveur sert (`visite_client.jours_proposes`, calendrier de la
 *   société, fériés compris — la règle que sa validation relit). Absents (ERP plus ancien) : repli
 *   lundi → vendredi côté site ; le serveur revalide chaque jour.
 */

export type EtatVisite = 'a_demander' | 'demandee' | 'planifiee' | 'faite';
export const ETATS_VISITE: readonly EtatVisite[] = ['a_demander', 'demandee', 'planifiee', 'faite'];

export interface VisiteClient {
  etat: EtatVisite;
  date_prevue: string | null;
  heure_debut: string | null;
  signature_ouverte: boolean;
  /** S2 — jours servis par l'ERP ; absente si non servie ou illisible (repli lundi → vendredi). */
  jours_proposes?: string[] | null;
}

export type MomentVisite = 'matin' | 'apres_midi';
export const MOMENTS_VISITE: readonly MomentVisite[] = ['matin', 'apres_midi'];
export interface CreneauVisite {
  jour: string;
  moment: MomentVisite;
}

export const MAX_CRENEAUX = 3;
export const JOURS_PROPOSES = 10;
/** R1-06 — jours visibles d'emblée (le reste derrière « Voir plus de dates »). */
export const JOURS_VISIBLES = 5;
export const TEXTE_VISITE_MAX = 500;

const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^\d{2}:\d{2}/;

/** `visite_client` lu défensivement ; `null` si absent ou illisible (→ signature ouverte). */
export function lireVisiteClient(data: unknown): VisiteClient | null {
  const brut = (data as { visite_client?: unknown } | null | undefined)?.visite_client;
  if (!brut || typeof brut !== 'object') return null;
  const v = brut as Record<string, unknown>;
  const etat = ETATS_VISITE.includes(v.etat as EtatVisite) ? (v.etat as EtatVisite) : null;
  if (!etat || typeof v.signature_ouverte !== 'boolean') return null;
  const date = typeof v.date_prevue === 'string' && JOUR_ISO.test(v.date_prevue) ? v.date_prevue : null;
  const heure = typeof v.heure_debut === 'string' && HEURE.test(v.heure_debut) ? v.heure_debut.slice(0, 5) : null;
  const jours = Array.isArray(v.jours_proposes)
    ? v.jours_proposes.filter((j): j is string => typeof j === 'string' && JOUR_ISO.test(j))
    : [];
  const lu: VisiteClient = { etat, date_prevue: date, heure_debut: heure, signature_ouverte: v.signature_ouverte };
  return jours.length ? { ...lu, jours_proposes: jours } : lu;
}

/** Vrai sauf quand le serveur dit explicitement que la signature attend la visite. */
export function signatureOuverte(data: unknown): boolean {
  return lireVisiteClient(data)?.signature_ouverte ?? true;
}

/** Le jour civil `AAAA-MM-JJ` à Casablanca (le serveur raisonne dans ce fuseau). */
export function jourCasablanca(maintenant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(maintenant);
}

/** Les `n` prochains jours ouvrés (lundi → vendredi) APRÈS `aujourdhui` (jamais le jour même). */
export function joursOuvres(aujourdhui: string, n: number = JOURS_PROPOSES): string[] {
  if (!JOUR_ISO.test(aujourdhui)) return [];
  const [a, m, j] = aujourdhui.split('-').map(Number);
  const jours: string[] = [];
  for (let decalage = 1; jours.length < n && decalage <= n * 3; decalage += 1) {
    const d = new Date(Date.UTC(a, m - 1, j + decalage));
    const semaine = d.getUTCDay();
    if (semaine !== 0 && semaine !== 6) jours.push(d.toISOString().slice(0, 10));
  }
  return jours;
}

/** S2 — les jours du bloc : ceux du serveur s'il en sert, sinon le repli lundi → vendredi. */
export function joursAProposer(visite: Pick<VisiteClient, 'jours_proposes'> | null | undefined, aujourdhui: string): string[] {
  const serveur = (visite?.jours_proposes ?? []).filter((j) => typeof j === 'string' && JOUR_ISO.test(j));
  return serveur.length ? serveur.slice(0, JOURS_PROPOSES) : joursOuvres(aujourdhui);
}

/** R1-06 — les jours montrés d'emblée et ceux repliés derrière « Voir plus de dates ». */
export function partagerJours(jours: readonly string[]): { visibles: string[]; autres: string[] } {
  return { visibles: jours.slice(0, JOURS_VISIBLES), autres: jours.slice(JOURS_VISIBLES) };
}

/** Matin et après-midi de chacun des 10 prochains jours ouvrés. */
export function creneauxProposes(aujourdhui: string): CreneauVisite[] {
  return joursOuvres(aujourdhui).flatMap((jour) => MOMENTS_VISITE.map((moment) => ({ jour, moment })));
}

/** Corps relayé au serveur, ou `null` si invalide (0 ou plus de 3 créneaux, doublon, forme). */
export function corpsDemandeVisite(
  creneaux: unknown,
  texte: unknown,
): { creneaux: CreneauVisite[]; texte?: string } | null {
  if (!Array.isArray(creneaux) || creneaux.length < 1 || creneaux.length > MAX_CRENEAUX) return null;
  const vus = new Set<string>();
  const propres: CreneauVisite[] = [];
  for (const c of creneaux) {
    const jour = (c as { jour?: unknown } | null)?.jour;
    const moment = (c as { moment?: unknown } | null)?.moment;
    if (typeof jour !== 'string' || !JOUR_ISO.test(jour)) return null;
    if (!MOMENTS_VISITE.includes(moment as MomentVisite)) return null;
    const cle = `${jour}|${moment}`;
    if (vus.has(cle)) return null;
    vus.add(cle);
    propres.push({ jour, moment: moment as MomentVisite });
  }
  const t = typeof texte === 'string' ? texte.trim().slice(0, TEXTE_VISITE_MAX) : '';
  return t ? { creneaux: propres, texte: t } : { creneaux: propres };
}

// ── CADV136 — textes du bloc « Visite technique gratuite » (FR / EN / AR) ──────────────────
type Lang = 'fr' | 'en' | 'ar';
type T3 = Record<Lang, string>;

export const TXT_VISITE = {
  titre: { fr: 'Visite technique gratuite', en: 'Free technical visit', ar: 'زيارة تقنية مجانية' },
  apres: {
    fr: 'La signature se fera sur le devis final, après la visite.',
    en: 'You will sign the final quote, after the visit.',
    ar: 'يتم التوقيع على العرض النهائي، بعد الزيارة.',
  },
  intro: {
    fr: 'Avant votre devis final, nous passons chez vous vérifier le toit et l’installation électrique. Choisissez jusqu’à trois moments qui vous arrangent : votre conseiller vous appelle pour fixer la date.',
    en: 'Before your final quote, we come to your home to check the roof and the electrical installation. Pick up to three times that suit you: your advisor will call you to set the date.',
    ar: 'قبل عرضكم النهائي، نزوركم للتحقق من السطح ومن التركيب الكهربائي. اختاروا حتى ثلاثة مواعيد تناسبكم، وسيتصل بكم مستشاركم لتحديد التاريخ.',
  },
  dispos: { fr: 'Vos disponibilités (trois au plus)', en: 'Your availability (three at most)', ar: 'أوقات توفركم (ثلاثة على الأكثر)' },
  matin: { fr: 'Matin', en: 'Morning', ar: 'صباحاً' },
  apres_midi: { fr: 'Après-midi', en: 'Afternoon', ar: 'بعد الظهر' },
  mot: { fr: 'Un mot pour votre conseiller (facultatif)', en: 'A note for your advisor (optional)', ar: 'كلمة لمستشاركم (اختياري)' },
  exemple: { fr: 'Ex. : je suis chez moi le matin.', en: 'E.g.: I am home in the morning.', ar: 'مثال: أكون في المنزل صباحاً.' },
  bouton: { fr: 'Demander ma visite gratuite', en: 'Request my free visit', ar: 'طلب زيارتي المجانية' },
  envoi: { fr: 'Envoi…', en: 'Sending…', ar: 'جارٍ الإرسال…' },
  demandee: {
    fr: 'Demande reçue — votre conseiller vous appelle pour fixer la date.',
    en: 'Request received — your advisor will call you to set the date.',
    ar: 'تم استلام طلبكم — سيتصل بكم مستشاركم لتحديد التاريخ.',
  },
  devisFinalArrive: { fr: 'Votre devis final arrive', en: 'Your final quote is on its way', ar: 'عرضكم النهائي في الطريق' },
  faite: {
    fr: 'Visite faite — votre devis final est en préparation.',
    en: 'Visit done — your final quote is being prepared.',
    ar: 'تمت الزيارة — عرضكم النهائي قيد الإعداد.',
  },
  trop: { fr: 'Trois créneaux au plus.', en: 'Three times at most.', ar: 'ثلاثة مواعيد على الأكثر.' },
  plusDeDates: { fr: 'Voir plus de dates', en: 'See more dates', ar: 'عرض تواريخ أخرى' },
  ajouterMot: { fr: 'Ajouter un mot', en: 'Add a note', ar: 'إضافة كلمة' },
  invalide: { fr: 'Choisissez entre un et trois créneaux.', en: 'Choose between one and three times.', ar: 'اختاروا ما بين موعد واحد وثلاثة مواعيد.' },
  reessayer: {
    fr: 'L’envoi n’a pas abouti. Réessayez dans un instant, ou écrivez-nous sur WhatsApp.',
    en: 'Sending failed. Try again in a moment, or message us on WhatsApp.',
    ar: 'لم يتم الإرسال. أعيدوا المحاولة بعد لحظات، أو راسلونا على واتساب.',
  },
  autreJour: {
    fr: 'Ce jour n’est plus proposé : choisissez un autre jour.',
    en: 'This day is no longer available: please pick another day.',
    ar: 'هذا اليوم لم يعد متاحاً: اختاروا يوماً آخر.',
  },
  autreJourNomme: {
    fr: 'Le {jour} n’est plus proposé : choisissez un autre jour.',
    en: '{jour} is no longer available: please pick another day.',
    ar: 'يوم {jour} لم يعد متاحاً: اختاروا يوماً آخر.',
  },
  refus: {
    fr: 'Votre demande n’a pas pu être enregistrée. Écrivez-nous sur WhatsApp.',
    en: 'Your request could not be recorded. Please message us on WhatsApp.',
    ar: 'تعذر تسجيل طلبكم. راسلونا على واتساب.',
  },
} satisfies Record<string, T3>;

const SEMAINE: Record<Lang, string[]> = {
  fr: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
};
// Mois marocains (jeu de la locale ar-MA, comme `formatDateLang`) ; tables plutôt qu'Intl (rendu workerd).
const MOIS: Record<Lang, string[]> = {
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'],
};

/** « lun. 14 déc. » / « Mon 14 Dec » / « الاثنين 14 دجنبر » — `jour` en `AAAA-MM-JJ`. */
export function libelleJour(jour: string, lang: Lang): string {
  if (!JOUR_ISO.test(jour)) return jour;
  const [a, m, j] = jour.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return `${SEMAINE[lang][d.getUTCDay()]} ${j} ${MOIS[lang][m - 1]}`;
}

/** « Visite prévue le lun. 14 déc. à 10 h 00. » — sans heure connue, la phrase s'arrête à la date. */
export function phrasePlanifiee(v: Pick<VisiteClient, 'date_prevue' | 'heure_debut'>): T3 {
  const d = (l: Lang) => (v.date_prevue ? libelleJour(v.date_prevue, l) : '');
  const h = v.heure_debut;
  if (!v.date_prevue) return { fr: 'Visite prévue.', en: 'Visit scheduled.', ar: 'الزيارة مقررة.' };
  return {
    fr: `Visite prévue le ${d('fr')}${h ? ` à ${h.replace(':', ' h ')}` : ''}.`,
    en: `Visit scheduled on ${d('en')}${h ? ` at ${h}` : ''}.`,
    ar: `الزيارة مقررة يوم ${d('ar')}${h ? ` على الساعة ${h}` : ''}.`,
  };
}

/**
 * La phrase affichée quand la demande échoue : panne → « réessayez » ; 400 (un créneau refusé) →
 * la phrase du serveur en FR (elle nomme le jour), sinon « choisissez un autre jour » traduit ;
 * autre refus → la phrase du serveur en FR, sinon « écrivez-nous sur WhatsApp ».
 */
export function messageEchecVisite(status: number, detail: unknown, lang: Lang, jourRefuse?: unknown): string {
  if (status === 0 || status === 429 || status >= 500) return TXT_VISITE.reessayer[lang];
  const serveur = lang === 'fr' && typeof detail === 'string' && detail.trim() ? detail : '';
  // T2-08 — hors FR, le jour refusé (`jour_refuse`, ISO, servi avec le 400) est NOMMÉ dans la langue de la page.
  if (status === 400 && !serveur && typeof jourRefuse === 'string' && JOUR_ISO.test(jourRefuse)) {
    return TXT_VISITE.autreJourNomme[lang].replace('{jour}', libelleJour(jourRefuse, lang));
  }
  if (status === 400) return serveur || TXT_VISITE.autreJour[lang];
  return serveur || TXT_VISITE.refus[lang];
}

/**
 * Position de défilement qui centre un élément (`haut`/`hauteur` = son rectangle à l'écran) :
 * calculée, jamais laissée à l'ancrage de défilement du moteur (R1-02 : WebKit ne l'a pas).
 */
export function defilementCentre(scrollY: number, haut: number, hauteur: number, ecran: number): number {
  return Math.max(0, Math.round(scrollY + haut - Math.max(0, ecran - hauteur) / 2));
}

/** Défilement (px, ≥ 0) qui ramène le bas d'un élément au-dessus de la barre collante ; 0 si déjà visible. */
export function defilementPourVoir(bas: number, ecran: number, barre: number, marge = 12): number {
  return Math.max(0, Math.round(bas - (ecran - barre - marge)));
}

/** T2-03 — le bouton d'envoi doit se voir sans défilement de plus (barre collante comprise). */
function montrerEnvoi(bouton: HTMLElement | null): void {
  if (!bouton) return;
  const barre = document.getElementById('sticky-cta');
  const hauteurBarre = barre && !barre.hidden ? barre.getBoundingClientRect().height : 0;
  const delta = defilementPourVoir(bouton.getBoundingClientRect().bottom, window.innerHeight, hauteurBarre);
  if (delta <= 0) return;
  const reduit = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top: delta, behavior: reduit ? 'auto' : 'smooth' });
}

/** Après l'envoi (390 px) : la confirmation revient au centre de l'écran et prend le focus. */
function montrerConfirmation(racine: HTMLElement, recue: HTMLElement | null | undefined): void {
  const cible = recue ?? racine;
  const reduit = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Après la mise en page qui a caché le formulaire (le bloc a rétréci au-dessus du doigt).
  requestAnimationFrame(() => {
    const r = cible.getBoundingClientRect();
    window.scrollTo({ top: defilementCentre(window.scrollY, r.top, r.height, window.innerHeight), behavior: reduit ? 'auto' : 'smooth' });
    if (!recue) return;
    if (!recue.hasAttribute('tabindex')) recue.setAttribute('tabindex', '-1');
    recue.focus({ preventScroll: true });
  });
}

/** Script du bloc (`[data-visite-technique]`) : 3 créneaux au plus, envoi, état « demandée » sans rechargement. */
export function installerVisite(token: string, langue: () => Lang): void {
  const racine = document.querySelector<HTMLElement>('[data-visite-technique]');
  const form = racine?.querySelector<HTMLFormElement>('#visite-form');
  if (!racine || !form || !token) return;
  const erreur = racine.querySelector<HTMLElement>('#visite-erreur');
  const limite = racine.querySelector<HTMLElement>('#visite-limite');
  const bouton = racine.querySelector<HTMLButtonElement>('#visite-envoyer');
  const libelle = racine.querySelector<HTMLElement>('#visite-envoyer-libelle');
  const cases = () => [...form.querySelectorAll<HTMLInputElement>('input[name="creneau"]')];
  const dire = (texte: string): void => {
    if (!erreur) return;
    erreur.textContent = texte;
    erreur.hidden = !texte;
  };
  // R1-03 — « Trois créneaux au plus » s'annonce SOUS la légende, près des pastilles touchées.
  const direLimite = (texte: string): void => {
    if (!limite) return dire(texte);
    limite.textContent = texte; // T2-02 — la ligne est réservée dans le gabarit : jamais `hidden`.
  };
  form.addEventListener('change', (ev) => {
    const cible = ev.target as HTMLInputElement;
    if (cible.name !== 'creneau') return;
    if (cible.checked && cases().filter((c) => c.checked).length > MAX_CRENEAUX) {
      cible.checked = false;
      direLimite(TXT_VISITE.trop[langue()]);
    } else direLimite('');
    // T3-03 — au PREMIER créneau choisi seulement (jamais à chaque toucher) : le bouton d'envoi
    // sort de dessous la barre collante s'il y est resté.
    if (cible.checked && cases().filter((c) => c.checked).length === 1) montrerEnvoi(bouton);
  });
  // R1-06 — « Voir plus de dates » déplie les jours repliés (cellules de LA grille, T2-01).
  const plus = racine.querySelector<HTMLButtonElement>('#visite-plus');
  plus?.addEventListener('click', () => {
    const suite = [...racine.querySelectorAll<HTMLElement>('[data-suite]')];
    suite.forEach((el) => el.removeAttribute('hidden'));
    plus.setAttribute('aria-expanded', 'true');
    // T2-04 — le focus va au premier créneau montré (avant de cacher le bouton qui le portait).
    suite.find((el) => el.querySelector('input'))?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    plus.hidden = true;
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const choisis = cases().filter((c) => c.checked).map((c) => {
      const [jour, moment] = c.value.split('|');
      return { jour, moment };
    });
    const corps = corpsDemandeVisite(choisis, racine.querySelector<HTMLTextAreaElement>('#visite-texte')?.value);
    if (!corps) return dire(TXT_VISITE.invalide[langue()]);
    if (bouton) bouton.disabled = true;
    if (libelle) libelle.textContent = TXT_VISITE.envoi[langue()];
    dire('');
    let status = 0;
    let detail = '';
    let jourRefuse = '';
    try {
      const res = await fetch('/api/proposition-visite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, ...corps }),
      });
      status = res.status;
      const corps400 = (await res.json().catch(() => ({}))) as { detail?: unknown; jour_refuse?: unknown };
      detail = corps400.detail as string;
      if (typeof corps400.jour_refuse === 'string') jourRefuse = corps400.jour_refuse;
    } catch {
      status = 0;
    }
    if (status >= 200 && status < 300) {
      form.hidden = true;
      const recue = racine.querySelector<HTMLElement>('#visite-demandee');
      recue?.removeAttribute('hidden');
      racine.dataset.visiteTechnique = 'demandee';
      montrerConfirmation(racine, recue);
      return;
    }
    if (bouton) bouton.disabled = false;
    if (libelle) libelle.textContent = TXT_VISITE.bouton[langue()];
    dire(messageEchecVisite(status, detail, langue(), jourRefuse));
  });
}

/** Le code 409 du refus « visite d'abord » (contrat `proposal_accept.json::ajout_cadv127_refus_visite`). */
export const CODE_VISITE_AVANT_SIGNATURE = 'visite_avant_signature';

const VISITE_AVANT_SIGNATURE_TXT: T3 = {
  fr: 'La signature se fera sur le devis final, après la visite technique.',
  en: 'You will sign the final quote, after the technical visit. Request your free visit on this page, or message us on WhatsApp.',
  ar: 'يتم التوقيع على العرض النهائي، بعد الزيارة التقنية. اطلبوا زيارتكم المجانية من هذه الصفحة، أو راسلونا على واتساب.',
};
const REFUS_409_TXT: T3 = {
  fr: 'Cette proposition ne peut pas être signée en ligne pour le moment. Contactez votre conseiller.',
  en: 'This proposal cannot be signed online right now. Please contact your advisor.',
  ar: 'لا يمكن توقيع هذا العرض إلكترونياً حالياً. تواصلوا مع مستشاركم.',
};

/**
 * A4 (revue r3) — la phrase d'un 409 de `/api/proposition-accept`. Un 409 n'est JAMAIS un succès
 * (contrat `proposal_accept.json::reponses_409` : le double envoi au lien répond 200 ; « déjà
 * accepté » en 409 = accepté HORS du lien, un refus nommé — ADVS31). En FR : la phrase du serveur ;
 * hors FR : une phrase traduite (visite d'abord : la sienne), jamais un texte français brut.
 */
export function messageRefusAcceptation409(payload: unknown, lang: Lang): string {
  const corps = (payload && typeof payload === 'object' ? payload : {}) as { detail?: unknown; code?: unknown };
  const detail = typeof corps.detail === 'string' ? corps.detail.trim() : '';
  if (lang === 'fr' && detail) return detail;
  return (corps.code === CODE_VISITE_AVANT_SIGNATURE ? VISITE_AVANT_SIGNATURE_TXT : REFUS_409_TXT)[lang];
}

/**
 * CADV137 — les libellés des entrées vers `#signer` (phrase du hero, CTA du pli, chapitre, barre
 * collante, carte de taille). Signature ouverte : ceux d'hier, au mot près ; fermée : la visite
 * (le bloc visite vit dans `#signer`, l'ancre ne change pas).
 */
export function libellesVersSigner(
  fermee: boolean,
  etat: EtatVisite = 'a_demander',
): Record<'hero' | 'cta' | 'nav' | 'collant' | 'taille' | 'question', T3> {
  if (!fermee) {
    return {
      hero: {
        fr: 'Voici votre proposition solaire personnalisée. Tout est détaillé ci-dessous — vous pouvez la signer en ligne en bas de page.',
        en: 'Here is your personalized solar proposal. Everything is detailed below — you can sign it online at the bottom of the page.',
        ar: 'إليكم عرضكم الشمسي الشخصي. كل التفاصيل أدناه — يمكنكم التوقيع إلكترونياً أسفل الصفحة.',
      },
      cta: { fr: 'Signer en ligne', en: 'Sign online', ar: 'التوقيع إلكترونياً' },
      nav: { fr: 'Signer', en: 'Sign', ar: 'التوقيع' },
      collant: { fr: 'Signer', en: 'Sign', ar: 'توقيع' },
      taille: { fr: 'C’est mon devis — aller à la signature', en: 'This is my quote — go to signing', ar: 'هذا عرضي — الانتقال إلى التوقيع' },
      question: {
        fr: 'Une question avant de signer ? Parlons-en — sans engagement, et sans appel commercial non sollicité.',
        en: "A question before signing? Let's talk — no obligation, and no unsolicited sales call.",
        ar: 'سؤال قبل التوقيع؟ لنتحدث — بدون التزام، وبدون مكالمات تجارية غير مرغوبة.',
      },
    };
  }
  // R1-04 — jamais « Réserver » : rien n'est réservé, le client DEMANDE ; le libellé suit l'état.
  const faite = etat === 'faite';
  // T2-06 — « Visite faite » est un ÉTAT, pas une action : le texte qui prend la place du bouton
  // dit où en est le client (le bouton « Signer en ligne » revient seul avec le devis final).
  const cta: T3 = {
    a_demander: TXT_VISITE.bouton,
    demandee: { fr: 'Ma demande de visite', en: 'My visit request', ar: 'طلب زيارتي' },
    planifiee: { fr: 'Ma visite', en: 'My visit', ar: 'زيارتي' },
    faite: TXT_VISITE.devisFinalArrive,
  }[etat];
  return {
    hero: faite
      ? {
          fr: 'Voici votre proposition solaire personnalisée. Tout est détaillé ci-dessous — votre visite technique est faite : votre devis final est en préparation.',
          en: 'Here is your personalized solar proposal. Everything is detailed below — your technical visit is done: your final quote is being prepared.',
          ar: 'إليكم عرضكم الشمسي الشخصي. كل التفاصيل أدناه — تمت زيارتكم التقنية: عرضكم النهائي قيد الإعداد.',
        }
      : {
          fr: 'Voici votre proposition solaire personnalisée. Tout est détaillé ci-dessous — la signature se fera sur le devis final, après la visite technique gratuite.',
          en: 'Here is your personalized solar proposal. Everything is detailed below — you will sign the final quote, after the free technical visit.',
          ar: 'إليكم عرضكم الشمسي الشخصي. كل التفاصيل أدناه — يتم التوقيع على العرض النهائي، بعد الزيارة التقنية المجانية.',
        },
    cta,
    nav: { fr: 'Ma visite', en: 'My visit', ar: 'زيارتي' },
    collant: { fr: 'Ma visite', en: 'My visit', ar: 'زيارتي' },
    taille: etat === 'a_demander'
      ? { fr: 'C’est mon devis — demander la visite', en: 'This is my quote — request the visit', ar: 'هذا عرضي — طلب الزيارة' }
      : faite
        ? { fr: 'C’est mon devis — voir ma visite', en: 'This is my quote — see my visit', ar: 'هذا عرضي — الاطلاع على زيارتي' }
        : { fr: `C’est mon devis — ${cta.fr.toLowerCase()}`, en: `This is my quote — ${cta.en.toLowerCase()}`, ar: `هذا عرضي — ${cta.ar}` },
    // R1-08 — le bloc contact ne parle plus de signer sur un devis qui n'est pas final.
    question: faite
      ? {
          fr: 'Une question avant votre devis final ? Parlons-en — sans engagement, et sans appel commercial non sollicité.',
          en: "A question before your final quote? Let's talk — no obligation, and no unsolicited sales call.",
          ar: 'سؤال قبل عرضكم النهائي؟ لنتحدث — بدون التزام، وبدون مكالمات تجارية غير مرغوبة.',
        }
      : {
          fr: 'Une question avant votre visite ? Parlons-en — sans engagement, et sans appel commercial non sollicité.',
          en: "A question before your visit? Let's talk — no obligation, and no unsolicited sales call.",
          ar: 'سؤال قبل زيارتكم؟ لنتحدث — بدون التزام، وبدون مكالمات تجارية غير مرغوبة.',
        },
  };
}

/** URL amont — même montage que « décliner » (`/api/django/ventes/proposal/<token>/…/`). */
export function visiteEndpoint(apiBase: string, token: string): string {
  const base = (apiBase || 'https://api.taqinor.ma').replace(/\/+$/, '');
  return `${base}/api/django/ventes/proposal/${encodeURIComponent(token)}/visite/`;
}

/** T2-06 — vrai quand le « bouton » du pli n'est qu'une ligne d'état (visite faite, devis final pas encore prêt). */
export function ctaEstUnStatut(fermee: boolean, etat: EtatVisite = 'a_demander'): boolean {
  return fermee && etat === 'faite';
}
