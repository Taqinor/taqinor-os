// P1 (page publique) — le sélecteur de type de toit (`lib/roofTypeSelect`) garde son PROPRE état ; « Voir » un pan, un
// chargement ou l'hydratation d'un document posent `roofType` de l'outil sans l'en informer. Le clic sur l'autre puce
// tombait alors dans `t === current` : la puce s'allumait, rien ne changeait, aucun refus. `refleterTypeDeToit` remet le
// sélecteur d'accord avec le pan affiché ; il est appelé par `syncRoofTypeChips` et par l'écriture de `ctx.roofType`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createRoofTypeSelect, type RoofType, type RoofTypeButton } from '../../lib/roofTypeSelect';
import { refleterTypeDeToit } from './refleterTypeDeToit';

class Puce implements RoofTypeButton {
  private attrs = new Map<string, string>();
  private gestionnaires: Array<() => void> = [];
  constructor(type: string, pressee: boolean) { this.attrs.set('data-rooftype', type); this.attrs.set('aria-pressed', String(pressee)); }
  getAttribute(n: string) { return this.attrs.has(n) ? (this.attrs.get(n) as string) : null; }
  setAttribute(n: string, v: string) { this.attrs.set(n, v); }
  addEventListener(_t: 'click', h: () => void) { this.gestionnaires.push(h); }
  cliquer() { for (const h of this.gestionnaires) h(); }
  get pressee() { return this.getAttribute('aria-pressed') === 'true'; }
}

/** La page publique : le sélecteur câblé tôt, l'outil abonné ; `toolRoofType` est le `roofType` de l'outil. */
function page() {
  const plat = new Puce('flat', true);
  const pente = new Puce('pitched', false);
  const select = createRoofTypeSelect({ querySelectorAll: () => [plat, pente] });
  const outil = { roofType: 'flat' as RoofType, notifications: [] as RoofType[] };
  select.subscribe((t) => { outil.notifications.push(t); outil.roofType = t; });
  return { plat, pente, select, outil };
}

describe('P1 — le sélecteur de type de toit suit le pan affiché', () => {
  it('sans reflet : « Voir » un pan en pente, puis un clic sur « Toit plat » ne change rien (le défaut constaté)', () => {
    const { plat, select, outil } = page();
    outil.roofType = 'pitched'; // loadArea écrit roofType, sans prévenir le sélecteur
    plat.cliquer();
    expect(select.get()).toBe('flat'); // la puce s'allume…
    expect(outil.roofType).toBe('pitched'); // …le pan reste en pente : l'écran et le document se contredisent
  });

  it('avec le reflet : après « Voir » un pan en pente, la puce « pente » est allumée et un clic sur « Toit plat » change le type', () => {
    const { plat, pente, select, outil } = page();
    outil.roofType = 'pitched'; // « Voir » un pan en pente
    refleterTypeDeToit(select, outil.roofType);
    expect(select.get()).toBe('pitched');
    expect([plat.pressee, pente.pressee]).toEqual([false, true]); // la puce reflète le pan affiché
    outil.notifications.length = 0;
    plat.cliquer();
    expect(outil.notifications).toEqual(['flat']); // le clic change le type (ou, sur un pan existant, le geste le refuse et le dit)
    expect(outil.roofType).toBe('flat');
    expect([plat.pressee, pente.pressee]).toEqual([true, false]);
  });

  it('le reflet ne notifie jamais un changement de type à l’outil qui l’a lui-même posé (aucune boucle, aucun re-pavage)', () => {
    const { select, outil } = page();
    refleterTypeDeToit(select, 'pitched');
    // l'abonné de l'outil est notifié, mais `setRoofType` sort aussitôt (`roofType === t`) : même valeur que celle déjà posée
    expect(outil.notifications.every((t) => t === 'pitched')).toBe(true);
  });

  it('sans sélecteur (atelier ERP) : rien à refléter, aucune erreur', () => {
    expect(() => refleterTypeDeToit(undefined, 'pitched')).not.toThrow();
  });

  it('câblage : syncRoofTypeChips et l’écriture de ctx.roofType (annulation) passent par refleterTypeDeToit', () => {
    const src = readFileSync(fileURLToPath(new URL('../roof-tool-pro11.ts', import.meta.url)), 'utf-8');
    const sync = src.slice(src.indexOf('function syncRoofTypeChips()'), src.indexOf('function setRoofType('));
    expect(sync).toContain('refleterTypeDeToit(opts.roofType, roofType)');
    const setter = src.slice(src.indexOf('set roofType(v) {'), src.indexOf('get pitchDeg()'));
    expect(setter).toContain('refleterTypeDeToit(opts.roofType, v)');
  });
});
