import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import { refusServeur } from './commun/refusServeur'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, MapPin, Plus } from 'lucide-react'
import calepinageApi from '../../api/calepinageApi'
import crmApi from '../../api/crmApi'
import AssigneePicker from '../../components/AssigneePicker'
import SelecteurRattachement from './SelecteurRattachement'
import useUtilisateursAssignables from './useUtilisateursAssignables'
import { unwrapList } from '../../api/resource'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import {
  Button, Card, Input, Label, Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../ui'

/* ============================================================================
   CAL36 — `/calepinage/nouveau` : CHOISIR UN LEAD **OU** UN CLIENT.
   ----------------------------------------------------------------------------
   DEMANDE FONDATEUR n°3 (19/09/2026, verbatim) : « pick whatever client or lead
   and make its calpinage ». C'est tout l'écran.

   LE BORNAGE SOCIÉTÉ EST CELUI DU SERVEUR, JAMAIS DE L'ÉCRAN. Les deux
   recherches partent à crm (`/crm/leads/`, `/crm/clients/search/`), qui filtre
   par `request.user.company`. Un écran qui pré-chargerait une liste pour la
   filtrer lui-même ne pourrait PAS garantir qu'un lead d'une autre société
   n'apparaisse jamais — c'est la raison de fond, pas une préférence de style.

   LE CONTEXTE GÉOGRAPHIQUE EST LU, JAMAIS DEVINÉ (D5).
     * Un LEAD porte LE repère toit calculé par le serveur (`repere_toit`,
       ACAL251 : GPS corrigé, sinon épingle publique `roof_point`) — le même que
       lit l'atelier ; on n'invente JAMAIS un centre du Maroc quand aucune
       source n'existe : l'écran affiche « non renseigné ».
     * Un CLIENT n'a PAS de `roof_point` : `crm.Client` ne porte pas ce champ.
       ACAL336 — il n'existe AUCUN géocodage serveur : son adresse préremplit
       seulement la recherche de l'atelier (`#rp9-address`), et c'est
       l'utilisateur qui place le bâtiment sur la carte. Quand l'adresse
       manque, rien n'est promis ni deviné ici.
   Le contexte définitif du calepinage est celui que le serveur rend
   (`design-context`, CAL15/CAL231) ; ce bloc n'est qu'un APERÇU de la source de
   départ, ce qu'il dit explicitement.

   LES ERREURS SE POSENT SOUS LE CHAMP FAUTIF (règle fondateur 08/09) : un
   « Non enregistré » générique est interdit. Le bandeau NOMME le champ, le
   message du serveur s'affiche TEL QUEL sous ce champ, et un clic sur le
   bandeau y emmène.
   ========================================================================== */

const CHAMPS = {
  lead: 'Lead',
  client: 'Client',
  modele: 'Partir d’un modèle',
  preset: 'Jeu de réglages société',
}

/* CALX352 — le corps de `POST calepinages/depuis-modele/` (CALX351) nomme ses
   champs `<x>_id` : un refus serveur est ramené au champ de CET écran, pour
   s'afficher SOUS lui (règle fondateur 08/09). */
const CHAMPS_DU_CORPS = {
  lead_id: 'lead', client_id: 'client', modele_id: 'modele', preset_id: 'preset',
}

/* T4-X9-011 — `depuis-modele` ne porte pas de clé d'idempotence (la route ne passe pas par
   `ActionIdempotenteMixin`) : quand le serveur ne répond pas à temps, la création a peut-être eu lieu. L'écran ne dit
   jamais « Réessayez » à l'aveugle — il cherche le calepinage (même lead ou client, même nom, créé depuis l'envoi) et y
   mène ; sans résultat, il désigne la liste avant tout nouvel essai. */
const SANS_REPONSE = 'Le serveur n’a pas répondu à temps : le calepinage a peut-être été créé. '
  + 'Vérifiez la liste des calepinages avant de recommencer.'
/** Marge (ms) avant l'envoi pour la recherche `depuis` (horloges du poste et du serveur). */
const MARGE_RECHERCHE_MS = 2 * 60 * 1000

/** Le message serveur, tel quel. Jamais un texte fabriqué par l'écran. */
function erreursServeur(e) {
  // ACAL279 — LE décodeur commun : chaque champ nommé sous SON champ,
  // `detail` / `non_field_errors` au bandeau ; `error` n'est jamais un champ.
  const { message, champs } = refusServeur(e)
  if (!message) return { global: 'Le serveur n’a pas répondu. Réessayez dans un instant.' }
  const parChamp = {}
  for (const [cle, texte] of Object.entries(champs)) {
    if (cle !== 'non_field_errors') parChamp[CHAMPS_DU_CORPS[cle] || cle] = texte
  }
  const global = champs.non_field_errors || (Object.keys(parChamp).length ? null : message)
  return { ...parChamp, global }
}

/* CALX352 — les JEUX DE RÉGLAGES offerts à la création : miroir EXACT de
   `services/creation.py::_jeux_disponibles` (CALX351). Deux formes coexistent
   dans la section `presets` et les deux sont offertes : la liste `jeux`
   (`[{id, nom}]`) et les préréglages NOMMÉS de la bibliothèque (`{<nom>: {…}}`,
   dont l'id est le nom). `jeux`/`kits` et les interrupteurs (booléens) n'en
   sont pas. Non exportée : même raison que `contexteDuLead` ci-dessous. */
const ENTREES_RESERVEES = ['jeux', 'kits']

function jeuxDeReglages(presets) {
  const section = presets && typeof presets === 'object' ? presets : {}
  const jeux = (Array.isArray(section.jeux) ? section.jeux : [])
    .filter((jeu) => jeu && typeof jeu === 'object' && String(jeu.id ?? '').trim())
    .map((jeu) => ({ id: String(jeu.id).trim(), nom: jeu.nom || String(jeu.id) }))
  for (const [cle, valeur] of Object.entries(section)) {
    if (ENTREES_RESERVEES.includes(cle)) continue
    if (!valeur || typeof valeur !== 'object' || Array.isArray(valeur)) continue
    jeux.push({ id: cle, nom: valeur.nom || cle })
  }
  return jeux
}

/** La liste servie par `modeles()`, paginée ou non. */
function listeServie(res) {
  const donnees = res?.data
  if (Array.isArray(donnees)) return donnees
  return Array.isArray(donnees?.results) ? donnees.results : []
}

/* Ce que l'écran sait du point de départ d'un LEAD — lu, jamais deviné.
   NON exporté : `react-refresh/only-export-components` veut qu'un fichier de
   composant n'exporte que des composants, et cette fonction n'a pas assez de
   vie propre pour mériter un module à elle. Elle est vérifiée À TRAVERS
   L'ÉCRAN, qui est de toute façon le seul endroit où son résultat compte. */
/* ACAL251 — la source du repère est celle que le SERVEUR a retenue
   (`repere_toit.source`, crm.selectors.repere_toit) : un GPS différent de
   l'épingle vient d'une correction et prime — l'écran ne re-décide rien. */
const LIBELLES_SOURCE_REPERE = {
  roof_point: 'Épingle posée par le client (site web)',
  gps: 'Coordonnées GPS corrigées',
}

function contexteDuLead(lead) {
  if (!lead) return null
  return { source: LIBELLES_SOURCE_REPERE[lead.repere_toit?.source] ?? null }
}

/* Le bandeau d'erreur (règle fondateur 08/09) focus le champ fautif par son
   id `cal-nouveau-<champ>`. Cet id porte DIRECTEMENT le contrôle focusable
   pour la plupart des champs, mais `cal-nouveau-lead` (contrat e2e,
   `e2e/calepinage-onglets.spec.js` + `calepinage-parcours.spec.js`) le porte
   sur un DIV enveloppant le Combobox — `.locator('#cal-nouveau-lead')
   .getByRole('combobox')` cherche un DESCENDANT, jamais l'élément lui-même.
   On tombe donc sur le premier contrôle focusable, direct ou descendant. */
function focusChamp(id) {
  const el = document.getElementById(id)
  if (!el) return
  const cible = el.matches('button, input, select, textarea, [tabindex]')
    ? el
    : el.querySelector('button, input, select, textarea, [tabindex]')
  cible?.focus()
}

function LigneContexte({ libelle, valeur }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="w-40 shrink-0 text-muted-foreground">{libelle}</span>
      <span className={valeur ? '' : 'text-muted-foreground italic'}>
        {valeur || 'non renseigné'}
      </span>
    </div>
  )
}

