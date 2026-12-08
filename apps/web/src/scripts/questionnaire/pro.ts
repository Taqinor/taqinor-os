/**
 * L5 questionnaire (08/12/2026, lane W2-PRO) — comportement et lecture du parcours PRO
 * (components/questionnaire/ParcoursPro.astro). La page (page.ts) garde la main sur les
 * écrans, l'en-tête et les POST ; ce module lui donne :
 *   - `conditionsProDom` : les jetons qui ouvrent les écrans conditionnels (`si`) ;
 *   - les lectures des réponses (`lirePro`) que `collectSectionRaw` range par colonne ;
 *   - `brancherPro` : relevé (+ Ajouter un mois), registres MT, liste des activités à
 *     chercher, mois de fermeture, « Passer », et `maj()` appelé à chaque rendu.
 * Rien n'est validé ni corrigé ici : `buildSectionReponses` (lib/questionnaire.ts) nettoie.
 */
import { REPONSES_CATEGORIE_HEURES, REPONSES_CATEGORIE_QUESTIONS, type QuestionnaireLang } from '../../lib/questionnaire';
import { lireMontant } from '../../lib/questionnaireParcours';
import { conditionsPro, conditionsProPrefill, relevePrefill, reponsesCategoriePrefill, lireIdCategorie } from '../../lib/questionnaireParcoursPro';
import { CHERCHER_ACTIVITE, UNITES } from '../../lib/questionnaireTextesPro';
import { choixCarte, choixMultiples } from './controles';

const $ = (id: string) => document.getElementById(id) as HTMLInputElement | null;
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const texte = (id: string): string | undefined => $(id)?.value.trim() || undefined;
const nombre = (id: string): number | undefined => lireMontant($(id)?.value ?? '') ?? undefined;

/** Carte choisie, sinon (carte absente : écran non servi) la valeur connue du lead. */
function carteOuConnue(champ: string, prefill: Record<string, unknown>, cle = champ): string | undefined {
  const g = document.querySelector(`.q-cartes[data-champ="${champ}"]`);
  if (!g) return str(prefill[cle]) || undefined;
  return choixCarte(champ) || undefined;
}

/** Lignes du relevé mois par mois : mois portant des kWh, registres MT joints. */
function releveDom(prefill: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  const lignes = Array.from(document.querySelectorAll<HTMLElement>('.q-releve-row'));
  if (lignes.length === 0) return undefined;
  const out: Array<Record<string, unknown>> = [];
  for (const l of lignes) {
    const mois = l.dataset.mois ?? '';
    const kwh = lireMontant(l.querySelector<HTMLInputElement>('[data-r="kwh"]')?.value ?? '');
    if (!mois || kwh == null) continue;
    const ligne: Record<string, unknown> = { mois, kwh };
    document.querySelectorAll<HTMLInputElement>(`[data-mt-mois="${mois}"] [data-mt]`).forEach((inp) => {
      const n = lireMontant(inp.value);
      if (n != null) ligne[inp.dataset.mt as string] = n;
    });
    out.push(ligne);
  }
  // Rien de tapé et rien de connu : on n'envoie pas de liste vide.
  return out.length > 0 || relevePrefill(prefill).length > 0 ? out : undefined;
}

/** Réponses propres à la catégorie lues dans le DOM (objet complet : la colonne est réécrite d'un bloc). */
export function reponsesCategorieDom(cat: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!cat) return out;
  for (const q of REPONSES_CATEGORIE_QUESTIONS[cat] ?? []) {
    if (q.type === 'number') {
      const n = nombre(`q-rc-${cat}-${q.key}`);
      if (n !== undefined) out[q.key] = n;
    } else {
      const v = choixCarte(`rc.${cat}.${q.key}`);
      if (v) out[q.key] = v;
    }
  }
  for (const q of REPONSES_CATEGORIE_HEURES[cat] ?? []) {
    if (q.type === 'plages') {
      const de = nombre(`q-rc-${cat}-${q.key}-de`);
      const a = nombre(`q-rc-${cat}-${q.key}-a`);
      if (de !== undefined && a !== undefined) out[q.key] = [[de, a]];
    } else {
      const v = texte(`q-rc-${cat}-${q.key}`);
      if (v) out[q.key] = v;
    }
  }
  return out;
}

