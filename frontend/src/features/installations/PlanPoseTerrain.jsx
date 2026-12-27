// ACAL589 — l'onglet « Plan » de « Ma journée » : le plan de pose du
// calepinage RETENU du chantier (`GET chantiers/<id>/plan-pose/`, contrat
// `installations/calepinage_plan_pose.json`), lisible aussi réseau coupé.
// - en ligne : la réponse est gardée par `readCache.put('plan_pose', id, …)` ;
// - réseau coupé : le même onglet relit `readCache.get('plan_pose', id)` et le
//   bandeau dit « Données hors-ligne, dernière synchro à HH:MM » (jamais un
//   ancien plan sans sa mention d'âge) ;
// - refus du serveur (403 / 404) : accès ou chantier absent, dit comme tel, et
//   le plan gardé n'est pas remontré ; seule une requête SANS réponse est « réseau coupé » ;
// - sans plan (`plan_pose_svg: null`) : le `motif` servi, tel quel.
// Le SVG est affiché dans une <img> d'URL data:image/svg+xml — jamais injecté
// dans le DOM, aucun script ne peut s'y exécuter. Lot 90 : la feuille s'ouvre à
// SA taille (A3, cotes lisibles), défile dans son cadre et s'y agrandit au
// pincement ou aux boutons, sans agrandir la page.
import { useEffect, useRef, useState } from 'react'
import installationsApi from '../../api/installationsApi'
import { readCache } from '../offlinesync/readCache'
import DonneesHorsLigneBanner from '../offlinesync/DonneesHorsLigneBanner'

const MOTIF_RESEAU = 'réseau coupé et plan jamais ouvert sur ce téléphone.'
const MOTIF_SANS_REPONSE = 'le serveur n’a pas répondu. Réessayez dans un instant.'
const MOTIF_REFUS = 'ce chantier est introuvable ou hors de vos accès.'
const MOTIF_SERVEUR = 'le serveur a répondu par une erreur. Réessayez plus tard.'

// Le motif SERVI, tel quel ; la phrase technique anglaise d'un 404 de Django n'en est pas un.
const motifServi = (echec) => {
  const detail = echec?.response?.data?.detail
  return typeof detail === 'string' && detail.trim() && !/given query|not found/i.test(detail) ? detail : null
}
const horsLigne = () => typeof navigator !== 'undefined' && navigator.onLine === false

const motifDeLEchec = (echec) => (echec?.response ? motifServi(echec) || MOTIF_SERVEUR
  : horsLigne() ? MOTIF_RESEAU : MOTIF_SANS_REPONSE)

const imageDuSvg = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

const ZOOM_MIN = 0.25
const ZOOM_MAX = 3
const borne = (zoom) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom))
const ecartDesDoigts = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)

