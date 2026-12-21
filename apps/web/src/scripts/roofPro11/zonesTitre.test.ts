// ACAL2152 — le titre d'une zone sur la carte n'emploie aucun mot d'insistance en capitales.
// Nouveau fichier car : `zones.test.ts` est un fichier-mur (+0 ligne autorisée).
import { describe, expect, it } from 'vitest';
import { titreZone } from './zones';

describe('ACAL2152 — titreZone', () => {
  it('repère + nature en minuscules ; sans repère, la nature seule', () => {
    expect(titreZone({ label: 'Bande technique', nature: 'INTERDITE' })).toBe('Bande technique — interdite');
    expect(titreZone({ label: 'Local', nature: 'RESERVEE' })).toBe('Local — réservée');
    expect(titreZone({ nature: 'PREFEREE' })).toBe('préférée');
  });
});
