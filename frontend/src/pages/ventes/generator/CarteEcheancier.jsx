// QJR624 (D-QJR5-10) — l'échéancier du devis (acompte / matériel / solde),
// éditable dans l'Édition complète. `saisie === null` : le devis suit
// l'échéancier de la société (rien n'est envoyé tant que le commercial ne
// personnalise pas). Chaque champ nombre porte `step="any"` (règle fondateur :
// aucun champ ne snappe ni ne rejette un nombre tapé). R1-09/R1-10 (22/11) :
// les montants et pourcentages sont des `ChampDecimal` (la virgule se lit).
import ChampDecimal from './ChampDecimal'
import { Button, Card, CardContent, Input, Label } from '../../../ui'
import { Combobox } from '../../../ui/Combobox'
import { CalendarClock } from 'lucide-react'
import { GenCardHeader } from './CarteMetrique'
import { optionClient } from './hooks/useFichesLeadClient'
import { useState } from 'react'
import {
  JALONS_PROPOSES, UNITE_MONTANT, UNITE_PCT, saisieParDefaut, erreurEcheancier,
  trancheVierge, echeancierFinanceur,
} from '../../../features/ventes/echeancierEdition'

const CHAMP = 'h-9 rounded-md border border-input bg-background px-2 text-sm'

function Erreur({ erreurs, champ }) {
  if (!erreurs?.[champ]) return null
  return <p className="text-xs text-destructive" data-testid={`erreur-condition-${champ}`}>{erreurs[champ]}</p>
}

/**
 * CIQ226 — conditions contractuelles DÉCLARÉES (rien de pré-rempli,
 * D-CIQ-14) : retenue de garantie (libérée à la réception définitive),
 * pénalités de retard (taux par semaine ET plafond), caution, organisme
 * financeur (un client de la société), référence de commande du client.
 * Libellé « organisme financeur », jamais « crédit-bail ».
 */
