import { useEffect, useState } from 'react'
import { History, Link2Off, Pencil, Send, Trash2 } from 'lucide-react'
import reportingApi from '../../../api/reportingApi'
import { Button, StatusPill } from '../../../ui'
import { STATUTS, TARGET_KINDS } from '../envoisProgrammesChoix'
import {
  TON_STATUT, dateHeure, destinatairesTexte, libelle, periodeTexte, rythmeTexte,
} from './formatsEnvoi'

/* D16 — une ligne du tableau (une carte sous 768 px) et son historique. */

const TAILLE_HISTORIQUE = 5
const CELLULE = 'block py-1 md:table-cell md:py-2 md:pr-3 md:align-top'

function Etat({ envoi }) {
  return (
    <StatusPill
      tone={TON_STATUT[envoi.statut] ?? 'neutral'}
      label={envoi.statut_label || libelle(STATUTS, envoi.statut)}
    />
  )
}

const Titre = ({ children }) => (
  <span className="text-xs text-muted-foreground md:hidden">{children}</span>
)

function DernierEnvoi({ rapport, onRenvoyer, occupe }) {
  const envoi = rapport.dernier_envoi
  // L'historique suit le droit de gérer l'envoi : le serveur ne le sert à personne d'autre.
  if (!rapport.peut_modifier) return <span className="text-muted-foreground">Visible par qui a créé l’envoi</span>
  if (!envoi) return <span className="text-muted-foreground">Jamais envoyé</span>
  return (
    <div className="flex flex-col items-start gap-1">
      <Etat envoi={envoi} />
      <span>{dateHeure(envoi.envoye_le)}</span>
      {envoi.periode_au && (
        <span className="text-xs text-muted-foreground">
          {`Période : ${periodeTexte(envoi.periode_du, envoi.periode_au)}`}
        </span>
      )}
      {envoi.erreur && <span className="text-xs text-muted-foreground">{envoi.erreur}</span>}
      {envoi.statut === 'echec' && rapport.peut_envoyer && (
        <Button variant="outline" size="sm" disabled={occupe} onClick={() => onRenvoyer(rapport)}>
          Renvoyer
        </Button>
      )}
    </div>
  )
}

function Historique({ rapport, version }) {
  const [etat, setEtat] = useState({ chargement: true })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let vivant = true
    reportingApi.listEnvoisRapports({ saved_report: rapport.id, page_size: TAILLE_HISTORIQUE })
      .then((r) => {
        if (!vivant) return
        const lignes = Array.isArray(r.data) ? r.data : (r.data?.results ?? [])
        setEtat({ lignes: lignes.slice(0, TAILLE_HISTORIQUE), total: r.data?.count ?? lignes.length, suite: Boolean(r.data?.next) })
      })
      .catch(() => { if (vivant) setEtat({ erreur: true }) })
    return () => { vivant = false }
  }, [rapport.id, version, essai])

  if (etat.chargement) return <p className="text-sm text-muted-foreground">Chargement de l’historique…</p>
  if (etat.erreur) {
    return (
      <p className="text-sm text-destructive">
        {"L'historique n'a pas pu être lu. "}
        <Button variant="outline" size="sm" onClick={() => setEssai((n) => n + 1)}>Réessayer</Button>
      </p>
    )
  }
  if (!etat.lignes.length) {
    return <p className="text-sm text-muted-foreground" data-testid="envois-vide">Aucun envoi enregistré.</p>
  }
  return (
    <ul className="flex flex-col gap-2 text-sm" aria-label={`Historique de ${rapport.name}`}>
      {etat.lignes.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid={`envoi-${e.id}`}>
          <Etat envoi={e} />
          <span>{`${e.statut === 'envoye' ? 'Parti le' : 'Essai du'} ${dateHeure(e.envoye_le)}`}</span>
          {e.periode_au && <span>{`Période ${periodeTexte(e.periode_du, e.periode_au)}`}</span>}
          <span className="min-w-0 break-all">{e.destinataires}</span>
          {e.erreur && <span className="text-muted-foreground">{e.erreur}</span>}
        </li>
      ))}
      {etat.suite && (
        <li className="text-xs text-muted-foreground" data-testid="envois-suite">
          {`Les ${etat.lignes.length} envois les plus récents sur ${etat.total}.`}
        </li>
      )}
    </ul>
  )
}

function Actions({ rapport, occupe, ouvert, actions }) {
  const bouton = (Icone, nom, clic, extra = {}) => (
    <Button variant="ghost" size="sm" aria-label={`${nom} ${rapport.name}`} title={nom} onClick={clic} {...extra}>
      <Icone />
    </Button>
  )
  return (
    <div className="flex flex-wrap gap-1 md:justify-end">
      {rapport.peut_envoyer && (
        <Button variant="outline" size="sm" disabled={occupe} onClick={() => actions.envoyer(rapport)}>
          <Send /> Envoyer maintenant
        </Button>
      )}
      {rapport.peut_modifier
        && bouton(History, 'Historique de', () => actions.historique(rapport), { 'aria-expanded': ouvert })}
      {rapport.peut_modifier && bouton(Pencil, 'Modifier', () => actions.modifier(rapport))}
      {rapport.canal === 'whatsapp'
        && bouton(Link2Off, 'Couper le lien public de', () => actions.couperLien(rapport))}
      {rapport.peut_modifier && bouton(Trash2, 'Supprimer', () => actions.supprimer(rapport))}
    </div>
  )
}

export default function LigneEnvoi({ rapport, collegues, occupe, ouvert, version, actions }) {
  const periode = rapport.periode_prochaine
  return (
    <>
      <tr className="block border-t py-2 md:table-row" data-testid={`envoi-programme-${rapport.id}`}>
        <td className={CELLULE}>
          <span className="block font-medium">{rapport.name}</span>
          <span className="block text-xs text-muted-foreground">
            {rapport.target_kind_label || libelle(TARGET_KINDS, rapport.target_kind)}
          </span>
          {periode && (
            <span className="block text-xs text-muted-foreground">
              {`Prochain : ${periodeTexte(periode.du, periode.au)}`}
            </span>
          )}
        </td>
        <td className={CELLULE}><Titre>Rythme : </Titre>{rythmeTexte(rapport)}</td>
        <td className={`${CELLULE} break-words`}>
          <Titre>Destinataires : </Titre>{destinatairesTexte(rapport, collegues)}
        </td>
        <td className={CELLULE}>
          <Titre>Prochain envoi : </Titre>
          {dateHeure(rapport.prochain_envoi) || 'Aucun'}
        </td>
        <td className={CELLULE}>
          <Titre>Dernier envoi </Titre>
          <DernierEnvoi rapport={rapport} occupe={occupe} onRenvoyer={actions.envoyer} />
        </td>
        <td className={CELLULE}>
          <Actions rapport={rapport} occupe={occupe} ouvert={ouvert} actions={actions} />
        </td>
      </tr>
      {ouvert && (
        <tr className="block md:table-row">
          <td colSpan={6} className={CELLULE}><Historique rapport={rapport} version={version} /></td>
        </tr>
      )}
    </>
  )
}
