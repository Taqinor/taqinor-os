/**
 * L5 questionnaire (08/12/2026) — comportement des briques de la page
 * (components/questionnaire/*.astro) : cartes à choix unique ou multiple, lien
 * « Aucun de ceux-là », contrôle segmenté, compteur « − n + », carte « Je ne sais
 * pas », carte « Je préfère écrire ma ville ». Aucune lecture du contrat ici : la
 * page (page.ts) lit les valeurs par les fonctions exportées.
 *
 * Toutes les briques sont de vrais <button> (aria-pressed) ou <input> : clavier,
 * focus et lecteur d'écran fonctionnent sans script ; le script ne fait que poser
 * l'état et, sur une carte à choix unique, avancer seul après ~300 ms.
 */

export interface OptionsControles {
  /** Aperçu interne : rien ne bouge, rien n'avance. */
  interne: boolean;
  /** Avance à l'écran suivant (carte à choix unique, « Aucun de ceux-là ») ; `depuis` = l'élément
   *  touché : la page n'avance que si son écran est encore l'écran courant (T1B-1). */
  avancer: (depuis: HTMLElement) => void;
  /** Un état a changé (bouton principal, écrans de précision, « touché »). */
  change: (el: HTMLElement) => void;
  /** T1B-1 — une avance automatique est programmée depuis `el` (null = annulée) : la page cache
   *  « Continuer » jusqu'à l'arrivée sur l'écran suivant. Appelé AVANT `change`. */
  programme?: (el: HTMLElement | null) => void;
  /** T1B-1 — `true` pendant qu'un écran s'enregistre et s'en va : les touchers sont ignorés. */
  occupe?: () => boolean;
}

/** Délai entre le choix d'une carte et l'avance (le temps de voir la coche). */
export const DELAI_AVANCE_MS = 300;

const presse = (b: Element, on: boolean) => b.setAttribute('aria-pressed', String(on));
const estPresse = (b: Element) => b.getAttribute('aria-pressed') === 'true';

/** Groupe de cartes d'un champ (`data-champ`). */
const groupe = (champ: string) => document.querySelector<HTMLElement>(`.q-cartes[data-champ="${champ}"]`);

/** Valeur de la carte choisie d'un groupe à choix unique ; `undefined` si rien n'est choisi. */
export function choixCarte(champ: string): string | undefined {
  const g = groupe(champ);
  const b = g?.querySelector<HTMLElement>('.q-carte[aria-pressed="true"]');
  return b ? b.dataset.valeur ?? '' : undefined;
}

/**
 * Cartes à choix multiple : la liste des valeurs choisies, ou `undefined` tant que le
 * groupe n'a jamais été répondu (ni dans le pré-remplissage, ni par le client).
 */
export function choixMultiples(champ: string): string[] | undefined {
  const g = groupe(champ);
  if (!g || g.dataset.repondu !== 'oui') return undefined;
  return Array.from(g.querySelectorAll<HTMLElement>('.q-carte[aria-pressed="true"]')).map((b) => b.dataset.valeur ?? '');
}

/** Valeur choisie d'un contrôle segmenté (`data-seg`). */
export function choixSegment(champ: string): string {
  return document.querySelector<HTMLElement>(`.q-seg[data-seg="${champ}"] [aria-pressed="true"]`)?.dataset.valeur ?? '';
}

/** Un élément replié DANS l'écran (question conditionnelle fermée) ne compte pas. */
const cacheDans = (n: Element, ecran: Element): boolean => {
  const cache = n.closest('.hidden');
  return !!cache && cache !== ecran && ecran.contains(cache);
};

/** `true` si l'écran porte un groupe à choix unique encore sans réponse. Un écran qui regroupe
 *  plusieurs questions (`data-multi`, pro) garde toujours « Continuer » : rien n'y est imposé. */
export function choixUniqueManquant(ecran: Element): boolean {
  if (ecran.hasAttribute('data-multi')) return false;
  return Array.from(ecran.querySelectorAll<HTMLElement>('.q-cartes[data-mode="unique"]'))
    .some((g) => !cacheDans(g, ecran) && !g.querySelector('.q-carte[aria-pressed="true"]'));
}

/**
 * Écran à plusieurs questions (`data-multi`) COMPLET : chaque groupe visible a une réponse, chaque
 * saisie visible est remplie (ou son « Je ne sais pas » est touché). Un repli fermé (`<details>`)
 * n'est jamais complet : l'écran facultatif n'avance jamais seul.
 */
export function ecranComplet(ecran: Element): boolean {
  if (ecran.querySelector('details:not([open])')) return false;
  const groupes = Array.from(ecran.querySelectorAll<HTMLElement>('.q-cartes')).filter((g) => !cacheDans(g, ecran));
  const cartes = groupes.every((g) => (g.dataset.mode === 'multiple' ? g.dataset.repondu === 'oui' : !!g.querySelector('.q-carte[aria-pressed="true"]')));
  const saisies = Array.from(ecran.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]'))
    .filter((i) => !cacheDans(i, ecran))
    .every((i) => i.value.trim() !== '' || ecran.querySelector(`[data-nsp-pour="${i.id}"][aria-pressed="true"]`));
  return cartes && saisies;
}

