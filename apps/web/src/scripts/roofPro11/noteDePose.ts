/** M1 — une note de pose qui ANNONCE un compte (« Action rétablie — 14 panneaux posés. », « Panneau retiré — 14 posés… »)
 *  ne survit pas à un re-pavage qui en affiche un autre (changement de marge, de retrait, de besoin) : elle redit le compte
 *  à l'écran. Une note sans compte, ou dont le compte est encore vrai, n'est pas touchée. */
const COMPTE_DIT = /(\d[\d \u00a0\u202f]*) (?:panneaux? )?posés?/;

export function redireCompte(note: HTMLElement | null, compte: number, fmt: (n: number) => string): void {
  const dit = COMPTE_DIT.exec(note?.textContent ?? '');
  if (!note || !dit || Number(dit[1].replace(/\D/g, '')) === compte) return;
  note.textContent = compte > 1 ? `${fmt(compte)} panneaux posés.` : `${fmt(compte)} panneau posé.`;
}
