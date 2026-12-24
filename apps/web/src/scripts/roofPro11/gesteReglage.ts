/**
 * R105-12 — les GESTES qui changent un réglage de pose, et la remise en place d'une photo à l'écran.
 *
 * Une photo par geste, prise AVANT que le réglage bouge : un clic, ou une saisie entière dans un champ (de la première frappe à
 * la validation). Les gestionnaires existants mutent l'état puis re-pavent, chacun à sa façon ; plutôt que d'ajouter un appel à
 * chacun, l'écoute se fait autour d'eux, au document : en CAPTURE on photographie, au retour on empile la photo si l'état a
 * vraiment changé. Un geste sans effet, ou une saisie revenue à sa valeur de départ, ne laisse rien à annuler.
 */
import { createLayoutState } from '../../lib/layoutVariability';
import { type PerimeterSetbacks, describeSetbacks, readSetbackInput } from '../../lib/roofPro2';
import { type Ctx } from './context';
import { type WorkshopSnapshot, photoAtelierDepuisCtx } from './layoutHistory';
import { type PavagePose, rendrePuces, rendreReglages, rendreResultats } from './reglagesPose';
import { type RenderConfigOpts, type RenderSceneFn } from './types';

export interface GesteReglage {
  /** L'atelier tel qu'il était avant le geste. */
  avant: WorkshopSnapshot;
  /** La photo d'avant est déjà empilée : la suite du même geste n'en ajoute pas. */
  poussee: boolean;
  /** Vrai pendant que les gestionnaires de l'évènement courant s'exécutent. */
  enCours: boolean;
  element: Element;
}

const CHAMPS_DE_RETRAIT: Record<keyof PerimeterSetbacks, string> = {
  lateralM: 'rp9-setback-lateral', extremityM: 'rp9-setback-extremity', parapetM: 'rp9-setback-parapet', jointM: 'rp9-setback-joint',
};
// Lot 69 — `forme` : une tuile « Forme du toit » (Plat, 1 pan, découpes) est un geste annulable, avec la pose qu'elle retire.
const PUCES = ['family', 'tilt', 'orient', 'azimuth', 'margin', 'pitch', 'facing', 'rooftype', 'forme', 'orient-ombre', 'variant'].map((d) => `[data-${d}]`);
const COMMANDES = ['rp9-need-minus', 'rp9-need-plus', 'rp9-need-input', 'rp9-cible-kwh', ...Object.values(CHAMPS_DE_RETRAIT), 'rp9-overhang-input',
  'rp9-tilt-range', 'rp9-tilt-reco', 'rp9-pitch-range', 'rp9-facing-range', 'rp9-optimum', 'rp9-optimum-apply', 'rp9-ew-ridge', 'rp9-ew-gap',
  'rp9-priorite-remplissage', 'rp9-pan-existant', 'rp9-pan-annee'].map((id) => `#${id}`);
const GROUPES = ['#rp9-pente-aide input', '#rp9-compare tr', ...['chassis', 'portee', 'coupures'].flatMap((g) => [`#rp9-${g} input`, `#rp9-${g} select`, `#rp9-${g} button`])];
const REGLAGES = [...PUCES, ...COMMANDES, ...GROUPES].join(',');

/** Ce qui fait qu'un état est différent d'un autre. `pose` : compte aussi ce qui est posé (occupation, placement libre, plan). */
function signature(s: WorkshopSnapshot, pose: boolean): string {
  const { pavage, reglages, areas, layoutOccupied, freeState, freeMode, ...reste } = s;
  const { puces: _puces, besoinSaisi: _saisi, ...regles } = reglages ?? ({} as Partial<NonNullable<typeof reglages>>);
  const pans = areas.map(({ result: _r, renderPlan: _p, geometrieEnregistree: _g, ...a }) => a);
  const plan = pavage?.layoutPlan;
  return JSON.stringify([reste, regles, pans, pose && [layoutOccupied, freeState, freeMode,
    plan && [plan.tiltDeg, plan.family, plan.flush, plan.grid.panels, pavage?.layoutOptimalCount]]]);
}

/** La photo à empiler pour le geste courant : celle d'AVANT quand c'est un réglage de pose, sinon l'atelier tel qu'il est ;
 *  `null` quand ce geste a déjà la sienne. */