export default function CalepinageNouveau() {
  const navigate = useNavigate()
  const [onglet, setOnglet] = useState('lead')
  const [leadId, setLeadId] = useState(null)
  const [clientId, setClientId] = useState(null)
  const [leadChoisi, setLeadChoisi] = useState(null)
  const [clientChoisi, setClientChoisi] = useState(null)
  const [nom, setNom] = useState('')
  const [erreurs, setErreurs] = useState({})
  const [envoi, setEnvoi] = useState(false)
  // ACAL183 — le lead choisi a-t-il déjà un calepinage OUVERT et visible ? (lu sur `du-lead`, ou rendu par un 409
  // `calepinage_existant`.)
  const [existant, setExistant] = useState(null)
  // Un calepinage ouvert existe mais reste hors de MA vue : la liste ne le montre pas, `du-lead` le dit (sans le nommer).
  const [existantHorsVue, setExistantHorsVue] = useState(false)
  const [retrouve, setRetrouve] = useState(null) // T4-X9-011 — le calepinage créé malgré une réponse perdue
  // La personne connectée, lue du magasin (comme « Mes calepinages » de la liste) : seul SON calepinage est « retrouvé ».
  const idMoi = useContext(ReactReduxContext)?.store?.getState?.()?.auth?.user?.id ?? null
  // Responsable facultatif : VIDE par défaut (le repli est le propriétaire du lead).
  const [responsableId, setResponsableId] = useState('')
  const responsables = useUtilisateursAssignables(true, null, onglet === 'lead' ? leadId : null)
  // ACAL2047 — la clé d'idempotence de CETTE création : la même tant qu'aucune réponse n'est arrivée pour le même corps
  // (renvoi après délai dépassé), une neuve dès qu'une réponse est reçue ou que le corps change.
  const creationRef = useRef(null)
  const refLead = useRef(null)
  // CALX352 — partir d'un MODÈLE et/ou d'un JEU DE RÉGLAGES société. Rien
  // de choisi (le défaut) ⇒ la création d'aujourd'hui, strictement identique.
  const [modeles, setModeles] = useState(null)
  const [jeux, setJeux] = useState(null)
  const [modeleId, setModeleId] = useState('')
  const [presetId, setPresetId] = useState('')

  useEffect(() => {
    let annule = false
    // Un choix indisponible (serveur muet, droit manquant) ne bloque JAMAIS
    // la création ordinaire : la liste reste vide et l'écran le dit.
    Promise.allSettled([
      Promise.resolve().then(() => calepinageApi.calepinages.modeles()),
      Promise.resolve().then(() => calepinageApi.parametres.get()),
    ]).then(([resModeles, resParametres]) => {
      if (annule) return
      setModeles(resModeles.status === 'fulfilled' ? listeServie(resModeles.value) : [])
      setJeux(resParametres.status === 'fulfilled'
        ? jeuxDeReglages(resParametres.value?.data?.presets)
        : [])
    })
    return () => { annule = true }
  }, [])

  useEffect(() => {
    if (onglet !== 'lead' || !leadId) return undefined
    let annule = false
    // Le signal qui retire « Créer » est celui de `du-lead` (même prédicat que le contrôle de création : ni archivé ni
    // MODÈLE) ; la liste ne retire pas les modèles, elle ne sert qu'à nommer la fiche ouverte et visible. Un échec de l'une
    // ou l'autre lecture ne bloque rien : le 409 du serveur fait foi.
    Promise.allSettled([
      Promise.resolve().then(() => calepinageApi.calepinages.duLead(leadId)),
      Promise.resolve().then(() => calepinageApi.calepinages.list({ lead: leadId })),
    ]).then(([resDuLead, resListe]) => {
      if (annule || resDuLead.status !== 'fulfilled') return
      const etat = resDuLead.value?.data
      const ouvert = etat?.calepinage
      // Jamais d'effacement ici : `choisirLead` remet déjà l'encart à zéro au changement de lead, et une réponse tardive
      // ne doit pas défaire un 409 `calepinage_existant` déjà reçu.
      if (ouvert?.calepinage != null) {
        const ligne = resListe.status === 'fulfilled'
          ? unwrapList(resListe.value).find((l) => String(l.id) === String(ouvert.calepinage)) : null
        setExistant({ id: ouvert.calepinage, titre: ligne?.titre || ligne?.nom || '' })
      } else if (etat?.calepinage == null && etat?.a_faire === 'rien') {
        setExistantHorsVue(true)
      }
    })
    return () => { annule = true }
  }, [onglet, leadId])

  const modeleChoisi = useMemo(
    () => (modeles || []).find((m) => String(m.id) === String(modeleId)) || null,
    [modeles, modeleId],
  )

  const surLead = onglet === 'lead'
  const cibleId = surLead ? leadId : clientId
  const champCible = surLead ? 'lead' : 'client'

  /* Recherches SERVEUR. On conserve l'objet complet renvoyé pour l'aperçu du
     contexte : une seconde requête de détail ne dirait rien de plus. */
  const chercherLeads = async (q) => {
    const res = await crmApi.getLeads({ search: q, page_size: 20 })
    const lignes = unwrapList(res)
    refLead.current = lignes
    return lignes.map((l) => ({
      value: String(l.id),
      label: [l.nom, l.prenom].filter(Boolean).join(' ') || `Lead ${l.id}`,
      description: l.ville || undefined,
    }))
  }

  const choisirLead = (valeur) => {
    setLeadId(valeur)
    setExistant(null)
    setExistantHorsVue(false)
    setLeadChoisi((refLead.current || []).find((l) => String(l.id) === String(valeur)) || null)
    setErreurs((e) => ({ ...e, lead: undefined, global: undefined }))
  }

  // R5B-N1 (rejeu 26/11) — la recherche des clients est CELLE du sélecteur partagé (`SelecteurRattachement`, T4-V1-011 :
  // seules les lignes `source: 'client'` de `clients/search/`) ; l'ancienne recherche locale proposait aussi les LEADS,
  // dont l'id partait en `client_id` (404 « Client introuvable (#1238) »). La ligne choisie vient du sélecteur.
  const choisirClient = (valeur, ligne = null) => {
    setClientId(valeur)
    setClientChoisi(ligne)
    setErreurs((e) => ({ ...e, client: undefined, global: undefined }))
  }

  const changerOnglet = (valeur) => {
    setOnglet(valeur)
    setErreurs({})
  }

  const contexteLead = useMemo(() => contexteDuLead(leadChoisi), [leadChoisi])

  const creer = async (e) => {
    e.preventDefault()
    // Côté écran : créer sans lead NI client est impossible. Le serveur refuse
    // de son côté en nommant le champ (CAL16) — les deux gardes existent, et
    // celle-ci n'est pas une excuse pour se passer de celle-là.
    if (!cibleId) {
      setErreurs({
        [champCible]: surLead
          ? 'Choisissez le lead dont vous voulez calepiner la toiture.'
          : 'Choisissez le client dont vous voulez calepiner la toiture.',
        global: `${CHAMPS[champCible]} : aucun ${surLead ? 'lead' : 'client'} n’est sélectionné.`,
      })
      return
    }
    setEnvoi(true)
    setErreurs({})
    const depuis = new Date(Date.now() - MARGE_RECHERCHE_MS).toISOString() // T4-X9-011
    try {
      // ACAL183 — UNE SEULE PORTE : `depuis-modele`, avec ou sans modèle ni
      // jeu (ce qui n'est pas choisi n'est PAS envoyé).
      const corps = { [`${champCible}_id`]: cibleId }
      if (modeleId) corps.modele_id = modeleId
      if (presetId) corps.preset_id = presetId
      if (nom.trim()) corps.titre = nom.trim()
      const empreinte = JSON.stringify(corps)
      if (creationRef.current?.empreinte !== empreinte) {
        creationRef.current = {
          empreinte,
          cle: globalThis.crypto?.randomUUID?.() || `cal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
        }
      }
      const res = await calepinageApi.calepinages.depuisModele(
        corps, { silencieuxExpiration: true, idempotencyKey: creationRef.current.cle }, // T4-X9-011 + ACAL2047
      )
      creationRef.current = null // créé : un nouvel envoi est une NOUVELLE création
      const id = res?.data?.id
      if (id && responsableId) {
        // Le responsable choisi est ÉCRIT puis relu au détail ; un refus ne
        // perd pas le calepinage créé (la fiche offre le même sélecteur).
        try {
          await calepinageApi.calepinages.update(id, { responsable: responsableId })
        } catch {
          console.warn('CalepinageNouveau (creer) : la fiche du calepinage permet de le choisir à nouveau')
        }
      }
      if (id) navigate(`/calepinage/${id}`)
      else setErreurs({ global: 'Le serveur n’a pas renvoyé l’identifiant du calepinage créé.' })
    } catch (err) {
      // ACAL2047 — le 409 `{code: 'idempotency_en_cours'}` (core/idempotency.py::IdempotencyEnCours, `code` servi à la
      // racine) : la MÊME création tourne encore. La clé est GARDÉE (le renvoi rejouera sa réponse) et l'écran le dit.
      const enCours = err?.response?.status === 409 && err.response.data?.code === 'idempotency_en_cours'
      if (err?.response && !enCours) creationRef.current = null // autre refus : corriger puis renvoyer = nouvelle création
      if (enCours) {
        setErreurs({ global: 'Création en cours… le serveur termine ce calepinage. Patientez quelques secondes puis appuyez de nouveau sur « Créer le calepinage » : la même demande sera reprise, sans doublon.' })
        return
      }
      const existantServi = err?.response?.status === 409
        ? err.response.data?.calepinage_existant : null
      if (existantServi) {
        setExistant({ id: existantServi, titre: '' })
      } else if (!err?.response) {
        // T4-X9-011 — aucune réponse : chercher ce que le serveur a peut-être créé, jamais « Réessayez ».
        let trouve = null
        try {
          // Toutes les pages (jamais la page 1 seule) : le filtre `depuis` borne la lecture à quelques lignes.
          const lignes = await lireToutesLesPages((pages) => calepinageApi.calepinages.list({
            lead: surLead ? cibleId : undefined, client: surLead ? undefined : cibleId,
            depuis, ordering: '-created_at', ...pages,
          }))
          // Créé PAR MOI (`cree_par`) : jamais le calepinage qu'un collègue vient d'ouvrir sur le même lead ou client.
          const mien = (l) => idMoi != null && (l?.cree_par?.id ?? l?.cree_par) === idMoi
          trouve = lignes.find((l) => mien(l) && (!nom.trim() || (l?.titre || l?.nom || '') === nom.trim())) ?? null
        } catch {
          trouve = null
        }
        if (trouve?.id) setRetrouve({ id: trouve.id, reference: trouve.reference || '', titre: trouve.titre || trouve.nom || '' })
        else setErreurs({ global: SANS_REPONSE })
      } else {
        setErreurs(erreursServeur(err))
      }
    } finally {
      setEnvoi(false)
    }
  }

  const champsEnErreur = Object.keys(erreurs).filter((c) => c !== 'global' && erreurs[c])

  return (
    <form className="space-y-4" onSubmit={creer} noValidate>
      <h1 className="text-lg font-semibold">Nouveau calepinage</h1>

      {(erreurs.global || champsEnErreur.length > 0) ? (
        <Card className="border-destructive/50 bg-destructive/5 p-3" role="alert">
          <div className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              {erreurs.global ? <p>{erreurs.global}</p> : null}
              {champsEnErreur.map((champ) => (
                <button
                  key={champ}
                  type="button"
                  className="block underline underline-offset-2"
                  onClick={() => focusChamp(`cal-nouveau-${champ}`)}
                >
                  {`Corriger le champ « ${CHAMPS[champ] || champ} »`}
                </button>
              ))}
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="space-y-4 p-4">
        <Tabs value={onglet} onValueChange={changerOnglet}>
          <TabsList>
            <TabsTrigger value="lead">Lead</TabsTrigger>
            <TabsTrigger value="client">Client</TabsTrigger>
          </TabsList>

          <TabsContent value="lead" className="space-y-3 pt-3">
            <div className="space-y-1">
              <Label htmlFor="cal-nouveau-lead-champ">Lead</Label>
              {/* CONTRAT E2E — l'id `cal-nouveau-lead` vit sur ce DIV, pas sur
                  le Combobox : `.locator('#cal-nouveau-lead').getByRole(
                  'combobox')` (calepinage-onglets.spec.js,
                  calepinage-parcours.spec.js) cherche un DESCENDANT portant
                  le rôle, jamais l'élément qui porte l'id lui-même. */}
              <div id="cal-nouveau-lead">
                <SelecteurRattachement
                  genre="lead"
                  id="cal-nouveau-lead-champ"
                  valeur={leadId}
                  onChange={choisirLead}
                  onSearch={chercherLeads}
                  invalid={Boolean(erreurs.lead)}
                />
              </div>
              {erreurs.lead ? (
                <p className="text-sm text-destructive" data-testid="erreur-lead">{erreurs.lead}</p>
              ) : null}
            </div>

            {/* Lot 70 — le lead choisi a déjà un calepinage : le dire JUSTE SOUS son champ (à toutes les largeurs), pas
                sous six champs facultatifs. Le bouton « Ouvrir l’existant » vit dans le pied d'action collé en bas (téléphone). */}
            {!existant && existantHorsVue && surLead ? (
              <Card className="space-y-2 border-border p-3" data-testid="cal-nouveau-existant" role="status">
                <p className="text-sm">
                  Ce lead a déjà un calepinage ouvert, confié à un autre responsable : demandez-lui de vous le
                  confier. Il ne peut pas en porter un second.
                </p>
              </Card>
            ) : null}
            {existant ? (
              <Card className="space-y-2 border-border p-3" data-testid="cal-nouveau-existant" role="status">
                <p className="text-sm">
                  Ce lead a déjà un calepinage ouvert
                  {existant.titre ? ` : « ${existant.titre} »` : ''}. Pour une autre
                  option, ouvrez-le puis créez une variante.
                </p>
              </Card>
            ) : null}

            <div className="space-y-1 rounded-md border border-border p-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MapPin size={15} aria-hidden="true" />
                Point de départ
              </div>
              <p className="text-xs text-muted-foreground">
                Aperçu de la source connue côté CRM. Le contexte définitif du calepinage
                est établi par le serveur à l’ouverture de l’atelier.
              </p>
              <LigneContexte libelle="Ville" valeur={leadChoisi?.ville} />
              <LigneContexte libelle="Source du repère" valeur={contexteLead?.source} />
            </div>
          </TabsContent>

          <TabsContent value="client" className="space-y-3 pt-3">
            <div className="space-y-1">
              <Label htmlFor="cal-nouveau-client">Client</Label>
              <SelecteurRattachement
                genre="client"
                id="cal-nouveau-client"
                valeur={clientId}
                onChange={choisirClient}
                invalid={Boolean(erreurs.client)}
              />
              {erreurs.client ? (
                <p className="text-sm text-destructive" data-testid="erreur-client">{erreurs.client}</p>
              ) : null}
            </div>

            <div className="space-y-1 rounded-md border border-border p-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MapPin size={15} aria-hidden="true" />
                Point de départ
              </div>
              {clientChoisi?.adresse ? (
                <p className="text-xs text-muted-foreground" data-testid="cal-nouveau-client-repere">
                  Un client ne porte pas d’épingle de toiture : son adresse préremplit la
                  recherche de l’atelier, placez le bâtiment sur la carte
                </p>
              ) : null}
              <LigneContexte libelle="Adresse" valeur={clientChoisi?.adresse} />
            </div>
          </TabsContent>
        </Tabs>

        <div className="space-y-1">
          <Label htmlFor="cal-nouveau-nom">Nom du calepinage (facultatif)</Label>
          <Input
            id="cal-nouveau-nom"
            value={nom}
            placeholder="Toiture — bâtiment principal"
            onChange={(e) => setNom(e.target.value)}
          />
        </div>

        {/* CALX352 — PARTIR D'UN MODÈLE et/ou d'un JEU DE RÉGLAGES société.
            Les deux listes viennent du serveur (`modeles()`, `parametres`) ;
            rien de choisi ⇒ la création d'aujourd'hui, inchangée. */}
        <div className="space-y-1">
          <Label htmlFor="cal-nouveau-modele">Partir d’un modèle (facultatif)</Label>
          <select
            id="cal-nouveau-modele"
            className="block w-full rounded-md border border-border bg-transparent px-2 py-1.5 text-sm"
            value={modeleId}
            aria-invalid={Boolean(erreurs.modele)}
            disabled={modeles === null}
            onChange={(e) => {
              setModeleId(e.target.value)
              setErreurs((avant) => ({ ...avant, modele: undefined, global: undefined }))
            }}
          >
            <option value="">Aucun modèle — toiture vierge</option>
            {(modeles || []).map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.titre || `Calepinage #${m.id}`}
              </option>
            ))}
          </select>
          {modeles !== null && modeles.length === 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="cal-nouveau-modeles-vide">
              Aucun calepinage n’est marqué modèle : marquez-en un depuis la bibliothèque.
            </p>
          ) : null}
          {modeleChoisi ? (
            <div className="space-y-1 rounded-md border border-border p-3"
              data-testid="cal-nouveau-modele-apercu">
              <LigneContexte
                libelle="Modules posés"
                valeur={modeleChoisi.layout_nb_panneaux != null
                  ? String(modeleChoisi.layout_nb_panneaux) : null}
              />
              <LigneContexte
                libelle="Empreinte du document"
                valeur={modeleChoisi.layout_hash
                  ? String(modeleChoisi.layout_hash).slice(0, 12) : null}
              />
            </div>
          ) : null}
          {erreurs.modele ? (
            <p className="text-sm text-destructive" data-testid="erreur-modele">{erreurs.modele}</p>
          ) : null}
        </div>

        <div className="space-y-1">
          <Label htmlFor="cal-nouveau-preset">Jeu de réglages société (facultatif)</Label>
          <select
            id="cal-nouveau-preset"
            className="block w-full rounded-md border border-border bg-transparent px-2 py-1.5 text-sm"
            value={presetId}
            aria-invalid={Boolean(erreurs.preset)}
            disabled={jeux === null}
            onChange={(e) => {
              setPresetId(e.target.value)
              setErreurs((avant) => ({ ...avant, preset: undefined, global: undefined }))
            }}
          >
            <option value="">Aucun jeu de réglages</option>
            {(jeux || []).map((jeu) => (
              <option key={jeu.id} value={jeu.id}>{jeu.nom}</option>
            ))}
          </select>
          {/* ACAL186 (D-ACAL-20) — avec ou sans modèle, le jeu choisi est
              MÉMORISÉ dans le calepinage (`jeuReglages`) : il ne se perd pas
              sur un calepinage vierge. */}
          <p className="text-xs text-muted-foreground" data-testid="cal-nouveau-preset-aide">
            S’applique à chaque pan que vous dessinerez.
          </p>
          {jeux !== null && jeux.length === 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="cal-nouveau-jeux-vide">
              Aucun jeu de réglages n’est enregistré pour la société.
            </p>
          ) : null}
          {erreurs.preset ? (
            <p className="text-sm text-destructive" data-testid="erreur-preset">{erreurs.preset}</p>
          ) : null}
        </div>
      </Card>

      <div className="space-y-1" data-testid="cal-nouveau-responsable">
        <Label>Responsable (facultatif)</Label>
        <AssigneePicker
          users={responsables}
          value={responsableId}
          onChange={(id) => setResponsableId(id ?? '')}
        />
        <p className="text-xs text-muted-foreground">
          {/* T4-U4-014 — sans lead (onglet Client), le serveur laisse le calepinage sans responsable (creation.py::creer_pour_client). */}
          {surLead ? 'Laissé vide, le responsable est le propriétaire du lead.' : 'Laissé vide, le calepinage reste sans responsable.'}
        </p>
      </div>

      {retrouve ? (
        <Card className="space-y-2 border-border p-3" data-testid="cal-nouveau-retrouve" role="status">
          <p className="text-sm">
            {`Le serveur a répondu trop tard, mais le calepinage a bien été créé${retrouve.reference ? ` : ${retrouve.reference}` : ''}`}
            {retrouve.titre ? ` « ${retrouve.titre} »` : ''}.
          </p>
          <Button type="button" onClick={() => navigate(`/calepinage/${retrouve.id}`)}>Ouvrir le calepinage créé</Button>
        </Card>
      ) : null}

      {/* Lot 70 — pied d'action : sous 640 px il reste collé au bas de la zone qui défile (règle en fin de
          56-coque-responsive.css) ; le contenu défile au-dessus sans être masqué. */}
      <div className="cal-nouveau-actions flex gap-2">
        {existant && surLead ? (
          <Button type="button" onClick={() => navigate(`/calepinage/${existant.id}`)}
            data-testid="cal-nouveau-ouvrir-existant">
            Ouvrir l’existant
          </Button>
        ) : null}
        {(existant && surLead) || (existantHorsVue && surLead) || retrouve ? null : (
          <Button type="submit" disabled={envoi}>
            <Plus size={16} aria-hidden="true" />
            Créer le calepinage
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => navigate('/calepinage')}>
          Annuler
        </Button>
      </div>
    </form>
  )
}