export function brancherControles(o: OptionsControles): { annuler: () => void } {
  let minuteur: number | undefined;
  const fige = () => o.interne || o.occupe?.() === true;
  // T1B-1 — UNE avance programmée à la fois, liée à l'élément touché (donc à son écran).
  const avancerBientot = (el: HTMLElement) => {
    window.clearTimeout(minuteur);
    minuteur = window.setTimeout(() => o.avancer(el), DELAI_AVANCE_MS);
  };
  const annuler = () => {
    window.clearTimeout(minuteur);
    minuteur = undefined;
  };

  // ── Cartes (unique / multiple) ──
  document.querySelectorAll<HTMLElement>('.q-cartes').forEach((g) => {
    const multiple = g.dataset.mode === 'multiple';
    g.querySelectorAll<HTMLButtonElement>('.q-carte').forEach((b) => {
      b.addEventListener('click', () => {
        if (fige()) return;
        g.dataset.repondu = 'oui';
        const auto = !multiple && b.dataset.avance !== 'non';
        if (multiple) {
          presse(b, !estPresse(b));
        } else {
          g.querySelectorAll('.q-carte').forEach((x) => presse(x, x === b));
        }
        // Écran à plusieurs questions : l'état d'abord (une question peut s'ouvrir), puis l'avance
        // seulement si l'écran est complet.
        const ecranMulti = g.closest('[data-multi]');
        if (ecranMulti) {
          annuler();
          o.programme?.(null);
          o.change(g);
          if (auto && ecranComplet(ecranMulti)) {
            o.programme?.(g);
            avancerBientot(g);
          }
          return;
        }
        if (auto) o.programme?.(g);
        else if (!multiple) {
          annuler();
          o.programme?.(null);
        }
        o.change(g);
        if (auto) avancerBientot(g);
      });
    });
  });

  // ── « Aucun de ceux-là » : tout décoché, le groupe est répondu, on avance ──
  // Écran à deux questions (particulier : présence + équipements) : l'état d'abord, l'avance
  // seulement si l'écran est complet — jamais l'autre question sautée.
  document.querySelectorAll<HTMLButtonElement>('[data-aucun]').forEach((lien) => {
    lien.addEventListener('click', () => {
      if (fige()) return;
      const g = groupe(lien.dataset.aucun ?? '');
      if (!g) return;
      g.dataset.repondu = 'oui';
      g.querySelectorAll('.q-carte').forEach((x) => presse(x, false));
      const ecranMulti = g.closest('[data-multi]');
      if (ecranMulti) {
        annuler();
        o.programme?.(null);
        o.change(g);
        if (ecranComplet(ecranMulti)) {
          o.programme?.(g);
          avancerBientot(g);
        }
        return;
      }
      o.programme?.(g);
      o.change(g);
      avancerBientot(g);
    });
  });

  // ── Contrôle segmenté ──
  document.querySelectorAll<HTMLElement>('.q-seg').forEach((seg) => {
    seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('click', () => {
        if (fige()) return;
        seg.querySelectorAll('button').forEach((x) => presse(x, x === b));
        o.change(seg);
      });
    });
  });

  // ── Compteur « − n + » (entier, 1 au minimum, plafond `data-max`) ──
  document.querySelectorAll<HTMLElement>('.q-compteur').forEach((c) => {
    const input = c.querySelector<HTMLInputElement>('input');
    const max = Number(c.dataset.max) || 50;
    c.querySelectorAll<HTMLButtonElement>('.q-pm').forEach((b) => {
      b.addEventListener('click', () => {
        if (fige() || !input) return;
        const actuel = Number.parseInt(input.value, 10);
        const pas = Number(b.dataset.pas) || 0;
        const base = Number.isFinite(actuel) ? actuel : 0;
        input.value = String(Math.min(max, Math.max(1, base + pas)));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        o.change(c);
      });
    });
  });

  // ── « Je ne sais pas » : vide la saisie liée ; taper dans la saisie le retire ──
  document.querySelectorAll<HTMLButtonElement>('[data-nsp-pour]').forEach((nsp) => {
    const cible = document.getElementById(nsp.dataset.nspPour ?? '') as HTMLInputElement | null;
    nsp.addEventListener('click', () => {
      if (fige()) return;
      const on = !estPresse(nsp);
      presse(nsp, on);
      if (on && cible) cible.value = '';
      const ecranMulti = nsp.closest('[data-multi]');
      const avance = on && (!ecranMulti || ecranComplet(ecranMulti));
      if (!avance) annuler();
      o.programme?.(avance ? nsp : null);
      o.change(nsp);
      if (avance) avancerBientot(nsp);
    });
    cible?.addEventListener('input', () => {
      if (cible.value !== '') presse(nsp, false);
    });
  });

  // ── « Je préfère écrire ma ville » : déplie ville + adresse ──
  const ouvrir = document.getElementById('q-ville-ouvrir');
  ouvrir?.addEventListener('click', () => {
    if (fige()) return;
    const bloc = document.getElementById('q-ville-bloc');
    const on = ouvrir.getAttribute('aria-expanded') !== 'true';
    ouvrir.setAttribute('aria-expanded', String(on));
    presse(ouvrir, on);
    bloc?.classList.toggle('hidden', !on);
    if (on) bloc?.querySelector<HTMLInputElement>('input')?.focus();
    o.change(ouvrir);
  });

  return { annuler };
}
