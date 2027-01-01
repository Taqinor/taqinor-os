import test from 'node:test'
import assert from 'node:assert/strict'
import {
  toNumber, lireSaisieDecimale, formatMAD, formatNumber, formatPercent,
  formatDate, formatDateTime, formatPhoneMA, canonicalPhoneMA, normalizeMaPhone,
  timeAgo, quandCourt, retourCourt, formatPersonName, nbsp, formatMontant, formatEcartPct, ecartEstNul,
} from './format.js'

// Intl fr-FR utilise des espaces insécables variables (U+00A0 / U+202F) comme
// séparateur de milliers — on normalise pour des assertions stables.
const norm = (s) => s.replace(/[  \s]/g, ' ').trim()

test('toNumber: nombres, chaînes fr/en, invalides', () => {
  assert.equal(toNumber(1234.5), 1234.5)
  assert.equal(toNumber('1234.56'), 1234.56)
  assert.equal(toNumber('1 234,56'), 1234.56)
  assert.equal(toNumber('1.234,56'), 1234.56)
  assert.equal(toNumber('19 %'), 19)
  assert.equal(toNumber(''), null)
  assert.equal(toNumber(null), null)
  assert.equal(toNumber('abc'), null)
  assert.equal(toNumber(NaN), null)
})

// R1-09 / R1-10 (recette 22/11, décision Q1) — la saisie française d'un champ
// d'argent du générateur : virgule décimale, espaces (normale, insécable,
// fine) et apostrophe en milliers. Vide ≠ 0 ; illisible ≠ un autre nombre.
test('lireSaisieDecimale : la saisie française se lit juste, jamais un autre nombre', () => {
  const nombre = (brut) => {
    const r = lireSaisieDecimale(brut)
    assert.equal(r.etat, 'nombre', `« ${brut} » devrait se lire comme un nombre`)
    return r.valeur
  }
  assert.equal(nombre('12,5'), 12.5)
  assert.equal(nombre('12.5'), 12.5)
  assert.equal(nombre('4 800,50'), 4800.5)
  assert.equal(nombre('4 800,50'), 4800.5) // espace insécable
  assert.equal(nombre('4 800,50'), 4800.5) // espace fine insécable (Intl fr-FR)
  assert.equal(nombre("4'800,50"), 4800.5)
  assert.equal(nombre('4’800,50'), 4800.5) // apostrophe typographique
  assert.equal(nombre('1.234,56'), 1234.56) // points de milliers à la française
  assert.equal(nombre('1,234'), 1.234) // ambigu : lu en décimal FRANÇAIS
  assert.equal(nombre('1.234'), 1.234)
  assert.equal(nombre('-5'), -5)
  assert.equal(nombre('5 %'), 5)
  assert.equal(nombre(' 3 '), 3)
  assert.equal(nombre('12,'), 12) // frappe en cours
  assert.equal(nombre(7.25), 7.25)
  assert.equal(lireSaisieDecimale('12,5').texte, '12.5')
  // Vide : ni 0 ni erreur.
  for (const vide of ['', '   ', null, undefined]) {
    assert.deepEqual(lireSaisieDecimale(vide), { etat: 'vide', valeur: null, texte: '' })
  }
  // Illisible : jamais transformé en un autre nombre.
  for (const faux of ['abc', '12abc', '1,234.56', '1.234.567', '1,2,3', '-', '12..5']) {
    const r = lireSaisieDecimale(faux)
    assert.equal(r.etat, 'illisible', `« ${faux} » ne doit pas se lire`)
    assert.equal(r.valeur, null)
  }
})

// ERR106 — Sans virgule décimale, un point est un VRAI point décimal : un
// nombre technique « 1.234 » reste 1,234 et n'est PAS écrasé en 1234. Les
// points de milliers ne sont retirés que dans la notation fr (virgule présente).
test('toNumber: décimale « 1.234 » préservée (pas un séparateur de milliers)', () => {
  assert.equal(toNumber('1.234'), 1.234)
  assert.equal(toNumber('0.500'), 0.5)
  assert.equal(toNumber('12.000'), 12) // vraie décimale .000
  // Notation fr avec virgule : le point RESTE un séparateur de milliers.
  assert.equal(toNumber('1.234,5'), 1234.5)
  assert.equal(toNumber('1.234.567,89'), 1234567.89)
})

