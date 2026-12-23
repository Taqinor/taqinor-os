// EZ5 (2ᵉ moitié) — la puissance cible en kWc atteint le « Devis automatique »
// de la fiche lead.
//
// 1ʳᵉ moitié livrée : le champ « Puissance cible (kWc) » bidirectionnel du
// générateur (`pages/ventes/dimensionnementKwc.ez5.test.mjs`). Restait le
// chemin le plus court du commercial — les ~5 taps du workspace — qui ne
// savait dimensionner QUE d'après la fiche : le client dit « je veux 3 kWc »,
// l'ERP répondait « 4 panneaux, d'après ta facture d'hiver ».
//
// Ce qui bloquait : `onAction('open-devis', mode)` transportait une CHAÎNE
// nue, sans place pour un paramètre. Le contrat est désormais « chaîne OU
// objet » — strictement additif : aucun appelant existant ne change (vérifié
// ci-dessous sur les trois surfaces qui l'appellent avec une chaîne).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { panneauxPourKwc } from '../../ventes/solar.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const read = (p) => readFileSync(path.join(__dirname, p), 'utf8')

// ENF22 : la logique pure (devisIntent…) vit dans devisTabLogique.js, le composant dans DevisTab.jsx.
const tab = read('DevisTab.jsx') + read('devisTabLogique.js')
const workspace = read('LeadWorkspace.jsx')
const panel = read('../../../pages/crm/leads/LeadDevisPanel.jsx')
const autoQuote = read('../../ventes/autoQuote.js')
const rail = read('IdentityRail.jsx')

test('le champ « Puissance cible (kWc) » existe sur le CTA du workspace', () => {
  assert.match(tab, /data-testid="lw-devis-kwc"/)
  assert.match(tab, /Puissance cible \(kWc\)/)
  assert.match(tab, /const \[kwcLocal, setKwcLocal\] = useState\(''\)/)
  // Étiqueté (le lecteur d'écran nomme le champ) — pas un simple placeholder.
  assert.match(tab, /htmlFor="lw-devis-kwc"/)
  assert.match(tab, /id="lw-devis-kwc"/)
})

test('la saisie n’est JAMAIS rejetée ni arrondie (garde du générateur, portée ici)', () => {
  const champ = tab.slice(tab.indexOf('id="lw-devis-kwc"'), tab.indexOf('id="lw-devis-kwc"') + 400)
  // 1ee2d72025 — saisie en texte (`ChampDecimal`, virgule ou point) : ni pas, ni rejet du navigateur, ni arrondi.
  assert.match(tab, /<ChampDecimal\s*\n\s*id="lw-devis-kwc"/)
  const decimal = read('ChampDecimal.jsx')
  assert.match(decimal, /type="text" inputMode=\{entier \? 'numeric' : 'decimal'\}/)
  // La cible kWc est une grandeur décimale : jamais le mode « compte entier ».
  assert.doesNotMatch(champ, /\bentier\b/)
  assert.doesNotMatch(decimal, /Math\.(round|floor|ceil)|toFixed|parseInt|step="(?!any")/)
  assert.doesNotMatch(champ, /step="0\.\d+"/)
  // Aucun `required`/`pattern` : le champ est FACULTATIF, vide = comportement
  // historique — le trajet à 1 clic du commercial reste à 1 clic.
  assert.doesNotMatch(champ, /\brequired\b/)
  assert.match(tab, /placeholder="auto"/)
})

