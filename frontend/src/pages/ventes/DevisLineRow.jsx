import { memo, useEffect, useRef } from 'react'
import { Trash2, ChevronUp, ChevronDown } from 'lucide-react'
import {
  Button, IconButton, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import ProduitPicker from '../../components/ProduitPicker'
import {
  formatMoney, expectedTvaForDesignation, htFromTtc,
} from '../../features/ventes/solar'
import { classifyProduct } from '../../features/ventes/calc/classification.js'
// QJRREM (fondateur 07/09/2026) — P.U. après remise globale, dérivé du TOTAL
// réparti (miroir du noyau, calculé une seule fois dans DevisGenerator.jsx et
// reçu ici en prop `totalTtcRemise` : cette ligne ne recalcule jamais la
// répartition elle-même).
import { puRemise } from '../../features/ventes/remise'
import { baseLegaleManquante } from '../../features/ventes/quote/lignesEcran'
// R1-09 / R1-10 — saisie française (« 4 800,50 », « 12,5 ») lue juste quel que
// soit le navigateur : texte à clavier décimal, `step="any"` gardé.
import ChampDecimal from './generator/ChampDecimal'

// VX188 — ligne de devis extraite en composant mémoïsé. DevisGenerator.jsx a
// 64 useState ; le tableau de lignes était du JSX inline dans `lines.map()`,
// donc CHAQUE frappe sur n'importe lequel des 63 autres états (note,
// farmSurfaceHa, etc.) réconciliait N <ProduitPicker> à vide. Extraire la
// ligne en React.memo + callbacks stabilisés (clé en ARGUMENT, jamais en
// fermeture — VX188) restaure le memo : une ligne dont les props n'ont pas
// changé ne se re-rend plus.
//
// Règle fondateur absolue : ne JAMAIS snapper/rejeter un nombre tapé — cette
// extraction ne change AUCUNE logique de saisie, uniquement le découpage du
// rendu (mêmes champs `step="any"`, formulaire noValidate côté parent
// inchangé). R1-09/R1-10 : ces champs sont des `ChampDecimal` (texte à clavier
// décimal) — un Chrome en anglais ou en arabe ne filtre plus la virgule.
/* L94 (V3) — `?ligne=<désignation>` : le calepinage renvoie ici pour corriger LA quantité que sa mise à jour ne remplace
   pas. La ligne nommée vient à l'écran, curseur dans « Qté », tant que la personne n'a pas mis le sien ailleurs. */
const GESTES = ['pointerdown', 'keydown', 'wheel', 'touchstart']
function useQuantiteVisee(designation) {
  const cellule = useRef(null)
  useEffect(() => {
    const visee = new URLSearchParams(window.location.search).get('ligne')
    if (!visee || visee.trim() !== (designation ?? '').trim()) return undefined
    if (document.activeElement && document.activeElement !== document.body) return undefined
    const champ = cellule.current?.querySelector('input')
    const amener = () => { if (document.activeElement === champ) champ.scrollIntoView?.({ block: 'center' }) }
    champ?.focus()
    amener()
    // Les blocs du dessus finissent de se remplir : la case est ramenée à chaque changement de hauteur, jusqu'au premier geste.
    const guet = typeof ResizeObserver === 'function' ? new ResizeObserver(amener) : null
    guet?.observe(champ?.closest('form') ?? document.body)
    const cesser = () => { guet?.disconnect(); GESTES.forEach((g) => document.removeEventListener(g, cesser, true)) }
    GESTES.forEach((g) => document.addEventListener(g, cesser, true))
    return cesser
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'apparition de la ligne seulement, jamais pendant la frappe
  }, [])
  return cellule
}

function DevisLineRowImpl({
  line: l,
  produits,
  multiMode,
  villaGroups,
  canRenameLine,
  tarifBadge,
  tvaPanneaux,
  tvaStandard,
  onSetField,
  onDesignationBlur,
  onProduitChange,
  onProduitCreated,
  onQuantiteChange,
  onSetGroupe,
  onRemove,
  // QJRREM (fondateur 07/09/2026) — montant TTC de CETTE ligne après remise
  // globale (miroir partagé, calculé dans DevisGenerator.jsx), `null` si la
  // ligne ne compte pas dans les totaux ; `montrerRemise` gate l'affichage
  // (remise > 0). Deux props scalaires : la mémoïsation React.memo (`areEqual`
  // plus bas) reste efficace.
  totalTtcRemise,
  montrerRemise,
  // T4-U2-011 — option où compte la ligne quand elle ne compte pas dans les
  // deux totaux ('sans' | 'avec' | 'aucune' | null), et pourquoi ; calculé
  // dans DevisGenerator.jsx (`optionsDesLignes`). Deux props SCALAIRES.
  optionLigne = null,
  raisonOption = null,
  // PVORD (fondateur 19/08/2026) — réordonnancement manuel des lignes
  // (monter/descendre). `canMoveUp`/`canMoveDown` bornent le premier/dernier
  // rang ; les callbacks reçoivent la clé de ligne (même patron que
  // `onRemove`), jamais la ligne entière.
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}) {
  const celluleQuantite = useQuantiteVisee(l.designation)
  const lineTtc = (parseFloat(l.quantite) || 0) * (parseFloat(l.prix_unit_ttc) || 0)
  // QJRREM — condition d'affichage = remise > 0 ET cette ligne compte dans les
  // totaux (`totalTtcRemise` non nul, posé par `ligneCompteDansTotaux` côté
  // DevisGenerator.jsx) — jamais « montant ≠ catalogue ».
  const afficherRemiseLigne = montrerRemise && totalTtcRemise != null
  // U4 (fondateur 20/08/2026) — HT dérivé en LECTURE SEULE uniquement pour
  // l'affichage : l'écran reste 100 % TTC pour la saisie (aucun nouvel
  // input, aucune conversion au moment de l'enregistrement, payload
  // inchangé). Formule EXISTANTE (htFromTtc), pas de réécriture.
  const uniteHt = htFromTtc(l.prix_unit_ttc, l.taux_tva ?? 20)
  const lineHt = (parseFloat(l.quantite) || 0) * (parseFloat(uniteHt) || 0)
  // Indice non bloquant : la désignation a été éditée et ne correspond plus
  // au nom du produit choisi — la classification (réseau/hybride/batterie/
  // panneau) pourrait changer la répartition d'options du PDF. On n'altère
  // jamais la saisie.
  const prodLie = l.produit
    ? produits.find(p => String(p.id) === String(l.produit))
    : null
  const designationDivergente = !!prodLie
    && (l.designation || '').trim() !== (prodLie.nom || '').trim()

  const t = parseFloat(l.taux_tva)
  // AGR218 (contrat AGR200) — une ligne à 0 % porte sa BASE LÉGALE : champ
  // obligatoire, jamais pré-rempli d'un article. Erreur sous le champ tant
  // qu'il est vide (le refus 400 du serveur, posé sur la ligne par
  // DevisGenerator.jsx dans `_erreurBaseLegale`, prend sa place).
  const tauxNul = Number.isFinite(t) && t === 0
  const baseManquante = baseLegaleManquante(l)
  const erreurBaseLegale = baseManquante
    ? (l._erreurBaseLegale || 'Base légale obligatoire pour une ligne à 0 %.')
    : null
  let tvaWarning = null
  // L'alerte d'incohérence se tait pour une ligne à 0 % qui porte sa base.
  if (Number.isFinite(t) && (l.designation || '').trim() && !(tauxNul && !baseManquante)) {
    const expected = expectedTvaForDesignation(l.designation, { tvaPanneaux, tvaStandard })
    // ATOT20 — l'indice dit le taux RÉELLEMENT appliqué (celui qui fait le
    // total), le taux habituel du catalogue n'en est que la référence.
    if (t !== expected) tvaWarning = `TVA appliquée : ${t} % (catalogue : ${expected} %)`
  }

  // PVORD — boutons monter/descendre, PARTAGÉS entre la ligne produit et la
  // ligne section/note ci-dessous (une section/note reste réordonnable au
  // même titre qu'une ligne produit — `ordre` s'applique à toutes).
  // Baseline accessible : boutons natifs désactivés en butée (aria-disabled
  // implicite via `disabled`), jamais de glisser-déposer requis.
  const reorderButtons = (
    <div className="line-reorder-buttons">
      <IconButton type="button" label="Monter la ligne" size="sm"
                  disabled={!canMoveUp}
                  onClick={() => onMoveUp(l._key)}>
        <ChevronUp />
      </IconButton>
      <IconButton type="button" label="Descendre la ligne" size="sm"
                  disabled={!canMoveDown}
                  onClick={() => onMoveDown(l._key)}>
        <ChevronDown />
      </IconButton>
    </div>
  )

  // XSAL14 — ligne de SECTION (intertitre) ou de NOTE (texte sans prix) : une
  // seule cellule pleine largeur, exclue de tous les totaux. Pas de produit, de
  // quantité ni de prix. Le contenu s'étend sur toutes les colonnes chiffrées.
  const isStructure = l.typeLigne === 'section' || l.typeLigne === 'note'
  if (isStructure) {
    const isSection = l.typeLigne === 'section'
    const contentCols = multiMode === 'villas' ? 7 : 6
    return (
      <tr key={l._key} data-line-key={l._key} data-line-type={l.typeLigne}>
        <td colSpan={contentCols} data-label={isSection ? 'Section' : 'Note'}>
          <div className="flex items-center gap-2">
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {isSection ? 'Section' : 'Note'}
            </span>
            <Input
              className={`h-[var(--control-h-sm)] ${isSection ? 'font-semibold' : 'italic'}`}
              value={l.designation}
              onChange={e => onSetField(l._key, 'designation', e.target.value)}
              placeholder={isSection ? 'Titre de section (ex. « Champ PV »)' : 'Note (texte affiché, sans prix)'} />
          </div>
        </td>
        {/* cellule Option (vide — sans objet pour une section/note) */}
        <td aria-hidden="true"></td>
        <td data-label="Ordre" className="ta-center">{reorderButtons}</td>
        <td>
          <IconButton type="button" label="Supprimer la ligne" size="sm"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => onRemove(l._key)}>
            <Trash2 />
          </IconButton>
        </td>
      </tr>
    )
  }

  return (
    <tr key={l._key} data-line-key={l._key}>
      <td data-label="Désignation">
        {/* QP2 — désignation en LECTURE SEULE sauf pour Directeur + Commercial
            responsable. Un rôle non autorisé ne peut pas renommer une ligne
            (verrouillée au nom du produit) ; un rôle autorisé qui diverge du
            nom du produit reçoit au blur le choix « renommer ici » vs
            « créer un nouveau produit ». */}
        <Input className="h-[var(--control-h-sm)]" value={l.designation}
               readOnly={!canRenameLine}
               disabled={!canRenameLine}
               title={!canRenameLine
                 ? 'Renommer une ligne est réservé au Directeur et au Commercial responsable'
                 : undefined}
               onChange={e => onSetField(l._key, 'designation', e.target.value)}
               onBlur={(e) => onDesignationBlur(l._key, e)}
               placeholder="Désignation" />
        {designationDivergente && (
          <div className="mt-0.5 text-xs text-warning"
               title="La désignation diffère du nom du produit — vérifiez la classification PDF">
            Désignation modifiée (produit : {prodLie.nom})
          </div>
        )}
        {/* L-2OPT (fondateur 24/08) — badge de variante : posé par
            `fusionnerVariantes` (solar.js) quand les deux optimiseurs
            résidentiels (sans/avec batterie) divergent. Une ligne commune
            (`variante` vide/absente — comportement historique, TOUT devis
            hors « Les deux » divergent) ne porte AUCUN badge — jamais de
            bruit visuel sur le cas courant. */}
        {l.variante === 'sans' && (
          <span className="mt-0.5 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                title="Cette ligne n'appartient qu'à l'option SANS batterie">
            Option sans batterie
          </span>
        )}
        {l.variante === 'avec' && (
          <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary"
                title="Cette ligne n'appartient qu'à l'option AVEC batterie">
            Option avec batterie
          </span>
        )}
        {/* T4-U2-011 — ligne SANS variante déclarée qui ne compte que dans
            une option (paniers + accessoires Huawei, la répartition du PDF) :
            l'écran le dit, avec la raison. */}
        {!l.variante && optionLigne === 'sans' && (
          <span className="mt-0.5 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                title={`Cette ligne ne compte que dans l'option SANS batterie${raisonOption ? ` — ${raisonOption}` : ''}`}>
            Option sans batterie
          </span>
        )}
        {!l.variante && optionLigne === 'avec' && (
          <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary"
                title={`Cette ligne ne compte que dans l'option AVEC batterie${raisonOption ? ` — ${raisonOption}` : ''}`}>
            Option avec batterie
          </span>
        )}
        {!l.variante && optionLigne === 'aucune' && (
          <span className="mt-0.5 inline-block rounded bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning"
                title={`Cette ligne n'entre dans aucun des deux totaux${raisonOption ? ` — ${raisonOption}` : ''}`}>
            Ne compte dans aucune option
          </span>
        )}
        {/* QJR529 — remise PAR LIGNE stockée (modèle, Copilote, API) :
            lecture seule, comptée dans les totaux ; aucune nouvelle saisie. */}
        {parseFloat(l.remise) > 0 && (
          <span className="mt-0.5 ml-1 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                title="Remise propre à cette ligne, déjà comptée dans les totaux">
            remise ligne {String(parseFloat(l.remise)).replace('.', ',')} %
          </span>
        )}
      </td>
      <td data-label="Produit (stock)">
        <ProduitPicker
          produits={produits}
          value={l.produit}
          designation={l.designation}
          onChange={id => onProduitChange(l._key, id)}
          // STKCAT24 — le rôle STOCKÉ de la ligne (`role_devis`, posé à la
          // création par STKCAT23) l'emporte sur la re-devinette par mots-clés :
          // une désignation éditée à la main après coup ne perd plus le rôle
          // d'origine. Une ligne sans rôle stocké (créée avant STKCAT23, ou
          // ligne libre) retombe sur `classifyProduct` — comportement
          // historique inchangé.
          typeFilter={l.role_devis || classifyProduct(l.designation) || undefined}
          onProduitCreated={onProduitCreated}
          // VX238(c) — choisir un produit avance directement le focus sur la
          // Qté de CETTE ligne (réutilise data-line-key, VX90) au lieu de
          // rendre le focus au bouton déclencheur (encore un Tab perdu).
          onPicked={() => {
            document
              .querySelector(`tr[data-line-key="${l._key}"] [data-role="line-qty"]`)
              ?.focus()
          }}
        />
        {tarifBadge && (
          <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
            Tarif : {tarifBadge}
          </span>
        )}
      </td>
      {multiMode === 'villas' && (
        <td data-label="Villa">
          <Select
            value={l.groupeIndex != null ? String(l.groupeIndex) : '0'}
            onValueChange={(v) => onSetGroupe(l._key, parseInt(v, 10))}>
            <SelectTrigger className="h-[var(--control-h-sm)]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {villaGroups.map(g => (
                <SelectItem key={g.index} value={String(g.index)}>{g.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
      )}
      <td data-label="Qté" ref={celluleQuantite}>
        <ChampDecimal data-role="line-qty"
               className="h-[var(--control-h-sm)] ta-right" value={l.quantite}
               onValeur={v => onQuantiteChange(l._key, v)} />
        {/* R1-11 — une quantité VIDE est acceptée (jamais refusée) mais DITE :
            la ligne compte 0 MAD. */}
        {String(l.quantite ?? '').trim() === '' && (
          <div className="mt-0.5 text-xs text-warning ta-right" data-testid="ligne-quantite-vide">
            Quantité vide : ligne à 0 MAD
          </div>
        )}
        {/* QJR569 — quantité TAPÉE : verrou visible (le serveur ne la
            réécrit plus à une resynchronisation) et réversible. */}
        {l.neSuitPasPanneaux && ( // T4-X4-001 — sans chiffre attendu : la règle est celle du serveur
          <div className="mt-0.5 text-[11px] text-warning ta-right" data-testid="ligne-ne-suit-pas-panneaux">
            Ne suit pas les panneaux
          </div>
        )}
        {l.quantiteManuelle && (
          <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
            <span className="rounded bg-muted px-1.5 py-0.5 font-medium"
                  title="Quantité saisie à la main : une recomposition ne la réécrit pas">
              Qté figée
            </span>
            <button type="button" className="underline hover:text-foreground"
                    onClick={() => onSetField(l._key, 'quantiteManuelle', false)}>
              Libérer
            </button>
          </div>
        )}
      </td>
      <td data-label="Prix unit. TTC">
        <ChampDecimal
               className="h-[var(--control-h-sm)] ta-right" value={l.prix_unit_ttc}
               onValeur={v => onSetField(l._key, 'prix_unit_ttc', v)} />
        {/* U4 (fondateur 20/08/2026) — HT unitaire dérivé, lecture seule,
            discret : la saisie reste 100 % TTC (htFromTtc existant, aucune
            conversion à l'enregistrement). */}
        <div className="mt-0.5 text-xs text-muted-foreground ta-right">
          HT : {formatMoney(uniteHt)}
        </div>
        {/* QJRREM — P.U. après remise globale, LECTURE SEULE : la saisie
            reste le prix catalogue (celui que le total « Coût » du rail
            additionne avant remise, celui que le PDF barre). Même patron que
            DevisForm.jsx (écran d'édition HT, déjà livré). */}
        {afficherRemiseLigne && (
          <div className="mt-0.5 text-xs text-muted-foreground ta-right">
            après remise : {formatMoney(puRemise(totalTtcRemise, l.quantite))}
          </div>
        )}
      </td>
      <td data-label="TVA %">
        {/* VX249(b) — 1 des 4 champs VX93 exactement (avec owner/ville sur
            LeadForm.jsx et tva sur ProduitForm.jsx) : contour pointillé tant
            que le dernier taux mémorisé n'a pas été touché SUR CETTE LIGNE
            (`_tvaSuggested`, posé par emptyLine()/setLine() dans
            DevisGenerator.jsx) — retiré dès la première modification. Cellule
            étroite (table dense) : `title` porte le micro-libellé plutôt
            qu'une ligne de texte séparée qui casserait la hauteur de ligne. */}
        <ChampDecimal
               className={`h-[var(--control-h-sm)] ta-right w-14 px-1.5 text-xs text-muted-foreground${l._tvaSuggested ? ' vx-suggested-field' : ''}`}
               value={l.taux_tva ?? '20'}
               title={l._tvaSuggested ? 'Suggéré — modifiable' : undefined}
               onValeur={v => onSetField(l._key, 'taux_tva', v)} />
        {/* DC7 — AVERTISSEMENT de divergence uniquement : le taux attendu suit
            la désignation + les repères TVA société (expectedTvaForDesignation),
            et `Produit.tva` reste la source autoritaire par ligne. On n'altère
            JAMAIS la valeur saisie (frappe souveraine). */}
        {tvaWarning && <div className="mt-0.5 text-xs text-warning">{tvaWarning}</div>}
        {tauxNul && (
          <div className="mt-1 grid gap-0.5" data-testid="ligne-base-legale">
            <label htmlFor={`base-legale-${l._key}`}
                   className="text-[11px] text-muted-foreground">
              Base légale de l’exonération
            </label>
            <Input id={`base-legale-${l._key}`}
                   className="h-[var(--control-h-sm)] min-w-40 text-xs"
                   value={l.tvaBaseLegale ?? ''}
                   maxLength={160}
                   aria-required="true"
                   aria-invalid={erreurBaseLegale ? 'true' : undefined}
                   placeholder="À saisir"
                   onChange={e => onSetField(l._key, 'tvaBaseLegale', e.target.value)} />
            {erreurBaseLegale && (
              <div role="alert" className="text-xs text-destructive">{erreurBaseLegale}</div>
            )}
          </div>
        )}
      </td>
      <td className="line-total" data-label="Total TTC">
        {/* QJRREM — remise globale déjà répartie sur cette ligne (miroir
            partagé) : le montant PRINCIPAL devient le total remisé, le
            catalogue reste visible en secondaire, BARRÉ — jamais remplacé en
            silence (le PDF barre de même le prix catalogue). */}
        {formatMoney(afficherRemiseLigne ? totalTtcRemise : lineTtc)}
        {afficherRemiseLigne && (
          <div className="mt-0.5 text-xs">
            <s className="text-muted-foreground">{formatMoney(lineTtc)}</s>
          </div>
        )}
        {/* U4 — total HT de la ligne (quantité × HT unitaire dérivé), affichage
            discret secondaire ; le TTC reste la valeur principale. */}
        <div className="mt-0.5 text-xs text-muted-foreground">
          HT : {formatMoney(lineHt)}
        </div>
      </td>
      {/* XSAL5 — case « option » : coché = ligne optionnelle (add-on) exclue du
          total tant qu'elle n'est pas activée par le client sur la proposition. */}
      <td data-label="Option" className="ta-center">
        <label className="justify-center">
          <input type="checkbox" checked={!!l.optionnelle}
                 aria-label="Ligne optionnelle (add-on hors total)"
                 title="Add-on proposé au client hors total (activable avant signature)"
                 onChange={e => onSetField(l._key, 'optionnelle', e.target.checked)} />
        </label>
      </td>
      <td data-label="Ordre" className="ta-center">{reorderButtons}</td>
      <td>
        <IconButton type="button" label="Supprimer la ligne" size="sm"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => onRemove(l._key)}>
          <Trash2 />
        </IconButton>
      </td>
    </tr>
  )
}

