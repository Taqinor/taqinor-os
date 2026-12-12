/**
 * CADV135 — « Visite d'abord, signature après » (fondateur, 12/12/2026) : la logique PURE de la
 * visite technique sur la page /proposition. Contrat : `contract_samples/proposal_data.json`
 * (`ajout_cadv127_visite_client`) et `contract_samples/proposal_visite.json`.
 *
 * - `visite_client` ABSENT (ERP pas encore déployé, le site part seul à la fusion) se lit
 *   « signature ouverte » : la page reste exactement celle d'avant.
 * - Le client DEMANDE une visite (1 à 3 créneaux souhaités), il ne réserve rien : le
 *   conseiller confirme la date.
 * - Jours ouvrés côté site : lundi → vendredi (aucun calendrier des fériés n'existe côté web) ;
 *   le serveur revalide chaque jour avec le calendrier de la société.
 */

export type EtatVisite = 'a_demander' | 'demandee' | 'planifiee' | 'faite';
export const ETATS_VISITE: readonly EtatVisite[] = ['a_demander', 'demandee', 'planifiee', 'faite'];

export interface VisiteClient {
  etat: EtatVisite;
  date_prevue: string | null;
  heure_debut: string | null;
  signature_ouverte: boolean;
}

export type MomentVisite = 'matin' | 'apres_midi';
export const MOMENTS_VISITE: readonly MomentVisite[] = ['matin', 'apres_midi'];
export interface CreneauVisite {
  jour: string;
  moment: MomentVisite;
}

export const MAX_CRENEAUX = 3;
export const JOURS_PROPOSES = 10;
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
  return { etat, date_prevue: date, heure_debut: heure, signature_ouverte: v.signature_ouverte };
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

/** URL amont — même montage que « décliner » (`/api/django/ventes/proposal/<token>/…/`). */
export function visiteEndpoint(apiBase: string, token: string): string {
  const base = (apiBase || 'https://api.taqinor.ma').replace(/\/+$/, '');
  return `${base}/api/django/ventes/proposal/${encodeURIComponent(token)}/visite/`;
}
