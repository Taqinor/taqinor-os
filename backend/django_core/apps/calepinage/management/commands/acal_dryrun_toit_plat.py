"""ACAL1250 (D-ACAL-62, fondateur 15/12/2026) — DRY-RUN : les calepinages qui
CHANGERAIENT si un pan « Toit plat » à pente non nulle (curseur, 22° par
défaut) se calculait comme un toit plat.

« Comme un toit plat » : pente de toiture 0 et inclinaison des modules lue sur
le châssis posé (``geometry.tiltDeg``), sinon SUPPOSÉE (D-ACAL-168), jamais la
valeur du curseur — c'est ``core.calepinage.pans_poses.orientation_du_pan(...,
toit_plat_corrige=True)``. Le nombre de modules et le matériel de pose ne sont
PAS relistés : la traduction lit déjà la pente 0 de tout toit plat (D-ACAL-149,
``tests/test_traduction_layout.py::test_un_toit_plat_au_curseur_garde_ses_rangees``).

Par calepinage (conception principale et variantes) : identifiant, société,
catégorie, NOMS des grandeurs qui changent. Jamais de montant, de référence de
devis ni de nom de client. Catégories (devis du calepinage et de ses
variantes, la plus protectrice l'emporte) :

* ``libre`` — aucun devis, ou brouillon seulement ;
* ``devis envoyé`` — envoyé, refusé ou expiré : deviendrait « à
  resynchroniser », le devis n'est jamais réécrit ;
* ``devis accepté ou signé`` — EXCLU, garde son calcul.

La production n'est pas recalculée hors ligne (PVGIS) : chaque calepinage
dont l'inclinaison change est compté « production non évaluée hors ligne »,
et la commande ne conclut jamais « aucun » tant qu'il en reste.

LECTURE SEULE : toute requête autre qu'un SELECT est refusée pendant la
commande ; aucun appel réseau.

    python manage.py acal_dryrun_toit_plat --dry-run [--company <id|slug>]
"""
from __future__ import annotations

import math

from django.apps import apps as registre
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from apps.calepinage.selectors_devis import etats_des_devis_du_calepinage
from core.calepinage.pans_poses import lire_pans, orientation_du_pan

ENTETE = 'DRY-RUN ACAL1250 (lecture seule) — aucune écriture'
NOTE = ('Nombre de modules et matériel de pose : déjà calculés à plat pour tout '
        'toit plat (D-ACAL-149), inchangés par la règle.')
LIBRE = 'libre'
ENVOYE = 'devis envoyé (deviendra à resynchroniser)'
EXCLU = 'devis accepté ou signé (EXCLU, garde son calcul)'
#: Statuts ventes d'un devis remis au client (``Devis.Statut``).
STATUTS_REMIS = ('envoye', 'refuse', 'expire')
STATUT_ACCEPTE = 'accepte'
INCLINAISON = 'inclinaison des modules lue pour la production'
PRODUCTION = 'production (non évaluée hors ligne : PVGIS)'
CHAINES = 'regroupement des chaînes électriques par orientation'


def _zones(document):
    zones = (document.get('zones') or document.get('areas')
             or document.get('pans') or [])
    return [z for z in zones if isinstance(z, dict)] if isinstance(zones, list) else []


def _pente_non_nulle(zone):
    pente = zone.get('pitchDeg')
    if pente is None:
        pente = zone.get('pitch')
    try:
        pente = float(pente)
    except (TypeError, ValueError):
        return False
    return math.isfinite(pente) and pente != 0.0


def _visee(zone):
    """La règle ne vise qu'un « Toit plat » à pente NON NULLE."""
    return zone.get('roofType') == 'flat' and _pente_non_nulle(zone)


def _groupes(cles):
    """La partition des pans posés par orientation (indices regroupés)."""
    groupes = {}
    for indice, cle in cles:
        groupes.setdefault(cle, []).append(indice)
    return sorted(groupes.values())


def grandeurs_qui_changent(document):
    """Les NOMS des grandeurs d'un document qui changeraient avec la règle
    (liste vide sinon). Pure : aucune base, aucun réseau."""
    if not isinstance(document, dict):
        return []
    zones = _zones(document)
    if not any(_visee(z) for z in zones):
        return []
    pans = [p for p in lire_pans(document) if p.get('kind') == 'toit']
    avant, apres, change = [], [], False
    for indice, (zone, pan) in enumerate(zip(zones, pans)):
        if not pan.get('modules'):
            continue
        aujourd_hui = orientation_du_pan(zone)
        regle = orientation_du_pan(zone, toit_plat_corrige=_visee(zone))
        if regle['inclinaison_deg'] != aujourd_hui['inclinaison_deg']:
            change = True
        avant.append((indice, (aujourd_hui['inclinaison_deg'], aujourd_hui['azimut_deg'])))
        apres.append((indice, (regle['inclinaison_deg'], regle['azimut_deg'])))
    if not change:
        return []
    noms = [INCLINAISON, PRODUCTION]
    if _groupes(avant) != _groupes(apres):
        noms.append(CHAINES)
    return noms


