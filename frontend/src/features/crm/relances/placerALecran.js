// N1 — amener un formulaire ENTIER à l'écran, du premier champ au dernier bouton, en déplaçant le cadre qui
// défile. Le calcul est fait ici, à la main : il rend la même place dans tous les moteurs (WebKit n'a pas
// l'ancrage de défilement, et `scrollIntoView` n'y laisse pas le formulaire au même endroit).
const defile = (e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)

export function placerALecran(debut, fin, marge = 8) {
  if (!debut || !fin) return
  let cadre = debut.parentElement
  while (cadre && !defile(cadre)) cadre = cadre.parentElement
  cadre ??= document.scrollingElement
  if (!cadre) return
  const boite = cadre === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : cadre.getBoundingClientRect()
  // La barre d'onglets du téléphone recouvre le bas du cadre.
  const barre = document.querySelector('.bottom-tabbar')?.getBoundingClientRect()
  const haut = Math.max(boite.top, 0) + marge
  const bas = Math.min(boite.bottom, window.innerHeight, barre?.height ? barre.top : Infinity) - marge
  const d = debut.getBoundingClientRect().top
  const f = fin.getBoundingClientRect().bottom
  // Le bas d'abord, puis le haut : un formulaire plus haut que l'écran montre son début.
  let ecart = 0
  if (f > bas) ecart = f - bas
  if (d - ecart < haut) ecart = d - haut
  if (ecart) cadre.scrollTop += ecart
}
