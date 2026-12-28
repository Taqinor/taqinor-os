import { SolDecor } from './DecorClient'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import crmApi from '../../../api/crmApi'
import ventesApi from '../../../api/ventesApi'
import { frenchError } from '../../../lib/frenchError'
import { toastWarning } from '../../../lib/toast'
import usePeutGenererDevis from '../usePeutGenererDevis'
import { Icone } from '../atelier/coque/primitives'
import { DEPUIS_RELEVE } from './vueClient.helpers'

/* ============================================================================
   « MONTRER AU CLIENT » — LES PIÈCES PARTAGÉES de la vue 3D (l'atelier en mode
   présentation, `HabillageClient`) et de son repli 2D (`VueClient2D`).
   CHIFFRES : document enregistré + résultat publié seulement (vueClient.helpers) ;
   jamais un montant. PARTAGE (D-ACAL-191) : « Envoyer le lien » ouvre WhatsApp avec le lien de la PAGE CLIENT du
   DEVIS LIÉ (`whatsapp-preview` : lien servi, contact gardé, statut du devis inchangé), prêt à envoyer — rien ne part
   seul ; sans devis lié ou lead opposé, grisé avec sa raison ; aucune porte publique neuve (D-ACAL-69).
   Deux dispositions, mêmes pièces : le téléphone (390 px, feuille du bas) et le BUREAU
   (≥ 1024 px, maquette Presentation : scène plein écran, carte héros à droite, barre du soleil en bas).
   ========================================================================== */

const RAISON_SANS_DEVIS = 'Aucun devis n’est lié à ce calepinage : le lien de la page client se crée avec le devis.'
const RAISON_LECTURE = 'Recherche du devis lié…'
// L93J (ACAL1314) — le serveur met plusieurs secondes à rendre le lien : le bouton grisé le dit, il ne se tait plus.
const RAISON_EN_COURS = 'Le lien WhatsApp se prépare.'
const RAISON_ECHEC = 'Le lien de la page client n’a pas pu être préparé. Réessayez.'
// `share-link` est réservé aux responsables (IsResponsableOrAdmin) : un 403 le dit simplement, sans « Réessayez ».
const RAISON_DROITS = 'L’envoi du lien au client est réservé aux responsables.'
// L93 (H4) — le client regarde cet écran : un refus du serveur n'y montre que ces mots ; son motif attend le vendeur dans l'atelier.
const RAISON_NON_PARTI = 'Le lien n’est pas parti : revenez à l’atelier.'
const RAISON_OMBRAGE = 'l’ombrage date d’avant un changement de panneaux. Relancez-le à l’étape Panneaux, puis renvoyez le lien.'
// Les motifs de la garde de contact du serveur (`MOTIF_CONTACT_REFUSE`, `MOTIF_LEAD_PERDU_ARCHIVE`), dits AVANT le geste.
const RAISON_OPPOSE = 'Contact refusé : la personne a demandé à ne plus être contactée.'
const RAISON_PERDU_ARCHIVE = 'Envoi refusé : le lead de ce devis est perdu ou archivé.'

/** ACAL1314 — la raison d'un bouton grisé AVANT tout geste, en trois mots dans le bouton : la phrase entière (lecteur d'écran et
 *  info-bulle) prenait deux lignes sous le pied, remontait la feuille de 47 px au téléphone et couvrait le soleil au bureau. */
const RAISON_COURTE = {
  [RAISON_LECTURE]: 'Recherche du devis…',
  [RAISON_SANS_DEVIS]: 'Aucun devis lié',
  [RAISON_OPPOSE]: 'Contact refusé',
  [RAISON_PERDU_ARCHIVE]: 'Lead perdu ou archivé',
  [RAISON_NON_PARTI]: 'Lien non parti',
  [RAISON_EN_COURS]: 'Préparation du lien…',
}

/** Le toit enregistré vu de dessus (pans + modules du document). */
/* L93 (ACAL1836) — `fond` : les tuiles de la vue du ciel, posées en mètres dans le repère du plan (relevé seulement) ; le toit n'est alors que
   son contour doré et ses poignées, comme la maquette Telephone. `onFondPerdu` : une tuile manque, l'hôte revient au schéma. */
