import { useEffect, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import {
  Badge, Button, Card, Checkbox, Dialog, DialogContent, DialogFooter,
  DialogHeader, DialogTitle, EmptyState, Input, Label, Spinner, toast,
} from '../../../ui'
import EchecChargement from './EchecChargement'
import { CIBLES } from '../cibles'
import { formatMAD, formatDate } from '../../../lib/format'
import RepondreDevis from '../dossier/RepondreDevis'
import useElementCherche, { CARTE_TROUVEE } from './useElementCherche'

/* ============================================================================
   NTPRT10 — « Mes devis » (portail client authentifié).
   ----------------------------------------------------------------------------
   Liste + PDF + acceptation. Le PDF ouvre l'UNIQUE chemin canonique
   `/api/django/ventes/devis/<id>/proposal/` (CLAUDE.md règle #4) — jamais un
   rendu propre au portail. L'acceptation POSTe sur l'endpoint portail, qui
   appelle le service d'acceptation UNIQUE de `ventes` : la chaîne aval (statut
   accepté → BC/facture → chantier) est donc identique au lien public.

   Le consentement e-signature est EXPLICITE (QX9, loi 43-20) : la case n'est
   jamais pré-cochée et le bouton reste désactivé tant qu'elle ne l'est pas.

   CIQ322 (D-CIQ-11, contrat `acceptation_entreprise.json`) — une ligne qui
   porte `exige_identite_entreprise` (devis commercial / industriel) demande en
   plus la raison sociale, la qualité du signataire et l'ICE, envoyés dans le
   bloc `entreprise`. Le serveur valide (même règle que la page publique) ;
   son 400 `{detail, champ}` s'affiche SOUS le champ fautif.

   APDF36 (C-APDF-005, contrat `mes_devis_liste.json`) — le dialogue affiche
   `conditions_titre` et les puces `conditions` servies par la liste (même
   source que la page publique et le PDF) ; la case unique « J’accepte ce devis
   et les conditions générales » envoie `accepte_conditions` avec le
   consentement, comme la case de la page /proposition.
   ========================================================================== */

/* T2-05 — la phrase du portail pour `motif_non_acceptable === 'visite_avant_signature'`
   (la même que le 409 `VISITE_AVANT_SIGNATURE_PORTAIL` du serveur). */
const MOTIF_VISITE_AVANT_SIGNATURE =
  'La signature se fera sur le devis final, après la visite technique. '
  + 'Votre conseiller vous contacte pour la planifier.'

const CHAMPS_ENTREPRISE = [
  { cle: 'raison_sociale', label: 'Raison sociale', placeholder: 'Nom de la société' },
  { cle: 'signataire_qualite', label: 'Qualité du signataire', placeholder: 'Ex. directeur général, gérant' },
  { cle: 'ice', label: 'ICE', placeholder: '15 chiffres' },
]
const ENTREPRISE_VIDE = { raison_sociale: '', signataire_qualite: '', ice: '' }

/* PT-31 — un devis à deux options montre ses DEUX prix (servis par la liste), avant tout
   appui ; une fois accepté, le seul prix qui compte est celui de l'option signée. */
function PrixDuDevis({ devis }) {
  const options = devis.deux_options && !devis.accepte && devis.options?.every((o) => o.total_ttc)
    ? devis.options : [{ cle: 'total', total_ttc: devis.total_ttc }]
  return options.map((o) => (
    <p key={o.cle} className="text-sm">
      <span className="text-muted-foreground">{o.libelle ? `${o.libelle}, total TTC : ` : 'Total TTC : '}</span>
      <span className="font-medium">{formatMAD(o.total_ttc)}</span>
    </p>
  ))
}

export default function PortailClientDevis() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  useElementCherche(!loading)
  const [erreur, setErreur] = useState(false)
  const [aSigner, setASigner] = useState(null)
  const [nom, setNom] = useState('')
  const [consent, setConsent] = useState(false)
  const [option, setOption] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [entreprise, setEntreprise] = useState(ENTREPRISE_VIDE)
  const [erreurs, setErreurs] = useState({})

  // A11Y-12 — après la signature, la liste relue reste en place et le clavier va à la carte du devis.
  const signe = useRef(null)
  useEffect(() => {
    if (!signe.current || aSigner) return
    document.getElementById(`devis-${signe.current}`)?.focus()
    signe.current = null
  }, [rows, aSigner])

  const charger = (avantAffichage) => {
    portailApi.devis.liste()
      .then((r) => { avantAffichage?.(); setRows(r.data?.results ?? []); setErreur(false) })
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    // Différé d'un microtask (react-hooks/set-state-in-effect).
    Promise.resolve().then(charger)
  }, [])

  const repondre = async (devis, corps) => {
    const { reponse } = (await portailApi.devis.repondre(devis.id, corps)).data
    setRows((avant) => avant.map((d) => (d.id === devis.id ? { ...d, reponse } : d)))
    return reponse
  }

  const ouvrirSignature = (devis) => {
    setASigner(devis)
    setNom('')
    setConsent(false)
    setEntreprise(ENTREPRISE_VIDE)
    setErreurs({})
    setOption('')
  }

  const exigeEntreprise = !!aSigner?.exige_identite_entreprise
  const entrepriseComplete = !exigeEntreprise
    || CHAMPS_ENTREPRISE.every(({ cle }) => entreprise[cle].trim())
  const majEntreprise = (cle, valeur) => {
    setEntreprise((e) => ({ ...e, [cle]: valeur }))
    setErreurs((e) => ({ ...e, [`entreprise.${cle}`]: undefined }))
  }

  const accepter = async () => {
    if (!aSigner || !nom.trim() || !consent || !entrepriseComplete) return
    if (aSigner.deux_options && !option) return
    setEnvoi(true)
    setErreurs({})
    const corps = { nom: nom.trim(), consent_esign: true, accepte_conditions: true }
    // ADOC114 — devis à deux options : le client choisit, le serveur
    // refuse (400) un corps sans `option`.
    if (aSigner.deux_options) corps.option = option
    // ADVS20 — le serveur vérifie que le contenu signé est celui lu ici.
    if (aSigner.empreinte_contenu) corps.empreinte_contenu = aSigner.empreinte_contenu
    if (exigeEntreprise) {
      corps.entreprise = Object.fromEntries(
        CHAMPS_ENTREPRISE.map(({ cle }) => [cle, entreprise[cle].trim()]))
    }
    try {
      await portailApi.devis.accepter(aSigner.id, corps)
      toast.success('Devis accepté. Merci !')
      setASigner(null)
      charger(() => { signe.current = aSigner.id })
    } catch (err) {
      const data = err?.response?.data
      if (data?.champ && String(data.champ).startsWith('entreprise.')) {
        setErreurs({ [data.champ]: data.detail })
      } else if (err?.response ? [401, 404].includes(err.response.status) : !err?.request) {
        // AERR128 — l'intercepteur axios a déjà toasté tout autre refus.
        toast.error(data?.detail || "L'acceptation n'a pas abouti.")
      }
      // ADVS20 — corrigé depuis la lecture : relire le devis avant de signer.
      // CADV132 — signature avant le devis final : le refus servi est toasté
      // par l'intercepteur ; la fenêtre de signature se ferme.
      if (['empreinte_perimee', 'visite_avant_signature'].includes(data?.code)) {
        setASigner(null)
        charger()
      }
    } finally {
      setEnvoi(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Chargement de vos devis…
      </div>
    )
  }

  if (erreur) {
    return (
      <EchecChargement title="Devis indisponibles" quoi="Vos devis n’ont pas pu être chargés." />
    )
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-xl font-semibold tracking-tight">
          Mes devis
        </h1>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Aucun devis"
          description="Vous n’avez aucun devis pour le moment."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((d) => (
            <Card as="li" key={d.id} id={`devis-${d.id}`} tabIndex={-1}
                  className={`${CARTE_TROUVEE} flex flex-col gap-3 p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p id={`devis-${d.id}-ref`} className="font-medium">{d.reference}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(d.date_creation)}
                    {d.date_validite
                      ? ` — valable jusqu’au ${formatDate(d.date_validite)}`
                      : ''}
                  </p>
                  {/* QJR565 (contrat mes_devis_liste.json) — un devis corrigé
                      après envoi le dit, comme la page proposition. */}
                  {d.mis_a_jour_le && (
                    <p className="text-xs text-muted-foreground" data-testid={`devis-mis-a-jour-${d.id}`}>
                      Document mis à jour le {formatDate(d.mis_a_jour_le)}
                    </p>
                  )}
                </div>
                <Badge tone={d.accepte ? 'success' : 'neutral'}>
                  {d.statut_display}
                </Badge>
              </div>
              <PrixDuDevis devis={d} />
              <RepondreDevis devis={d} envoyer={(corps) => repondre(d, corps)}>
                <Button asChild variant="outline" size="sm">
                  <a href={portailApi.devis.pdfUrl(d.id)}
                     aria-label={`Voir le devis (PDF) ${d.reference}`}
                     target="_blank" rel="noreferrer">
                    Voir le devis (PDF)
                  </a>
                </Button>
                {d.acceptable && (
                  <Button size="sm" aria-describedby={`devis-${d.id}-ref`} onClick={() => ouvrirSignature(d)}>
                    Accepter
                  </Button>
                )}
              </RepondreDevis>
              {/* T2-05 (contrat mes_devis_liste.json) — à la place du bouton : le
                  serveur dit POURQUOI (règle `signature_ouverte`), jamais recopiée ici. */}
              {!d.acceptable && d.reponse?.type !== 'refuser' && d.motif_non_acceptable === 'visite_avant_signature' && (
                <p className="text-sm text-muted-foreground" data-testid={`devis-visite-avant-signature-${d.id}`}>
                  {MOTIF_VISITE_AVANT_SIGNATURE}
                </p>
              )}
            </Card>
          ))}
        </ul>
      )}

      <Dialog open={!!aSigner} onOpenChange={(o) => !o && setASigner(null)}>
        <DialogContent className={CIBLES}>
          <DialogHeader>
            <DialogTitle>
              Accepter le devis {aSigner?.reference}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="portail-signataire">Votre nom</Label>
              <Input id="portail-signataire" value={nom}
                     onChange={(e) => setNom(e.target.value)}
                     placeholder="Nom et prénom du signataire" />
            </div>
            {aSigner?.deux_options && Array.isArray(aSigner.options) && (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="text-sm font-medium">Option choisie</legend>
                {aSigner.options.map((o) => (
                  <label key={o.cle} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="portail-option" value={o.cle}
                           checked={option === o.cle}
                           onChange={() => setOption(o.cle)} />
                    {o.libelle}
                  </label>
                ))}
              </fieldset>
            )}
            {exigeEntreprise && CHAMPS_ENTREPRISE.map(({ cle, label, placeholder }) => {
              const id = `portail-entreprise-${cle}`
              const erreurChamp = erreurs[`entreprise.${cle}`]
              return (
                <div key={cle} className="flex flex-col gap-1.5">
                  <Label htmlFor={id}>{label}</Label>
                  <Input id={id} value={entreprise[cle]} required
                         aria-invalid={erreurChamp ? true : undefined}
                         aria-describedby={erreurChamp ? `${id}-erreur` : undefined}
                         onChange={(e) => majEntreprise(cle, e.target.value)}
                         placeholder={placeholder} />
                  {erreurChamp && (
                    <p id={`${id}-erreur`} role="alert"
                       className="text-xs text-destructive">
                      {erreurChamp}
                    </p>
                  )}
                </div>
              )
            })}
            {Array.isArray(aSigner?.conditions) && aSigner.conditions.length > 0 && (
              <section className="flex flex-col gap-1.5" data-testid="portail-devis-conditions">
                {aSigner.conditions_titre && (
                  <h2 className="text-sm font-medium">{aSigner.conditions_titre}</h2>
                )}
                <ul className="list-disc ps-5 text-xs text-muted-foreground">
                  {aSigner.conditions.map((puce, i) => (
                    <li key={`${i}-${puce}`}>{puce}</li>
                  ))}
                </ul>
              </section>
            )}
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={consent}
                        onCheckedChange={(v) => setConsent(v === true)} />
              <span>
                J’accepte ce devis et les conditions générales, et je consens
                à sa signature électronique.
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setASigner(null)}>
              Annuler
            </Button>
            <Button onClick={accepter}
                    disabled={envoi || !nom.trim() || !consent
                      || !entrepriseComplete
                      || (aSigner?.deux_options && !option)}>
              {envoi ? 'Envoi…' : 'Confirmer l’acceptation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
