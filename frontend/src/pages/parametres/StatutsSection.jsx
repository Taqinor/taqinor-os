// Onglet « Statuts » de la page Paramètres (N58).
// Permet de RENOMMER, RÉORDONNER et MASQUER les statuts métier — chantier, SAV
// et bon de commande — par société. Couche PUREMENT D'AFFICHAGE : les clés
// canoniques et la machine à états restent figées côté serveur ; l'entonnoir
// du lead (STAGES.py) n'est NI touché NI exposé ici.
//
// Section autonome (comme les listes gérées) : elle charge sa propre config,
// gère son propre état d'édition et s'enregistre via l'endpoint dédié
// (parametresApi.saveStatuts). Tant que rien n'est modifié, l'affichage reste
// identique aux libellés codés en dur.
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronUp, ChevronDown, Eye, EyeOff, RotateCcw, Save, CheckCircle2 } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Card, CardContent, Input, IconButton, Button, Spinner, Badge } from '../../ui'
import { SectionTitle, ErreurChamp } from './peComponents'
import { BoutonEnregistrer } from './SectionEnregistrement'
import { useFormulaireReglage } from './useFormulaireReglage'
import { ErreursChamps } from './valeursAvant'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'

// Les 3 domaines configurables (libellés FR). L'ordre d'apparition à l'écran.
const DOMAINES = [
  {
    key: 'chantier',
    label: 'Statuts de chantier',
    hint: 'Étapes de réalisation des chantiers (réalisation physique). '
      + 'Renommer ou réordonner ne change que l’affichage : les chantiers '
      + 'existants et les transitions restent intacts.',
    icon: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></>,
  },
  {
    key: 'sav',
    label: 'Statuts SAV (tickets)',
    hint: 'Cycle de vie des tickets de service après-vente. Couche '
      + 'd’affichage uniquement : les tickets existants ne changent pas.',
    icon: <><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></>,
  },
  {
    key: 'bon_commande',
    label: 'Statuts de bon de commande',
    hint: 'Suivi des bons de commande fournisseur. Renommer/réordonner '
      + 'n’affecte que l’affichage.',
    icon: <><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  },
]

// La liste mise à plat, un champ par statut : on ne compare et ne remplace que
// ce qui a changé.
const versSaisie = (rows) => Object.fromEntries([
  ['ordre', rows.map(r => r.cle)],
  ...rows.flatMap(r => [
    [`libelle:${r.cle}`, (r.libelle || '').trim() || r.libelle_defaut],
    [`actif:${r.cle}`, !!r.actif],
  ]),
])

const appliquer = (rows, valeurs) => {
  const { ordre } = valeurs
  const rangees = ordre
    ? [...rows].sort((a, b) => ordre.indexOf(a.cle) - ordre.indexOf(b.cle)) : rows
  return rangees.map(r => ({
    ...r,
    libelle: valeurs[`libelle:${r.cle}`] ?? r.libelle,
    actif: valeurs[`actif:${r.cle}`] ?? r.actif,
  }))
}

// Le nom réellement affiché : un champ vide reprend le nom d'origine.
const nomAffiche = (r) => (r.libelle || '').trim() || r.libelle_defaut
const comparable = (r) => nomAffiche(r).toLocaleLowerCase('fr')

// Les clés dont le nom affiché est aussi celui d'un autre statut de la liste.
const homonymes = (rows) => new Set(rows
  .filter(r => rows.some(x => x.cle !== r.cle && comparable(x) === comparable(r)))
  .map(r => r.cle))

