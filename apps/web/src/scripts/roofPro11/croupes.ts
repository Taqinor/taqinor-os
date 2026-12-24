/**
 * E110-6 — découpe « 4 pans » d'un contour, en mètres locaux (PUR : ni DOM ni Three).
 *
 * Contour RECTANGULAIRE non carré : faîtage dans le grand axe, en retrait d'une demi-largeur de chaque petit
 * côté — deux triangles (petits côtés) et deux trapèzes (longs côtés), tous de profondeur W/2 : la même pente
 * arrive au même faîtage. Carré (à 10 cm près) ou tout autre contour : un pan par côté, en éventail depuis le
 * centre. L'aire totale est conservée dans les deux cas.
 */
type P = [number, number];

export interface PanCroupe {
  anneau: P[];
  /** L'arête d'égout du pan : sa normale sortante est la face du pan. */
  a: P;
  b: P;
}

export function decoupeCroupes(enu: readonly P[], centre: P): PanCroupe[] {
  return avecFaitage(enu) ?? enu.map((a, i) => {
    const b = enu[(i + 1) % enu.length];
    return { a, b, anneau: [centre, a, b] };
  });
}

function avecFaitage(enu: readonly P[]): PanCroupe[] | null {
  if (enu.length !== 4) return null;
  const cotes = enu.map((a, i) => {
    const b = enu[(i + 1) % 4];
    return { a, b, dx: b[0] - a[0], dy: b[1] - a[1], l: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  // Angles droits à 5° près.
  const droit = cotes.every((c, i) => {
    const d = cotes[(i + 1) % 4];
    return c.l > 0 && d.l > 0 && Math.abs(c.dx * d.dx + c.dy * d.dy) / (c.l * d.l) < 0.087;
  });
  if (!droit) return null;
  const pairs = (cotes[0].l + cotes[2].l) / 2;
  const impairs = (cotes[1].l + cotes[3].l) / 2;
  if (Math.abs(pairs - impairs) < 0.1) return null;
  const k = pairs < impairs ? 0 : 1; // le premier PETIT côté
  const milieu = (i: number): P => [(cotes[i].a[0] + cotes[i].b[0]) / 2, (cotes[i].a[1] + cotes[i].b[1]) / 2];
  const m1 = milieu(k);
  const m2 = milieu(k + 2);
  const retrait = Math.min(pairs, impairs) / 2 / Math.hypot(m2[0] - m1[0], m2[1] - m1[1]); // W/2, en fraction de l'axe
  const vers = (t: number): P => [m1[0] + (m2[0] - m1[0]) * t, m1[1] + (m2[1] - m1[1]) * t];
  const f1 = vers(retrait);
  const f2 = vers(1 - retrait);
  return cotes.map(({ a, b }, i) => ({
    a,
    b,
    anneau: i === k ? [a, b, f1] : i === k + 2 ? [a, b, f2] : i === (k + 1) % 4 ? [a, b, f2, f1] : [a, b, f1, f2],
  }));
}