export function PlanDessus({ plan, fond = null, onFondPerdu, sommets = Boolean(fond) }) {
  const marge = 2
  const larg = plan.maxX - plan.minX + 2 * marge
  const haut = plan.maxY - plan.minY + 2 * marge
  const pt = (p) => `${(p.x - plan.minX + marge).toFixed(2)},${(plan.maxY - p.y + marge).toFixed(2)}`
  return (
    <>
    <svg className="cal-client-plan" data-fond={fond ? 'ciel' : undefined} viewBox={`0 0 ${larg.toFixed(2)} ${haut.toFixed(2)}`}
      preserveAspectRatio="xMidYMid meet" role="img" data-testid="client-plan"
      aria-label={`Le toit vu de dessus : ${plan.pans.length} pan${plan.pans.length > 1 ? 's' : ''}${plan.sansModules ? '' : `, ${plan.modules.length} panneau${plan.modules.length > 1 ? 'x' : ''} dessiné${plan.modules.length > 1 ? 's' : ''}`}`}>
      {fond?.map((t) => <image key={t.url} href={t.url} preserveAspectRatio="none" onError={onFondPerdu}
        x={(t.x - plan.minX + marge).toFixed(3)} y={(plan.maxY - t.y + marge).toFixed(3)} width={t.largeur.toFixed(3)} height={t.hauteur.toFixed(3)} />)}
      {plan.pans.map((pan, i) => <polygon key={`p${i}`} className="cal-client-pan" points={pan.map(pt).join(' ')} />)}
      {!fond && plan.modules.map((q, i) => <polygon key={`m${i}`} className="cal-client-module" points={q.map(pt).join(' ')} />)}
      {sommets && plan.pans.flat().map((p, i) => <circle key={`c${i}`} className="cal-client-poignee" cx={(p.x - plan.minX + marge).toFixed(2)} cy={(plan.maxY - p.y + marge).toFixed(2)} r={larg / 50} />)}
    </svg>
    {plan.motifs?.length > 0 && (<p className="cal-client-plan-motif" data-testid="client-plan-motif">{`${plan.motifs.join(' ; ')}.`.replace(/^./, (c) => c.toUpperCase())}</p>)}
    </>
  )
}

/** ACAL1837 — l'attente de la 3D, présentable : un ciel et la silhouette d'une maison (aucune donnée, aucun plan technique).
 *  Le plan dessus reste pour l'échec de la 3D et pour un navigateur sans WebGL. */
export function AttenteScene() {
  return (
    <div className="cal-client-attente" data-testid="client-attente" aria-hidden="true">
      {/* L92M (M4) — le ciel et les collines du décor, d'un bord à l'autre : dessinées avec la maison, elles s'arrêtaient net au bureau. */}
      <SolDecor testid="client-attente-sol" />
      <svg className="cal-client-attente-dessin" viewBox="68 58 184 120" preserveAspectRatio="xMidYMax meet" focusable="false">
        <path className="cal-client-attente-maison" d="M88 176V116h144v60z" />
        <path className="cal-client-attente-toit" d="M72 118L160 62l88 56z" />
      </svg>
    </div>
  )
}

/** La flèche circulaire des maquettes (« tourner autour », « voir la 3D »). */
export function IconeTourner() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 11-3-6.7" /><path d="M21 4v5h-5" /></svg>
  )
}

/** La 3D n'a pas démarré (atelier en échec, chunk du constructeur introuvable) : dit sur la scène, avec « Réessayer »
 *  (relire la page : des GET seulement). Le toit enregistré dessiné de dessus reste dessous. */
export function AvisEchec3D({ onReessayer }) {
  return (
    <p className="cal-client-repli-retard" role="status" data-testid="client-3d-retard">
      {'La vue 3D n’a pas pu démarrer. '}
      <button type="button" className="cal-client-repli-reessayer" onClick={onReessayer}>Réessayer</button>
    </p>
  )
}

/** ACAL1353 — le moteur du toit (chargé à part) n'a pas pu se charger : les panneaux ne sont pas dessinés et la production
 *  n'est pas montrée. Dit en mots simples ; « Réessayer » RECHARGE LA PAGE (un nouvel `import()` peut retomber sur l'échec
 *  gardé en cache par le navigateur). */