export function photoDuGeste(ctx: Ctx, maintenant: () => WorkshopSnapshot): WorkshopSnapshot | null {
  const g = ctx.gesteReglage;
  if (!g?.enCours) { ctx.gesteReglage = null; return maintenant(); } // un autre geste clôt la saisie ouverte
  if (g.poussee) return null;
  g.poussee = true;
  return g.avant;
}

/** Écoute les réglages de pose (à appeler une fois). */
export function brancherPhotoReglages(ctx: Ctx): void {
  const change = (g: GesteReglage) => signature(g.avant, true) !== signature(photoAtelierDepuisCtx(ctx), true);
  const conclure = (g: GesteReglage) => { if (!g.poussee && change(g)) ctx.pushWorkshopHistory?.(); g.enCours = false; };
  const concerne = (e: Event): Element | null => {
    const el = e.target instanceof Element ? e.target.closest(REGLAGES) : null;
    if (!el) return null;
    const saisie = (e.target as Element).matches('input, select, textarea');
    return saisie === (e.type !== 'click') ? el : null; // un champ parle par ses saisies, une puce par ses clics
  };
  const avant = (e: Event) => {
    const el = concerne(e);
    if (!el) return;
    const ouvert = ctx.gesteReglage;
    if (ouvert?.enCours) conclure(ouvert); // l'évènement précédent n'est pas remonté jusqu'au document
    if (ouvert && ouvert.poussee && ouvert.element === el && e.type !== 'click') ouvert.enCours = true;
    else ctx.gesteReglage = { avant: photoAtelierDepuisCtx(ctx), poussee: false, enCours: true, element: el };
  };
  const apres = (e: Event) => {
    const g = ctx.gesteReglage;
    if (!g?.enCours || !concerne(e)) return;
    conclure(g);
    if (e.type === 'input') return; // la saisie continue : la validation la clôt
    if (g.poussee && !change(g)) ctx.jeterPhotoAtelier?.();
    ctx.gesteReglage = null;
  };
  for (const type of ['click', 'input', 'change']) { document.addEventListener(type, avant, true); document.addEventListener(type, apres); }
}

/** `dessiner` : la disposition et son panneau, par l'éditeur, une fois la pose de la photo en place. */
export type RendrePose = (avant: WorkshopSnapshot, photo: WorkshopSnapshot, dessiner: () => void) => void;

export interface RendrePoseDeps {
  /** Re-résout le pan actif (plat ou pente). `affiner` faux : sans demander le rendement exact au service. */
  recalculer: (affiner: boolean) => void;
  /** Relance le seul affinage du rendement. */
  affiner: () => void;
  renderScene: RenderSceneFn;
  renderConfig: (o: RenderConfigOpts) => void;
  repeindreCarte: (carte: NonNullable<Ctx['carteAffichee']>) => void;
  /** Tableau de comparaison et carte « Optimum », depuis les résultats rendus. */
  apresResultats: () => void;
  /** Fenêtre de production, depuis les résultats rendus. */
  panneaux: () => void;
  /** Liste des pans et total du toit. */
  totaux: () => void;
  /** Puces, curseurs et notes qui ont déjà leur fonction de mise à jour. */
  champs: () => void;
  /** Tracé et obstacles sur la carte. */
  redessiner: () => void;
  /** Z1 — la photo rend un toit fermé que l'écran n'a plus (« Effacer ») : il se referme, sans recadrer. */
  refermer: () => void;
  /** Z1 — la photo est celle d'un toit effacé (« Rétablir ») : l'éditeur se vide de nouveau. */
  vider: () => void;
}

/** Écrit un champ seulement s'il dit AUTRE CHOSE que l'état : « 0,60 » tapé reste « 0,60 ». */
function poserChamp(id: string, valeur: number, lire: (brut: string) => number, texte = String(valeur).replace('.', ',')): void {
  const el = document.getElementById(id) as HTMLInputElement | null;
  if (el && lire(el.value) !== valeur) el.value = texte;
}

