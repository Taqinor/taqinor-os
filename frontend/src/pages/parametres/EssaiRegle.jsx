// « Essayer » : dire ce que la règle ferait sur une fiche, sans rien envoyer.
import { useCallback, useEffect, useState } from 'react'
import automationApi from '../../api/automationApi'
import crmApi from '../../api/crmApi'
import ventesApi from '../../api/ventesApi'
import installationsApi from '../../api/installationsApi'
import savApi from '../../api/savApi'
import stockApi from '../../api/stockApi'
import EchecLecture from './EchecLecture'
import {
  CHAMPS_MODIFIABLES, NOMS_FICHES, enMots, ficheVisee,
} from './reglesAutomatisation'
import { Button, Input, Spinner, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'

// Où lire les fiches ; `cherche` : la liste sait filtrer par `search`.
const LISTES = {
  'crm.lead': { lire: (p) => crmApi.getLeads(p), cherche: true },
  'ventes.devis': { lire: (p) => ventesApi.getDevis(p) },
  'facturation.facture': { lire: (p) => ventesApi.getFactures(p) },
  'installations.installation': { lire: (p) => installationsApi.getInstallations(p), cherche: true },
  'sav.ticket': { lire: (p) => savApi.getTickets(p), cherche: true },
  'sav.equipement': { lire: (p) => savApi.getEquipements(p), cherche: true },
  'sav.contratmaintenance': { lire: (p) => savApi.getContrats(p) },
  'stock.produit': { lire: (p) => stockApi.getProduits(p) },
}

const nomDeFiche = (x) => [
  x.reference,
  [x.nom, x.prenom].filter(Boolean).join(' '),
  x.client_nom, x.produit_nom, x.numero_serie,
].filter(Boolean).join(' · ') || `n° ${x.id}`

function valeurEnMots(champ, valeur) {
  const texte = valeur == null || valeur === '' || valeur === 'None' ? '' : String(valeur)
  if (!texte) return 'vide'
  const choix = champ?.choix?.find(([k]) => String(k).toLowerCase() === texte.toLowerCase())
  return `« ${choix ? choix[1] : texte} »`
}

/** La phrase d'un effet prévu par le serveur. */
function effetEnMots(effet, fiche, personnes) {
  if (effet.action_type === 'set_field' && effet.champ) {
    const champ = CHAMPS_MODIFIABLES[fiche]?.find((c) => c.cle === effet.champ)
    if (!champ) return 'Ce champ ne peut pas être modifié par une règle : rien ne changerait.'
    return `Le champ « ${champ.label} » passerait de ${valeurEnMots(champ, effet.valeur_actuelle)} à ${valeurEnMots(champ, effet.valeur)}.`
  }
  if (effet.action_type === 'assign_record' && effet.statut_prevu === 'noop' && effet.user_id) {
    return 'Cette sorte de fiche n’a pas de responsable : rien ne changerait.'
  }
  if (effet.action_type === 'assign_record' && effet.user_id) {
    const nom = personnes.get(String(effet.user_id))
    return nom ? `La fiche serait confiée à ${nom}.` : 'La fiche serait confiée à la personne choisie.'
  }
  return enMots(effet.effet)
}

export default function EssaiRegle({ regle, onEssaye }) {
  const fiche = ficheVisee(regle.trigger_type, regle.trigger_config)
  const source = LISTES[fiche]
  const [recherche, setRecherche] = useState('')
  const [liste, setListe] = useState(null)
  const [echec, setEchec] = useState(null)
  const [choisi, setChoisi] = useState('')
  const [effets, setEffets] = useState(null)
  const [refus, setRefus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [personnes, setPersonnes] = useState(() => new Map())

  const charger = useCallback((texte) => {
    if (!source) return
    setEchec(null)
    source.lire({ page_size: 20, ...(texte && { search: texte }) })
      .then((r) => {
        const rows = (r.data?.results ?? r.data ?? []).slice(0, 20)
        setListe(rows)
        // La première fiche est proposée d'office.
        setChoisi(rows.length ? String(rows[0].id) : '')
        setEffets(null)
      })
      .catch((e) => setEchec(e))
  }, [source])

  useEffect(() => {
    const attente = setTimeout(() => charger(recherche.trim()), recherche ? 300 : 0)
    return () => clearTimeout(attente)
  }, [charger, recherche])

  useEffect(() => {
    if (regle.action_type !== 'assign_record') return
    crmApi.getAssignableUsers()
      .then((r) => setPersonnes(new Map((r.data ?? []).map((u) => [String(u.id),
        [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username]))))
      .catch(() => {})
  }, [regle.action_type])

  const essayer = async () => {
    setBusy(true); setRefus(null); setEffets(null)
    try {
      const { data } = await automationApi.simuler(regle.id, { target_model: fiche, target_id: Number(choisi) })
      setEffets(data.effets ?? [])
      onEssaye?.()
    } catch (e) {
      setRefus(e?.response?.data?.detail ?? 'Essai impossible.')
    } finally { setBusy(false) }
  }

  if (!source) {
    return (
      <p className="mt-2 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        Cette règle ne peut pas être essayée ici : son déclencheur ne désigne pas de fiche à choisir.
      </p>
    )
  }
  const nom = NOMS_FICHES[fiche]
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
      data-testid="essai-regle">
      <p className="text-xs text-muted-foreground">
        C’est un essai : rien n’est envoyé ni modifié. Seule une ligne « Simulation »
        est ajoutée au journal. La condition de la règle n’est pas vérifiée.
      </p>
      {source.cherche && (
        <Input aria-label="Chercher une fiche" placeholder="Nom ou référence"
          value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      )}
      <EchecLecture erreur={echec} onRetry={() => charger(recherche.trim())} />
      {!echec && liste === null && <Spinner className="size-4 text-primary" />}
      {!echec && liste?.length === 0 && (
        <p className="text-xs text-muted-foreground">Aucune fiche trouvée pour essayer la règle.</p>
      )}
      {!echec && liste?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[11.25rem] flex-1">
            <Select value={choisi} onValueChange={(v) => { setChoisi(v); setEffets(null) }}>
              <SelectTrigger aria-label={`Essayer sur : ${nom}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {liste.map((x) => <SelectItem key={x.id} value={String(x.id)}>{nomDeFiche(x)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" className="min-h-11" onClick={essayer} disabled={busy || !choisi}>
            Voir le résultat
          </Button>
        </div>
      )}
      {refus && <p role="alert" className="text-xs text-destructive">{enMots(refus)}</p>}
      {effets && (
        <div role="status" className="flex flex-col gap-2 rounded-md border border-border bg-background p-2.5 text-sm">
          {effets.map((effet, i) => (
            <div key={i}>
              <p>{effetEnMots(effet, fiche, personnes)}</p>
              {effet.sujet && <p className="text-xs">Objet : {effet.sujet}</p>}
              {(effet.corps || effet.description) && (
                <p className="whitespace-pre-line text-xs text-muted-foreground">{effet.corps || effet.description}</p>
              )}
            </div>
          ))}
          {regle.requires_approval && (
            <p className="text-xs text-warning-text">En vrai, l’action attendrait d’abord une approbation.</p>
          )}
        </div>
      )}
    </div>
  )
}