export function AvisMoteurEchec() {
  return (
    <p className="cal-client-repli-retard" role="status" data-testid="cal-client-moteur-echec">
      {'Les panneaux n’ont pas pu s’afficher. '}
      <button type="button" className="cal-client-repli-reessayer" onClick={() => window.location.reload()}>Réessayer</button>
    </p>
  )
}

/** J1 — pendant le démarrage de la 3D : dit AU CLIENT, en mots simples (aucun « atelier »). */
export function PastilleAttente() {
  return (
    <span className="cal-client-pastille" role="status" data-testid="client-voir-3d">
      <IconeTourner />
      La vue 3D se prépare…
    </span>
  )
}

/** La puce du projet (pictogramme maison sur carré bleu nuit ; titre ; ville · pan), en haut à gauche de la scène. */
export function PuceProjet({ titre, sousTitre }) {
  if (!titre && !sousTitre) return null
  return (
    <div className="cal-client-puce" data-testid="client-projet">
      <span className="cal-client-puce-icone" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"><path d="M3 11.5L12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>
      </span>
      <span className="cal-client-puce-texte">
        {titre && <span className="cal-client-puce-titre">{titre}</span>}
        {sousTitre && <span className="cal-client-puce-ligne">{sousTitre}</span>}
      </span>
    </div>
  )
}

/** La mention sous les chiffres, seulement avec ses données servies (jamais un montant). Lot 23 — les mots de l'étape
    Résultats : « Production la première année » (simulation à jour ; « année moyenne » seulement quand le résultat le sert,
    `portee`) ; avant un résultat complet, « Estimation de la pose » (D-ACAL-88) — jamais à côté du P50. */
function Mentions({ tuiles, ville, sansDevis = false }) {
  const miseAJour = tuiles.find((t) => t.cle === 'miseajour')
  const kwh = tuiles.find((t) => t.cle === 'kwh')
  // ACAL1314 — sans devis lié (ou pas encore trouvé : rien n'est affirmé pendant la recherche, L93), « Les montants figurent dans le devis » renvoyait à un devis qui n'existe pas.
  const montants = sansDevis ? '' : ' Les montants figurent dans le devis.'
  const lieu = ville ? ` à ${ville}` : ''
  return (
    <>
      {miseAJour && <span className="cal-client-mention" data-testid="client-mention-miseajour">{miseAJour.libelle}</span>}
      {kwh?.nature === 'simulation' && (
        <span className="cal-client-mention" data-testid="client-mention-simulation">
          {`Simulée sur votre toit${kwh.anneeMoyenne ? ` pour une année moyenne${lieu}` : ''}.${montants}`}
        </span>
      )}
      {kwh?.comptee && <span className="cal-client-mention" data-testid="client-mention-comptee">{kwh.comptee}</span>}
      {kwh?.devisEnvoye && <span className="cal-client-mention" data-testid="client-mention-devis-envoye">{kwh.devisEnvoye}</span>}
      {kwh && !kwh.nature && (
        <span className="cal-client-mention">
          {`Estimation de la pose${lieu}.${montants}`}
        </span>
      )}
      {!kwh && !sansDevis && (
        <span className="cal-client-mention" data-testid="client-mention-montants">Les montants figurent dans le devis.</span>
      )}
      {kwh?.nature === 'pertes' && (
        <span className="cal-client-mention" data-testid="client-mention-pertes">
          {`Estimation de la pose : pertes par défaut.${montants}`}
        </span>
      )}
    </>
  )
}

/** Un chiffre de la carte bleu nuit : la valeur, son libellé (le « % » est une unité, plus petite). */
function Chiffre({ tuile }) {
  const pourcent = /^(.*\S)\s%$/.exec(tuile.valeur)
  const [nombre, unite] = pourcent ? [pourcent[1], '%'] : [tuile.valeur, null]
  return (
    <div className="cal-client-marine-chiffre" data-testid={`client-tuile-${tuile.cle}`}>
      <span className={`cal-client-marine-valeur${/\d/.test(nombre) ? '' : ' cal-client-marine-valeur-texte'}`}>{nombre}{unite && <small>{` ${unite}`}</small>}</span>
      <span className="cal-client-marine-libelle">{tuile.libelle}</span>
    </div>
  )
}