// Une sous-liste éditable pour UN domaine. Charge l'effectif, édite en local,
// enregistre via l'endpoint bulk. Réordonne par flèches ; masque par l'œil.
function DomaineList({ domaine, label, hint, icon }) {
  const [rows, setRows] = useState(null) // null = en cours de chargement
  const [{ liste: echec }, suivre] = useEchecsLecture() // TP-11
  const peutModifier = useCanModifierParametres() // TP-42
  const relues = useRef([])

  const lireRows = useCallback(() => parametresApi.getStatutsEffective(domaine)
    .then(r => (r.data?.results ?? []).map(x => ({ ...x }))), [domaine])
  const reglage = useFormulaireReglage(rows && versSaisie(rows), {
    lire: () => lireRows().then(l => { relues.current = l; return versSaisie(l) }),
    poser: (lu) => setRows(rs => appliquer(rs, lu)),
    noms: {
      ordre: 'Ordre des statuts',
      ...Object.fromEntries((rows ?? []).flatMap(r => [
        [`libelle:${r.cle}`, r.libelle_defaut],
        [`actif:${r.cle}`, `Affichage de « ${r.libelle_defaut} »`],
      ])),
    },
  })
  const { recaler } = reglage

  const charger = useCallback(() => suivre('liste',
    lireRows().then(l => { setRows(l); recaler() })),
  [lireRows, recaler, suivre])
  useEffect(() => { charger() }, [charger])

  const setLibelle = (cle, libelle) =>
    setRows(rs => rs.map(r => (r.cle === cle ? { ...r, libelle } : r)))
  const toggleActif = (cle) =>
    setRows(rs => rs.map(r => (r.cle === cle ? { ...r, actif: !r.actif } : r)))
  const resetLibelle = (row) =>
    setRows(rs => rs.map(r => (r.cle === row.cle ? { ...r, libelle: r.libelle_defaut } : r)))

  // Réordonne (échange visuel) puis renumérote `ordre` sur la liste affichée.
  const move = (index, delta) => {
    setRows(rs => {
      const arr = [...rs]
      const j = index + delta
      if (j < 0 || j >= arr.length) return rs
      const tmp = arr[index]; arr[index] = arr[j]; arr[j] = tmp
      return arr.map((r, i) => ({ ...r, ordre: i }))
    })
  }

  const save = () => {
    if (!rows) return
    reglage.enregistrer(async (changes) => {
      // Le serveur attend la liste entière : celle d'à l'instant, plus ma saisie.
      const payload = appliquer(relues.current, changes).map((r, i) => ({
        cle: r.cle,
        libelle: (r.libelle || '').trim() || r.libelle_defaut,
        ordre: i,
        actif: !!r.actif,
      }))
      // Un nom que JE change ne peut pas être celui d'un autre statut (la
      // phrase est déjà sous le champ).
      if ([...homonymes(appliquer(relues.current, changes))]
        .some(cle => `libelle:${cle}` in changes)) {
        throw Object.assign(new Error('Nom déjà pris'), { response: { status: 400, data: {} } })
      }
      const res = await parametresApi.saveStatuts(domaine, payload)
      setRows((res.data?.results ?? payload).map(x => ({ ...x })))
    })
  }

  const doublons = homonymes(rows ?? [])

  return (
    <Card role="group" aria-label={label}>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label={label} icon={icon} />
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">{hint}</p>

        {echec ? <EchecLecture erreur={echec} onRetry={charger} /> : rows === null ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Spinner className="size-4 text-primary" /> Chargement…
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-col gap-1.5">
              {rows.map((r, i) => (
                <div key={r.cle} role="group" aria-label={r.libelle}>
                <div className="flex items-center gap-1.5">
                  {/* Réordonnancement */}
                  <div className="flex flex-col">
                    <IconButton size="sm" variant="ghost" label="Monter"
                      disabled={i === 0} onClick={() => move(i, -1)}>
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    </IconButton>
                    <IconButton size="sm" variant="ghost" label="Descendre"
                      disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </IconButton>
                  </div>
                  {/* Libellé éditable */}
                  {/* Sur téléphone, « modifié » se pose sur le bord du champ :
                      aucune ligne en plus, le nom garde toute la largeur. */}
                  <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
                    <Input
                      className={['w-full sm:min-w-[12rem] sm:flex-1', r.actif ? '' : 'opacity-50'].join(' ')}
                      value={r.libelle}
                      aria-label={`Libellé du statut ${r.cle}`}
                      onChange={e => setLibelle(r.cle, e.target.value)}
                    />
                    {r.personnalise && (
                      <span className="pointer-events-none absolute -top-2 right-2 rounded-full bg-card leading-none sm:static">
                        <Badge tone="info">modifié</Badge>
                      </span>
                    )}
                  </div>
                  {/* Clé canonique (figée) en repère discret */}
                  <span className="hidden w-[120px] shrink-0 truncate font-mono text-[10.5px] text-muted-foreground sm:inline">
                    {r.cle}
                  </span>
                  {/* Réinitialiser le libellé par défaut */}
                  {r.libelle !== r.libelle_defaut && (
                    <IconButton size="sm" variant="ghost" label="Rétablir le libellé par défaut"
                      title={`Rétablir « ${r.libelle_defaut} »`}
                      onClick={() => resetLibelle(r)}>
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                    </IconButton>
                  )}
                  {/* Visibilité (masquage d'affichage — n'affecte pas les transitions) */}
                  <IconButton size="sm" variant="ghost"
                    label={r.actif ? 'Masquer ce statut' : 'Afficher ce statut'}
                    title={r.actif ? 'Masquer (affichage uniquement)' : 'Afficher'}
                    onClick={() => toggleActif(r.cle)}>
                    {r.actif
                      ? <Eye className="size-3.5" aria-hidden="true" />
                      : <EyeOff className="size-3.5 text-muted-foreground" aria-hidden="true" />}
                  </IconButton>
                </div>
                {!(r.libelle || '').trim() ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Champ vide : le nom d’origine « {r.libelle_defaut} » sera utilisé.
                  </p>
                ) : doublons.has(r.cle) && comparable(r) !== r.libelle_defaut.toLocaleLowerCase('fr') ? (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    Un autre statut porte déjà ce nom. Choisissez un nom différent.
                  </p>
                ) : null}
                </div>
              ))}
            </div>

            <ErreursChamps.Provider value={reglage.erreurs}>
              <ErreurChamp champ="statuts" />
            </ErreursChamps.Provider>

            {peutModifier && <BoutonEnregistrer save={save} saving={reglage.enCours} resultat={reglage.resultat}
              modifie={reglage.modifie} changements={reglage.changements} onAnnuler={reglage.annuler}
              portee={domaine === 'bon_commande' ? undefined : 'statuts'} />}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export default function StatutsSection() {
  return (
    <>
      <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        Renommez, réordonnez ou masquez les statuts de chantier, de SAV et de
        bon de commande. Ces réglages ne changent que l’<strong>affichage</strong> :
        les clés internes, les transitions et les données existantes restent
        intactes. L’entonnoir des leads est géré séparément.
      </div>
      {DOMAINES.map(d => (
        <DomaineList key={d.key} domaine={d.key} label={d.label}
          hint={d.hint} icon={d.icon} />
      ))}
    </>
  )
}