test('formatMAD: 2 décimales + suffixe MAD, tiret si invalide', () => {
  assert.equal(norm(formatMAD(1234.5)), '1 234,50 MAD')
  assert.equal(norm(formatMAD(0)), '0,00 MAD')
  assert.equal(norm(formatMAD('1234.5', { decimals: 0 })), '1 235 MAD')
  assert.equal(norm(formatMAD(1000, { withSymbol: false })), '1 000,00')
  assert.equal(formatMAD(null), '—')
  assert.equal(formatMAD('xx'), '—')
})

test('formatNumber + formatPercent', () => {
  assert.equal(norm(formatNumber(1234567)), '1 234 567')
  assert.equal(norm(formatNumber(3.14159, { decimals: 2 })), '3,14')
  assert.equal(norm(formatPercent(19)), '19 %')
  assert.equal(norm(formatPercent(0.5, { decimals: 1 })), '0,5 %')
  assert.equal(formatPercent(null), '—')
})

test('formatDate / formatDateTime jj/mm/aaaa', () => {
  const iso = '2026-06-18T14:05:00Z'
  assert.equal(formatDate('2026-06-18'), '18/06/2026')
  assert.match(formatDate(iso, { long: true }), /juin 2026/)
  assert.match(formatDateTime(iso), /18\/06\/2026/)
  assert.equal(formatDate(null), '—')
  assert.equal(formatDate('pas une date'), '—')
})

// VX75 — variante longue de formatDateTime (« 18 juin 2026, 14:05 »), ajoutée
// pour éliminer le dernier toLocaleString natif ad hoc (AppointmentBooker.jsx).
test('formatDateTime: variante long= « 18 juin 2026, 14:05 »', () => {
  const iso = '2026-06-18T14:05:00Z'
  assert.match(formatDateTime(iso, { long: true }), /juin 2026/)
  assert.match(formatDateTime(iso, { long: true }), /14:05|15:05/)
  assert.equal(formatDateTime(null, { long: true }), '—')
})

// NTI18N10 — `timeZone` optionnel : omis, comportement historique inchangé
// (fuseau de l'environnement d'exécution) ; fourni, l'heure affichée suit
// EXPLICITEMENT le fuseau demandé (fuseau de la société), déterministe quel
// que soit le fuseau de la machine qui exécute ce test.
test('formatDateTime: timeZone optionnel fait bien basculer le rendu', () => {
  const iso = '2026-06-18T14:05:00Z'
  // Africa/Dakar est TOUJOURS UTC+0 (jamais de DST, cf. l'énoncé NTI18N10) :
  // l'heure locale Dakar est donc identique à l'heure UTC de l'ISO ci-dessus.
  assert.match(
    formatDateTime(iso, { timeZone: 'Africa/Dakar' }), /18\/06\/2026 14:05/)
  // Un fuseau clairement différent (Asia/Tokyo, UTC+9 fixe, jamais de DST)
  // prouve que l'option change réellement le rendu plutôt que de l'ignorer.
  assert.match(
    formatDateTime(iso, { timeZone: 'Asia/Tokyo' }), /18\/06\/2026 23:05/)
})

test('formatDate: timeZone optionnel peut faire basculer le jour calendaire', () => {
  // Juste avant minuit UTC : en Asia/Tokyo (UTC+9) c'est déjà le lendemain,
  // alors qu'en Africa/Dakar (UTC+0) c'est encore le même jour.
  const iso = '2026-06-18T23:30:00Z'
  assert.equal(formatDate(iso, { timeZone: 'Asia/Tokyo' }), '19/06/2026')
  assert.equal(formatDate(iso, { timeZone: 'Africa/Dakar' }), '18/06/2026')
})