/**
 * ACAL1837 — LA CARTE BLEU NUIT (maquette TelephoneClient : 358 × 178 r22) : la production en grand (46 px ; 72 px au
 * bureau) avec sa pilule (lot 23 : le mot de l'atelier, `tuile.etiquette` — « Simulation à jour » ou « Conception »), puis les autres chiffres SERVIS (panneaux, couverture ou puissance) ; une
 * donnée non servie est omise, jamais fabriquée. Au bureau, le sur-titre et les mentions entrent dans la carte.
 */
export function TuilesClient({ tuiles, ville, bureau = false, sansDevis = false }) {
  const kwh = tuiles.find((t) => t.cle === 'kwh') ?? null
  const autres = tuiles.filter((t) => t.cle !== 'kwh' && t.cle !== 'miseajour')
  return (
    <>
      {tuiles.length > 0 && (
        <div className="cal-client-marine-bloc">
          <section className="cal-client-nuit" data-testid="client-tuiles" aria-label="Votre installation en trois chiffres">
            {kwh && (
              <div className="cal-client-marine-kwh" data-testid="client-tuile-kwh">
                {bureau && <span className="cal-client-marine-sur">Votre toit produirait</span>}
                <div className="cal-client-marine-tete">
                  <span className="cal-client-marine-gros">{kwh.valeur}</span>
                  {kwh.etiquette && <span className="cal-client-pilule"><i aria-hidden="true" />{kwh.etiquette}</span>}
                </div>
                <span className="cal-client-marine-unite">{kwh.libelle}</span>
              </div>
            )}
            {kwh && autres.length > 0 && <hr className="cal-client-marine-filet" />}
            {autres.length > 0 && (
              <div className="cal-client-marine-grille">
                {autres.map((t) => <Chiffre key={t.cle} tuile={t} />)}
              </div>
            )}
            {bureau && <div className="cal-client-marine-mentions"><Mentions tuiles={tuiles} ville={ville} sansDevis={sansDevis} /></div>}
          </section>
          {!bureau && <Mentions tuiles={tuiles} ville={ville} sansDevis={sansDevis} />}
        </div>
      )}
    </>
  )
}

/** D-ACAL-191 — le lien WhatsApp de la PAGE CLIENT du devis lié, tel que le SERVEUR le rend (`whatsapp-preview`,
    le chemin d'aperçu de la liste des devis) : aucun changement de statut ; le lien public existant est réutilisé ;
    le serveur garde le contact (409 pour un lead opposé, perdu ou archivé — `exiger_contact_permis`) et choisit le
    numéro (lead : WhatsApp, sinon téléphone ; client en repli). L'écran n'assemble aucun lien wa.me. Rien n'est
    envoyé : le commercial appuie lui-même sur « envoyer » dans WhatsApp. */
async function lienWhatsapp(devisId) {
  const lien = (await ventesApi.whatsappPreviewDevis(devisId))?.data?.wa_url
  if (!lien) throw new Error('lien indisponible')
  return lien
}

/** La raison, lue sur le lead servi, pour laquelle on ne peut pas lui écrire (mêmes motifs que la garde serveur). */
function refusContact(lead) {
  if (!lead) return null
  if (lead.ne_plus_contacter) return RAISON_OPPOSE
  if (lead.perdu || lead.is_archived) return RAISON_PERDU_ARCHIVE
  return null
}

/** Repli quand le navigateur refuse l'onglet : la page elle-même va vers WhatsApp (objet exporté pour les tests). */
// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé, espionné par VueClient.test.jsx (D-ENF22)
export const navigation = { aller: (url) => window.location.assign(url) }

/** Le pied : « Retour » là d'où l'on vient (T4-X8-007 — du relevé : « Retour au relevé » ; de l'atelier ou d'une adresse
    ouverte directement : « Retour à l'atelier », au téléphone comme au bureau) + « Envoyer le lien » doré, désactivé avec
    sa raison sous lui quand aucun devis n'est lié (D-ACAL-191). `contexte` : le design-context servi (devis lié, lead).
    D-ACAL-106 : l'envoi du lien relève du devis, que le Technicien n'a pas (bouton et raison masqués pour lui). */
