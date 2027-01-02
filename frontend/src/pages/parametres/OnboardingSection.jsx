// FG16 — Onglet « Prise en main » des Paramètres : checklist de configuration
// (3 étapes) avec état FAIT/À FAIRE dérivé des données EXISTANTES (profil
// entreprise, nombre de produits, nombre d'utilisateurs). Section autonome :
// charge ses propres données, comme le reste des Paramètres. Texte 100 % français. Aucun nouveau
// modèle serveur — on lit les endpoints déjà en place.
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react'
import {
  Card, CardContent, Button, Spinner, Progress,
} from '../../ui'
import { SectionTitle } from './peComponents'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { useHasRole } from '../../hooks/useHasPermission'
import EchecLecture from './EchecLecture'
import {
  isCompanyProfileComplete, lireComptesOnboarding,
} from '../../features/onboarding/onboardingHelpers'

export default function OnboardingSection() {
  // Le profil entreprise est déjà chargé dans le store par la page Paramètres.
  const profile = useSelector(s => s.parametres.profile)
  const peutLireStock = useDroitMetier('stock_voir') // ADRG110
  // /users/ est réservé aux paliers responsable/admin : on ne le lit pas sinon.
  const peutLireUsers = useHasRole(['responsable', 'admin'])
  const [essai, setEssai] = useState(0)
  const [echec, setEchec] = useState(false)
  const [produitCount, setProduitCount] = useState(null)
  const [userCount, setUserCount] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    // Une lecture permise mais ratée (compte null) se dit : jamais une étape
    // « à faire » qu'on n'a pas pu vérifier.
    lireComptesOnboarding(peutLireUsers, peutLireStock).then((comptes) => {
      if (!alive) return
      setEchec((peutLireStock && comptes.produitCount === null)
        || (peutLireUsers && comptes.userCount === null))
      setProduitCount(comptes.produitCount)
      setUserCount(comptes.userCount)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [peutLireUsers, peutLireStock, essai])
  const reessayer = () => { setLoading(true); setEssai((n) => n + 1) }

  const steps = [
    {
      done: isCompanyProfileComplete(profile),
      title: "Complétez le profil de l'entreprise",
      desc: "Nom, adresse et contact — utilisés en en-tête de vos devis et factures.",
      to: '/parametres?onglet=societe',
      cta: 'Ouvrir Société & identité',
    },
    {
      done: (produitCount ?? 0) > 0,
      title: 'Créez votre premier produit',
      desc: 'Ajoutez au catalogue un panneau, un onduleur ou un article de pompage.',
      to: '/stock',
      cta: 'Ouvrir le catalogue',
    },
    {
      // « Premier utilisateur invité » = au moins un compte au-delà du vôtre.
      done: (userCount ?? 0) > 1,
      title: 'Invitez un membre de votre équipe',
      desc: "Créez un compte collaborateur et attribuez-lui un rôle.",
      to: '/admin/users',
      cta: "Gérer l'équipe",
    },
  ]

  const doneCount = steps.filter(s => s.done).length
  const pct = Math.round((doneCount / steps.length) * 100)
  const allDone = doneCount === steps.length

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Prise en main"
          icon={<><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>} />
        <p className="mb-4 text-[11.5px] text-muted-foreground">
          Quelques étapes pour bien démarrer. Leur état se met à jour
          automatiquement à mesure que vous configurez votre espace.
        </p>

        {echec && !loading ? (
          <EchecLecture erreur={echec} onRetry={reessayer} />
        ) : <>
        {/* Progression globale */}
        <div className="mb-4 rounded-lg border border-border bg-muted/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-foreground">
              {allDone ? 'Configuration terminée' : `${doneCount} / ${steps.length} étapes complétées`}
            </span>
            <span className="text-xs text-muted-foreground">{pct} %</span>
          </div>
          <Progress value={pct} tone={allDone ? 'success' : 'primary'} />
        </div>

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-4 text-primary" /> Chargement de l'état…
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {steps.map((s) => (
              <li key={s.title}
                  className={['flex items-start gap-3 rounded-lg border p-3',
                    s.done ? 'border-success/30 bg-success/8' : 'border-border'].join(' ')}>
                {s.done ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                {/* Téléphone : le bouton passe sous le texte. */}
                <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:gap-3">
                  <div className="min-w-0 sm:flex-1">
                    <p className="text-sm font-medium text-foreground">{s.title}</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">{s.desc}</p>
                  </div>
                  {!s.done && (
                    <Button asChild size="sm" variant="outline" className="min-h-11 shrink-0 sm:min-h-0">
                      <Link to={s.to}>{s.cta} <ArrowRight className="size-4" aria-hidden="true" /></Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        </>}
      </CardContent>
    </Card>
  )
}