// NTI18N11 — `locale` optionnel sur formatNumber/formatMAD/formatPercent/
// formatDate/formatDateTime : OMIS, comportement FR historique verrouillé
// (déjà couvert par tous les tests ci-dessus, qui n'y passent jamais cette
// option) ; FOURNI, reformate selon la locale d'INTERFACE ciblée (fr/en/ar),
// immédiatement (Intl est synchrone — critère d'acceptation littéral).
test("NTI18N11 — sans `locale`, le comportement FR par défaut est BYTE-IDENTIQUE", () => {
  assert.equal(norm(formatNumber(1234567)), norm(formatNumber(1234567, { locale: undefined })))
  assert.equal(formatDate('2026-06-18'), formatDate('2026-06-18', {}))
  assert.equal(norm(formatMAD(1234.5)), norm(formatMAD(1234.5, {})))
})

test('NTI18N11 — formatNumber : virgule milliers + point décimal en `en`, espace + virgule en `fr`', () => {
  assert.equal(norm(formatNumber(1234567.89, { locale: 'fr' })), '1 234 567,89')
  assert.equal(formatNumber(1234567.89, { locale: 'en' }), '1,234,567.89')
})

test('NTI18N11 — formatNumber : chiffres OCCIDENTAUX en `ar` (jamais arabo-indiens par défaut)', () => {
  const rendu = formatNumber(1234, { locale: 'ar' })
  assert.match(rendu, /^[0-9,.\s  ]+$/, `attendu des chiffres occidentaux, reçu « ${rendu} »`)
  assert.doesNotMatch(rendu, /[٠-٩]/, 'aucun chiffre arabo-indien (U+0660-0669) par défaut')
})

test('NTI18N11 — formatMAD/formatPercent respectent aussi `locale` (séparateurs, jamais le suffixe)', () => {
  assert.equal(formatMAD(1234.5, { locale: 'en' }), '1,234.50 MAD')
  assert.equal(formatPercent(19, { locale: 'en' }), '19 %')
})

test('NTI18N11 — formatDate : mm/dd/yyyy en `en`, jj/mm/aaaa en `fr` (même valeur)', () => {
  assert.equal(formatDate('2026-06-18', { locale: 'fr' }), '18/06/2026')
  assert.equal(formatDate('2026-06-18', { locale: 'en' }), '06/18/2026')
})

test('NTI18N11 — formatDateTime : reformate montants ET dates selon `locale`, sans rien recharger', () => {
  const iso = '2026-06-18T14:05:00Z'
  // Rendu synchrone (aucune promesse/attente) : la « bascule immédiate » du
  // critère d'acceptation est structurelle (Intl), pas seulement observée ici.
  const fr = formatDateTime(iso, { locale: 'fr', timeZone: 'UTC' })
  const en = formatDateTime(iso, { locale: 'en', timeZone: 'UTC' })
  assert.equal(fr, '18/06/2026 14:05')
  // en-US : ordre mm/dd/yyyy + horloge 12 h AM/PM (convention Intl 'en-US'
  // par défaut pour `hour: '2-digit'`, jamais forcée manuellement ici).
  assert.equal(en, '06/18/2026, 02:05 PM')
})

// VX30 — timeAgo() extrait de TicketsPage.jsx en util partagé (bandeau de
// fraîcheur du mur de flotte + chatter tickets).
test('timeAgo: instant / minutes / heures / repli date', () => {
  const now = Date.now()
  assert.equal(timeAgo(new Date(now - 10 * 1000)), "à l'instant")
  assert.equal(timeAgo(new Date(now - 5 * 60 * 1000)), 'il y a 5 min')
  assert.equal(timeAgo(new Date(now - 3 * 3600 * 1000)), 'il y a 3 h')
  // Au-delà de 24 h : repli sur formatDate (jj/mm/aaaa), jamais un
  // toLocaleDateString brut.
  const huit_jours = new Date(now - 8 * 24 * 3600 * 1000)
  assert.equal(timeAgo(huit_jours), formatDate(huit_jours))
  assert.equal(timeAgo(null), '—')
  assert.equal(timeAgo('pas une date'), '—')
})

test('formatPhoneMA: local + international', () => {
  assert.equal(formatPhoneMA('0612345678'), '06 12 34 56 78')
  assert.equal(formatPhoneMA('06 12-34 56 78'), '06 12 34 56 78')
  assert.equal(formatPhoneMA('+212612345678'), '+212 6 12 34 56 78')
  assert.equal(formatPhoneMA('00212612345678'), '+212 6 12 34 56 78')
  assert.equal(formatPhoneMA('212612345678'), '+212 6 12 34 56 78')
  assert.equal(formatPhoneMA(''), '')
  // non reconnu → renvoyé tel quel, sans exception
  assert.equal(formatPhoneMA('1234'), '1234')
})

