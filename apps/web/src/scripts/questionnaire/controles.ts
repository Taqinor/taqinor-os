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

/** `true` si l'écran porte un groupe à choix unique encore sans réponse. */
export function choixUniqueManquant(ecran: Element): boolean {
  return Array.from(ecran.querySelectorAll<HTMLElement>('.q-cartes[data-mode="unique"]'))
    .some((g) => !g.querySelector('.q-carte[aria-pressed="true"]'));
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
  document.querySelectorAll<HTMLButtonElement>('[data-aucun]').forEach((lien) => {
    lien.addEventListener('click', () => {
      if (fige()) return;
      const g = groupe(lien.dataset.aucun ?? '');
      if (!g) return;
      g.dataset.repondu = 'oui';
      g.querySelectorAll('.q-carte').forEach((x) => presse(x, false));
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
      if (!on) annuler();
      o.programme?.(on ? nsp : null);
      o.change(nsp);
      if (on) avancerBientot(nsp);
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