function ConditionsContractuelles({ conditions, setCondition, erreurs, clients, onSearchClient, setSaisie }) {
  const c = conditions || {}
  const [acompteFinanceur, setAcompteFinanceur] = useState('')
  const nombre = (champ, libelle) => (
    <div className="grid gap-1">
      <Label htmlFor={`gen-cond-${champ}`}>{libelle}</Label>
      <ChampDecimal id={`gen-cond-${champ}`} value={c[champ] ?? ''}
             onValeur={v => setCondition(champ, v)} />
      <Erreur erreurs={erreurs} champ={champ} />
    </div>
  )
  return (
    <fieldset className="grid gap-3 border-t border-border pt-3" data-testid="conditions-contractuelles">
      <legend className="text-sm font-semibold">Conditions demandées par le client</legend>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" data-testid="gen-cond-retenue" checked={Boolean(c.retenue)}
               onChange={e => setCondition('retenue', e.target.checked)} />
        Le client demande une retenue de garantie (libérée à la réception définitive)
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {c.retenue && nombre('retenueTaux', 'Retenue de garantie (%)')}
        {nombre('penaliteTaux', 'Pénalités de retard (% par semaine)')}
        {nombre('penalitePlafond', 'Plafond des pénalités (%)')}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1">
          <Label htmlFor="gen-cond-cautionNature">Caution (nature)</Label>
          <Input id="gen-cond-cautionNature" placeholder="ex: caution de bonne exécution"
                 value={c.cautionNature ?? ''} onChange={e => setCondition('cautionNature', e.target.value)} />
        </div>
        {nombre('cautionMontant', 'Caution : montant ou %')}
        {nombre('cautionPlafond', 'Caution : plafond')}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1">
          <Label htmlFor="gen-cond-referenceCommande">Référence de commande du client</Label>
          <Input id="gen-cond-referenceCommande" maxLength={60} value={c.referenceCommande ?? ''}
                 onChange={e => setCondition('referenceCommande', e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="gen-cond-tiersPayeur">Organisme financeur</Label>
          <Combobox id="gen-cond-tiersPayeur" options={(clients || []).map(optionClient)}
                    value={c.tiersPayeur ? String(c.tiersPayeur) : null} onSearch={onSearchClient}
                    onChange={v => setCondition('tiersPayeur', v ?? '')} placeholder="— aucun —"
                    searchPlaceholder="Nom ou ICE…" emptyText="Aucun client trouvé" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="gen-cond-acompte-financeur">Acompte client (%)</Label>
          <div className="flex gap-2">
            <ChampDecimal id="gen-cond-acompte-financeur"
                   value={acompteFinanceur} onValeur={setAcompteFinanceur} />
            <Button type="button" variant="outline" size="sm" data-testid="btn-echeancier-financeur"
                    disabled={acompteFinanceur === '' || !c.tiersPayeur}
                    onClick={() => setSaisie(echeancierFinanceur(acompteFinanceur))}>
              Échéancier organisme financeur
            </Button>
          </div>
        </div>
      </div>
    </fieldset>
  )
}

// CIQ225 — N jalons : les trois créneaux historiques + les jalons C&I.
const OPTIONS_JALON = [
  ['acompte', 'Acompte'], ['materiel', 'Livraison du matériel'], ['solde', 'Solde'],
  ...JALONS_PROPOSES,
]

export default function CarteEcheancier({
  saisie, setSaisie, mode, effectifs,
  conditions = null, setCondition = null, erreursConditions = null, clients = [], onSearchClient = undefined,
  totalTtc = null, erreurServeur = null,
}) {
  const modifier = (i, champ, valeur) => {
    setSaisie(prev => (prev || []).map((t, j) => (j === i ? { ...t, [champ]: valeur } : t)))
  }
  const changerJalon = (i, type) => {
    const libelle = OPTIONS_JALON.find(([k]) => k === type)?.[1] || type
    setSaisie(prev => (prev || []).map((t, j) => {
      if (j !== i) return t
      const { jalon: _ancien, ...reste } = t
      return { ...reste, type, libelle,
               ...(['acompte', 'materiel', 'solde'].includes(type) ? {} : { jalon: type }) }
    }))
  }
  const retirer = (i) => setSaisie(prev => (prev || []).filter((_, j) => j !== i))
  const deplacer = (i, sens) => setSaisie((prev) => {
    const liste = [...(prev || [])]
    const k = i + sens
    if (k < 0 || k >= liste.length) return liste
    ;[liste[i], liste[k]] = [liste[k], liste[i]]
    return liste
  })
  const ajouter = () => setSaisie(prev => [
    ...(prev || []), trancheVierge('Mise en service', 'mise_en_service')])
  // AGNR37 — la raison qui BLOQUE l'enregistrement (même calcul que
  // `validate`), sinon le refus 400 `echeancier` du serveur, sous la carte.
  const erreur = (saisie != null && erreurEcheancier(saisie, totalTtc)) || erreurServeur
  return (
    <Card data-testid="carte-echeancier">
      <GenCardHeader icon={CalendarClock} title="Échéancier de paiement" />
      <CardContent className="pt-4 grid gap-3">
        {saisie == null ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>Ce devis suit l'échéancier de la société (Paramètres → Devis).</span>
            <Button type="button" variant="outline" size="sm"
                    onClick={() => setSaisie(saisieParDefaut(mode, effectifs))}>
              Personnaliser l'échéancier
            </Button>
          </div>
        ) : (
          <>
            {saisie.map((t, i) => (
              <div key={i} data-testid={`echeance-ligne-${i}`}
                   className="grid gap-1.5 sm:grid-cols-[1fr_8rem_6rem_6rem_6rem_8rem_auto] sm:items-end">
                <div className="grid gap-1">
                  <Label htmlFor={`gen-echeance-${i}`}>{t.libelle}</Label>
                  <select aria-label={`Jalon — ${t.libelle}`}
                          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                          value={t.type || ''}
                          onChange={e => changerJalon(i, e.target.value)}>
                    {!OPTIONS_JALON.some(([k]) => k === t.type) && (
                      <option value={t.type || ''}>{t.libelle}</option>
                    )}
                    {OPTIONS_JALON.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
                <ChampDecimal id={`gen-echeance-${i}`}
                       value={t.valeur}
                       onValeur={v => modifier(i, 'valeur', v)} />
                <select aria-label={`Unité — ${t.libelle}`}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                        value={t.unite}
                        onChange={e => modifier(i, 'unite', e.target.value)}>
                  <option value={UNITE_PCT}>%</option>
                  <option value={UNITE_MONTANT}>MAD TTC</option>
                </select>
                <ChampDecimal id={`gen-echeance-delai-${i}`}
                       aria-label={`Délai de règlement (jours) — ${t.libelle}`}
                       placeholder="Délai (j)"
                       value={t.delai_reglement_jours ?? ''}
                       onValeur={v => modifier(i, 'delai_reglement_jours', v)} />
                <ChampDecimal id={`gen-echeance-semaines-${i}`}
                       aria-label={`Semaines indicatives — ${t.libelle}`}
                       placeholder="Sem. (indicatif)"
                       value={t.semaines_indicatives ?? ''}
                       onValeur={v => modifier(i, 'semaines_indicatives', v)} />
                <Input id={`gen-echeance-date-${i}`} type="date"
                       aria-label={`Date prévue — ${t.libelle}`}
                       value={t.date_prevue || ''}
                       onChange={e => modifier(i, 'date_prevue', e.target.value)} />
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" aria-label={`Monter — ${t.libelle}`}
                          disabled={i === 0} onClick={() => deplacer(i, -1)}>↑</Button>
                  <Button type="button" variant="ghost" size="sm" aria-label={`Descendre — ${t.libelle}`}
                          disabled={i === saisie.length - 1} onClick={() => deplacer(i, 1)}>↓</Button>
                  <Button type="button" variant="ghost" size="sm" aria-label={`Retirer — ${t.libelle}`}
                          disabled={saisie.length <= 1} onClick={() => retirer(i)}>×</Button>
                </div>
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={ajouter}>
                Ajouter un jalon
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              La dernière tranche vaut toujours le reste du total : facture d'acompte
              et PDF lisent ces mêmes valeurs. La date prévue est facultative.
              Délai de règlement en jours et semaines (« indicatif ») facultatifs.
            </p>
            {erreur && (
              <p role="alert" data-testid="echeancier-somme" className="text-xs text-destructive">{erreur}</p>
            )}
            <div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSaisie(null)}>
                Revenir à l'échéancier de la société
              </Button>
            </div>
          </>
        )}
        {setCondition && (
          <ConditionsContractuelles conditions={conditions} setCondition={setCondition}
                                    erreurs={erreursConditions} clients={clients} onSearchClient={onSearchClient}
                                    setSaisie={setSaisie} />
        )}
      </CardContent>
    </Card>
  )
}
