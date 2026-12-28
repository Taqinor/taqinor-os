import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ventesApi from '../../api/ventesApi'
import calepinageApi from '../../api/calepinageApi'
import { ECRITURE_LENTE, relireApresEcriture } from '../calepinage/delaiReseau'
import AnnonceVersion2 from '../calepinage/AnnonceVersion2'
import EcartsDevis from '../calepinage/commun/EcartsDevis'
import { ApercuResync } from '../calepinage/BoutonDevis'
import useVersion2AConfirmer from '../calepinage/useVersion2AConfirmer'

/* ============================================================================
   CAL40 — LE CALEPINAGE QUI PILOTE CE DEVIS, sur la fiche devis.
   ----------------------------------------------------------------------------
   CONSTAT : le lien n'était visible dans AUCUN sens. Un commercial ouvrant un
   devis ne savait pas quel calepinage l'a produit — alors que c'est LUI qui
   porte les versions, les variantes et la planche.

   LE BADGE EST CALCULÉ PAR LE SERVEUR, JAMAIS ICI. `a_jour` vient de
   `apps.ventes.selectors.calepinage_du_devis` (CAL28), qui COMPARE LES DEUX
   EMPREINTES (`layout_hash` du devis et du calepinage) — jamais un recalcul de
   géométrie à l'écran, exactement comme `layout_stale` sur la page client.
   Ses TROIS états sont rendus tels quels :
     * `true`  → « à jour » ;
     * `false` → « à rejouer » ;
     * `null`  → INCONNU (une empreinte manque d'un côté) — on n'affiche alors
       AUCUN badge. Déclarer « à rejouer » ce qu'on n'a pas mesuré serait une
       alerte inventée, et c'est précisément ce que le sélecteur refuse de
       faire côté serveur.

   DISCIPLINE DU NULL (patron CAL213 `CalepinageRetenuCard`) : pas de
   calepinage ⇒ le bloc DISPARAÎT. Jamais un bloc vide, jamais un tiret qui
   laisserait croire à une donnée manquante.

   ÉTAT DU SERVEUR : le détail devis publie la clé `calepinage` (méthode
   `get_calepinage` du sérialiseur ventes, qui lit le sélecteur
   `calepinage_du_devis`, CAL28). Elle est `null` sans calepinage lié, et le
   bloc reste alors invisible.

   LOT 53 — LE BANDEAU « LA CONCEPTION A CHANGÉ ». Sur un BROUILLON (prop
   `statut`) que le serveur dit non à jour (`a_jour: false`), le bloc dit EN
   CLAIR pourquoi — la phrase `ecart` du serveur (nombre de panneaux, ou
   production) — et offre « Resynchroniser » : LA resynchronisation de l'écran
   Résultats (`sync-devis`), avec la sélection de surfaces que le devis chiffre
   déjà (jamais élargie en silence). Envoyé, accepté, refusé ou expiré : aucun
   bandeau, rien n'est proposé — un devis parti n'est jamais réécrit ici.
   Un brouillon qui chiffre VOLONTAIREMENT une partie des panneaux est à jour :
   sa phrase `ecart` se lit seule, sans « à rejouer » ni bouton (rien à changer).
   ========================================================================== */

const RESYNC_FAITE = 'Le devis a été resynchronisé sur sa conception.'
const RESYNC_INCHANGEE = 'Rien n’a été réécrit : le devis porte déjà cette conception.'
const RESYNC_REFUSEE = 'La resynchronisation n’a pas abouti. Ouvrez le calepinage pour la relancer.'

const VARIANTE_NON_LIEE = 'Ce devis est une autre version d’un devis calepiné : il n’est pas lié à ce calepinage, '
  + 'qui ne le met pas à jour. Pour changer ses panneaux, modifiez ses lignes ici.'

/** La sélection de surfaces que le devis chiffre déjà (absente ⇒ tout le calepinage). */
function selectionDuDevis(devis) {
  const choix = devis?.roof_layout?.choixConception?.surfacesChiffrees
  return Array.isArray(choix) ? { surfaces_chiffrees: choix } : {}
}

