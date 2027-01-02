// DT-31, DT-32, DT-33 — la liste d'un envoi (`hooks/useEnvois`) : « 3 sur 5 »,
// un état par fichier, « Réessayer » sur ce qui n'est pas parti.
import { Check, CircleAlert, FileText, X } from 'lucide-react'
import { useTextes } from '../features/ged/public/langue'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import NomDeFichier from '../ui/NomDeFichier'

/** « dossier Contrats » ou « client Benali », dit dans une phrase. */
const ou = (endroit) => (endroit.startsWith('dossier ')
  ? `dans le dossier « ${endroit.slice(8)} »` : `sur la fiche ${endroit}`)

const ETATS = {
  attente: (l, t) => t('En attente'),
  envoi: (l, t) => (l.avancement ? t('Envoi en cours, {n} %', { n: l.avancement }) : t('Envoi en cours')),
  rate: (l, t) => t(l.motif),
  deja: (l) => `Déjà là : « ${l.document.nom} », ${ou(l.document.endroit)}.`,
}

/* DT-55 — le même fichier est déjà rangé : relier l'existant, ou continuer. */
function ChoixDejaLa({ ligne, envois, onRelier }) {
  return (
    <span className="mt-1 flex flex-wrap gap-2">
      {onRelier && (
        <Button type="button" size="sm" variant="outline" aria-label={`Relier l’existant : ${ligne.document.nom}`}
          onClick={() => { envois.oublier(ligne.cle); onRelier(ligne.document) }}>Relier l’existant</Button>
      )}
      <Button type="button" size="sm" variant="ghost" aria-label={`Envoyer quand même ${ligne.nom}`}
        onClick={() => envois.reessayer([ligne.cle])}>Envoyer quand même</Button>
    </span>
  )
}

/** `onRelier(document)` : relier le document déjà rangé au lieu d'envoyer le fichier. */
export default function SuiviEnvois({ envois, onRelier }) {
  const { lignes, enCours, reessayer, vider } = envois
  const t = useTextes()
  if (!lignes.length) return null
  const faits = lignes.filter((l) => l.etat === 'fait').length
  const rejouables = lignes.filter((l) => l.etat === 'rate' && l.rejouable)
  return (
    <section aria-label={t('Envoi des fichiers')} className="grid gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex items-center gap-2">
        {/* Annoncé : le compte avance, et la fin se lit sans regarder. */}
        <p role="status" className="min-w-0 flex-1 font-medium text-foreground">
          {t(enCours ? 'Envoi : {faits} sur {total}' : 'Envoi terminé : {faits} sur {total}', { faits, total: lignes.length })}
        </p>
        {!enCours && rejouables.length > 1 && (
          <Button type="button" size="sm" variant="outline" onClick={() => reessayer()}>{t('Tout réessayer')}</Button>
        )}
        {!enCours && <IconButton type="button" label={t("Fermer la liste d'envoi")} variant="ghost" onClick={vider}><X /></IconButton>}
      </div>
      {enCours && <p className="font-medium text-warning">{t('Gardez cette page ouverte.')}</p>}
      <ul className="grid gap-1">
        {faits > 0 && (
          <li className="flex items-center gap-2 text-success">
            <Check className="size-4 shrink-0" aria-hidden="true" />
            {faits > 1 ? t('{n} fichiers envoyés', { n: faits }) : t('1 fichier envoyé')}
          </li>
        )}
        {lignes.filter((l) => l.etat !== 'fait').map((l) => (
          <li key={l.cle} className="flex items-center gap-2">
            {l.etat === 'rate'
              ? <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
              : <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              <NomDeFichier nom={l.nom} />
              <span role={['rate', 'deja'].includes(l.etat) ? 'alert' : undefined}
                className={`block text-xs ${l.etat === 'rate' ? 'text-destructive' : 'text-muted-foreground'}`}>
                {ETATS[l.etat](l, t)}
              </span>
              {l.etat === 'deja' && !enCours && <ChoixDejaLa ligne={l} envois={envois} onRelier={onRelier} />}
            </span>
            {l.etat === 'rate' && l.rejouable && (
              <Button type="button" size="sm" variant="outline" aria-label={t('Réessayer {nom}', { nom: l.nom })}
                onClick={() => reessayer([l.cle])}>{t('Réessayer')}</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