def _categorie(etats):
    if any(statut == STATUT_ACCEPTE or signe for statut, signe in etats):
        return EXCLU
    if any(statut in STATUTS_REMIS for statut, _ in etats):
        return ENVOYE
    return LIBRE


def _societe(valeur):
    """L'identifiant de société de ``--company`` (id ou slug), qui doit exister."""
    if not valeur:
        return None
    Company = registre.get_model('authentication', 'Company')
    filtre = {'pk': int(valeur)} if str(valeur).isdigit() else {'slug': valeur}
    company_id = Company.objects.filter(**filtre).values_list('pk', flat=True).first()
    if company_id is None:
        raise CommandError('société inconnue : %s (champ --company)' % valeur)
    return company_id


def _lecture_seule(execute, sql, params, many, context):
    if not str(sql).lstrip().upper().startswith('SELECT'):
        raise CommandError("écriture refusée : cette commande ne fait que lire")
    return execute(sql, params, many, context)


def releve(company_id=None):
    """``[(calepinage, société, catégorie, [noms])]`` des calepinages qui changeraient."""
    Calepinage = registre.get_model('calepinage', 'Calepinage')
    Variante = registre.get_model('calepinage', 'CalepinageVariante')
    calepinages = Calepinage.objects.order_by('company_id', 'pk')
    variantes = Variante.objects.all()
    if company_id is not None:
        calepinages = calepinages.filter(company_id=company_id)
        variantes = variantes.filter(company_id=company_id)
    documents_des_variantes = {}
    for calepinage_id, document in variantes.values_list('calepinage_id', 'roof_layout'):
        documents_des_variantes.setdefault(calepinage_id, []).append(document)
    lignes = []
    for calepinage in calepinages.only('pk', 'company_id', 'devis_id', 'roof_layout'):
        noms = []
        for document in [calepinage.roof_layout] + documents_des_variantes.get(calepinage.pk, []):
            noms += [n for n in grandeurs_qui_changent(document) if n not in noms]
        if noms:
            lignes.append((calepinage.pk, calepinage.company_id,
                           _categorie(etats_des_devis_du_calepinage(calepinage)), noms))
    return lignes


class Command(BaseCommand):
    help = ('ACAL1250 — liste (lecture seule) les calepinages qui changeraient si un '
            '« Toit plat » à pente non nulle se calculait comme un toit plat.')

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true',
                            help='Obligatoire : la commande ne fait que lire.')
        parser.add_argument('--company', default=None,
                            help='Identifiant (ou slug) de société ; défaut : toutes.')

    def handle(self, *args, **options):
        if not options.get('dry_run'):
            raise CommandError("ajoutez --dry-run : cette commande n'écrit jamais")
        with connection.execute_wrapper(_lecture_seule):
            lignes = releve(_societe(options.get('company')))
        sortie = [ENTETE, NOTE, '',
                  'Colonnes : calepinage | société | catégorie | grandeurs qui changeraient']
        sortie += ['calepinage %d | société %d | %s | %s' % (pk, cie, categorie, ' ; '.join(noms))
                   for pk, cie, categorie, noms in lignes]
        par_categorie = {c: sum(1 for ligne in lignes if ligne[2] == c)
                         for c in (LIBRE, ENVOYE, EXCLU)}
        non_evalues = sum(1 for ligne in lignes if PRODUCTION in ligne[3])
        sortie += ['', '%d libre(s) ; %d lié(s) à un devis envoyé ; %d exclu(s) (devis '
                   'accepté ou signé).' % (par_categorie[LIBRE], par_categorie[ENVOYE],
                                           par_categorie[EXCLU])]
        if non_evalues:
            sortie.append('%d calepinage(s) à production non évaluée hors ligne : la liste '
                          'n\'est pas close tant qu\'ils ne sont pas re-simulés.' % non_evalues)
        elif not lignes:
            sortie.append('aucun calepinage ne changerait.')
        self.stdout.write('\n'.join(sortie))
