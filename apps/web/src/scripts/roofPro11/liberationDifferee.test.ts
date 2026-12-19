// ACAL1347 — la purge d'une scène ne libère rien AVANT le rendu de la suivante (sinon
// three détruit puis recompile les mêmes programmes GPU à chaque image du glissé).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { creerLiberationDifferee } from './liberationDifferee';

function journal() {
  const liberes: string[] = [];
  return { liberes, liberation: creerLiberationDifferee((o) => { liberes.push(o.name); }) };
}
const objet = (name: string, ...enfants: THREE.Object3D[]) => {
  const o = new THREE.Group(); o.name = name; enfants.forEach((e) => o.add(e)); return o;
};

describe('creerLiberationDifferee (ACAL1347)', () => {
  it('rien n’est libéré à la purge ; tout l’est, enfants compris, après le rendu suivant', () => {
    const { liberes, liberation } = journal();
    liberation.rotation();
    liberation.differer(objet('toit', objet('arete')));
    expect(liberes).toEqual([]);
    liberation.apresRendu();
    expect(liberes).toEqual(['toit', 'arete']);
    liberation.apresRendu();
    expect(liberes).toEqual(['toit', 'arete']);
  });

  it('deux purges sans rendu : la plus ancienne part à la seconde, la file reste bornée', () => {
    const { liberes, liberation } = journal();
    liberation.rotation(); liberation.differer(objet('a'));
    liberation.rotation(); liberation.differer(objet('b'));
    expect(liberes).toEqual([]);
    liberation.rotation(); liberation.differer(objet('c'));
    expect(liberes).toEqual(['a']);
    liberation.apresRendu();
    expect(liberes).toEqual(['a', 'b', 'c']);
  });
});
