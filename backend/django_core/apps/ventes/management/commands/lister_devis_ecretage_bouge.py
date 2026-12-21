"""Lot 69 (ecretage-liste) — LECTURE SEULE : les devis engagés dont le bloc d'écrêtage de l'onduleur
(``etude_params.onduleur_ecretage``, page client) a pu disparaître ou être recalculé après l'envoi.

Défaut réel du 04/12/2026 au lot 69 : redessiner ou re-simuler le calepinage d'un devis ENVOYÉ remettait
en file le calcul, qui réécrivait (ou retirait) le bloc sur place. La correction (``geler_document_engage``
→ ``ecretage_onduleur.poser_naissance``, VERSION 2) vaut pour l'avenir ; cette liste dit quels devis déjà
envoyés ont été touchés, pour un double contrôle AVANT toute correction.

Une ligne CSV par devis qui porte un bloc (ou un drapeau de naissance) ou qui devrait en porter un
(conception liée) :

    devis,reference,statut,portee,date_envoi,bloc_aujourdhui,bloc_calcule_le,chiffres_aujourdhui,
    recalcule_apres_envoi,etat_a_l_envoi,calepinage,variante,calepinage_modifie_le,
    calepinage_modifie_apres_envoi,motif

* ``portee`` : « à vérifier » pour un devis envoyé ; « signé, hors de portée » pour un devis accepté ou
  signé électroniquement — listé À PART (après les envoyés) et jamais compté dans les écarts à corriger ;
  « refusé ou expiré, à part » (envoyés eux aussi) listés en dernier, hors des écarts à corriger ;
* ``bloc_aujourdhui`` : ce que sert ``ecretage_onduleur.bloc_frais`` hors brouillon (le bloc rangé tel
  quel, sans relire l'empreinte) : « présent », ou « absent » avec la raison ;
* ``chiffres_aujourdhui`` : par option, la perte au champ de l'option (%, kWh/an : ``au_champ``, les
  chiffres de ``public/payload_onduleur.option_publique``), si la page la montre (seuil 1 %), le modèle
  supérieur et son surcoût TTC ;
* ``etat_a_l_envoi`` : le bloc n'a AUCUN historique (``etude_params`` est réécrit sur place, sans version
  ni journal ; la ``CalepinageVersion`` garde le dessin, jamais le bloc). Seules traces lues : la date
  ``calcule_le`` du bloc (antérieure à l'envoi : c'est le bloc du jour de l'envoi, rien ne l'a réécrit
  depuis) et le drapeau de naissance (date de la demande, empreinte de l'engagement). Sinon « état à
  l'envoi inconnu » et pourquoi ;
* ``calepinage_modifie_le`` : la dernière modification (``updated_at``) du porteur de la conception (la
  variante qui porte le devis, sinon le calepinage) ; ``updated_at`` bouge aussi à une re-simulation, la
  cause même du défaut. ``calepinage_modifie_apres_envoi`` : « oui » / « non », vide si une date manque.

Aucun nom de client : numéro interne et référence seulement. Dernière ligne (stdout) : le total.

RIEN n'est écrit ni mis en file : les seules lectures sont la requête des devis, ``bloc_frais`` (hors
brouillon : lecture du JSON, aucune empreinte recalculée) et ``calepinage.selectors.conception_du_devis``
(requêtes de lecture) ; aucun calcul d'empreinte, aucune simulation, aucun job. Une garde refuse en plus
toute requête d'écriture pendant la lecture (le devis concerné est listé avec ce motif).

    python manage.py lister_devis_ecretage_bouge --company-id <id> > ecretage_bouge.csv
"""
from __future__ import annotations

import csv
import logging
from datetime import datetime

from django.core.management.base import BaseCommand
from django.db import connection
from django.utils import timezone

logger = logging.getLogger(__name__)

COLONNES = ('devis', 'reference', 'statut', 'portee', 'date_envoi', 'bloc_aujourdhui', 'bloc_calcule_le',
            'chiffres_aujourdhui', 'recalcule_apres_envoi', 'etat_a_l_envoi', 'calepinage', 'variante',
            'calepinage_modifie_le', 'calepinage_modifie_apres_envoi', 'motif')
PORTEE_ENVOYE = 'à vérifier'
PORTEE_SIGNE = 'signé, hors de portée'
PORTEE_CLOS = 'refusé ou expiré, à part'
SANS_HISTORIQUE = ("etude_params est réécrit sur place, sans historique ni version : l'ancien bloc n'est "
                   'rangé nulle part')