test('le payload reste une CHAÎNE sans cible, et devient un objet avec cible', () => {
  // La règle est isolée dans une fonction pure exportée (testable, un seul
  // endroit où le contrat est décidé).
  assert.match(tab, /export function devisIntent\(mode, kwcCible\) \{/)
  assert.match(tab, /if \(!cible \|\| mode === 'edit'\) return mode/)
  assert.match(tab, /return \{ mode, targetKwc: cible \}/)
  // Les modes qui CRÉENT un devis passent par elle… ALEA55 — « onepage » et
  // « premium » n'en font plus partie : ce sont des FORMATS du PDF d'un devis
  // existant (menu « PDF » de la carte), jamais un second devis.
  // 373ae0850c — ces modes passent par `ouvrirAvecCible`, seul appelant.
  assert.match(tab, /const ouvrirAvecCible = \(mode\) => \{[\s\S]{0,200}?onAction\?\.\('open-devis', devisIntent\(mode, kwcCible\)\)/)
  for (const mode of ['auto', 'remise']) {
    assert.match(tab, new RegExp(`ouvrirAvecCible\\('${mode}'\\)`),
      `le mode ${mode} doit passer par devisIntent`)
  }
  // …et « edit » reste la chaîne nue : il ouvre le générateur, qui a son
  // PROPRE champ kWc (1ʳᵉ moitié) — deux cibles rivales seraient un piège.
  assert.match(tab, /onAction\?\.\('open-devis', 'edit'\)/)
})

test('les appelants historiques d’open-devis ne bougent pas', () => {
  // IdentityRail (bouton ⚡ du rail) et la palette de commandes du workspace
  // appellent toujours avec la chaîne 'auto'.
  assert.match(rail, /onAction\('open-devis', 'auto'\)/)
  assert.match(workspace, /onAction\('open-devis', 'auto'\)/)
})

test('LeadWorkspace lit les DEUX formes, sans casser `devisPanel`', () => {
  assert.match(workspace, /const intent = \(brut && typeof brut === 'object'\) \? brut : \{ mode: brut \}/)
  assert.match(workspace, /setDevisKwc\(intent\.targetKwc \|\| null\)/)
  assert.match(workspace, /setDevisPanel\(intent\.mode \|\| 'auto'\)/)
  // `devisPanel` reste une chaîne : la comparaison `=== 'view'` (qui décide
  // du devis existant à afficher) continue de fonctionner telle quelle.
  // QJR534 — « Modifier » d'une carte devis ouvre CE devis en mode 'edit' :
  // la même comparaison de chaînes porte aussi l'id du devis choisi.
  assert.match(workspace, /\(devisPanel === 'view' \|\| devisPanel === 'edit'\) \? panelDevisId : null/)
  // La cible ne survit pas à la fermeture du panneau (pas d'état fantôme).
  assert.match(workspace, /setDevisPanel\(null\); setPanelDevisId\(null\); setDevisKwc\(null\)/)
  assert.match(workspace, /targetKwc=\{devisKwc\}/)
})

test('la cible traverse le panneau jusqu’au calcul partagé', () => {
  assert.match(panel, /targetKwc = null/)
  // PVMRQ (18/08) — `marques` suit `targetKwc` dans l'appel : la cible traverse
  // toujours, accompagnée des marques épinglées.
  assert.match(panel, /createAutoQuote\(\{[\s\S]{0,200}?targetKwc,[\s\S]{0,200}?\}\)/)
  // PVMRQ (18/08) — la signature porte aussi `marques` après `targetKwc` ;
  // PVORD (19/08) — puis `ordreLignes` (ordre par défaut des lignes).
  // AGR126 — `pumpHours` a quitté la signature (plus de pompage JS) ;
  // `onAlertes` reçoit les alertes du devis créé par le serveur.
  // CIQ127 — tout part au serveur (qui lit marques et ordre de la société) :
  // la signature ne garde que lead, remise, alertes et la cible.
  // ALEA51 — `onResultat` reçoit le retour du serveur (bannière de succès) ;
  // AGQ23 — la signature porte aussi `idempotencyKey` (une clé par ouverture du panneau).
  assert.match(autoQuote, /createAutoQuote\(\{ lead, discountStr, onAlertes, onResultat, targetKwc, idempotencyKey \}\)/)
})

test('la cible prime sur la fiche, mais ne l’écrase jamais', () => {
  // Priorité : cible ponctuelle > taille souhaitée du lead > facture d'hiver.
  assert.match(autoQuote, /const cibleKwc = parseFloat\(targetKwc\) \|\| 0/)
  // QJR602 (D-QJR5-13) : la cible explicite garde sa priorité et part TELLE
  // QUELLE — plus d'arrondi au palier de 5 kWc (comportement exécuté dans
  // autoQuote.tailleExplicite.test.jsx).
  assert.match(autoQuote, /const tailleKwc = cibleKwc > 0 \? cibleKwc : \(parseFloat\(lead\.taille_souhaitee_kwc\) \|\| 0\)/)
  // Rien n'est écrit sur le lead : `taille_souhaitee_kwc` n'apparaît nulle
  // part en écriture dans le chemin du devis auto.
  assert.doesNotMatch(autoQuote, /taille_souhaitee_kwc:/)
})

test('la conversion kWc→panneaux n’est faite QUE par le serveur, jamais réécrite à l’écran', () => {
  // T4-X1-004 (25/11/2026) — la taille tapée part TELLE QUELLE (`target_kwc`) : l'arrondir
  // ici au panneau de 710 W supposé faisait annoncer « Taille imposée : 3,55 kWc » pour 3
  // tapés. Le serveur dérive le nombre de panneaux de ses vrais produits, avec le même
  // plafond U1 (`apps/ventes/domain/catalogue.py::plafond_panneaux`).
  assert.doesNotMatch(autoQuote, /panneauxPourKwc\(/)
  assert.match(autoQuote, /const kwpAuto = tailleKwc > 0 \? tailleKwc : 0/)
  // Aucune arithmétique kWc→panneaux recopiée à la main dans autoQuote.
  assert.doesNotMatch(autoQuote, /Math\.ceil\([^)]*\*\s*1000\s*\/\s*710/)
  // U1 (fondateur 20/08/2026) — la conversion partagée est un PLAFOND : le
  // devis ne livre JAMAIS moins que la puissance vendue.
  // « 3 kWc » en panneaux de 710 W → 4,23 → 5 panneaux.
  assert.equal(panneauxPourKwc(3, 710), 5)
  // « 6 kWc » → 8,45 → 9 panneaux.
  assert.equal(panneauxPourKwc(6, 710), 9)
  // Le cas signalé par le fondateur : 5 kWc en 710 Wc = 8 panneaux, jamais 7.
  assert.equal(panneauxPourKwc(5, 710), 8)
})

// U1 — GARDE ANTI-DÉRIVE FLOTTANTE. Un compte de panneaux fait aller-retour
// par le kWc (`kwp = nb * 710 / 1000`, puis re-dérivation) : sans la tolérance
// de `plafondPanneaux`, 8 × 710 / 1000 × 1000 / 710 = 8.000000000000002
// gagnerait un 9ᵉ panneau fantôme à chaque passage. Le plafond doit être
// STABLE par aller-retour, sans quoi chaque ré-ouverture d'un devis grossit.
test('U1 — le plafond est stable par aller-retour kWc → panneaux', () => {
  for (let nb = 1; nb <= 60; nb += 1) {
    const kwc = nb * 710 / 1000
    assert.equal(panneauxPourKwc(kwc, 710), nb,
      `aller-retour instable à ${nb} panneaux (${kwc} kWc)`)
  }
})