test('canonicalPhoneMA: forme de stockage/dédup', () => {
  assert.equal(canonicalPhoneMA('0612345678'), '+212612345678')
  assert.equal(canonicalPhoneMA('+212 6 12 34 56 78'), '+212612345678')
  assert.equal(canonicalPhoneMA('06 12-34 56 78'), '+212612345678')
  assert.equal(canonicalPhoneMA('0712345678'), '+212712345678')
  assert.equal(canonicalPhoneMA(''), '')
})

// L853 — miroir exact de normalize_ma_phone (apps/ventes/utils/phone.py) :
// sert à valider/désactiver le bouton WhatsApp côté front.
test('normalizeMaPhone: format wa.me 212XXXXXXXXX ou null', () => {
  assert.equal(normalizeMaPhone('0612345678'), '212612345678')
  assert.equal(normalizeMaPhone('+212612345678'), '212612345678')
  assert.equal(normalizeMaPhone(' +212 (6) 12-34-56-78 '), '212612345678')
  assert.equal(normalizeMaPhone('00212612345678'), '212612345678')
  assert.equal(normalizeMaPhone('612345678'), '212612345678')
  // vide / non normalisable → null (bouton désactivé)
  assert.equal(normalizeMaPhone(''), null)
  assert.equal(normalizeMaPhone(null), null)
  assert.equal(normalizeMaPhone('   '), null)
  assert.equal(normalizeMaPhone('abc'), null)
})

// LW7 (recon 05 P2#6) — avant, TOUTE suite de chiffres passait
// (`normalizeMaPhone('123')` renvoyait « 212123 ») : leadPhoneOk/waPhoneOk
// étaient vrais pour du bruit, le bouton WhatsApp s'armait sur un numéro
// invalide et l'envoi partait au 400 serveur. La validation est désormais
// alignée sur canonicalPhoneMA : 9 chiffres locaux commençant par 5/6/7.
test('LW7 : normalizeMaPhone rejette (null) tout ce qui n\'est pas un numéro marocain valide', () => {
  assert.equal(normalizeMaPhone('123'), null) // trop court, bruit
  assert.equal(normalizeMaPhone('0812345678'), null) // préfixe local 8 : ni 5, 6 ni 7
  assert.equal(normalizeMaPhone('06123456789'), null) // trop long (10 chiffres locaux)
  assert.equal(normalizeMaPhone('0612345'), null) // trop court (7 chiffres locaux)
  // formats valides, y compris avec espaces/parenthèses/indicatif complet.
  assert.equal(normalizeMaPhone('+212 6 12 34 56 78'), '212612345678')
  assert.equal(normalizeMaPhone('0512345678'), '212512345678') // fixe (5) valide aussi
  assert.equal(normalizeMaPhone('0712345678'), '212712345678')
  // alignée sur canonicalPhoneMA : un numéro que canonicalPhoneMA rejette
  // (renvoyé tel quel, sans le former en « +212… ») est aussi null ici.
  assert.equal(canonicalPhoneMA('0812345678'), '0812345678')
  assert.equal(normalizeMaPhone('0812345678'), null)
})

// NTI18N23 — nom complet ordonné selon la locale ('fr'/'ar' -> « Prénom Nom »,
// comportement historique préservé caractère pour caractère).
test('formatPersonName : « Prénom Nom » par défaut, sans régression FR', () => {
  assert.equal(formatPersonName('Reda', 'Kasri'), 'Reda Kasri')
  assert.equal(formatPersonName('Reda', 'Kasri', { locale: 'fr' }), 'Reda Kasri')
  assert.equal(formatPersonName('Reda', 'Kasri', { locale: 'ar' }), 'Reda Kasri')
  assert.equal(formatPersonName('Reda', 'Kasri', { locale: 'en' }), 'Reda Kasri')
  // Un seul des deux fournis -> l'autre, sans espace parasite.
  assert.equal(formatPersonName('Reda', ''), 'Reda')
  assert.equal(formatPersonName('', 'Kasri'), 'Kasri')
  assert.equal(formatPersonName(null, null), '')
  // Espaces superflus retirés (jamais reflétés dans le résultat).
  assert.equal(formatPersonName('  Reda  ', '  Kasri  '), 'Reda Kasri')
})

