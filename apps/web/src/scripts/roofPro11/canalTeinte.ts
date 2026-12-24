// Demande croisée (ACAL1621) — le canal de teinte des panneaux du pan actif (tampon `instanceColor`, scene3d.ts) a deux
// sources : la carte d'accès solaire (allumée par l'utilisateur ou le temps de « Joindre la carte de chaleur ») et la
// teinte par chaîne (table servie). Tant que la carte d'accès est allumée, elle passe AVANT les chaînes — y compris
// quand le maillage est reconstruit ; éteinte, les chaînes reviennent (sinon la teinte d'origine).
// LOT 6 — une cellule peut rendre `null` : la scène y écrit sa teinte d'origine (un module sans mesure n'est pas teinté).
// ACAL1984 — « chaque panneau porte la teinte de son ensoleillement » : la carte d'accès peut aussi dire la couleur d'un
// pan NON actif (`pan(id)`, indices de la grille de ce pan) ; la scène inscrit chacun de ces pans ici. Lot 69 — les
// chaînes aussi, par la même voie : sur un toit à 2 pans, les modules du 2e pan restaient noirs sous une légende bleue.
export type CouleurDe = (((cellIndex: number) => { r: number; g: number; b: number } | null) & { pan?: (panId: string) => CouleurDe }) | null;
export type TeindrePan = (couleur: CouleurDe) => void;

export function creerCanalTeinte(ecrire: (couleur: CouleurDe) => void) {
  let acces: CouleurDe = null;
  const autres = new Map<string, TeindrePan>();
  const montrer = (fn: CouleurDe): void => {
    ecrire(fn);
    for (const [panId, teindre] of autres) teindre(fn?.pan?.(panId) ?? null);
  };
  return {
    /** ACAL1984 — inscrit le maillage d'un pan non actif ; carte allumée, il est teinté tout de suite. */
    autrePan(panId: string, teindre: TeindrePan): void {
      autres.set(panId, teindre);
      if (acces) teindre(acces.pan?.(panId) ?? null);
    },
    /** Scène défaite : les maillages inscrits n'existent plus. */
    oublierAutres(): void {
      autres.clear();
    },
    /** Carte d'accès allumée (`fn`) ou éteinte (`null`) ; éteinte, la teinte des chaînes (`chaines()`) revient. */
    acces(fn: CouleurDe, chaines: () => CouleurDe): void {
      acces = fn;
      montrer(fn ?? chaines());
    },
    /** Teinte par chaîne (ou maillage reconstruit) : la carte d'accès, allumée, passe avant. */
    chaines(fn: CouleurDe): void {
      montrer(acces ?? fn);
    },
    accesActive: (): boolean => acces != null,
    /** R26-4 — la teinte que le canal montre à cet instant (carte d'accès allumée, sinon les chaînes) : le surlignage s'y pose. */
    teinte: (chaines: () => CouleurDe): CouleurDe => acces ?? chaines(),
  };
}
