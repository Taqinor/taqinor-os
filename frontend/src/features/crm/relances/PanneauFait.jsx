// Le panneau « Fait » d'une ligne de relance : AFFICHAGE seul. Tout l'état vit
// dans `RelanceEtapeRow.jsx` (il survit à la fermeture du panneau comme avant)
// et descend par `valeurs` ; `gestes` porte les setters et les actions.
import { Phone } from 'lucide-react'
import {
  Button, Textarea, Input, Label,
} from '../../../ui'
import BoutonDore from './BoutonDore'
import BoutonChoix from './BoutonChoix'
import { suiteAnnoncee } from './suite'
import { FREINS_DECISION } from './parcours'
import { GLISSEMENT_DU_PLAN } from './envoiFait'
import { NumeroSousLesReponses } from './NumeroACorriger'
import { useNumeroACorriger } from './numeroACorriger'

// SUIVI-BLOCAGE — dite dans le panneau « Fait » d'une touche À VENIR : c'est
// ce que fait le serveur (`services.touche_traitee_en_avance`, CAD44).
const REPONSE_EN_AVANCE = 'Étape à venir : la réponse est enregistrée à la '
  + 'date d’aujourd’hui (« traitée en avance ») — le reste du suivi garde ses dates.'

export default function PanneauFait({
  etape, busy, navigate, enAvance, joursOuvres,
  valeurs: {
    questionsTouche, toucheMessage, messageOuvertLe, issueAppel, sansOuverture,
    libelleSansOuverture, affichageReponses, reponseId, groupeOuvert, groupeActif,
    reponseChoisie, confirmationCochee, perduJunk, erreurOutcome, aujourdhui,
    messageRappel, rappelLe, rappelHeure, estTacheLibre, messageRaison,
    raisonEffective, exigeFrein, messageFrein, freinEffectif, aideFrein,
    erreurMotif, motifRefus, motifs, motifPerte, motifsIllisibles, motifsJunk,
    motifJunkEffectif, afficherDarija, queDarija, erreurLangue, note,
    raisonConfirmerGrise,
  },
  gestes: {
    setSansOuverture, setGroupeOuvert, choisirReponse, cliquerGroupe, setConfirmationCochee,
    setRappelLe, setRappelHeure, setErreurRappel, setRaisonAttente, setErreurRaison, setFrein,
    setErreurFrein, setMotifRefus, setErreurMotif, setMotifPerte, chargerMotifs, setPerduJunk,
    setMotifJunk, setQueDarija, setErreurLangue, setNote, appeler, fermer, confirmerFait,
  },
}) {
  const numeroSignale = useNumeroACorriger(etape)
  const sousPasJoint = ['pas_joint', 'autre'].includes(groupeActif?.cle) || reponseChoisie?.outcome === 'non_joint'
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <p className="text-sm font-medium">{questionsTouche.question}</p>
      {/* SUIVI-BLOCAGE — une réponse saisie AVANT l'échéance se dit : le
          serveur la date d'aujourd'hui (« traitée en avance », CAD44) et
          le reste du plan ne bouge pas. */}
      {enAvance && (
        <p className="text-xs text-muted-foreground" data-testid="reponse-en-avance">
          {REPONSE_EN_AVANCE}
        </p>
      )}
      {/* CAD12 — l'issue la plus importante (« le client accepte ») ne
          renvoie plus vers un autre écran à chercher : sur une touche qui
          porte son devis (`etape.devis`, contrat `relance_etape_v2`), un
          LIEN direct ouvre la fiche de CE devis, où « Accepter » est à
          portée de clic. Un lien, jamais une action de statut depuis le
          CRM : la chaîne Devis → BonCommande → Facture reste celle de
          Ventes (règle #4). Sans devis dans l'ERP, l'aide d'origine. */}
      {questionsTouche.aide && (etape.devis ? (
        <p className="text-xs text-muted-foreground" data-testid="aide-devis-accepte">
          Le client accepte ?{' '}
          <a
            href={`/ventes/devis?devis=${etape.devis}`}
            className="font-medium text-primary-text underline"
            onClick={(e) => {
              if (!navigate) return
              e.preventDefault()
              navigate(`/ventes/devis?devis=${etape.devis}`)
            }}
          >
            Marquer le devis{etape.devis_reference ? ` ${etape.devis_reference}` : ''} accepté
          </a>
          {' '}: la fiche passe en Signé et les relances s’arrêtent.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{questionsTouche.aide}</p>
      ))}
      {/* RLC3 — sur une touche MESSAGE, le panneau rappelle d'abord si le
          message a été ouvert. Ouvert : on le dit, et rien n'est demandé.
          Pas ouvert : une confirmation EXPLICITE, jamais un blocage —
          La commerciale peut parfaitement avoir écrit depuis son téléphone. */}
      {toucheMessage && messageOuvertLe && (
        <p
          className="text-xs text-muted-foreground"
          data-testid="rappel-message-ouvert"
        >
          Message ouvert à {messageOuvertLe} depuis l’ERP.
        </p>
      )}
      {toucheMessage && !messageOuvertLe && !issueAppel && (
        <label
          className="flex items-start gap-1.5 text-xs"
          data-testid="confirmer-sans-ouverture"
        >
          <input
            type="checkbox" className="mt-0.5" checked={sansOuverture}
            onChange={(e) => setSansOuverture(e.target.checked)}
          />
          {/* CAD84 — le canal de la touche est SUGGÉRÉ, jamais imposé
              (les deux boutons Appeler / WhatsApp sont toujours là) :
              la question ne présume plus qu'un message devait partir.
              Même mécanisme (case à cocher, jamais un blocage), formulation
              neutre. */}
          <span>{libelleSansOuverture}</span>
        </label>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={questionsTouche.question}
           aria-describedby={erreurOutcome ? `erreur-outcome-${etape.id}` : undefined}>
        {affichageReponses.map((item) => (item.genre === 'reponse' ? (
          <BoutonChoix
            key={`reponse-${item.idx}`} type="button" size="sm"
            choisi={reponseId === item.reponse.id} aria-pressed={reponseId === item.reponse.id}
            onClick={() => { setGroupeOuvert(''); choisirReponse(item.idx) }}
          >
            {item.reponse.label}
          </BoutonChoix>
        ) : (
          <BoutonChoix
            key={`groupe-${item.cle}`} type="button" size="sm"
            data-testid={`groupe-${item.cle}`}
            aria-expanded={groupeOuvert === item.cle}
            choisi={groupeOuvert === item.cle}
            onClick={() => cliquerGroupe(item)}
          >
            {item.label}
          </BoutonChoix>
        )))}
      </div>
      {/* La SECONDE rangée du groupe déplié : « Pas joint » (précision
          facultative, la première est déjà choisie), « Plus tard… » ou
          « Autre réponse » (rien de choisi d'avance). Chaque membre garde
          sa clé serveur : seul l'accès change. */}
      {groupeActif && (
        <div className="flex flex-col gap-1" data-testid={`sous-reponses-${groupeActif.cle}`}>
          {groupeActif.titre && (
            <p className="text-xs text-muted-foreground">{groupeActif.titre}</p>
          )}
          <div className="flex flex-wrap gap-1.5" role="group"
               aria-label={groupeActif.titre || groupeActif.label}>
            {groupeActif.membres.map(({ idx, reponse }) => (
              <BoutonChoix
                key={`membre-${idx}`} type="button" size="sm"
                aria-pressed={reponseId === reponse.id}
                choisi={reponseId === reponse.id}
                onClick={() => choisirReponse(idx, false)}
              >
                {reponse.label}
              </BoutonChoix>
            ))}
          </div>
        </div>
      )}
      {/* L5S-189 — sur un appel seulement, tant que le numéro n'est pas déjà signalé. */}
      {etape.canal === 'appel' && sousPasJoint && !numeroSignale && <NumeroSousLesReponses etape={etape} onFerme={fermer} />}
      {/* Un avertissement DÉCLARÉ par la table sur la réponse choisie (ex.
          « Ne plus me contacter » : opposition légale, irréversible). */}
      {reponseChoisie?.avertissement && (
        <p className="text-xs font-medium cs-refus" data-testid="avertissement-reponse">
          {reponseChoisie.avertissement}
        </p>
      )}
      {reponseChoisie?.confirmation && (
        <label className="flex items-start gap-1.5 text-xs" data-testid="confirmation-reponse">
          <input
            type="checkbox" className="mt-0.5" checked={confirmationCochee}
            onChange={(e) => setConfirmationCochee(e.target.checked)}
          />
          <span>{reponseChoisie.confirmation}</span>
        </label>
      )}
      {/* CAD17 — la suite annoncée vient du SERVEUR (`etape.suites`,
          dérivée du moteur) : jamais une phrase écrite par cadence.
          CAD11 — la case « perdu, motif junk » cochée change la suite
          réelle (le lead passe perdu : plus aucune relance, sans suite —
          `suite=False` côté serveur) : la phrase le dit alors. */}
      {reponseChoisie && (
        <p className="text-xs text-muted-foreground" data-testid="suite-reponse">
          {reponseChoisie.junk && perduJunk
            ? 'Le lead passe perdu (motif junk) : toutes ses relances s’arrêtent, sans aucune suite.'
            : suiteAnnoncee(etape, reponseChoisie, joursOuvres)}
        </p>
      )}
      {erreurOutcome && (
        <p className="text-xs cs-refus" role="alert" data-testid="erreur-outcome"
               id={`erreur-outcome-${etape.id}`}>
          {erreurOutcome}
        </p>
      )}
      {reponseChoisie?.date && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`rappel-le-${etape.id}`}>Rappeler le</Label>
            <Input id={`rappel-le-${etape.id}`} type="date" className="w-40"
                   min={aujourdhui} aria-invalid={Boolean(messageRappel)}
                   aria-describedby={messageRappel ? `erreur-rappel-le-${etape.id}` : undefined}
                   value={rappelLe}
                   onChange={(e) => { setRappelLe(e.target.value); setErreurRappel('') }} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`rappel-heure-${etape.id}`}>Heure</Label>
            <Input id={`rappel-heure-${etape.id}`} type="time" className="w-28"
                   aria-describedby={messageRappel ? `erreur-rappel-le-${etape.id}` : undefined}
                   value={rappelHeure}
                   onChange={(e) => { setRappelHeure(e.target.value); setErreurRappel('') }} />
          </div>
        </div>
      )}
      {/* CAD46 — « À rappeler le… », le contrôle le PLUS utilisé, passe
          par le même chemin que « Reporter » : il décale tout le reste du
          plan. La même phrase le dit, sous le champ. (« Plus tard » a sa
          propre suite — la veille — annoncée par le serveur.) */}
      {reponseChoisie?.date && reponseChoisie.outcome === 'rappel' && !estTacheLibre && (
        <p className="text-xs text-muted-foreground" data-testid="glissement-plan">
          {GLISSEMENT_DU_PLAN}
        </p>
      )}
      {reponseChoisie?.date && messageRappel && (
        <p className="text-xs cs-refus" role="alert" data-testid="erreur-rappel-le"
               id={`erreur-rappel-le-${etape.id}`}>
          {messageRappel}
        </p>
      )}
      {/* CIQ509 — « En attente d'un accord » : la RAISON de l'attente est
          OBLIGATOIRE (liste de la table du parcours, la même que celle du
          serveur) ; le refus s'affiche SOUS le champ (règle du 08/09). */}
      {reponseChoisie?.raison && (
        <div className="flex flex-col gap-1" data-testid="raison-attente">
          <Label className="text-xs" htmlFor={`raison-attente-${etape.id}`}>
            Raison de l’attente
          </Label>
          <select
            id={`raison-attente-${etape.id}`}
            className={messageRaison ? 'form-select is-invalid' : 'form-select'}
            value={raisonEffective}
            aria-describedby={messageRaison ? `erreur-raison-attente-${etape.id}` : undefined}
            onChange={(e) => { setRaisonAttente(e.target.value); setErreurRaison('') }}
          >
            <option value="">— Choisir la raison —</option>
            {(reponseChoisie.raisons ?? []).map((r) => (
              <option key={r.valeur} value={r.valeur}>{r.libelle}</option>
            ))}
          </select>
          {messageRaison && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-raison-attente"
               id={`erreur-raison-attente-${etape.id}`}>
              {messageRaison}
            </p>
          )}
        </div>
      )}
      {/* CADV119 — appel de décision, « Client joint » : le FREIN principal est
          OBLIGATOIRE (six valeurs, jamais une liste de plus) ; le refus 409 du
          serveur s'affiche SOUS le champ. */}
      {exigeFrein && (
        <div className="flex flex-col gap-1" data-testid="frein-principal">
          <Label className="text-xs" htmlFor={`frein-principal-${etape.id}`}>
            Frein principal (obligatoire)
          </Label>
          <select
            id={`frein-principal-${etape.id}`}
            className={messageFrein ? 'form-select is-invalid' : 'form-select'}
            value={freinEffectif}
            aria-describedby={messageFrein ? `erreur-frein-principal-${etape.id}` : undefined}
            onChange={(e) => { setFrein(e.target.value); setErreurFrein('') }}
          >
            <option value="">— Choisir le frein —</option>
            {Object.entries(FREINS_DECISION).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>{libelle}</option>
            ))}
          </select>
          {messageFrein && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-frein-principal"
               id={`erreur-frein-principal-${etape.id}`}>
              {messageFrein}
            </p>
          )}
          {aideFrein && <p className="text-xs text-muted-foreground" data-testid="aide-frein-principal">{aideFrein}</p>}
        </div>
      )}
      {/* CAD10 — le seul moment où la raison du refus est connue : la
          liste courte déjà paramétrée est PROPOSÉE, jamais exigée
          (« perdu » reste une décision humaine). Le motif part sur la
          ligne de chatter de la touche, pas sur le motif de perte. */}
      {reponseChoisie?.outcome === 'refuse' && (
        <div className="flex flex-col gap-1">
          <Label className="text-xs" htmlFor={`motif-refus-${etape.id}`}>
            Motif du refus (facultatif)
          </Label>
          <select
            id={`motif-refus-${etape.id}`}
            className={erreurMotif ? 'form-select is-invalid' : 'form-select'}
            value={motifRefus}
            aria-describedby={erreurMotif ? `erreur-motif-refus-${etape.id}` : undefined}
            onChange={(e) => { setMotifRefus(e.target.value); setErreurMotif('') }}
          >
            <option value="">— Sans motif —</option>
            {(motifs ?? []).map((m) => (
              <option key={m.id ?? m.nom} value={m.nom}>{m.nom}</option>
            ))}
          </select>
          {erreurMotif && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-motif-refus"
               id={`erreur-motif-refus-${etape.id}`}>
              {erreurMotif}
            </p>
          )}
        </div>
      )}
      {/* SUIVI-PARCOURS — « Perdu — clore le dossier » (étape « Décider la
          suite ») : le motif de perte est OBLIGATOIRE (MRY22 : « perdu »
          est une décision humaine, avec son motif). La liste est celle de
          Paramètres → CRM ; le lead passe Perdu et toutes ses relances
          s'arrêtent — la phrase de la réponse le dit avant le clic. */}
      {reponseChoisie?.motif_perte && (
        <div className="flex flex-col gap-1" data-testid="motif-perte">
          <Label className="text-xs" htmlFor={`motif-perte-${etape.id}`}>
            Motif de perte (obligatoire)
          </Label>
          <select
            id={`motif-perte-${etape.id}`}
            className={erreurMotif ? 'form-select is-invalid' : 'form-select'}
            value={motifPerte}
            aria-describedby={erreurMotif ? `erreur-motif-perte-${etape.id}` : undefined}
            onChange={(e) => { setMotifPerte(e.target.value); setErreurMotif('') }}
          >
            <option value="">— Choisir le motif —</option>
            {(motifs ?? []).map((m) => (
              <option key={m.id ?? m.nom} value={m.nom}>{m.nom}</option>
            ))}
          </select>
          {motifsIllisibles && (
            <p className="text-xs text-warning-text" role="status" data-testid="motif-perte-illisibles">
              Motifs illisibles —{' '}
              <button type="button" className="underline underline-offset-2" onClick={chargerMotifs}>
                Réessayer
              </button>
            </p>
          )}
          {motifs !== null && !motifsIllisibles && (motifs ?? []).length === 0 && (
            <p className="text-xs text-warning-text" data-testid="motif-perte-aucun">
              Aucun motif de perte n’est paramétré (Paramètres → CRM → Motifs de perte).
            </p>
          )}
          {erreurMotif && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-motif-perte"
               id={`erreur-motif-perte-${etape.id}`}>
              {erreurMotif}
            </p>
          )}
        </div>
      )}
      {/* CAD11 — la proposition « perdu, motif junk » en UN clic, jamais
          imposée : la case reste décochée tant que la commerciale ne
          décide pas. Sans motif junk paramétré, rien n'est proposé. */}
      {reponseChoisie?.junk && motifsJunk.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="proposition-perdu-junk">
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox" checked={perduJunk}
              aria-describedby={erreurMotif ? `erreur-perdu-junk-${etape.id}` : undefined}
              onChange={(e) => { setPerduJunk(e.target.checked); setErreurMotif('') }}
            />
            <span>Marquer le lead perdu — motif junk (pas un vrai prospect)</span>
          </label>
          {perduJunk && (
            <select
              aria-label="Motif junk"
              aria-describedby={erreurMotif ? `erreur-perdu-junk-${etape.id}` : undefined}
              className={erreurMotif ? 'form-select is-invalid' : 'form-select'}
              value={motifJunkEffectif}
              onChange={(e) => { setMotifJunk(e.target.value); setErreurMotif('') }}
            >
              {motifsJunk.map((m) => (
                <option key={m.id ?? m.nom} value={m.nom}>{m.nom}</option>
              ))}
            </select>
          )}
          {erreurMotif && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-perdu-junk"
               id={`erreur-perdu-junk-${etape.id}`}>
              {erreurMotif}
            </p>
          )}
        </div>
      )}
      {/* CAD63 — la langue se découvre au téléphone : la poser ICI, sans
          quitter la touche ni rouvrir la fiche. Jamais cochée d'office. */}
      {afficherDarija && (
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-1.5 text-xs" data-testid="ne-parle-que-darija">
            <input
              type="checkbox" checked={queDarija}
              aria-describedby={erreurLangue ? `erreur-langue-${etape.id}` : undefined}
              onChange={(e) => { setQueDarija(e.target.checked); setErreurLangue('') }}
            />
            <span>Le client ne parle que darija — enregistrer sa langue sur la fiche</span>
          </label>
          {erreurLangue && (
            <p className="text-xs cs-refus" role="alert" data-testid="erreur-langue"
               id={`erreur-langue-${etape.id}`}>
              {erreurLangue}
            </p>
          )}
        </div>
      )}
      <Textarea
        rows={2} placeholder="Note (optionnelle)"
        value={note} onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex flex-wrap justify-end gap-1.5">
        {/* CAD80 — rappeler depuis le panneau sans perdre la note : elle
            est gardée avant de céder la main au téléphone et retrouvée au
            retour, même si la page s'est rechargée. */}
        {etape.lead_telephone && !numeroSignale && (
          <Button size="sm" variant="outline" disabled={busy} onClick={appeler}
                  title="La note tapée est gardée pendant l’appel.">
            <Phone className="size-3.5" /> Appeler (note gardée)
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={fermer}>
          Annuler
        </Button>
        <BoutonDore
          size="sm"
          disabled={busy || Boolean(raisonConfirmerGrise)}
          onClick={confirmerFait}
        >
          Confirmer
        </BoutonDore>
      </div>
      {/* SUIVI-BLOCAGE — un bouton grisé dit pourquoi (règle fondateur du
          08/09 : le champ fautif, le message exact). */}
      {raisonConfirmerGrise && !busy && (
        <p className="text-right text-xs text-muted-foreground" data-testid="raison-confirmer">
          {raisonConfirmerGrise}
        </p>
      )}
    </div>
  )
}
