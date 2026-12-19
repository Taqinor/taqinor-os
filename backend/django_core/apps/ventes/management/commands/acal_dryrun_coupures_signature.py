"""ACAL2060 (liste seulement, « clause à instruire ») — À BLANC : les devis qui
portent une signature électronique, classés par rapport à
``regles_calcul.RETRAIT_COUPURES_LE`` (date ÉCRITE du retrait des coupures du
lot 20, D-ACAL-194), sans rien changer à cette date.

- signé AVANT la date : garde l'ancien rendu des coupures retirées à cette date
  (s'il était sorti du brouillon avant la coupure) ;
- signé À PARTIR de la date : prend le rendu neuf.

Le classement est celui du moteur, jamais recopié :
``regles_calcul._signe_electroniquement_avant_retrait`` (une signature sans
``signed_at`` compte comme antérieure). Chaque devis listé porte aussi son côté
de l'instant RÉEL enregistré pour le retrait des coupures 4 et 7
(``instant_retrait_coupures_schema``, ``None`` tant qu'il n'est pas posé) : un
devis « après la date » mais « avant l'instant réel » est le cas limite de la
clause. Les devis non signés sont COMPTÉS par statut, jamais listés.

Par devis : identifiant interne, référence, société (identifiant), statut,
date de signature, côté de la date, PDF signé archivé ou non. Ni montant, ni
nom (client ou signataire), ni téléphone.

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

    python manage.py acal_dryrun_coupures_signature [--company ID] [--ids 1,2]
"""
from collections import Counter

from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import ajouter_options, devis_du_perimetre, lecture_seule

AVANT, APRES = 'avant', 'à partir de'


def _jour(instant, fuseau):
    if instant is None:
        return 'sans date (comptée avant, prudence)'
    if getattr(instant, 'tzinfo', None) is not None:
        instant = instant.astimezone(fuseau)
    return instant.strftime('%Y-%m-%d %H:%M')


def classer(devis, retrait):
    """``AVANT`` / ``APRES`` : la règle du moteur, lue (une seule définition)."""
    from apps.ventes.domain.regles_calcul import _signe_electroniquement_avant_retrait
    return AVANT if _signe_electroniquement_avant_retrait(devis, retrait) else APRES


class Command(BaseCommand):
    help = ("ACAL2060 — À BLANC : devis signés électroniquement, classés avant / à partir de "
            "RETRAIT_COUPURES_LE ; non signés comptés par statut. N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        from apps.ventes.domain.regles_calcul import (
            FUSEAU_SIGNATURE, RETRAIT_COUPURES_LE, instant_retrait_coupures_schema,
        )
        ecrire = self.stdout.write
        cotes, non_signes = {AVANT: [], APRES: []}, Counter()
        with lecture_seule() as etat:
            reel = instant_retrait_coupures_schema()
            for devis in devis_du_perimetre(opts).select_related('signature').iterator():
                if not devis.signe_electroniquement:
                    non_signes[devis.statut] += 1
                    continue
                cote_reel = classer(devis, reel) if reel is not None else 'non posé'
                cotes[classer(devis, RETRAIT_COUPURES_LE)].append((devis, cote_reel))
        ecrire('ACAL2060 — signatures électroniques classées par rapport à RETRAIT_COUPURES_LE '
               f'({_jour(RETRAIT_COUPURES_LE, FUSEAU_SIGNATURE)}, heure de Casablanca)')
        ecrire(f'lecture seule : {etat}')
        ecrire('instant réel du retrait des coupures 4 et 7 : '
               + (f'{_jour(reel, FUSEAU_SIGNATURE)}, heure de Casablanca' if reel else 'non posé'))
        total = sum(non_signes.values())
        ecrire(f'non signés électroniquement (comptés, jamais listés) : {total}')
        ecrire('  par statut : ' + (', '.join(f'{s} {non_signes[s]}' for s in sorted(non_signes)) or '-'))
        libelles = {AVANT: 'signés AVANT la date (gardent l\'ancien rendu des coupures retirées)',
                    APRES: 'signés À PARTIR de la date (rendu neuf)'}
        for cote in (AVANT, APRES):
            ecrire(f'{libelles[cote]} : {len(cotes[cote])}')
            for devis, cote_reel in cotes[cote]:
                signature = devis.signature
                ecrire(f'  devis {devis.pk} (réf. {devis.reference}, société {devis.company_id}, {devis.statut}) : '
                       f'signé le {_jour(signature.signed_at, FUSEAU_SIGNATURE)} ; {cote} la date ; '
                       f'instant réel : {cote_reel} ; PDF signé archivé : '
                       f'{"oui" if signature.signed_pdf_key else "non"}')
        limites = [d.pk for d, cote_reel in cotes[APRES] if cote_reel == AVANT]
        ecrire(f'cas limite (signés à partir de la date mais avant l\'instant réel) : {len(limites)}'
               + (' : ' + ','.join(map(str, limites)) if limites else ''))