/** Jetons de condition vrais EN CE MOMENT (le DOM d'abord, le lead pour ce que la page ne pose pas). */
export function conditionsProDom(prefill: Record<string, unknown>): Set<string> {
  if (!document.querySelector('.q-pro')) return conditionsProPrefill(prefill);
  const categorie = carteOuConnue('categorie_commerciale', prefill);
  const lignes = document.querySelectorAll<HTMLInputElement>('.q-releve-row [data-r="kwh"]');
  return conditionsPro({
    tension: carteOuConnue('tension_raccordement', prefill),
    contrat: carteOuConnue('contrat_electricite', prefill),
    categorie,
    reponsesCategorie: document.querySelector('[data-ecran-id^="cat."]') ? reponsesCategorieDom(categorie ?? '') : reponsesCategoriePrefill(prefill),
    groupe: carteOuConnue('groupe_electrogene', prefill),
    typeSurface: carteOuConnue('type_surface', prefill),
    releveRempli: lignes.length > 0
      ? Array.from(lignes).some((i) => lireMontant(i.value) != null)
      : relevePrefill(prefill).some((l) => str(l.kwh) !== ''),
    contact2Nom: $('q-cs-nom') ? !!texte('q-cs-nom') : str(prefill.contact_secondaire_nom) !== '',
  });
}

/** Valeurs lues dans le DOM, colonne par colonne (page.ts les range dans `collectSectionRaw`). */
export function lirePro(prefill: Record<string, unknown>) {
  const sansToit = () => ['ombriere', 'terrain'].includes(carteOuConnue('type_surface', prefill) ?? '');
  const fermeture = choixCarte('fermeture');
  const conditions = conditionsProDom(prefill);
  const categorie = carteOuConnue('categorie_commerciale', prefill) ?? '';
  return {
    carte: (champ: string) => carteOuConnue(champ, prefill),
    texte,
    nombre,
    releve: () => releveDom(prefill),
    /** Réponses de la catégorie : seules les clés dont l'écran est ouvert (heures de piscine sans piscine : rien). */
    reponsesCategorie: (): Record<string, unknown> | undefined => {
      if (!categorie || !document.querySelector(`[data-ecran-id^="cat.${categorie}."]`)) return undefined;
      const tout = reponsesCategorieDom(categorie);
      const ouvertes = new Set(
        Array.from(document.querySelectorAll<HTMLElement>(`[data-ecran-id^="cat.${categorie}."]`))
          .filter((el) => {
            const si = el.dataset.si;
            return !si || conditions.has(si);
          })
          .map((el) => lireIdCategorie(el.dataset.ecranId ?? '')?.cle),
      );
      for (const cle of Object.keys(tout)) if (!ouvertes.has(cle) && !ouvertes.has(cleMere(categorie, cle))) delete tout[cle];
      return tout;
    },
    jours: () => choixMultiples('jours_ouverture')?.map(Number),
    fermetureMois: () => (fermeture === 'oui' ? choixMultiples('fermeture_mois')?.map(Number) ?? [] : undefined),
    fermetureAucune: () => fermeture === 'non',
    sansToit,
  };
}
/** « fermeture_au » est posée sur l'écran de « fermeture_du ». */
const cleMere = (cat: string, cle: string) => (cat === 'ecole' && cle === 'fermeture_au' ? 'fermeture_du' : cle);

export interface OptionsPro {
  interne: boolean;
  prefill: () => Record<string, unknown>;
  change: (el: HTMLElement) => void;
  avancer: () => void;
  passer: () => void;
}