/** La feuille à sa taille naturelle (`zoom` 1), dans un cadre qui défile ; deux doigts l'agrandissent autour d'eux. */
function FeuillePlan({ svg }) {
  const cadre = useRef(null)
  const zoom = useRef(1)
  const [naturelle, setNaturelle] = useState(null)
  const [affiche, setAffiche] = useState(1)

  // Le point sous (x, y) du cadre reste sous (x, y) après l'agrandissement.
  const agrandir = (voulu, x = (cadre.current?.clientWidth ?? 0) / 2, y = (cadre.current?.clientHeight ?? 0) / 2) => {
    const el = cadre.current
    const suivant = borne(voulu)
    const rapport = suivant / zoom.current
    const gauche = ((el?.scrollLeft ?? 0) + x) * rapport - x
    const haut = ((el?.scrollTop ?? 0) + y) * rapport - y
    zoom.current = suivant
    setAffiche(suivant)
    requestAnimationFrame(() => { if (el) { el.scrollLeft = gauche; el.scrollTop = haut } })
  }
  const geste = useRef(agrandir)
  useEffect(() => { geste.current = agrandir })

  // Écouteurs posés à la main : React pose `touchmove` en passif, où `preventDefault` ne retient pas le zoom de la page.
  useEffect(() => {
    const el = cadre.current
    let depart = null
    const debut = (e) => { depart = e.touches.length === 2 ? { ecart: ecartDesDoigts(e.touches), zoom: zoom.current } : null }
    const bouge = (e) => {
      if (!depart || e.touches.length !== 2 || !depart.ecart) return
      e.preventDefault()
      const boite = el.getBoundingClientRect()
      geste.current(depart.zoom * (ecartDesDoigts(e.touches) / depart.ecart),
        (e.touches[0].clientX + e.touches[1].clientX) / 2 - boite.left,
        (e.touches[0].clientY + e.touches[1].clientY) / 2 - boite.top)
    }
    const fin = () => { depart = null }
    el.addEventListener('touchstart', debut, { passive: true })
    el.addEventListener('touchmove', bouge, { passive: false })
    el.addEventListener('touchend', fin)
    el.addEventListener('touchcancel', fin)
    return () => {
      el.removeEventListener('touchstart', debut)
      el.removeEventListener('touchmove', bouge)
      el.removeEventListener('touchend', fin)
      el.removeEventListener('touchcancel', fin)
    }
  }, [])

  const bouton = 'inline-flex min-h-12 min-w-12 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium'
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Taille du plan">
        <button type="button" className={bouton} onClick={() => agrandir(zoom.current / 1.5)} disabled={affiche <= ZOOM_MIN}>Réduire</button>
        <button type="button" className={bouton} onClick={() => agrandir(zoom.current * 1.5)} disabled={affiche >= ZOOM_MAX}>Agrandir</button>
        <button type="button" className={bouton}
                onClick={() => naturelle && agrandir((cadre.current?.clientWidth || naturelle) / naturelle, 0, 0)}>Feuille entière</button>
      </div>
      <div ref={cadre} data-testid="plan-pose-cadre"
           className="max-h-[70vh] overflow-auto overscroll-contain rounded-md border border-border bg-background"
           style={{ touchAction: 'pan-x pan-y' }}>
        {/* `maxWidth` en ligne : la règle globale `img { max-width: 100% }` ramenait la feuille à la largeur du téléphone. */}
        <img src={imageDuSvg(svg)} alt="Plan de pose du chantier" data-testid="plan-pose-image" className="block"
             onLoad={(e) => setNaturelle(e.currentTarget.naturalWidth || null)}
             style={{ maxWidth: 'none', height: 'auto', width: naturelle ? `${Math.round(naturelle * affiche)}px` : 'auto' }} />
      </div>
    </>
  )
}

export default function PlanPoseTerrain({ installationId }) {
  // { plan, cachedAt } une fois lu ; `erreur` : le motif si ni le serveur ni le cache.
  const [etat, setEtat] = useState({ plan: null, cachedAt: null, erreur: null, charge: false })

  useEffect(() => {
    if (!installationId) return undefined
    let actif = true
    installationsApi.getPlanPose(installationId)
      .then((r) => {
        const plan = r?.data ?? null
        readCache.put('plan_pose', installationId, plan)
          .catch(() => console.warn('PlanPoseTerrain : cache de lecture indisponible'))
        if (actif) setEtat({ plan, cachedAt: null, erreur: null, charge: true })
      })
      .catch((echec) => {
        const statut = echec?.response?.status
        if (statut === 403 || statut === 404) {
          if (actif) setEtat({ plan: null, cachedAt: null, erreur: motifServi(echec) || MOTIF_REFUS, charge: true })
          return undefined
        }
        return readCache.get('plan_pose', installationId).catch(() => null).then((entree) => {
          if (!actif) return
          setEtat(entree
            ? { plan: entree.data, cachedAt: entree.cachedAt, erreur: null, charge: true }
            : { plan: null, cachedAt: null, erreur: motifDeLEchec(echec), charge: true })
        })
      })
    return () => { actif = false }
  }, [installationId])

  if (!installationId) {
    return <p className="text-sm text-muted-foreground">Aucun chantier rattaché : pas de plan de pose.</p>
  }
  if (!etat.charge) return <p className="text-sm text-muted-foreground">Chargement du plan…</p>
  if (etat.erreur) {
    return (
      <p className="text-sm text-muted-foreground" role="status" data-testid="plan-pose-indisponible">
        Plan de pose indisponible : {etat.erreur}
      </p>
    )
  }
  const { plan, cachedAt } = etat
  return (
    <div className="flex flex-col gap-2" data-testid="plan-pose-terrain">
      <DonneesHorsLigneBanner cachedAt={cachedAt} />
      {plan?.plan_pose_svg ? (
        <FeuillePlan svg={plan.plan_pose_svg} />
      ) : (
        <p className="text-sm text-muted-foreground" role="status" data-testid="plan-pose-motif">
          {plan?.motif || 'Aucun plan de pose servi.'}
        </p>
      )}
    </div>
  )
}