export function PiedClient({ id, contexte = null }) {
  const peutDevis = usePeutGenererDevis()
  const etatAdresse = useLocation().state
  const depuisReleve = etatAdresse?.depuis === DEPUIS_RELEVE.depuis
  const [envoi, setEnvoi] = useState({ enCours: false, echec: false, motif: null })
  const devisId = contexte?.calepinage?.devis_lie?.id ?? null
  const leadId = contexte?.calepinage?.lead ?? null
  // Le lead servi, lu une fois : un lead opposé (ou perdu, archivé) grise le bouton AVANT le geste.
  const [lead, setLead] = useState(null)
  useEffect(() => {
    if (!peutDevis || devisId == null || leadId == null) return undefined
    let vivant = true
    crmApi.getLead(leadId).then((res) => { if (vivant) setLead(res?.data ?? null) }, () => {
      // Lead illisible : rien n'est grisé d'avance, la garde du serveur (409) répond au geste.
      if (vivant) setLead(null)
    })
    return () => { vivant = false }
  }, [peutDevis, devisId, leadId])
  const refus = refusContact(lead)
  const raison = !contexte ? RAISON_LECTURE : devisId == null ? RAISON_SANS_DEVIS : refus
    || (envoi.enCours ? RAISON_EN_COURS : envoi.echec) || null
  const courte = RAISON_COURTE[raison] ?? null
  const envoyer = async () => {
    // Motif VX48 / ACAL1271 (IdentityRail) : Safari iOS bloque un `window.open` après un await ; l'onglet s'ouvre
    // donc vide DANS le geste, puis reçoit l'adresse WhatsApp quand le lien est prêt.
    const onglet = window.open('', '_blank')
    if (onglet) onglet.opener = null
    setEnvoi({ enCours: true, echec: false })
    try {
      const lien = await lienWhatsapp(devisId)
      if (onglet) onglet.location.href = lien
      else navigation.aller(lien)
      setEnvoi({ enCours: false, echec: false })
    } catch (err) {
      onglet?.close()
      // 403 : réservé aux responsables ; ombrage périmé : le geste, en une phrase ; sinon le motif SERVI (409 opposé, numéro
      // absent…). Aucun motif servi (réseau, panne) : RAISON_ECHEC, présentable telle quelle.
      const { status, data } = err?.response ?? {}
      const motif = status === 403 ? RAISON_DROITS : data?.code === 'ombrage_a_recalculer' ? RAISON_OMBRAGE : frenchError(err, RAISON_ECHEC)
      setEnvoi(status >= 400 && status < 500 && motif !== RAISON_ECHEC ? { enCours: false, echec: RAISON_NON_PARTI, motif }
        : { enCours: false, echec: RAISON_ECHEC, motif: null })
    }
  }
  // L93 (H4) — dit au vendeur une fois la vue client quittée, jamais devant le client.
  const direLeRefus = () => { if (envoi.motif) toastWarning(`Lien non envoyé au client : ${envoi.motif}`, { duration: 15000 }) }
  return (
    <>
    <footer className="cal-tel-pied" data-vue-client="">
      {!depuisReleve ? (
        <Link to={`/calepinage/${id}`} className="cal-tel-pied-secondaire" onClick={direLeRefus} data-testid="client-retour-atelier">
          <Icone nom="retour" taille={18} epaisseur={2} />
          {'Retour à l’atelier'}
        </Link>
      ) : (
        <Link to={`/calepinage/${id}/releve`} state={etatAdresse?.origine ? { depuis: etatAdresse.origine } : undefined} className="cal-tel-pied-secondaire" onClick={direLeRefus} data-testid="client-retour-releve">
          <Icone nom="retour" taille={18} epaisseur={2} />
          Retour au relevé
        </Link>
      )}
      {peutDevis && (
        <button type="button" className="cal-tel-pied-or" disabled={devisId == null || !!refus || envoi.enCours}
          aria-busy={envoi.enCours || undefined} aria-describedby={raison ? 'client-lien-raison' : undefined} title={courte ? raison : undefined}
          onClick={envoyer} data-testid="client-envoyer-lien">
          <Icone nom="partager" taille={18} epaisseur={2} />
          <span className="cal-tel-pied-mots">
            Envoyer le lien
            {courte && <small aria-hidden="true" data-testid="client-lien-raison-courte">{courte}</small>}
          </span>
        </button>
      )}
    </footer>
    {peutDevis && raison && (
      <p id="client-lien-raison" className={courte ? 'sr-only' : 'cal-client-mention cal-client-raison'} role="status" data-vue-client=""
        data-testid="client-lien-raison">{raison}</p>
    )}
    </>
  )
}