// VX122 — finesse française : espace fine insécable (U+202F) devant : ; ! ?
test('nbsp: espace fine insécable devant la ponctuation double', () => {
  assert.equal(nbsp('Priorité :'), 'Priorité :')
  assert.equal(nbsp('Priorité :').codePointAt(8), 0x202f)
  assert.equal(nbsp('Attention !'), 'Attention !')
  assert.equal(nbsp('Vraiment ?'), 'Vraiment ?')
  assert.equal(nbsp('a; b'), 'a ; b')
  // idempotent : n'accumule pas une seconde espace fine
  assert.equal(nbsp(nbsp('Priorité :')), 'Priorité :')
  // remplace une espace normale/insécable existante, ne l'ajoute pas en plus
  assert.equal(nbsp('Titre :'), 'Titre :')
  assert.equal(nbsp(''), '')
  assert.equal(nbsp(null), null)
})

// NTI18N9 — devise d'affichage société : XOF pour une société XOF, MAD par
// défaut (identique à formatMAD), code invalide -> MAD ; formatMAD inchangé.
test('formatMontant: devise tenant XOF vs défaut MAD, formatMAD intact', () => {
  assert.equal(norm(formatMontant(1234.5, { devise: 'XOF' })), '1 234,50 XOF')
  assert.equal(formatMontant(1234.5), formatMAD(1234.5))
  assert.equal(formatMontant(1234.5, { devise: 'xof' }), formatMAD(1234.5))
  assert.equal(formatMontant(null, { devise: 'XOF' }), '—')
  assert.equal(norm(formatMAD(1234.5)), '1 234,50 MAD')
})

test('formatEcartPct: un écart arrondi à zéro ne porte jamais de signe (« −0,0 % » interdit)', () => {
  assert.equal(norm(formatEcartPct(-11.46)), '−11,5 %')
  assert.equal(norm(formatEcartPct(3.2)), '+3,2 %')
  // 1 kWh d'écart sur ~7 580 : −0,013 % ⇒ « 0,0 % », sans signe
  assert.equal(norm(formatEcartPct((7580 - 7581) / 7581 * 100)), '0,0 %')
  assert.equal(norm(formatEcartPct(-0.04)), '0,0 %')
  assert.equal(norm(formatEcartPct(-0)), '0,0 %')
  assert.equal(norm(formatEcartPct(0.04)), '0,0 %')
  assert.equal(norm(formatEcartPct(-0.06)), '−0,1 %')
  assert.equal(norm(formatEcartPct(null)), '—')
})

test("ecartEstNul: vrai seulement si l'écart affiché serait 0,0", () => {
  assert.equal(ecartEstNul(-0.013), true)
  assert.equal(ecartEstNul(0), true)
  assert.equal(ecartEstNul(-0.06), false)
  assert.equal(ecartEstNul(null), false)
})

test('quandCourt : relative sous une heure, absolue ensuite', () => {
  const maintenant = new Date(2027, 0, 11, 18, 30)
  const a = (...d) => norm(quandCourt(new Date(2027, 0, ...d), maintenant))
  assert.equal(a(11, 18, 30), "à l'instant")
  assert.equal(a(11, 18, 2), 'il y a 28 min')
  assert.equal(a(11, 8, 5), '8 h 05')
  assert.equal(a(10, 23, 59), 'hier 23 h 59')
  assert.equal(a(9, 16, 20), 'sam. 16 h 20')
  assert.equal(a(1, 9, 0), '1 janv.')
  assert.equal(quandCourt(null), '')
})

test('retourCourt : l’heure aujourd’hui, le jour cette semaine, la date ensuite', () => {
  const maintenant = new Date(2027, 0, 4, 9, 0)
  const a = (...d) => norm(retourCourt(new Date(2027, 0, ...d), maintenant))
  assert.equal(a(4, 14, 0), '14 h 00')
  assert.equal(a(5, 8, 30), 'mar. 8 h 30')
  assert.equal(a(11, 8, 30), 'lun. 11 janv.')
})
