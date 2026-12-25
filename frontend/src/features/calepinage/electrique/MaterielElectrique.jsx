import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Cpu } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import { toastSuccess } from '../../../lib/toast'
import { Badge, Button, Card, Label, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import { AlerteEcriture, AvisConflit, AvisRelecture } from './AvisSaisies'
import { SAISIE_PERDUE, lectureRelancable, memeReglage } from './ecritureElectrique'
import { refusParChamp } from './entreeElectrique'
import { useEcritureElectrique } from './useEcritureElectrique'
import { ROLES, libelleProvenance, libelleChampManquant } from './MaterielElectrique.helpers'
import ConfigurationsOnduleur from './ConfigurationsOnduleur'
import DevisRetenu from './DevisRetenu'
import { motifFermeture } from '../conflitEcriture'

/* ============================================================================
   ACAL149 — L'ONGLET « MATÉRIEL ÉLECTRIQUE » DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT. Le calcul électrique n'avait aucun geste pour DÉSIGNER le module, l'onduleur
   et l'optimiseur : « module PV non désigné » restait sans issue. D-ACAL-10 : par défaut
   les lignes du devis lié, avec leur PROVENANCE visible ; sinon « à désigner », jamais un
   produit supposé.

   LA SOURCE est `GET`/`POST calepinages/<pk>/entree-electrique/` : les `candidats` (bornés à
   la société, SANS prix) viennent du serveur — aucun appel stock côté écran. Une fiche
   incomplète est LISTÉE grisée, avec ses `champs_manquants`, et n'est pas sélectionnable.
   Après l'enregistrement l'écran RELIT le GET : ce qu'il affiche est ce que le serveur a
   stocké (provenance « désigné »), pas ce qui a été tapé.
   ========================================================================== */

const idChamp = (champ) => `acal149-champ-${champ}`

export default function MaterielElectrique({ calepinageId, lectureSeule = false, fermeture = null, surEnregistre = null } = {}) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  const [bloc, setBloc] = useState(null)
  const [erreurLecture, setErreurLecture] = useState(null) // { relancable } : la dernière lecture a échoué
  const [idLu, setIdLu] = useState(null) // le calepinage du contenu affiché : jamais gardé pour un autre
  const [choix, setChoix] = useState(null)
  const [accepte, setAccepte] = useState(null) // la désignation acceptée depuis la dernière lecture réussie
  const [erreurs, setErreurs] = useState({})

  const saisie = useRef({ choix: null, bloc: null })
  useEffect(() => { saisie.current = { choix, bloc } }, [choix, bloc])

  // `garderSaisie` (le « Réessayer » d'un contenu gardé) : un choix pas encore enregistré reste dans sa liste. Le même
  // réglage changé AILLEURS : son ancienne valeur et l'ancien jeton restent la base, l'enregistrement demande de trancher.
  const lire = useCallback((garderSaisie = false) => calepinageApi.calepinages.entreeElectrique(id)
    .then((res) => {
      let lu = res?.data ?? null
      let reste = null
      const { choix: ici, bloc: avant } = saisie.current
      if (garderSaisie && ici) {
        const gardes = Object.entries(ici).filter(([champ, v]) => !memeReglage(v, lu?.entree?.[champ]))
        const ailleurs = gardes.filter(([champ]) => !memeReglage(lu?.entree?.[champ], avant.entree?.[champ]))
        if (ailleurs.length) {
          const anciens = Object.fromEntries(ailleurs.map(([champ]) => [champ, avant.entree?.[champ] ?? null]))
          lu = { ...lu, empreinte: avant.empreinte, entree: { ...lu.entree, ...anciens } }
        }
        reste = Object.fromEntries(gardes)
      }
      setBloc(lu)
      setIdLu(id)
      setChoix(reste)
      setAccepte(null)
      setErreurLecture(null)
    })
    .catch((err) => setErreurLecture({ relancable: lectureRelancable(err) })), [id])

  useEffect(() => { lire() }, [lire])
  const { ecrire, enCours: enregistrement, conflits, garder, recharger } = useEcritureElectrique(id, { relire: lire })

  const valeur = (role, courant = choix) => {
    if (courant && role.champ in courant) return courant[role.champ]
    return bloc?.materiel?.[role.role]?.produit_id ?? bloc?.entree?.[role.champ] ?? null
  }

  // ACAL1987 — CHOISIR dans une liste DÉSIGNE : un seul geste, sans « Enregistrer le matériel » à retrouver (le choix
  // gardé seulement dans l'écran se perdait en quittant l'onglet, et « Matériel électrique désigné » restait « Non
  // désigné »). Le bouton reste pour renvoyer la même désignation après un refus.
  const enregistrer = (evenement, courant = choix) => {
    evenement?.preventDefault?.()
    setErreurs({})
    const designations = (affiche) => Object.fromEntries(ROLES.map((role) => [role.champ, valeur(role, affiche)]))
    const corps = designations(courant)
    ecrire({
      corps,
      depart: designations(null),
      lecture: bloc,
      apres: () => {
        setAccepte(corps)
        return lire().then(() => surEnregistre?.()) // T4-X7-011 : la liste « Prêt à envoyer ? » se relit
      },
      refus: (err, phrase) => {
        const parChamp = refusParChamp(err?.response?.data)
        setErreurs(Object.keys(parChamp).length
          ? parChamp
          : { materiel: phrase ?? 'Matériel non enregistré : le serveur n’a pas accepté la désignation.' })
      },
    })
  }

  // ACAL2177 — « Appliquer » de la comparaison a déjà écrit : il l'ANNONCE (le même toast que la carte de l'étape
  // électrique), relit l'entrée, puis la liste « Prêt à envoyer ? » comme un choix dans la liste.
  const apresApplication = () => {
    toastSuccess('Onduleur enregistré')
    return lire().then(() => surEnregistre?.())
  }

  // Une relecture en échec garde le contenu lu (marqué « pas à jour ») ; sans rien à garder, l'échec se dit seul.
  const garde = erreurLecture?.relancable && bloc && idLu === id
  if (erreurLecture && !garde) {
    // ELEC-GARDE — le formulaire part avec l'accès (403 / 404) : un choix non enregistré est dit.
    const perdue = !erreurLecture.relancable && bloc && idLu === id && Object.entries(choix ?? {})
      .some(([champ, v]) => !memeReglage(v, accepte && champ in accepte ? accepte[champ] : bloc.entree?.[champ]))
    const texte = `Matériel électrique indisponible.${perdue ? ` ${SAISIE_PERDUE}` : ''}`
    return (
      <>
        <RetourAtelier calepinageId={id} cle="materiel-electrique" />
        {erreurLecture.relancable
          ? <AvisRelecture texte={texte} testid="acal149-erreur" onReessayer={() => lire()} />
          : <p className="text-sm text-destructive" data-testid="acal149-erreur">{texte}</p>}
      </>
    )
  }
  if (!bloc) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="materiel-electrique" />
        <Spinner />
      </>
    )
  }

  return (
    <>
      <RetourAtelier calepinageId={id} cle="materiel-electrique" />
      <Card className="flex flex-col gap-4 p-4" data-testid="acal149-panneau">
        <header className="flex items-center gap-2">
          <Cpu size={16} aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Matériel électrique</h2>
            <p className="text-sm text-muted-foreground">
              Le module, l’onduleur et l’optimiseur du calcul électrique. Par défaut, le matériel de
              la conception du lead ; rien n’est supposé quand elles manquent.
            </p>
          </div>
        </header>

        {garde ? <AvisRelecture testid="acal149-pas-a-jour" onReessayer={() => lire(true)} /> : null}

        {erreurs.materiel
          ? <AlerteEcriture signal={erreurs} className="text-sm text-destructive" data-testid="acal149-bandeau">{erreurs.materiel}</AlerteEcriture>
          : null}

        <form className="flex flex-col gap-3" onSubmit={enregistrer} data-testid="acal149-formulaire">
          {ROLES.map((role) => {
            const lu = bloc.materiel?.[role.role] ?? null
            const candidats = bloc.candidats?.[role.candidats] ?? []
            const manque = (bloc.absents ?? []).includes(role.role)
            return (
              <div key={role.role} className="flex flex-col gap-1" data-testid={`acal149-role-${role.role}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Label htmlFor={idChamp(role.champ)}>{role.libelle}</Label>
                  <Badge
                    tone={lu ? (lu.provenance === 'devis' ? 'info' : 'success') : 'neutral'}
                    data-testid={`acal149-provenance-${role.role}`}
                  >
                    {libelleProvenance(lu)}
                  </Badge>
                  {lu && lu.fiche_complete === false
                    ? <Badge tone="warning">fiche incomplète</Badge> : null}
                </div>
                <select
                  id={idChamp(role.champ)}
                  name={role.champ}
                  disabled={lectureSeule || enregistrement}
                  value={valeur(role) ?? ''}
                  aria-invalid={erreurs[role.champ] ? 'true' : undefined}
                  onChange={(e) => {
                    const suivant = {
                      ...(choix ?? {}),
                      [role.champ]: e.target.value === '' ? null : Number(e.target.value),
                    }
                    setChoix(suivant)
                    enregistrer(null, suivant)
                  }}
                  className="w-full rounded border border-border bg-background px-2 py-1 text-sm text-foreground"
                >
                  <option value="">{manque ? '— à désigner —' : '— aucun —'}</option>
                  {candidats.map((c) => {
                    const incomplet = c.fiche_complete === false
                    return (
                      <option
                        key={c.id}
                        value={c.id}
                        disabled={incomplet}
                        data-testid={`acal149-candidat-${c.id}`}
                      >
                        {incomplet
                          ? `${c.libelle} — fiche incomplète : ${(c.champs_manquants ?? []).map((k) => libelleChampManquant(k, role.role)).join(', ')}`
                          : `${c.libelle}${c.marque ? ` (${c.marque})` : ''}${c.favori ? ' ★' : ''}${c.en_stock ? ' · En stock' : ''}`}
                      </option>
                    )
                  })}
                </select>
                {lu && lu.fiche_complete === false && (lu.champs_manquants ?? []).length
                  ? (
                    <p className="text-xs text-warning" data-testid={`acal149-manquants-${role.role}`}>
                      {`Champs manquants : ${lu.champs_manquants.map((k) => libelleChampManquant(k, role.role)).join(', ')}`}
                    </p>
                  ) : null}
                {erreurs[role.champ]
                  ? (
                    <p className="text-xs text-destructive" data-testid={`acal149-erreur-${role.champ}`}>
                      {erreurs[role.champ]}
                    </p>
                  ) : null}
                {role.role === 'onduleur' && bloc.devis_retenu ? <DevisRetenu retenu={bloc.devis_retenu} /> : null}
                {role.role === 'onduleur' && (
                  <ConfigurationsOnduleur
                    calepinageId={id}
                    designations={Object.fromEntries(ROLES.map((r) => [r.champ, valeur(r)]))}
                    lectureSeule={lectureSeule}
                    apresApplication={apresApplication}
                    lecture={bloc}
                    surRecharger={() => lire()}
                  />
                )}
              </div>
            )
          })}
          <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enregistrement} />
          <div>
            <Button type="submit" disabled={enregistrement || lectureSeule} title={lectureSeule ? motifFermeture(fermeture) : undefined} className={lectureSeule ? 'disabled:pointer-events-auto' : undefined} data-testid="acal149-enregistrer">
              {enregistrement ? 'Enregistrement…' : 'Enregistrer le matériel'}
            </Button>
          </div>
        </form>
      </Card>
    </>
  )
}