// Comparateur explicite : évite un re-rendu quand seule une AUTRE ligne (ou
// un état sans rapport, ex. « Note ») a changé. `produits`/`villaGroups` sont
// des tableaux recréés par render côté parent (setState immuable) — comparés
// par référence est correct ici car le parent ne les modifie que lorsqu'ils
// changent réellement (setProduits/setVillaGroups), jamais en cascade sur une
// frappe non liée.
function areEqual(prev, next) {
  return prev.line === next.line
    && prev.produits === next.produits
    && prev.multiMode === next.multiMode
    && prev.villaGroups === next.villaGroups
    && prev.canRenameLine === next.canRenameLine
    && prev.tarifBadge === next.tarifBadge
    && prev.tvaPanneaux === next.tvaPanneaux
    && prev.tvaStandard === next.tvaStandard
    && prev.onSetField === next.onSetField
    && prev.onDesignationBlur === next.onDesignationBlur
    && prev.onProduitChange === next.onProduitChange
    && prev.onProduitCreated === next.onProduitCreated
    && prev.onQuantiteChange === next.onQuantiteChange
    && prev.onSetGroupe === next.onSetGroupe
    && prev.onRemove === next.onRemove
    // QJRREM — deux props SCALAIRES (nombre ou null / booléen) : comparées par
    // égalité simple, sans casser la mémoïsation. Sans cette ligne, une ligne
    // dont le montant remisé change (remise éditée) resterait affichée avec
    // son ANCIEN montant après remise — le memo doit voir ce changement.
    && prev.totalTtcRemise === next.totalTtcRemise
    && prev.montrerRemise === next.montrerRemise
    && prev.optionLigne === next.optionLigne
    && prev.raisonOption === next.raisonOption
    // PVORD — canMoveUp/canMoveDown dépendent de la POSITION de la ligne
    // (index dans `lines`), donc changent bien quand l'ordre bouge : à
    // inclure explicitement, sinon une ligne déplacée garderait ses
    // boutons monter/descendre périmés (memo stale).
    && prev.canMoveUp === next.canMoveUp
    && prev.canMoveDown === next.canMoveDown
    && prev.onMoveUp === next.onMoveUp
    && prev.onMoveDown === next.onMoveDown
}

export const DevisLineRow = memo(DevisLineRowImpl, areEqual)
export default DevisLineRow