/** Remet la photo à l'écran : réglages, pavage exact, résultats, champs. Appelée après la restauration du tracé et des zones. */
export function creerRendrePose(ctx: Ctx, d: RendrePoseDeps): RendrePose {
  const reglages = (s: WorkshopSnapshot) => {
    rendreReglages(ctx, s.reglages!);
    if (s.neededPanels !== undefined) ctx.neededPanels = s.neededPanels;
    if (s.neededAuto !== undefined) ctx.neededAuto = s.neededAuto;
    if (s.facingManual !== undefined) ctx.facingManual = s.facingManual;
  };
  const poseLibre = (s: WorkshopSnapshot) => {
    ctx.freeMode = !!s.freeMode;
    ctx.freeState = s.freeState ? { panels: s.freeState.panels.map((p) => ({ ...p })) } as Ctx['freeState'] : null;
  };
  const pavage = (s: WorkshopSnapshot, p: PavagePose) => {
    const plan = p.layoutPlan!;
    d.recalculer(false); // badges, notes et contrôle du besoin ; la pose et ses chiffres sont ensuite ceux de la photo
    if (p.configAffichee) d.renderConfig(p.configAffichee);
    d.renderScene(plan.pack, plan.grid, plan.tiltDeg, plan.family, p.layoutOptimalCount, plan.flush);
    ctx.layoutPlan = plan;
    ctx.layoutOptimalCount = p.layoutOptimalCount;
    reglages(s);
    rendreResultats(ctx, p);
    d.apresResultats();
    if (p.carteAffichee) d.repeindreCarte(p.carteAffichee);
    ctx.layoutState = s.layoutOccupied ? { ...createLayoutState(plan.grid.panels, p.layoutOptimalCount), occupied: new Set(s.layoutOccupied) } : null;
    poseLibre(s);
    const affine = ctx.roofType === 'pitched' ? p.pitchedPvgisPerKwc != null : p.matrixResult?.yieldSource === 'pvgis';
    if (!affine && !p.configAffichee && !p.decalageRemplissage?.grille && !ctx.layoutState && !ctx.freeMode) d.affiner();
  };
  const champs = () => {
    d.champs();
    if (ctx.setbacks) {
      const r = ctx.setbacks as PerimeterSetbacks;
      for (const k of Object.keys(CHAMPS_DE_RETRAIT) as (keyof PerimeterSetbacks)[]) poserChamp(CHAMPS_DE_RETRAIT[k], r[k], (b) => readSetbackInput(b, NaN).valueM);
      const note = document.getElementById('rp9-setback-note');
      if (note?.textContent) note.textContent = describeSetbacks(r);
    }
    poserChamp('rp9-overhang-input', ctx.overhangM, (b) => readSetbackInput(b, 0).valueM); // vide = aucun débord
    const pente = String(Math.round(ctx.pitchDeg));
    poserChamp('rp9-pitch-range', ctx.pitchDeg, Number, pente);
    const dite = ctx.roofType === 'pitched' ? document.getElementById('rp9-pitch-value') : null;
    if (dite) dite.textContent = `${pente}°`;
  };
  const pan = () => ctx.areas.find((a) => a.id === ctx.activeAreaId);
  return (avant, s, dessiner) => {
    if (avant.closed && s.closed === false && !s.vertices.length) { d.vider(); return; }
    const efface = !!s.closed && !avant.closed;
    if (efface) d.refermer();
    const resultat = pan()?.result ?? null; // celui de la photo, que les re-rendus ci-dessous remplacent
    if (!s.reglages) { d.recalculer(true); d.redessiner(); dessiner(); return; }
    const pose = ctx.closed && ctx.vertices.length >= 3 ? s.pavage : undefined;
    const aRepaver = signature(avant, false) !== signature(s, false) || avant.pavage?.layoutPlan !== s.pavage?.layoutPlan || !avant.layoutOccupied !== !s.layoutOccupied;
    reglages(s);
    poseLibre(s);
    if (!pose) { d.recalculer(true); reglages(s); } else if (aRepaver) pavage(s, pose);
    else {
      rendreResultats(ctx, pose);
      if (pose.carteAffichee && pose.carteAffichee !== avant.pavage?.carteAffichee) d.repeindreCarte(pose.carteAffichee);
    }
    d.panneaux();
    dessiner();
    const actif = pose && pan();
    if (actif) { actif.result = resultat; d.totaux(); }
    if (!s.layoutOccupied) ctx.layoutState = null; // la photo n'avait pas d'occupation propre : la pose est celle du plan
    champs();
    if (efface) { ctx.poseLibreFigee = s.poseLibreFigee ?? null; d.totaux(); }
    d.redessiner();
    rendrePuces(s.reglages);
  };
}