const RESUME_MOIS: Record<QuestionnaireLang, (n: number) => string> = {
  fr: (n) => `${n} mois`,
  en: (n) => `${n} month${n > 1 ? 's' : ''}`,
  // Accord arabe : 1 شهر واحد · 2 شهران · 3 à 10 أشهر · 11 et plus شهراً.
  ar: (n) => (n === 1 ? 'شهر واحد' : n === 2 ? 'شهران' : n <= 10 ? `${n} أشهر` : `${n} شهراً`),
};
const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Branche les comportements propres au parcours pro ; renvoie `maj()` (appelée à chaque rendu). */
export function brancherPro(o: OptionsPro): { maj: () => void; resume: (id: string, lang: QuestionnaireLang) => string | undefined } {
  // ── Relevé : « + Ajouter un mois » montre la ligne suivante ──
  const ajouter = $('q-releve-add');
  ajouter?.addEventListener('click', () => {
    if (o.interne) return;
    const suivante = document.querySelector<HTMLElement>('.q-releve-row.hidden');
    suivante?.classList.remove('hidden');
    suivante?.querySelector<HTMLInputElement>('input')?.focus();
    if (!document.querySelector('.q-releve-row.hidden')) ajouter.classList.add('hidden');
    o.change(ajouter);
  });
  // Un kWh tapé ouvre / ferme les écrans qui en dépendent (un seul mois, registres MT).
  document.querySelectorAll<HTMLInputElement>('.q-releve-row input, #q-cs-nom').forEach((inp) => {
    inp.addEventListener('input', () => o.change(inp));
  });

  // ── Registres MT : « Je ne les ai pas » vide les saisies et avance ──
  document.querySelectorAll<HTMLButtonElement>('[data-nsp-registres]').forEach((b) => {
    b.addEventListener('click', () => {
      if (o.interne) return;
      document.querySelectorAll<HTMLInputElement>('[data-mt]').forEach((inp) => { inp.value = ''; });
      o.change(b);
      o.avancer();
    });
  });

  // ── Activités : filtre sans accents, dans les trois langues à la fois ──
  const cherche = $('q-cat-cherche');
  cherche?.addEventListener('input', () => {
    const q = sansAccents(cherche.value.trim());
    let vues = 0;
    document.querySelectorAll<HTMLElement>('.q-cartes[data-champ="categorie_commerciale"] .q-carte').forEach((carte) => {
      const ok = !q || sansAccents(carte.textContent ?? '').includes(q) || carte.dataset.valeur === 'autre';
      carte.classList.toggle('hidden', !ok);
      if (ok) vues += 1;
    });
    $('q-cat-aucune')?.classList.toggle('hidden', vues > 1 || !q);
  });

  // ── Fermeture : « Non, jamais » efface les mois ; « Oui » les montre ──
  const majFermeture = () => {
    const v = choixCarte('fermeture');
    $('q-fermeture-mois-wrap')?.classList.toggle('hidden', v !== 'oui');
    if (v === 'non') {
      document.querySelectorAll('.q-cartes[data-champ="fermeture_mois"] .q-carte').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    } else if (v === 'oui') {
      const g = document.querySelector<HTMLElement>('.q-cartes[data-champ="fermeture_mois"]');
      if (g) g.dataset.repondu = 'oui';
    }
  };
  document.querySelector('.q-cartes[data-champ="fermeture"]')?.addEventListener('click', majFermeture);

  // ── « Passer » : saute le groupe facultatif sans rien envoyer ──
  document.querySelectorAll<HTMLButtonElement>('[data-passer]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!o.interne) o.passer();
    });
  });

  let lang = '';
  return {
    /** Récapitulatif du relevé : « 3 mois · 10 350 kWh » plutôt que douze nombres. */
    resume(id, l) {
      if (id !== 'releve' && id !== 'releve_mt') return undefined;
      const lignes = releveDom(o.prefill()) ?? [];
      if (lignes.length === 0) return '';
      const mois = RESUME_MOIS[l](lignes.length);
      if (id === 'releve_mt') {
        const avecRegistres = lignes.filter((x) => 'kwh_pointe' in x || 'kwh_pleines' in x || 'kwh_creuses' in x).length;
        return avecRegistres > 0 ? RESUME_MOIS[l](avecRegistres) : '';
      }
      const total = lignes.reduce((t, x) => t + Number(x.kwh), 0);
      return `${mois} · ${new Intl.NumberFormat(l === 'ar' ? 'ar-MA' : l === 'en' ? 'en-GB' : 'fr-FR').format(Math.round(total))} ${UNITES.kwh[l] ?? UNITES.kwh.fr}`;
    },
    maj() {
      // Registres MT : une ligne par mois qui porte des kWh.
      const remplis = new Set(
        Array.from(document.querySelectorAll<HTMLElement>('.q-releve-row'))
          .filter((l) => lireMontant(l.querySelector<HTMLInputElement>('[data-r="kwh"]')?.value ?? '') != null)
          .map((l) => l.dataset.mois),
      );
      document.querySelectorAll<HTMLElement>('[data-mt-mois]').forEach((l) => l.classList.toggle('hidden', !remplis.has(l.dataset.mtMois)));
      majFermeture();
      const l = document.documentElement.lang as QuestionnaireLang;
      if (cherche && l !== lang) {
        lang = l;
        cherche.placeholder = CHERCHER_ACTIVITE[l] ?? CHERCHER_ACTIVITE.fr;
      }
    },
  };
}
