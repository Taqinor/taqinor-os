import { useEffect, useMemo, useRef } from 'react'
import crmApi from '../../api/crmApi'
import { unwrapList } from '../../api/resource'
import { Combobox } from '../../ui'
import { messageRefus } from './commun/refusServeur'

/* ============================================================================
   ACAL181 — LE SÉLECTEUR LEAD / CLIENT PARTAGÉ.
   ----------------------------------------------------------------------------
   Extrait des deux Combobox de `CalepinageNouveau.jsx` : un seul composant,
   réutilisé par la fiche (changer le rattachement) et, ensuite, par l'écran de
   création. La recherche part au SERVEUR à chaque saisie (jamais une liste
   pré-chargée filtrée ici : un lead d'une autre société n'apparaît donc
   jamais). Le composant ne décide de rien : il rend l'identifiant choisi à
   `onChange(id, ligne)` et laisse l'appelant écrire — et relire.

   Props :
     genre    'lead' | 'client'
     valeur   identifiant courant (ou '' / null)
     libelle  libellé à afficher pour `valeur` tant qu'aucune recherche n'a eu
              lieu (le nom servi par le détail) ; sans lui l'identifiant seul
              serait connu et le champ afficherait le placeholder.
     onChange (id | null, ligneServeur | null) => void
   ========================================================================== */

const VIDE_CLIENTS = 'Aucun de vos clients ne correspond (vos clients : ceux que vous avez créés ou liés à vos leads et devis). Vérifiez l’orthographe, ou créez le client dans CRM › Clients.'

const nomComplet = (ligne, repli) =>
  [ligne.nom, ligne.prenom].filter(Boolean).join(' ') || repli

export default function SelecteurRattachement({
  genre,
  valeur = null,
  libelle = '',
  onChange,
  onSearch: rechercheExterne,
  disabled = false,
  invalid = false,
  id,
  placeholder,
}) {
  const surLead = genre === 'lead'
  const lignes = useRef([])

  // Lot 97 — la recherche du parent est lue par une référence : une fonction neuve à chaque rendu du parent ne change
  // pas `chercher`, et la liste ouverte ne relance pas sa recherche (elle retombait sur « Chargement… »).
  const externe = useRef(rechercheExterne)
  useEffect(() => { externe.current = rechercheExterne })
  const aExterne = Boolean(rechercheExterne)
  const chercher = useMemo(() => (aExterne ? (q) => externe.current(q) : async (q) => {
    // D-ACAL-228 — jamais « status code 403 » à l'écran : le Combobox affiche `error.message`, donc on le remplace
    // par une phrase qui dit ce qui ne va pas et quoi faire.
    let res
    try {
      res = surLead
        ? await crmApi.getLeads({ search: q, page_size: 20 })
        : await crmApi.searchClients(q)
    } catch (e) {
      if (e?.response?.status === 403) {
        throw new Error(surLead
          ? 'Votre rôle ne permet pas de chercher un lead : demandez à un responsable de créer le calepinage.'
          : 'Votre rôle ne permet pas de chercher un client : demandez à un responsable de créer le calepinage.')
      }
      throw new Error(messageRefus(e, 'La recherche n’a pas abouti : réessayez.'))
    }
    // T4-V1-011 — `clients/search/` est la recherche d'ENTREPRISE (clients, fournisseurs, leads) : seul un client
    // peut être rattaché comme client (l'id d'un lead ou d'un fournisseur n'est pas celui d'un client).
    const trouvees = unwrapList(res).filter((l) => surLead || !l.source || l.source === 'client')
    lignes.current = trouvees
    return trouvees.map((l) => ({
      value: String(l.id),
      label: nomComplet(l, `${surLead ? 'Lead' : 'Client'} ${l.id}`),
      description: (surLead ? l.ville : l.adresse) || undefined,
    }))
  }), [aExterne, surLead])

  const options = useMemo(() => (
    valeur && libelle ? [{ value: String(valeur), label: libelle }] : []
  ), [valeur, libelle])

  return (
    <Combobox
      id={id}
      value={valeur ? String(valeur) : null}
      options={options}
      onSearch={chercher}
      onChange={(v) => onChange?.(
        v ?? null,
        lignes.current.find((l) => String(l.id) === String(v)) || null,
      )}
      disabled={disabled}
      invalid={invalid}
      aria-label={surLead ? 'Lead rattaché au calepinage' : 'Client rattaché au calepinage'}
      // T4-V1-011 — la recherche suit la portée du rôle : la phrase dit ce qu'elle couvre et quoi faire.
      emptyText={surLead ? undefined : VIDE_CLIENTS}
      placeholder={placeholder
        || (surLead ? 'Rechercher un lead…' : 'Rechercher un client…')}
    />
  )
}
