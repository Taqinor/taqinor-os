"""ACAL1230 (D-CIQ-28, fondateur 15/12/2026) — À BLANC : les devis C&I dont
l'étude CHANGERAIT avec la facture d'été de la fiche. Aucune réparation.

Concerné : devis commercial ou industriel, étude C&I RANGÉE sur la feuille
« facture d'hiver » (``facture_hiver_mad``), lead « Été différent » coché, et
étude rangée SANS la trace D-CIQ-28 (calculée sous la règle d'avant :
``etude_ci._trace_ete``). Rangé par statut, comme le décide
``etude_ci.ete_de_la_fiche_lu`` :

* brouillon — changerait au prochain recalcul de l'étude ;
* envoyé, accepté, refusé, expiré — NE BOUGE PAS (règle d'avant gardée),
  listé pour information.

Les devis C&I au lead « Été différent » SANS étude rangée sont seulement
comptés (non évaluables sans calcul). Nature du changement : « mois d'été »
(montant d'été déclaré, différent de l'hiver de la fiche), « trace seule »
(été déclaré égal à l'hiver : mêmes chiffres), « alerte seule » (case cochée
sans montant : été supposé égal à l'hiver, dit). Aucun calcul n'est rejoué.

Sortie : identifiant interne du devis, société (identifiant), statut, nature.
Jamais de montant, de référence de devis ni de nom de client.

LECTURE SEULE : toute requête autre qu'un SELECT est refusée pendant la
commande (patron d'``acal_dryrun_toit_plat``) ; aucun appel réseau.

    python manage.py acal_dryrun_ete_ci [--company ID]
"""
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

ENTETE = 'DRY-RUN ACAL1230 (lecture seule) — aucune écriture, aucune réparation'
BROUILLON = 'brouillon'
#: Ordre d'impression des statuts (``Devis.Statut``).
STATUTS = ('brouillon', 'envoye', 'accepte', 'refuse', 'expire')
CHANGERAIT = 'changerait au prochain recalcul de l\'étude'
IMMOBILE = 'ne bouge pas (règle d\'avant gardée), listé pour information'
MOIS_ETE = "mois d'été (montant d'été déclaré)"
TRACE_SEULE = "trace seule (été déclaré égal à l'hiver de la fiche : mêmes chiffres)"
ALERTE_SEULE = "alerte seule (été coché sans montant : supposé égal à l'hiver)"


def _lecture_seule(execute, sql, params, many, context):
    if not str(sql).lstrip().upper().startswith('SELECT'):
        raise CommandError("écriture refusée : cette commande ne fait que lire")
    return execute(sql, params, many, context)


def _nombre(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def nature(lead):
    """La nature du changement pour un lead « Été différent » coché."""
    ete, hiver = _nombre(getattr(lead, 'facture_ete', None)), _nombre(getattr(lead, 'facture_hiver', None))
    if not ete or ete <= 0:
        return ALERTE_SEULE
    return TRACE_SEULE if ete == hiver else MOIS_ETE


def releve(company_id=None):
    """``(lignes, sans_etude)`` : ``lignes`` = ``[(devis, société, statut, nature)]``
    des devis dont l'étude changerait avec l'été ; ``sans_etude`` = ``{statut: n}``."""
    from apps.ventes.domain.etude_ci import CLE_ETUDE_CI, MODES, _trace_ete
    from apps.ventes.models import Devis

    devis = (Devis.objects.filter(mode_installation__in=MODES, lead__ete_differente=True)
             .select_related('lead').order_by('company_id', 'pk'))
    if company_id is not None:
        devis = devis.filter(company_id=company_id)
    lignes, sans_etude = [], {}
    for d in devis.only('pk', 'company_id', 'statut', 'etude_params', 'lead__facture_ete',
                        'lead__facture_hiver', 'lead__ete_differente'):
        params = d.etude_params if isinstance(d.etude_params, dict) else {}
        rangee = params.get(CLE_ETUDE_CI)
        if not isinstance(rangee, dict) or not rangee:
            sans_etude[d.statut] = sans_etude.get(d.statut, 0) + 1
            continue
        if rangee.get('feuille_consommation_retenue') != 'facture_hiver_mad' or _trace_ete(rangee):
            continue
        lignes.append((d.pk, d.company_id, d.statut, nature(d.lead)))
    return lignes, sans_etude


class Command(BaseCommand):
    help = ("ACAL1230 — À BLANC : devis C&I dont l'étude changerait avec la facture d'été "
            "de la fiche, rangés par statut. N'écrit rien, ne répare rien.")

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None,
                            help='identifiant de la société ; défaut : toutes')

    def handle(self, *args, **options):
        with connection.execute_wrapper(_lecture_seule):
            lignes, sans_etude = releve(options.get('company'))
        sortie = [ENTETE, '', 'Colonnes : devis (identifiant interne) | société | nature du changement']
        for statut in STATUTS + tuple(sorted({s for _, _, s, _ in lignes} - set(STATUTS))):
            du_statut = [ligne for ligne in lignes if ligne[2] == statut]
            sortie.append('')
            sortie.append('%s — %d devis — %s' % (
                statut, len(du_statut), CHANGERAIT if statut == BROUILLON else IMMOBILE))
            sortie += ['devis %d | société %d | %s' % (pk, cie, nat) for pk, cie, _, nat in du_statut]
        sortie.append('')
        sortie.append('Sans étude rangée (non évaluables sans calcul) : %s.' % (
            ', '.join('%s %d' % (s, n) for s, n in sorted(sans_etude.items())) or 'aucun'))
        changeraient = sum(1 for ligne in lignes if ligne[2] == BROUILLON)
        sortie.append('%d brouillon(s) changerai(en)t ; %d devis émis ne bouge(nt) pas.' % (
            changeraient, len(lignes) - changeraient))
        self.stdout.write('\n'.join(sortie))
