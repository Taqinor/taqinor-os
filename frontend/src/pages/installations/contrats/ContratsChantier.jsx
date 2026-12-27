// Onglet « Contrats » de la fiche chantier : le dossier contractuel — quatre
// actes (contrat, livraison, réception, clôture) en parcours. Tout vient du
// serveur (contrat : apps/documents/contract_samples/dossier_contractuel.json) :
// états, avertissements, gestes permis, montants (chaînes décimales). L'écran
// ne recalcule rien et ne montre qu'en mots l'état de chaque acte.
import { useEffect, useState } from 'react'
import { Button, Spinner } from '../../../ui'
import documentsApi from '../../../api/documentsApi'
import { useEstDirecteur } from '../../../hooks/useHasPermission'
import { downloadBlob } from '../../../utils/downloadBlob'
import { estRefusFranchissable } from '../../../lib/passeOutre'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import ActeEtape from './ActeEtape'
import ActeEditeur from './ActeEditeur'
import Confirmation from './Confirmation'
import SignatureActeDialog from './SignatureActeDialog'
import SignaturePapierDialog from './SignaturePapierDialog'
import {
  actionPrincipale, annoncerGeste, codeErreur, detailErreur, direReponsePerdue, formaterDh, grouperParRang,
  idTitreActe,
} from './outils'

// Ce que le lien WhatsApp permet au client, dit AVANT d'ouvrir WhatsApp. ACTR46 :
// le numéro destinataire et la durée du lien sont ceux que le SERVEUR sert —
// une clé absente est tue, jamais remplacée par un nombre écrit ici.
function descriptionWhatsApp(wa) {
  const destinataire = wa.phone ? ` À : ${wa.phone}.` : ''
  const jours = Number.isFinite(wa.duree_jours)
    ? `, pendant ${wa.duree_jours} jour${wa.duree_jours > 1 ? 's' : ''}` : ''
  const suite = wa.signable
    ? ' : le client le lit, puis le signe sur son téléphone (son nom, sa signature au doigt). '
      + 'Il ne montre plus rien si l’acte est rouvert.'
    : ' ; il ne montre plus rien si l’acte est rouvert.'
  return `Rien n’est encore envoyé : vérifiez le texte, puis ouvrez WhatsApp.${destinataire} `
    + `Le lien ouvre l’acte sans compte${jours}${suite}`
}

// Dit par le dossier servi (`chantier.annule`) comme par son refus 409 `chantier_annule`.
const BANDEAU_ANNULE = 'Ce chantier est annulé : les actes non signés sont annulés, aucun geste '
  + 'n’est possible. Un acte déjà signé reste signé.'

const REFUS_PROFIL = 'Dossier contractuel non accessible avec votre profil : '
  + 'demandez-le à votre responsable.'

function nomFichier(acte, langue = 'fr') {
  const variante = acte.variante ? `-${acte.variante}` : ''
  const suffixe = langue === 'ar' ? '-ar' : ''
  return `${acte.reference}${variante}${suffixe}.pdf`
}

// ACHT1446 (rejeu lot 2 R7) — sans montants (technicien, D-CHL5-18), les deux variantes
// de la livraison sont servies sous le même titre, la même référence et la même version
// sans montant, écartée ou non : une seule carte par titre et référence. La retenue est
// l'acte non écarté le plus avancé (signé, puis émis, puis brouillon), à égalité le premier.
const AVANCEMENT = { signe: 3, emis: 2, brouillon: 1 }
const poidsActe = (a) => (a.ecarte ? 0 : 10) + (AVANCEMENT[a.statut] ?? 0)
function uneCarteParTitre(actes) {
  const retenus = new Map()
  for (const acte of actes) {
    const cle = `${acte.titre}\u0000${acte.reference}`
    const deja = retenus.get(cle)
    if (!deja || poidsActe(acte) > poidsActe(deja)) retenus.set(cle, acte)
  }
  const gardes = new Set(retenus.values())
  return actes.filter((a) => gardes.has(a))
}

// ACTR74 — un autre chantier = un onglet NEUF : ni dossier, ni dialogue, ni
// erreur du chantier précédent (la fiche le monte sans `key`).
export default function ContratsChantier(props) {
  return <OngletContrats key={props.installation?.id} {...props} />
}