_MOTS_D_ECRITURE = frozenset(('INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'COPY'))


class LectureSeuleViolee(Exception):
    """Une requête d'écriture tentée pendant la liste."""


class _RefusDesEcritures:
    """``connection.execute_wrapper`` : toute requête d'écriture est refusée et retenue."""

    def __init__(self):
        self.tentees = []

    def __call__(self, execute, sql, params, many, context):
        debut = (sql.decode() if isinstance(sql, bytes) else str(sql)).split()[:3]
        if debut and debut[0].upper() in _MOTS_D_ECRITURE:
            self.tentees.append(' '.join(debut))
            raise LectureSeuleViolee('écriture refusée pendant la lecture (%s)' % ' '.join(debut))
        return execute(sql, params, many, context)


def _date(valeur):
    """Un ``datetime`` conscient, depuis un ``datetime`` ou une chaîne ISO ; ``None`` si illisible. Pure."""
    if isinstance(valeur, str):
        try:
            valeur = datetime.fromisoformat(valeur)
        except ValueError:
            return None
    if not isinstance(valeur, datetime):
        return None
    return timezone.make_aware(valeur, timezone.get_default_timezone()) if timezone.is_naive(valeur) else valeur


def _texte_date(valeur):
    return timezone.localtime(valeur).isoformat(timespec='minutes') if valeur is not None else ''


def chiffres_du_bloc(bloc):
    """Par option, les chiffres que la page lit du bloc (``option_publique`` : ``au_champ``, seuil
    d'affichage, modèle supérieur, surcoût). Pure."""
    from apps.ventes.domain.ecretage_onduleur import SEUIL_AFFICHAGE_PCT

    morceaux = []
    for option, donnees in sorted(((bloc or {}).get('options') or {}).items()):
        donnees = donnees if isinstance(donnees, dict) else {}
        au_champ = donnees.get('au_champ') or {}
        if au_champ.get('pct') is None:
            morceaux.append('%s : aucun écrêtage lisible (%s)' % (option, donnees.get('motif') or 'sans motif'))
            continue
        perte = round(float(au_champ['pct']), 2)
        texte = '%s : %s %% (%s kWh/an), %s' % (option, perte, au_champ.get('kwh_an'),
                                                'montré' if perte >= SEUIL_AFFICHAGE_PCT else 'non montré (< 1 %)')
        superieur = donnees.get('superieur') or {}
        if superieur.get('designation'):
            texte += ', supérieur %s kW, surcoût %s MAD TTC' % (superieur.get('kw'), superieur.get('surcout_ttc'))
        morceaux.append(texte)
    return ' ; '.join(morceaux)


def ligne_du_devis(devis, *, signe, conception, clos=False):
    """La ligne CSV d'un devis engagé, ou ``None`` quand il ne porte aucun bloc et n'a aucune conception
    liée (rien à vérifier). ``conception`` : le rendu de ``calepinage.selectors.conception_du_devis``
    (``None`` sans conception). Pure : aucune requête."""
    from apps.ventes.domain.ecretage_onduleur import CLE, CLE_EMPREINTE_ENGAGEE, CLE_NAISSANCE, bloc_frais

    range_ = (devis.etude_params or {}).get(CLE)
    if not isinstance(range_, dict) and conception is None:
        return None
    envoi = _date(devis.date_envoi)
    servi = bloc_frais(devis)  # hors brouillon : le JSON rangé tel quel, aucune empreinte relue
    calcule_le = _date((servi or {}).get('calcule_le'))
    recalcule = ''
    if servi is not None:
        bloc_aujourdhui, chiffres = 'présent', chiffres_du_bloc(servi)
        if calcule_le is None or envoi is None:
            etat = "état à l'envoi inconnu : %s illisible ou absente ; %s" % (
                'date de calcul du bloc' if calcule_le is None else "date d'envoi", SANS_HISTORIQUE)
        elif calcule_le <= envoi:
            recalcule = 'non'
            etat = "bloc calculé avant l'envoi et jamais réécrit depuis : c'est celui du jour de l'envoi"
        else:
            recalcule = 'oui'
            etat = "état à l'envoi inconnu : bloc recalculé %s après l'envoi ; %s" % (
                _duree(calcule_le - envoi), SANS_HISTORIQUE)
    elif isinstance(range_, dict) and range_.get(CLE_NAISSANCE) is True:
        bloc_aujourdhui, chiffres = 'absent : drapeau de naissance, bloc jamais né', ''
        etat = "absent à l'envoi : naissance demandée le %s (empreinte de l'engagement %s), aucun bloc né" % (
            range_.get('demandee_le') or 'date inconnue', 'rangée' if range_.get(CLE_EMPREINTE_ENGAGEE) else 'absente')
    else:
        bloc_aujourdhui, chiffres = ('absent : bloc rangé sans empreinte' if isinstance(range_, dict)
                                     else 'absent : aucun bloc rangé'), ''
        etat = ("état à l'envoi inconnu : aucun bloc servi aujourd'hui ; un bloc retiré ou jamais calculé ne "
                "se distinguent pas, %s" % SANS_HISTORIQUE)
    porteur = (conception or {}).get('variante') or (conception or {}).get('calepinage')
    modifie_le = _date(getattr(porteur, 'updated_at', None))
    apres = '' if modifie_le is None or envoi is None else ('oui' if modifie_le > envoi else 'non')
    return {'devis': devis.pk, 'reference': devis.reference or '', 'statut': devis.statut,
            'portee': PORTEE_SIGNE if signe else (PORTEE_CLOS if clos else PORTEE_ENVOYE),
            'date_envoi': _texte_date(envoi),
            'bloc_aujourdhui': bloc_aujourdhui, 'bloc_calcule_le': _texte_date(calcule_le),
            'chiffres_aujourdhui': chiffres, 'recalcule_apres_envoi': recalcule, 'etat_a_l_envoi': etat,
            'calepinage': getattr((conception or {}).get('calepinage'), 'pk', '') or '',
            'variante': getattr((conception or {}).get('variante'), 'pk', '') or '',
            'calepinage_modifie_le': _texte_date(modifie_le), 'calepinage_modifie_apres_envoi': apres,
            'motif': '' if conception is not None else 'aucune conception liée aujourd\'hui'}


def _duree(ecart):
    minutes = int(ecart.total_seconds() // 60)
    return '%d min' % minutes if minutes < 24 * 60 else '%d j' % (minutes // (24 * 60))


def total(lignes):
    """La ligne de total (envoyés seulement pour les écarts ; signés comptés à part). Pure."""
    envoyes = [li for li in lignes if li.get('portee') == PORTEE_ENVOYE]
    signes = [li for li in lignes if li.get('portee') == PORTEE_SIGNE]
    erreurs = [li for li in lignes if li.get('portee') == 'erreur']
    texte = ('total : %d devis envoyé(s) listé(s), dont %d calepinage modifié après l\'envoi, %d bloc recalculé '
             'après l\'envoi, %d état à l\'envoi inconnu ; %d devis signé(s) ou accepté(s) listé(s) à part, '
             'hors de portée' % (
                 len(envoyes), sum(li['calepinage_modifie_apres_envoi'] == 'oui' for li in envoyes),
                 sum(li['recalcule_apres_envoi'] == 'oui' for li in envoyes),
                 sum(li['etat_a_l_envoi'].startswith("état à l'envoi inconnu") for li in envoyes), len(signes)))
    texte += ' ; %d devis refusé(s) ou expiré(s) listé(s) à part' % sum(
        li.get('portee') == PORTEE_CLOS for li in lignes)
    if erreurs:
        texte += ' ; %d devis non lu(s) : la liste est incomplète' % len(erreurs)
    return texte


class Command(BaseCommand):
    help = ("Lot 69 — liste en CSV (lecture seule) les devis envoyés dont le bloc d'écrêtage de l'onduleur "
            "a pu bouger après l'envoi ; les devis signés ou acceptés sont listés à part.")

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        from apps.calepinage.selectors import conception_du_devis
        from apps.ventes.models import Devis
        from apps.ventes.selectors_calepinage import devis_est_signe

        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n')
        sortie.writeheader()
        garde, envoyes, signes, clos = _RefusDesEcritures(), [], [], []
        fermes = (Devis.Statut.REFUSE, Devis.Statut.EXPIRE)  # envoyés eux aussi : section à part
        qs = (Devis.objects.filter(company_id=options['company_id'],
                                   statut__in=(Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE) + fermes)
              .select_related('company', 'signature').order_by('pk'))
        with connection.execute_wrapper(garde):
            for devis in qs.iterator(chunk_size=200):
                avant = len(garde.tentees)
                signe = devis.statut == Devis.Statut.ACCEPTE or devis_est_signe(devis)
                try:
                    ligne = ligne_du_devis(devis, signe=signe, clos=devis.statut in fermes,
                                           conception=conception_du_devis(devis.pk, devis.company))
                except Exception as exc:  # noqa: BLE001 — un devis en erreur est listé, la liste continue
                    logger.warning('lister_devis_ecretage_bouge : devis %s non lu', devis.pk, exc_info=True)
                    ligne = dict.fromkeys(COLONNES, '')
                    ligne.update(devis=devis.pk, reference=devis.reference or '', statut=devis.statut,
                                 portee='erreur', motif='%s : %s' % (type(exc).__name__, str(exc)[:200]))
                if len(garde.tentees) > avant:
                    ligne = ligne or dict(dict.fromkeys(COLONNES, ''), devis=devis.pk, portee='erreur')
                    ligne['motif'] = '; '.join(m for m in (ligne['motif'], 'écriture refusée pendant la lecture (%s)'
                                                           % ', '.join(garde.tentees[avant:])) if m)
                if ligne is not None:
                    {PORTEE_SIGNE: signes, PORTEE_CLOS: clos}.get(ligne['portee'], envoyes).append(ligne)
        for ligne in envoyes + signes + clos:  # signés puis refusés/expirés À PART, après les envoyés
            sortie.writerow(ligne)
        self.stdout.write(total(envoyes + signes + clos))