export default function BlocCalepinageDevis({ devisId, statut, onResynchronise }) {
  const [devis, setDevis] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)

  const [devisEnEcart, setDevisEnEcart] = useState(null)
  const [apercu, setApercu] = useState(null)
  const [demande, setDemande] = useState(null) // P98-03 — le 409 `choix_article` : une question, jamais une erreur
  const [origine, setOrigine] = useState(null) // P98-13 — le calepinage du devis dont celui-ci dérive

  const lire = useCallback(() => Promise.resolve(ventesApi.getDevisById(devisId))
    .then((r) => r?.data ?? null)
    .catch(() => null), [devisId])

  useEffect(() => {
    if (!devisId) return undefined
    let vivant = true
    lire().then((donnees) => { if (vivant) setDevis(donnees) })
    return () => { vivant = false }
  }, [devisId, lire])

  const calepinage = devis?.calepinage ?? null
  const parent = devis && !calepinage ? devis.version_parent ?? null : null
  useEffect(() => {
    if (parent == null) return undefined
    let vivant = true
    Promise.resolve(ventesApi.getDevisById(parent)).then(
      (r) => { if (vivant) setOrigine({ parent, calepinage: r?.data?.calepinage ?? null }) },
      () => {}, // rien n'est affirmé sans lecture
    )
    return () => { vivant = false }
  }, [parent])
  // Lot 69 (D-ACAL-73) — un devis devenu ENVOYÉ depuis la lecture : le serveur n'écrit rien et annonce la version 2.
  const version = useVersion2AConfirmer({
    calepinageId: calepinage?.id,
    onCreee: () => { lire().then((d) => setDevis(d)); onResynchronise?.() },
  })
  if (!calepinage?.id) {
    const autre = parent != null && origine?.parent === parent ? origine.calepinage : null
    if (!autre?.id) return null
    return (
      <div className="border-t border-border pt-4" data-testid="cal-bloc-calepinage-devis">
        <p className="text-sm text-foreground" role="status" data-testid="cal-devis-variante-non-liee">{VARIANTE_NON_LIEE}</p>
        <Link to={`/calepinage/${autre.id}`} className="mt-1 inline-block text-sm font-medium underline-offset-4 hover:underline">
          Ouvrir le calepinage
        </Link>
      </div>
    )
  }

  // P98-03 — un matériel différent attend un choix : le devis n'est pas « à jour ».
  const enEcart = devisEnEcart != null && String(devisEnEcart) === String(devisId)
  const aJour = enEcart && calepinage.a_jour === true ? null : calepinage.a_jour
  const bandeau = aJour === false && statut === 'brouillon'
  const pompage = devis?.mode_installation === 'agricole'

  const demanderLeChoix = (refus) => {
    if (refus?.code !== 'choix_article') return false
    setDemande((avant) => ({ n: (avant?.n ?? 0) + 1, detail: refus.detail }))
    return true
  }

  const resynchroniser = async () => {
    setEnCours(true)
    setRetour(null)
    setDemande(null)
    try {
      // Rejeu 24 — l'écriture du devis peut dépasser 20 s : le délai des écritures lourdes de l'atelier (60 s).
      const corps = selectionDuDevis(devis)
      const res = await calepinageApi.calepinages.syncDevis(calepinage.id, corps, ECRITURE_LENTE)
      const relu = await lire()
      setDevis(relu)
      // Rien d'écrit alors que le devis relu n'est toujours pas à jour (câble DC, production) : l'aperçu montre
      // ce qui change et se confirme.
      if (res?.data?.inchange && relu?.calepinage?.a_jour === false) {
        await apercevoir({ ecartRelu: true })
        return
      }
      setRetour(res?.data?.inchange ? RESYNC_INCHANGEE : RESYNC_FAITE)
      onResynchronise?.()
    } catch (err) {
      if (demanderLeChoix(err?.response?.data)) return
      // 409 `version_a_confirmer` : une annonce à confirmer, jamais une erreur ni une relecture.
      if (await version.annoncer(err, selectionDuDevis(devis))) return
      // Rejeu 24 — le serveur a pu écrire le devis sans que la réponse arrive : relu AVANT toute phrase d'échec
      // (plusieurs fois sans réponse, une fois après un refus servi) ; à jour ⇒ réussite, l'éditeur recharge.
      const relu = await relireApresEcriture(lire, (d) => d?.calepinage?.a_jour === true,
        err?.response ? { essais: 1 } : undefined)
      if (relu) {
        setDevis(relu)
        setRetour(RESYNC_FAITE)
        onResynchronise?.()
      } else setRetour(RESYNC_REFUSEE)
    } finally {
      setEnCours(false)
    }
  }

  const relireDevis = async () => { setDevis(await lire()); onResynchronise?.() }

  // P98-03 — la mise à jour relancée après le choix : l'aperçu d'abord, rien n'est écrit sans confirmation.
  // `ecartRelu` : le devis vient d'être relu « pas à jour » ; un aperçu vide ne permet pas de dire le contraire.
  const apercevoir = async ({ ecartRelu = false } = {}) => {
    setEnCours(true)
    setRetour(null)
    setDemande(null)
    try {
      const choix = selectionDuDevis(devis).surfaces_chiffrees
      const res = await calepinageApi.calepinages.apercuResync(calepinage.id,
        { ...(choix ? { params: { surfaces: choix.join(',') } } : {}), suppressErrorToast: true })
      if (demanderLeChoix(res?.data?.refus_confirmation)) return
      if (res?.data?.inchange) setRetour(ecartRelu ? RESYNC_REFUSEE : RESYNC_INCHANGEE)
      else setApercu(res?.data ?? null)
    } catch {
      setRetour(RESYNC_REFUSEE)
    } finally {
      setEnCours(false)
    }
  }

  const confirmer = async () => {
    setEnCours(true)
    try {
      const res = await calepinageApi.calepinages.syncDevis(calepinage.id,
        { ...selectionDuDevis(devis), apercu_confirme: true, jeton_apercu: apercu.jeton }, ECRITURE_LENTE)
      setRetour(res?.data?.inchange ? RESYNC_INCHANGEE : RESYNC_FAITE)
      await relireDevis()
    } catch (err) {
      if (!demanderLeChoix(err?.response?.data)) setRetour(err?.response?.data?.detail || RESYNC_REFUSEE)
    } finally {
      setApercu(null)
      setEnCours(false)
    }
  }

  // « Garder le devis » a changé le calepinage : le devis est relu, puis la mise à jour est relancée dans les deux cas.
  const apresLeChoix = async (garde, { mettreAJour = true } = {}) => {
    if (Object.values(garde).includes('devis')) await relireDevis()
    if (mettreAJour) await apercevoir() // D-ACAL-322 — une pompe ou un variateur gardés n'écrivent pas le devis
  }

  return (
    <div className="border-t border-border pt-4" data-testid="cal-bloc-calepinage-devis">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-foreground">
          Calepinage de ce devis
        </p>
        {/* Le badge n'apparaît QUE si le serveur a tranché (true/false). */}
        {aJour === true && (
          <span className="text-sm font-medium text-emerald-600"
            data-testid="cal-badge-a-jour">à jour</span>
        )}
        {aJour === false && (
          <span className="text-sm font-medium text-destructive"
            data-testid="cal-badge-a-rejouer">à rejouer</span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {calepinage.titre || calepinage.reference || 'Calepinage sans titre'}
      </p>
      <Link
        to={`/calepinage/${calepinage.id}`}
        className="mt-1 inline-block text-sm font-medium underline-offset-4 hover:underline"
      >
        Ouvrir le calepinage
      </Link>
      {bandeau && (
        <div role="status" data-testid="devis-bandeau-conception-changee"
          className="mt-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          <p>{calepinage.ecart || 'La conception a changé depuis ce devis.'}</p>
          {/* P99-15 — devis de pompage : l'aperçu avant → après d'abord, rien n'est écrit sans confirmation. */}
          <button type="button" onClick={pompage ? apercevoir : resynchroniser} disabled={enCours || enEcart}
            className="mt-2 rounded-md border border-border bg-background px-3 py-1 text-sm font-medium text-foreground">
            {pompage ? 'Mettre à jour le devis' : 'Resynchroniser'}
          </button>
        </div>
      )}
      {calepinage.a_jour === true && statut === 'brouillon' && calepinage.ecart && (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="cal-devis-partiel">{calepinage.ecart}</p>
      )}
      {statut === 'brouillon' && !apercu && (
        <div className="mt-2">
          <EcartsDevis calepinageId={calepinage.id} signature={calepinage.layout_hash ?? ''} desactive={enCours}
            demande={demande} dejaDit={calepinage.ecart ?? ''} onDifferences={setDevisEnEcart} onChoisi={apresLeChoix} />
        </div>
      )}
      {apercu && (
        <div className="mt-2">
          <ApercuResync apercu={apercu} enCours={enCours} onConfirmer={confirmer} onAnnuler={() => setApercu(null)}
            calepinageId={calepinage.id} />
        </div>
      )}
      {/* ACAL2148 — l'économie « avec batterie » de ce devis vient de son propre calcul : la phrase du serveur. */}
      {calepinage.origine_batterie && (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="cal-devis-origine-batterie">{calepinage.origine_batterie}</p>
      )}
      {retour && <p className="mt-1 text-sm text-muted-foreground" role="status">{retour}</p>}
      <AnnonceVersion2 version={version} />
    </div>
  )
}