function OngletContrats({
  installation, ouvrirApercu, rechargerApercu,
}) {
  const chantierId = installation?.id
  // Passe-outre du directeur (03/12/2026) : il voit les gestes qu'un statut
  // gèle ; le serveur refuse, le dialogue commun (api/axios.js) lui demande.
  const estDirecteur = useEstDirecteur()
  const [dossier, setDossier] = useState(null)
  const [etat, setEtat] = useState('chargement') // chargement | pret | erreur | refuse | annule
  const [erreurChargement, setErreurChargement] = useState('')
  const [cle, setCle] = useState(0)
  const [occupe, setOccupe] = useState(null) // id de l'acte en cours d'action
  const [erreurs, setErreurs] = useState({}) // id d'acte → detail du serveur
  const [aEmettre, setAEmettre] = useState(null)
  const [aRouvrir, setARouvrir] = useState(null)
  const [aRegenerer, setARegenerer] = useState(null)
  const [aSigner, setASigner] = useState(null)
  const [surPapier, setSurPapier] = useState(null)
  const [aModifier, setAModifier] = useState(null)
  const [langueApercu, setLangueApercu] = useState('fr') // Aperçu / Télécharger / Envoyer
  const [waApercu, setWaApercu] = useState(null) // message WhatsApp prêt à partir

  useEffect(() => {
    if (!chantierId) return undefined
    let annule = false
    documentsApi.dossierContrats(chantierId)
      .then((res) => {
        if (annule) return
        setDossier(res.data)
        setEtat('pret')
      })
      .catch(async (err) => {
        // C7 — un 403/404 est un refus du PROFIL, pas une panne : le dire en
        // mots, sans « Réessayer » (réessayer donnerait le même refus).
        const status = err?.response?.status
        if (status === 403 || status === 404) {
          if (annule) return
          setErreurChargement(REFUS_PROFIL)
          setEtat('refuse')
          return
        }
        // ACTR72 — 409 `chantier_annule` : un état, pas une panne. Le bandeau,
        // sans « Réessayer » (qui rejouerait le même refus).
        const [code, detail] = await Promise.all([codeErreur(err), detailErreur(err)])
        if (annule) return
        setErreurChargement(detail)
        setEtat(code === 'chantier_annule' ? 'annule' : 'erreur')
      })
    return () => { annule = true }
  }, [chantierId, cle])

  const recharger = () => { setCle((k) => k + 1) }
  const reessayer = () => { setEtat('chargement'); recharger() }
  // Après une réponse perdue : relire sans remplacer l'écran si la lecture rate.
  const relire = () => documentsApi.dossierContrats(chantierId, { suppressErrorToast: true })
    .then((res) => { setDossier(res.data); rechargerApercu?.(); return true })
    .catch(() => false)

  const annule = !!dossier?.chantier?.annule

  const noterErreur = (id, detail) => setErreurs((e) => ({ ...e, [id]: detail }))
  const effacerErreur = (id) => setErreurs((e) => {
    if (!(id in e)) return e
    const reste = { ...e }
    delete reste[id]
    return reste
  })

  // Un geste serveur : le refus `{detail, code}` s'affiche sur l'acte, en place.
  const executer = async (acte, appel, succes) => {
    setOccupe(acte.id)
    effacerErreur(acte.id)
    try {
      const res = await appel()
      annoncerGeste(res?.data, succes)
      recharger()
      rechargerApercu?.()
      return true
    } catch (err) {
      // APOD12 — « Annuler » au dialogue du passe-outre : un choix, pas un refus à afficher.
      if (estRefusFranchissable(err)) return false
      if (!err?.response) {
        noterErreur(acte.id, await direReponsePerdue(relire))
        return false
      }
      noterErreur(acte.id, await detailErreur(err))
      // ACTR73 — un refus d'ÉTAT (409 : acte rouvert ou émis ailleurs) : les
      // gestes affichés sont périmés. Le dossier est relu, le refus reste.
      if (err?.response?.status === 409) recharger()
      return false
    } finally {
      setOccupe(null)
    }
  }

  const apercu = (acte, langue = langueApercu) => {
    if (ouvrirApercu) {
      // La référence de l'ACTE (CTR-… / LIV-…) accompagne le titre : l'en-tête de
      // l'aperçu y ajoute celle du chantier.
      ouvrirApercu(`${acte.titre} — ${acte.reference}${acte.statut === 'brouillon' ? ' (brouillon — mention PROJET)' : ''}`, nomFichier(acte, langue), () => documentsApi.pdfActe(acte.id, langue))
      return
    }
    telecharger(acte, langue)
  }

  const telecharger = async (acte, langue = langueApercu) => {
    setOccupe(acte.id)
    effacerErreur(acte.id)
    try {
      const res = await documentsApi.pdfActe(acte.id, langue)
      downloadBlob(res.data, nomFichier(acte, langue))
    } catch (err) {
      noterErreur(acte.id, await detailErreur(err))
    } finally {
      setOccupe(null)
    }
  }

  // Envoyer par WhatsApp : le serveur prépare le message et le lien public de
  // l'acte (langue des documents choisie) ; rien ne part avant « Ouvrir
  // WhatsApp ». `signable` (serveur) : le client peut signer depuis ce lien.
  const preparerWhatsApp = async (acte) => {
    setOccupe(acte.id)
    effacerErreur(acte.id)
    try {
      const { data } = await documentsApi.whatsappActe(acte.id, langueApercu)
      setWaApercu({
        reference: acte.reference, message: data?.message ?? '',
        url: data?.url ?? '', wa_url: data?.wa_url ?? '',
        signable: !!data?.signable,
        phone: data?.phone ?? '', duree_jours: data?.duree_jours,
        client_oppose: data?.client_oppose === true,
      })
    } catch (err) {
      noterErreur(acte.id, await detailErreur(err))
    } finally {
      setOccupe(null)
    }
  }

  // Ouverture dans le geste même du clic (Safari iOS bloque un window.open
  // lancé après une attente).
  const ouvrirWhatsApp = () => {
    if (waApercu?.wa_url) window.open(waApercu.wa_url, '_blank', 'noopener')
    setWaApercu(null)
  }

  const surAction = (nom, acte) => {
    effacerErreur(acte.id)
    // Acte SIGNÉ (seul le Directeur voit ces gestes) : la requête part
    // directement — le dialogue commun du passe-outre annonce ce qu'elle fait.
    const signe = acte.statut === 'signe'
    if (nom === 'apercu') apercu(acte)
    else if (nom === 'telecharger') telecharger(acte)
    else if (nom === 'whatsapp') preparerWhatsApp(acte)
    else if (nom === 'modifier') setAModifier(acte)
    else if (nom === 'emettre') setAEmettre(acte)
    else if (nom === 'signer') setASigner(acte)
    else if (nom === 'papier') setSurPapier(acte)
    else if (nom === 'rouvrir' && signe) executer(acte, () => documentsApi.rouvrirActe(acte.id), 'Acte rouvert : il redevient un brouillon à faire signer.')
    else if (nom === 'regenerer' && signe) executer(acte, () => documentsApi.regenererActe(acte.id), 'Acte régénéré : nouvelle version émise, à faire signer.')
    else if (nom === 'rouvrir') setARouvrir(acte)
    else if (nom === 'regenerer') setARegenerer(acte)
  }

  const confirmerRegeneration = async () => {
    const acte = aRegenerer
    setARegenerer(null)
    if (acte) {
      await executer(acte, () => documentsApi.regenererActe(acte.id), 'Acte régénéré : nouvelle version émise.')
    }
  }

  const confirmerReouverture = async () => {
    const acte = aRouvrir
    setARouvrir(null)
    if (acte) {
      await executer(acte, () => documentsApi.rouvrirActe(acte.id), 'Acte rouvert : il redevient un brouillon.')
    }
  }

  const confirmerEmission = async () => {
    const acte = aEmettre
    setAEmettre(null)
    if (acte) await executer(acte, () => documentsApi.emettreActe(acte.id), 'Acte émis.')
  }

  if (etat === 'chargement') {
    return (
      <div className="contrats-chantier">
        <p className="contrats-chantier__chargement" role="status">
          <Spinner /> Chargement du dossier contractuel…
        </p>
      </div>
    )
  }

  if (etat === 'refuse') {
    return (
      <div className="contrats-chantier">
        <p className="contrats-chantier__refus" role="status">{erreurChargement}</p>
      </div>
    )
  }

  if (etat === 'annule') {
    return (
      <div className="contrats-chantier">
        <p className="contrats-chantier__bandeau" role="status">{BANDEAU_ANNULE}</p>
      </div>
    )
  }

  if (etat === 'erreur') {
    return (
      <div className="contrats-chantier">
        <div className="contrats-chantier__refus" role="alert">
          <p>{erreurChargement}</p>
          <Button size="sm" variant="outline" className="contrats-acte__bouton" onClick={reessayer}>
            Réessayer
          </Button>
        </div>
      </div>
    )
  }

  const etapes = grouperParRang(dossier.actes)
  const sansDevis = !dossier.chantier.devis_id
  const prochaine = dossier.prochaine_action
  const acteProchain = prochaine
    ? dossier.actes.find((a) => a.id === prochaine.acte_id)
    : null
  // D-ACAL-165 : un acte à montants non lisible (`lisible: false`) n'offre ni
  // geste principal ni choix de langue des documents (aucun aperçu possible).
  const gestePrincipal = acteProchain && acteProchain.lisible !== false
    ? actionPrincipale(acteProchain) : null
  const unActeLisible = dossier.actes.some((a) => a.lisible !== false)
  // Rejeu N1 : sans le droit des prix de vente (technicien), le serveur sert
  // les montants à null alors qu'un devis existe — aucun chiffre affiché,
  // pas même « à préciser ».
  const montantsServis = sansDevis || dossier.prix_ttc != null

  return (
    <div className="contrats-chantier">
      {annule && (
        <p className="contrats-chantier__bandeau" role="status">{BANDEAU_ANNULE}</p>
      )}
      {sansDevis && !annule && (
        <p className="contrats-chantier__bandeau" role="status">
          Ce chantier n’a pas de devis accepté : le prix et l’échéancier sont à préciser.
        </p>
      )}

      <section className="contrats-chantier__resume" aria-label="Situation du prix">
        {montantsServis && (
        <dl className="contrats-chantier__chiffres">
          <div>
            <dt>Prix</dt>
            <dd>{formaterDh(dossier.prix_ttc)}</dd>
          </div>
          <div>
            <dt>Réglé</dt>
            <dd>{formaterDh(dossier.regle_ttc)}</dd>
          </div>
          <div>
            <dt>Reste</dt>
            <dd>{formaterDh(dossier.reste_ttc)}</dd>
          </div>
        </dl>
        )}
        <p className="contrats-chantier__client">{dossier.client}</p>
        {unActeLisible && (
        <div className="contrats-chantier__langue" role="group" aria-label="Langue des documents">
          <span>Documents :</span>
          {[['fr', 'Français'], ['ar', 'العربية']].map(([code, libelle]) => (
            <Button
              key={code}
              size="sm"
              variant={langueApercu === code ? 'default' : 'outline'}
              className="contrats-acte__bouton"
              aria-pressed={langueApercu === code}
              lang={code}
              onClick={() => setLangueApercu(code)}
            >
              {libelle}
            </Button>
          ))}
        </div>
        )}
        {prochaine && !annule && acteProchain && acteProchain.lisible === false && (
          <p className="contrats-chantier__prochaine">Le contrat est suivi par le bureau.</p>
        )}
        {prochaine && !annule && !(acteProchain && acteProchain.lisible === false) && (
          <div className="contrats-chantier__prochaine">
            <p>
              <strong>Prochaine action :</strong> {prochaine.libelle}
            </p>
            {acteProchain && gestePrincipal && (
              <Button
                className="contrats-acte__bouton"
                disabled={occupe === acteProchain.id}
                aria-describedby={idTitreActe(acteProchain)}
                onClick={() => surAction(gestePrincipal, acteProchain)}
              >
                {gestePrincipal === 'emettre' ? 'Émettre cet acte' : 'Faire signer sur place'}
              </Button>
            )}
          </div>
        )}
        {!prochaine && !annule && (
          <p className="contrats-chantier__prochaine">Tout le dossier contractuel est à jour.</p>
        )}
      </section>

      <ol className="contrats-parcours">
        {etapes.map((etape) => {
          const variantes = etape.actes.length > 1
          const fait = etape.actes.some((a) => a.statut === 'signe'
            || (a.statut === 'emis' && a.type === 'cloture_garanties'))
          const enCours = !fait && acteProchain?.rang === etape.rang
          return (
            <li
              key={etape.rang}
              className="contrats-parcours__etape"
              data-etat={fait ? 'fait' : (enCours ? 'en-cours' : 'a-venir')}
            >
              <span className="contrats-parcours__numero" aria-hidden="true">{etape.rang}</span>
              <div className="contrats-parcours__corps">
                <p className="contrats-parcours__rang">Étape {etape.rang} sur {etapes.length}</p>
                <div
                  className={variantes ? 'contrats-parcours__variantes' : 'contrats-parcours__seul'}
                >
                  {(montantsServis ? etape.actes : uneCarteParTitre(etape.actes)).map((acte) => (
                    <ActeEtape
                      key={acte.id}
                      acte={acte}
                      occupe={occupe === acte.id}
                      erreur={erreurs[acte.id]}
                      onAction={surAction}
                      enVariante={variantes}
                      estDirecteur={estDirecteur}
                    />
                  ))}
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      <Confirmation
        open={!!aEmettre}
        titre={`Émettre « ${aEmettre?.titre} » ?`}
        description="Émettre fige le texte et le PDF. Tant que l’acte n’est pas signé, vous pourrez le rouvrir ; il repartira alors en version suivante."
        enfants={aEmettre?.avertissements?.length > 0 && (
          <ul className="contrats-acte__avertissements" aria-label="À savoir avant d’émettre">
            {aEmettre.avertissements.map((a) => <li key={a}>{a}</li>)}
          </ul>
        )}
        libelleConfirmer="Émettre l’acte"
        destructif={false}
        onRester={() => setAEmettre(null)}
        onConfirmer={confirmerEmission}
      />

      <Confirmation
        open={!!aRouvrir}
        titre={`Rouvrir « ${aRouvrir?.titre} » ?`}
        description="Rouvrir dégèle le document émis : il redevient un brouillon modifiable, et repartira en version suivante à la prochaine émission. Le client ne le verra plus tel qu’il est."
        libelleConfirmer="Rouvrir l’acte"
        onRester={() => setARouvrir(null)}
        onConfirmer={confirmerReouverture}
      />

      <Confirmation
        open={!!aRegenerer}
        titre={`Régénérer « ${aRegenerer?.titre} » ?`}
        description="Le document émis est refait avec les textes et les données d’aujourd’hui, puis émis de nouveau en version suivante. La version actuelle est remplacée, y compris pour le client. Vos personnalisations sont gardées."
        libelleConfirmer="Régénérer l’acte"
        destructif={false}
        onRester={() => setARegenerer(null)}
        onConfirmer={confirmerRegeneration}
      />

      <ApercuWhatsAppDialog
        apercu={waApercu}
        titre={<>{waApercu?.signable ? 'Faire signer' : 'Envoyer'} par WhatsApp — {waApercu?.reference}</>}
        description={waApercu && (
          <>
            {descriptionWhatsApp(waApercu)}
            {/* ACTR47 (D-ACTR-12) — l'envoi reste permis : l'agent est averti. */}
            {waApercu.client_oppose && (
              <span role="alert" className="contrats-acte__erreur mt-2 block">
                Ce client a demandé à ne plus être contacté : n’envoyez que ce document contractuel.
              </span>
            )}
          </>
        )}
        onFermer={() => setWaApercu(null)}
        onOuvrir={ouvrirWhatsApp}
      />

      {aSigner && (
        <SignatureActeDialog
          open
          acte={aSigner}
          onOpenChange={(o) => { if (!o) setASigner(null) }}
          onConflit={recharger}
          onPerte={relire}
          onSigned={() => { setASigner(null); recharger(); rechargerApercu?.() }}
        />
      )}
      {surPapier && (
        <SignaturePapierDialog
          open
          acte={surPapier}
          onOpenChange={(o) => { if (!o) setSurPapier(null) }}
          onConflit={recharger}
          onPerte={relire}
          onDone={() => { setSurPapier(null); recharger(); rechargerApercu?.() }}
        />
      )}
      {aModifier && (
        <ActeEditeur
          open
          acteId={aModifier.id}
          onOpenChange={(o) => { if (!o) setAModifier(null) }}
          onPerte={relire}
          onSaved={(detail) => {
            // ACTR77 — l'aperçu s'intitule avec l'état RENDU par l'enregistrement.
            setAModifier((a) => (a ? { ...a, ...detail } : a))
            recharger(); rechargerApercu?.()
          }}
          onApercu={(langue) => apercu(aModifier, langue)}
          estDirecteur={estDirecteur}
        />
      )}
    </div>
  )
}
