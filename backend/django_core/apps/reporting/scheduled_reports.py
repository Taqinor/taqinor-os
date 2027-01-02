"""N79 — Envoi par email programmé des rapports sauvegardés (Celery Beat).

Une tâche unique (`reporting.email_saved_reports`) décide, à chaque exécution, des
rapports DUS : ceux dont `schedule` correspond à la cadence courante (quotidienne
le matin, hebdomadaire le lundi) et qui ont au moins un destinataire. Pour chacun,
elle rend le rapport ciblé en .xlsx (builder partagé `apps.records.xlsx`) et
l'envoie via le backend email configuré.

Principes (règles fondatrices) :
  - NO-OP sûr : sans email configuré (clé Brevo/SMTP), AUCUN envoi réseau — la
    tâche se contente de ne rien envoyer (comportement actuel préservé). On
    réutilise `apps.ventes.email_service.is_email_configured`.
  - MULTI-TENANT : chaque rapport est rendu DANS la portée de sa société (jamais
    de fuite inter-société) ; le rendu est borné par `company`.
  - DÉFENSIF/IDEMPOTENT : chaque rapport est traité isolément (try/except) ; une
    erreur n'arrête pas les suivants. Aucune donnée métier n'est mutée (seul
    `last_sent_at` du rapport envoyé est horodaté).
  - Aucun prix d'achat / marge n'est jamais exposé (rapports client-safe).
  Texte utilisateur en FRANÇAIS ; code/identifiants en anglais.
"""
import json
import logging
import re
from types import SimpleNamespace

from celery import shared_task

logger = logging.getLogger(__name__)

CASABLANCA_TZ = 'Africa/Casablanca'


def _casablanca_now():
    from django.utils import timezone
    try:
        from zoneinfo import ZoneInfo
        return timezone.now().astimezone(ZoneInfo(CASABLANCA_TZ))
    except Exception:  # pragma: no cover - zoneinfo absent (très improbable)
        logger.warning("casablanca now : échec ignoré, comportement dégradé", exc_info=True)
        return timezone.localtime()


def _is_email_configured():
    """Réutilise l'helper de configuration email des ventes (Brevo/SMTP)."""
    try:
        from apps.ventes.email_service import is_email_configured
        return is_email_configured()
    except Exception:  # pragma: no cover - défensif
        logger.warning("is email configured : échec ignoré, comportement dégradé", exc_info=True)
        return False


# ── F25 / K19 — les droits de CHAQUE destinataire ───────────────────────────
#
# Seul un compte interne ACTIF de la société reçoit, un rendu borné à la fois
# par ses droits et par ceux du propriétaire. Une adresse inconnue n'a aucun
# droit à lire : rien n'est envoyé. Au moindre doute : rien n'est envoyé.

MOTIF_SANS_DROIT = ("Le destinataire n'a pas le droit de lire ou d'exporter "
                    'les données de ce rapport : rien envoyé.')
MOTIF_PORTEES = ('Le propriétaire et le destinataire ne voient pas les mêmes '
                 'dossiers : rien envoyé à cette adresse.')
MOTIF_FILTRE = ('Ce rapport est filtré sur un champ que le destinataire ne '
                'peut pas voir : rien envoyé à cette adresse.')
MOTIF_DESACTIVE = 'Compte désactivé : rien envoyé.'
MOTIF_INCONNUE = ("Cette adresse n'est pas celle d'un compte actif de la "
                  'société : rien envoyé.')
MOTIF_NUMERO_INCONNU = ("Ce numéro n'est pas celui d'un compte actif de la "
                        'société : rien envoyé.')
MOTIF_WHATSAPP = 'Envoi refusé par le fournisseur WhatsApp.'
MOTIF_PORTAIL = ('Compte portail : ce rapport est réservé aux comptes '
                 'internes.')
MOTIF_TABLEAU = ("Aucun bloc de ce tableau de bord n'est ouvert à la fois au "
                 'propriétaire et au destinataire.')
MOTIF_RENDU = ('Rendu du rapport impossible (cible introuvable, format ou '
               'données indisponibles).')
MOTIF_BACKEND = 'Envoi refusé par le backend email.'

#: Métriques calculées (sans jeu de données) qui suivent la portée du lecteur.
#: Toute autre est un chiffre de la société ENTIÈRE : jamais pour un compte borné.
METRIQUES_BORNEES = frozenset({
    'reporting.ca_ht', 'reporting.ca_ttc', 'reporting.panier_moyen',
    'reporting.encaisse_ht', 'reporting.ca_signe_ht',
    'reporting.encaisse_ttc'})


MOTIF_SANS_EXPORT = ("Le destinataire peut consulter mais n'a pas le droit "
                     'd\'exporter (reporting) : aucun fichier envoyé.')
MOTIF_PROPRIETAIRE_SANS_EXPORT = ("La personne qui a programmé l'envoi n'a "
                                  "plus le droit d'export : envoi suspendu.")
MOTIF_RIEN = 'Aucune donnée à envoyer : rien envoyé.'
#: Préfixe des lignes d'un envoi « à la demande » : hors cadence.
MARQUE_MANUEL = 'Envoi à la demande.'


class RapportVide(Exception):
    """D16 — le rapport n'a aucune donnée : il ne part pas."""


class DestinataireRefuse(Exception):
    """Ce destinataire ne doit rien recevoir ; le message est le motif écrit."""


def cle_adresse(adresse):
    """« Amina <amina@x.ma> » et « AMINA@x.ma » sont la même adresse."""
    from email.utils import parseaddr
    return (parseaddr(adresse)[1] or adresse).strip().lower()


def partager_destinataires(company, adresses):
    """``(inconnues, [(adresse, comptes actifs)], désactivées)``.

    Un compte d'une AUTRE société n'est pas cherché : l'adresse reste
    inconnue et rien ne le signale."""
    from django.contrib.auth import get_user_model
    from django.db.models.functions import Lower, Trim

    cles = {a: cle_adresse(a) for a in adresses}
    comptes = {}
    for compte in (get_user_model().objects.filter(company=company)
                   .annotate(adresse_cle=Lower(Trim('email')))
                   .filter(adresse_cle__in=set(cles.values()) - {''})
                   .select_related('role').order_by('pk')):
        comptes.setdefault(compte.adresse_cle, []).append(compte)
    return _partager(cles, comptes)


def cle_numero(numero):
    """« 06 12 34 56 78 » et « +212612345678 » sont le même numéro."""
    from apps.crm.selectors import normalize_phone_key
    return normalize_phone_key(numero)


def partager_numeros(company, numeros):
    """Jumeau de :func:`partager_destinataires` pour les numéros WhatsApp."""
    from django.contrib.auth import get_user_model

    cles = {n: cle_numero(n) for n in numeros}
    cherchees, comptes = set(cles.values()) - {''}, {}
    for compte in (get_user_model().objects.filter(company=company)
                   .exclude(phone_number=None).exclude(phone_number='')
                   .select_related('role').order_by('pk')):
        cle = cle_numero(compte.phone_number)
        if cle in cherchees:
            comptes.setdefault(cle, []).append(compte)
    return _partager(cles, comptes)


def _partager(cles, comptes):
    inconnues, internes, desactives, vues = [], [], [], set()
    for adresse, cle in cles.items():
        if cle not in comptes:
            inconnues.append(adresse)
            continue
        if cle in vues:
            continue
        vues.add(cle)
        actifs = [c for c in comptes[cle] if c.is_active]
        if actifs:
            internes.append((adresse, actifs))
        else:
            desactives.append(adresse)
    return inconnues, internes, desactives


def adresses_sans_compte(company, adresses, partager=partager_destinataires):
    """Les adresses (ou numéros) qui ne peuvent rien recevoir : aucun compte
    interne actif de la société. Contrôlé à l'enregistrement, puis à l'envoi."""
    inconnues, internes, desactives = partager(company, adresses)
    return inconnues + desactives + [
        adresse for adresse, comptes in internes
        if any(c.portee != c.PORTEE_INTERNE for c in comptes)]


def comptes_du_rendu(owner, lecteurs):
    """Les comptes qui bornent ENSEMBLE le rendu (destinataire d'abord)."""
    if any(c.portee != c.PORTEE_INTERNE for c in lecteurs):
        raise DestinataireRefuse(MOTIF_PORTAIL)
    comptes = {c.pk: c for c in lecteurs}
    if owner is not None:
        comptes.setdefault(owner.pk, owner)
    return list(comptes.values())


def acteur_commun(comptes):
    """Le compte dont la portée est contenue dans celle de tous les autres ;
    ``None`` si aucune n'est contenue dans les autres."""
    from core.scoping import visible_user_ids
    portees = [(c, visible_user_ids(c)) for c in comptes]
    for compte, vus in portees:
        if all(autres is None or (vus is not None and set(vus) <= set(autres))
               for _autre, autres in portees):
            return compte
    return None


def _champs_interdits_a(jeu, comptes):
    from core.data_explorer import champs_interdits, get_dataset

    from .rapport_builder import champs_gated
    return set(champs_gated(jeu)).union(
        *(champs_interdits(get_dataset(jeu), c) for c in comptes))


def lecture_commune(jeu, spec, company, owner, lecteurs=()):
    """``(acteur, spec)`` d'une lecture de ``jeu``.

    Sans ``lecteurs`` : le propriétaire, comme toujours. Avec : le compte à la
    portée la plus étroite et une spec sans AUCUN champ interdit à l'un d'eux,
    ou :class:`DestinataireRefuse`."""
    from core import data_explorer as moteur

    from .rapport_builder import spec_sans_champs_gated

    spec = spec_sans_champs_gated(jeu, spec)
    if not lecteurs:
        return owner, spec
    comptes = comptes_du_rendu(owner, lecteurs)
    try:
        for lecteur in lecteurs:
            moteur.exiger_export_dataset(jeu, lecteur)
    except moteur.DatasetNonAutorise as exc:
        raise DestinataireRefuse(MOTIF_SANS_DROIT) from exc
    moteur.exiger_lecture_dataset(jeu, owner)
    dataset = moteur.get_dataset(jeu)
    acteur = acteur_commun(comptes)
    if acteur is None:
        qs = dataset['provider'](company, lecteurs[0])
        if any(moteur._borne_portee(qs, c) is not qs for c in comptes):
            raise DestinataireRefuse(MOTIF_PORTEES)
        acteur = lecteurs[0]  # jeu sans responsable : la portée n'y joue pas
    interdits = _champs_interdits_a(jeu, comptes)
    if interdits:
        lue = moteur._spec_lue(spec)
        cles = ('select', 'filters', 'group_by', 'order_by', 'aggregates')
        positions = [lue[cle] for cle in cles]
        propres = dict(zip(cles, moteur._sans_champs_interdits(
            interdits, *positions)))
        du_proprietaire = moteur._sans_champs_interdits(
            _champs_interdits_a(jeu, [owner] if owner else []), *positions)
        if propres['filters'] != du_proprietaire[1]:
            # Retirer ce filtre livrerait PLUS de lignes qu'au propriétaire.
            raise DestinataireRefuse(MOTIF_FILTRE)
        if not (propres['select'] or propres['group_by']
                or propres['aggregates']):
            propres['select'] = [f for f in dataset['fields']
                                 if f not in interdits]
        spec = {**spec, **propres}
    return acteur, spec


# ── Rendu d'un rapport → (en-têtes, lignes). Borné à la société. ─────────────

def _company_filter(company):
    """Filtre société d'un rendu. AANA27 — un rapport SANS société ne voit
    RIEN (filtre vide) : jamais ``{}``, qui rendait les données de TOUTES les
    sociétés (258 lignes, produits de 2 sociétés, dans un e-mail ou un lien
    public)."""
    if company is None:
        return {'pk__in': []}
    return {'company': company}


def render_sales(report, acteur=None):
    """Funnel des leads par étape (miroir léger de reports.sales_report).

    F25 — borné comme l'écran à la portée de ``acteur`` (défaut : le
    propriétaire)."""
    from apps.crm import stages as stage_mod
    from apps.crm.models import Lead

    from .services import borner_portee

    co = _company_filter(report.company)
    leads = Lead.objects.filter(is_archived=False, **co)
    acteur = acteur or getattr(report, 'owner', None)
    if acteur is not None:
        leads = borner_portee(leads, acteur, 'leads')
    periode = getattr(report, 'periode_envoi', None)
    if periode is not None and periode.du:  # D16 — pistes CRÉÉES sur la période
        leads = leads.filter(date_creation__date__gte=periode.du,
                             date_creation__date__lte=periode.au)
    rows = []
    # AANA21 / D-AANA-1 — même funnel que reports.sales_report : un lead perdu
    # ne compte dans aucune étape (jamais « signé »).
    for key in stage_mod.STAGES:
        rows.append([
            stage_mod.STAGE_LABELS.get(key, key),
            leads.filter(stage=key, perdu=False).count(),
        ])
    return ['Étape', 'Leads'], rows


def render_stock(report):
    """Produits + quantités en stock (jamais de prix d'achat)."""
    from apps.stock.models import Produit

    co = _company_filter(report.company)
    rows = []
    for p in Produit.objects.filter(**co).order_by('nom'):
        rows.append([
            getattr(p, 'nom', '') or '',
            getattr(p, 'sku', '') or '',
            getattr(p, 'quantite_stock', 0) or 0,
        ])
    return ['Produit', 'Référence', 'Quantité en stock'], rows


def render_service(report):
    """Tickets SAV par statut (vue service)."""
    from apps.sav.models import Ticket

    co = _company_filter(report.company)
    tickets = Ticket.objects.filter(**co)
    labels = dict(Ticket.Statut.choices)
    rows = []
    for value, _label in Ticket.Statut.choices:
        rows.append([
            labels.get(value, value),
            tickets.filter(statut=value).count(),
        ])
    return ['Statut', 'Tickets'], rows


_RENDERERS = {
    'sales': render_sales,
    'stock': render_stock,
    'service': render_service,
}


# ── NTDATA37 — cibles CONSTRUITES par l'utilisateur (dashboard / requête) ───
#
# Les 3 rapports ci-dessus sont FIGÉS : leur contenu est écrit en Python. Un
# abonnement doit aussi pouvoir viser ce que l'utilisateur a bâti lui-même —
# un tableau de bord (NTDATA32) ou une requête sauvegardée (FG382).
#
# DEUX FORMATS, choisis par la NATURE de la cible et pas par une préférence :
# un tableau de bord est une MISE EN PAGE (plusieurs blocs, des titres) → PDF ;
# une requête est un TABLEAU (des lignes, des colonnes) → XLSX, qu'on ouvre et
# qu'on retrie.
#
# RIEN N'EST INVENTÉ : les deux rendus rejouent la cible via
# `core.data_explorer` / `core.dashboard_data`, avec le scoping société et la
# liste blanche de champs que ces moteurs imposent déjà. Un widget en erreur
# est RENDU COMME TEL dans le PDF — jamais remplacé par un tableau vide qui
# laisserait croire qu'il n'y avait rien à voir.

MIME_XLSX = ('application/vnd.openxmlformats-officedocument'
             '.spreadsheetml.sheet')
MIME_PDF = 'application/pdf'

#: Feuille de style du PDF de tableau de bord. CONSTANTE séparée (et jamais
#: interpolée) : elle contient des « % » — `width:100%` — qui casseraient un
#: formatage `%`, exactement ce que flake8 F509/F507 a attrapé ici.
_STYLE_PDF = (
    'body{font-family:sans-serif;font-size:11px}'
    'h1{font-size:16px}h2{font-size:13px;margin:12px 0 4px}'
    'table{border-collapse:collapse;width:100%}'
    'th,td{border:1px solid #ccc;padding:3px 5px;text-align:left}'
    '.erreur{color:#a00}.vide{color:#666;font-style:italic}'
)


def _echappe(valeur):
    """Échappe une valeur pour l'insérer dans le HTML du PDF."""
    from django.utils.html import escape
    return escape('' if valeur is None else str(valeur))


def jeu_du_widget(widget, company):
    """ADRG157 — jeu lu par un widget : celui de sa métrique nommée (même
    priorité que ``core.dashboard_data``), sinon son ``dataset``."""
    if widget.get('type') != 'metrique' and not widget.get('metrique'):
        return widget.get('dataset')
    from apps.semantic.services import MetriqueInconnue, get_metric
    try:
        return get_metric(company, widget.get('metrique') or widget.get('cle')).dataset
    except MetriqueInconnue:
        return None


def _widget_commun(widget, jeu, report, lecteurs):
    """F25 — ``widget`` tel que propriétaire ET destinataires peuvent le lire ;
    lève (bloc refusé) sinon."""
    from apps.semantic.services import MetriqueInconnue, get_metric
    from authentication.permissions import peut_lire_module
    from core.dashboard_data import (
        REPARTITION_LANGUE, TYPE_METRIQUE, TYPE_REPARTITION_LANGUE,
    )
    from core.scoping import visible_user_ids

    comptes = comptes_du_rendu(report.owner, lecteurs)
    metrique = widget.get('type') == TYPE_METRIQUE or widget.get('metrique')
    cite = [widget.get('filtres_globaux'), widget.get('group_by')]
    if metrique:
        try:
            definition = get_metric(
                report.company, widget.get('metrique') or widget.get('cle'))
        except MetriqueInconnue:
            return widget  # l'exécution rend l'erreur nommée
        if definition.est_adaptateur:
            adaptateur = definition.mesure['adapter']
            prefixe = adaptateur.split('.')[0]
            module = {'reporting': 'ventes'}.get(prefixe, prefixe)
            if not all(peut_lire_module(c, module) for c in lecteurs):
                raise DestinataireRefuse(MOTIF_SANS_DROIT)
            bornes = [c for c in comptes if visible_user_ids(c) is not None]
            # Deux comptes bornés : la portée « devis » (auteur OU responsable
            # du lead) de l'un n'est pas contenue dans celle de l'autre.
            if len(bornes) > 1 or (
                    bornes and adaptateur not in METRIQUES_BORNEES):
                raise DestinataireRefuse(MOTIF_PORTEES)
            return widget
        cite += [definition.mesure, definition.filtres,
                 definition.dimensions_par_defaut]
    elif widget.get('type') == TYPE_REPARTITION_LANGUE:
        jeu = REPARTITION_LANGUE['dataset']
    if not jeu:
        return widget
    _acteur, spec = lecture_commune(
        jeu, None if metrique else widget.get('spec'), report.company,
        report.owner, lecteurs)
    # Ce qui n'est pas dans la spec (mesure, filtres globaux) ne peut pas être
    # purgé : un champ interdit cité là refuse le bloc.
    mots = {m.split('__')[0] for m in re.findall(
        r'\w+', json.dumps(cite, default=str, ensure_ascii=False))}
    if mots & _champs_interdits_a(jeu, comptes):
        raise DestinataireRefuse(MOTIF_SANS_DROIT)
    return {**widget, 'spec': spec}


def rendre_dashboard_html(report, dashboard, lecteurs=()):
    """Le HTML du PDF d'un tableau de bord (fonction PURE, testable seule).

    Un widget en ERREUR est affiché AVEC son message : un tableau de bord qui
    tait un widget cassé ment par omission. Un widget sans ligne affiche
    « aucune donnée » plutôt qu'un cadre vide.

    F25 — ``lecteurs`` : les comptes internes à qui CE PDF est destiné.
    """
    from types import SimpleNamespace

    from core.dashboard_data import executer_dashboard
    from core.data_explorer import (
        ChampNonAutorise, DatasetInconnu, DatasetNonAutorise,
        exiger_export_dataset,
    )

    from .rapport_builder import sans_cles_interdites, spec_sans_champs_gated

    # AANA25 — un PDF de tableau de bord part par e-mail et par lien PUBLIC :
    # les champs sous permission (``gated_fields``) de chaque widget sont
    # retirés de sa spec AVANT exécution, puis de ses lignes.
    layout = dict(dashboard.layout or {})
    widgets_purges = []
    refus = {}  # ADRG146 — widget dont le propriétaire n'a pas l'export du jeu
    acteur, refuses = report.owner, 0
    if lecteurs:
        comptes = comptes_du_rendu(report.owner, lecteurs)
        acteur = acteur_commun(comptes) or comptes[0]
    for index, widget in enumerate(layout.get('widgets') or []):
        if isinstance(widget, dict):
            jeu = jeu_du_widget(widget, report.company)
            try:
                if jeu:
                    exiger_export_dataset(jeu, report.owner)
                if lecteurs:
                    widget = _widget_commun(widget, jeu, report, lecteurs)
                elif jeu:
                    widget = {**widget, 'spec': spec_sans_champs_gated(
                        jeu, widget.get('spec'))}
            except (DatasetNonAutorise, DatasetInconnu, ChampNonAutorise,
                    DestinataireRefuse) as exc:
                ident = widget.get('id') or f'widget-{index}'
                refus[ident] = str(exc)  # non exécuté : bloc d'erreur, jamais tu
                widget = {'id': ident, 'titre': widget.get('titre', '')}
                refuses += 1
        widgets_purges.append(widget)
    if lecteurs and refuses and refuses == len(widgets_purges):
        raise DestinataireRefuse(MOTIF_TABLEAU)
    layout['widgets'] = widgets_purges
    donnees = executer_dashboard(
        SimpleNamespace(layout=layout), report.company, acteur)
    if getattr(report, 'periode_envoi', None) is not None and not refus and not any(
            w.get('rows') or w.get('erreur') or w.get('valeur')
            for w in donnees['widgets']):
        raise RapportVide()
    blocs = []
    for widget in donnees['widgets']:
        titre = _echappe(widget.get('titre') or widget.get('id') or '')
        erreur = refus.get(widget.get('id')) or widget.get('erreur')
        if erreur:
            blocs.append(
                '<section><h2>%s</h2><p class="erreur">%s</p></section>'
                % (titre, _echappe(erreur)))
            continue
        lignes = sans_cles_interdites(
            widget.get('rows') or [], widget.get('dataset'))
        if not lignes and widget.get('valeur'):  # métrique sans détail
            blocs.append('<section><h2>%s</h2><p>%s</p></section>'
                         % (titre, _echappe(widget['valeur'])))
            continue
        if not lignes:
            blocs.append(
                '<section><h2>%s</h2><p class="vide">Aucune donnée sur la '
                'période.</p></section>' % titre)
            continue
        colonnes = list(lignes[0].keys())
        entete = ''.join('<th>%s</th>' % _echappe(c) for c in colonnes)
        corps = ''.join(
            '<tr>%s</tr>' % ''.join(
                '<td>%s</td>' % _echappe(ligne.get(c)) for c in colonnes)
            for ligne in lignes)
        blocs.append(
            '<section><h2>%s</h2><table><thead><tr>%s</tr></thead>'
            '<tbody>%s</tbody></table></section>' % (titre, entete, corps))
    titre_page = _echappe(dashboard.titre or report.name)
    return ('<html><head><meta charset="utf-8"><style>' + _STYLE_PDF
            + '</style></head><body><h1>' + titre_page + '</h1>'
            + ''.join(blocs) + '</body></html>')


def _rendre_dashboard(report, lecteurs=()):
    """``(bytes, titre, filename, content_type)`` du PDF d'un dashboard."""
    dashboard = report.resoudre_cible()
    if dashboard is None:
        return None, None, None, None
    html = rendre_dashboard_html(report, dashboard, lecteurs)
    try:
        from core.pdf import render_pdf
        contenu = render_pdf(html=html, company=report.company)
    except Exception:  # pragma: no cover - dépend de WeasyPrint
        logger.warning('email_saved_reports: rendu PDF du dashboard %s en '
                       'échec (rapport %s)', dashboard.pk, report.pk,
                       exc_info=True)
        return None, None, None, None
    titre = dashboard.titre or report.name
    return contenu, titre, f'{_nom_fichier(titre)}.pdf', MIME_PDF


def _rendre_saved_query(report, lecteurs=()):
    """``(bytes, titre, filename, content_type)`` du XLSX d'une requête."""
    from core import data_explorer

    from .export_fichier import ligne_coupure, octets_xlsx, plafond_atteint
    from .rapport_builder import _sans_colonnes_interdites

    requete = report.resoudre_cible()
    if requete is None:
        return None, None, None, None
    try:  # ADRG123 — propriétaire sans le code d'export du jeu : aucun fichier
        data_explorer.exiger_export_dataset(requete.dataset, report.owner)
    except (data_explorer.DatasetNonAutorise, data_explorer.DatasetInconnu):
        return None, None, None, None
    try:
        # AANA25 — e-mail planifié ET lien public : jamais de champ sous
        # permission, même si le propriétaire (admin) pouvait le voir.
        acteur, spec = lecture_commune(
            requete.dataset, requete.spec, report.company, report.owner,
            lecteurs)
        lignes = data_explorer.run_query(
            requete.dataset, report.company, acteur, spec)
    except DestinataireRefuse:
        raise
    except Exception:
        logger.warning('email_saved_reports: exécution de la requête %s en '
                       'échec (rapport %s)', requete.pk, report.pk,
                       exc_info=True)
        return None, None, None, None
    if not lignes and getattr(report, 'periode_envoi', None) is not None:
        raise RapportVide()
    entetes = list(lignes[0].keys()) if lignes else []
    tableau = [[ligne.get(c, '') for c in entetes] for ligne in lignes]
    entetes, tableau = _sans_colonnes_interdites(
        entetes, tableau, requete.dataset)
    limite = plafond_atteint(requete.spec, len(lignes))
    if limite:
        tableau = tableau + [ligne_coupure(limite)]
    titre = requete.titre or report.name
    try:
        contenu = octets_xlsx(entetes, tableau, sheet_title=titre[:31])
    except Exception:  # pragma: no cover - dépend d'openpyxl
        logger.warning('email_saved_reports: sérialisation xlsx en échec '
                       '(rapport %s)', report.pk, exc_info=True)
        return None, None, None, None
    return contenu, titre, f'{_nom_fichier(titre)}.xlsx', MIME_XLSX


def _nom_fichier(base):
    """Nom de fichier sûr dérivé d'un titre (jamais vide)."""
    sur = ''.join(c for c in (base or '') if c.isalnum() or c in ('-', '_'))
    return sur or 'rapport'


JEU_DU_GENRE = {'stock': 'stock_produits'}  # ADRG158 / D-ADRG-15 — genre figé → jeu dont l'export est exigé
MOTIF_SANS_EXPORT_STOCK = "Le propriétaire n'a pas le droit d'export du stock : envoi suspendu."


MODULE_DU_GENRE = {'sales': 'ventes', 'service': 'installations'}  # ADRG159 — module LU (``lecture_source``)


def lecture_du_genre_refusee(kind, user):  # ``LectureDuModule`` au nom de ``user``
    from .gardes_lecture import lecture_source
    module = MODULE_DU_GENRE.get(kind)
    return bool(module and user is not None
                and not lecture_source(module)().has_permission(SimpleNamespace(user=user), None))


def _motif_du_genre(report):
    from authentication.permissions import peut_lire_module
    fige = report.target_kind in ('sales', 'stock', 'service')
    if fige and report.owner and not peut_lire_module(report.owner, 'reporting'):
        return ("Le propriétaire n'a pas le droit de lecture du module "
                "reporting : envoi suspendu.")
    if lecture_du_genre_refusee(report.target_kind, report.owner):
        return (f"Le propriétaire n'a pas le droit de lecture du module "
                f"{MODULE_DU_GENRE[report.target_kind]} : envoi suspendu.")
    if _export_du_genre_refuse(report):
        return MOTIF_SANS_EXPORT_STOCK
    from .envois_periodes import peut_exporter_fichier
    if report.owner and not peut_exporter_fichier(report.owner):  # D23
        return MOTIF_PROPRIETAIRE_SANS_EXPORT
    return ''


def _export_du_genre_refuse(report):
    return _genre_refuse_a(report.target_kind, report.owner)


def _genre_refuse_a(kind, user):
    from core.data_explorer import DatasetNonAutorise, exiger_export_dataset
    if lecture_du_genre_refusee(kind, user):
        return True
    try:
        if kind in JEU_DU_GENRE:
            exiger_export_dataset(JEU_DU_GENRE[kind], user)
    except DatasetNonAutorise:
        return True
    return False


def _acteur_du_genre(report, lecteurs):
    """F25 — au nom de qui rendre un rapport figé. ``is_responsable`` + lecture
    du module reporting : la garde des écrans correspondants. Seules les ventes y ont une portée de rôle."""
    from authentication.permissions import peut_lire_module
    comptes = comptes_du_rendu(report.owner, lecteurs)
    if any(not c.is_responsable or not peut_lire_module(c, 'reporting')
           or _genre_refuse_a(report.target_kind, c)
           for c in lecteurs):
        raise DestinataireRefuse(MOTIF_SANS_DROIT)
    acteur = acteur_commun(comptes)
    if acteur is None and report.target_kind == 'sales':
        raise DestinataireRefuse(MOTIF_PORTEES)
    return acteur


def _rendre_legacy(report, lecteurs=()):
    """Les 3 rapports FIGÉS — rendu inchangé, au format .xlsx."""
    renderer = _RENDERERS.get(report.target_kind)
    # AANA27 — aussi gardé ici : `render_report_xlsx` y entre directement.
    if renderer is None or getattr(report, 'company_id', None) is None or _export_du_genre_refuse(report):
        return None, None, None, None
    acteur = _acteur_du_genre(report, lecteurs) if lecteurs else None
    try:
        headers, rows = (renderer(report, acteur)
                         if report.target_kind == 'sales' else renderer(report))
    except Exception:  # pragma: no cover - défensif (modèle/requête)
        logger.warning('email_saved_reports: rendu %r en échec (rapport %s)',
                       report.target_kind, report.pk, exc_info=True)
        return None, None, None, None
    if getattr(report, 'periode_envoi', None) is not None and not (
            rows if report.target_kind == 'stock' else any(r[1] for r in rows)):
        raise RapportVide()
    try:
        from apps.records.xlsx import workbook_bytes
        title = report.get_target_kind_display()
        return (workbook_bytes(headers, rows, sheet_title=title), title,
                f'{report.target_kind}.xlsx', MIME_XLSX)
    except Exception:  # pragma: no cover - dépend d'openpyxl
        logger.warning('email_saved_reports: sérialisation xlsx en échec '
                       '(rapport %s)', report.pk, exc_info=True)
        return None, None, None, None


def _rendre_croise(report, lecteurs=()):
    """D16 — rapport croisé : moteur du constructeur, mêmes droits par
    destinataire ; filtré sur la période quand son jeu porte un mois."""
    import copy

    from core import data_explorer

    from .envois_periodes import definitions_visibles_q, spec_sur_periode
    from .models import RapportDefinition
    from .rapport_abonnements import rendre_abonnement

    definitions = RapportDefinition.objects.filter(
        company=report.company, pk=report.cible_id)
    if report.owner is not None:
        definitions = definitions.filter(definitions_visibles_q(report.owner))
    definition = definitions.first()
    if definition is None:
        return None, None, None, None
    try:
        data_explorer.exiger_export_dataset(definition.dataset, report.owner)
    except (data_explorer.DatasetNonAutorise, data_explorer.DatasetInconnu):
        return None, None, None, None
    periode = getattr(report, 'periode_envoi', None)
    lue = copy.copy(definition)
    lue.spec = spec_sur_periode(definition, periode)
    demande = SimpleNamespace(
        rapport_def=lue, format='xlsx', pk=report.pk, lecteur=report.owner,
        refuser_vide=periode is not None)
    nom, contenu, mime = rendre_abonnement(demande, lecteurs)
    return contenu, definition.titre or report.name, nom, mime


CAUSE_PROPRIETAIRE_INACTIF = 'Propriétaire du rapport désactivé : envoi suspendu.'  # ADRG156


def _proprietaire_inactif(report):
    return report.owner_id is not None and not report.owner.is_active


def rendre_rapport(report, lecteurs=()):
    """NTDATA37 — rend N'IMPORTE QUELLE cible : ``(bytes, titre, nom, mime)``.

    ``(None, None, None, None)`` quand la cible est introuvable ou le rendu
    impossible — l'appelant journalise alors un envoi en échec AVEC son motif,
    plutôt que d'envoyer une pièce jointe vide.

    F25 — ``lecteurs`` (comptes internes destinataires) borne AUSSI le rendu à
    leurs droits, ou lève :class:`DestinataireRefuse`. Un envoi et un lien les
    donnent toujours.
    """
    from .models import SavedReport

    # AANA27 — un rapport sans société n'a AUCUN rendu (ni e-mail, ni lien).
    if getattr(report, 'company_id', None) is None or _proprietaire_inactif(report):
        return None, None, None, None
    if report.target_kind == SavedReport.TargetKind.DASHBOARD:
        return _rendre_dashboard(report, lecteurs)
    if report.target_kind == SavedReport.TargetKind.QUERY:
        return _rendre_saved_query(report, lecteurs)
    if report.target_kind == SavedReport.TargetKind.RAPPORT:
        return _rendre_croise(report, lecteurs)
    return _rendre_legacy(report, lecteurs)


def render_report_xlsx(report):
    """Rend un SavedReport en octets .xlsx (builder partagé). None si échec.

    CONTRAT HISTORIQUE CONSERVÉ (deux valeurs, format .xlsx) pour les appelants
    d'avant NTDATA37. Les nouvelles cibles passent par :func:`rendre_rapport`,
    qui rend AUSSI le nom de fichier et le type MIME — un PDF de dashboard
    servi en .xlsx ne s'ouvrirait nulle part.
    """
    contenu, titre, _nom, _mime = _rendre_legacy(report)
    return contenu, titre


def _send_report_email(report, content, title, filename=None,
                       content_type=None, destinataires=None):
    """Envoie la pièce jointe aux destinataires via le backend configuré.

    F25 — ``destinataires`` : le groupe qui partage CE fichier (défaut : toute
    la liste du rapport).

    NO-OP (renvoie False) si l'email n'est pas configuré ou sans destinataire.
    Best-effort : toute exception est capturée, jamais propagée.

    NTDATA37 — ``filename``/``content_type`` sont facultatifs et retombent sur
    le .xlsx historique : un appelant d'avant ce lot obtient EXACTEMENT le même
    message. Un PDF de tableau de bord servi sous un nom .xlsx ne s'ouvrirait
    nulle part, d'où ces deux paramètres."""
    recipients = (report.recipient_list() if destinataires is None
                  else destinataires)
    if not recipients or not _is_email_configured():
        return False
    try:
        from django.conf import settings
        from django.core.mail import EmailMessage, get_connection

        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', '') or 'noreply@erp.local'
        from .envois_periodes import textes_du_message
        subject, body = textes_du_message(
            report.name, title, getattr(report, 'periode_envoi', None),
            _casablanca_now())
        # AMSG80 — un backend qui lève est un ÉCHEC journalisé, jamais un « envoyé ».
        connection = get_connection(fail_silently=False)
        msg = EmailMessage(
            subject=subject, body=body, from_email=from_email,
            to=recipients, connection=connection)
        msg.attach(
            filename or f'{report.target_kind}.xlsx', content,
            content_type or MIME_XLSX)
        return msg.send(fail_silently=False)  # nombre remis (0 ⇒ échec)
    except Exception:  # pragma: no cover - dépend du backend réel
        logger.warning('email_saved_reports: envoi en échec (rapport %s)',
                       report.pk, exc_info=True)
        return False


def journaliser_envoi(report, canal, destinataires, statut, erreur=''):
    """NTDATA40 — trace UNE tentative de diffusion (réussie ou non).

    ``company`` est reprise DU RAPPORT (côté serveur, jamais d'un corps de
    requête). Best-effort : un journal qui échoue ne doit jamais empêcher — ni
    faire croire à — un envoi ; il est simplement logué."""
    from .models import EnvoiRapport
    if statut == 'echec' and getattr(report, 'echecs_envoi', None) is not None:
        report.echecs_envoi.append(erreur)
    if getattr(report, 'envoi_manuel', False):
        erreur = f'{MARQUE_MANUEL} {erreur}'.strip()
    periode = getattr(report, 'periode_envoi', None)
    try:
        return EnvoiRapport.objects.create(
            company=report.company,
            saved_report=report,
            canal=canal,
            destinataires=', '.join(destinataires or []),
            statut=statut,
            erreur=(erreur or '')[:2000],
            periode_du=getattr(periode, 'du', None),
            periode_au=getattr(periode, 'au', None),
        )
    except Exception:  # pragma: no cover - défensif
        logger.warning('journaliser_envoi: écriture impossible (rapport %s)',
                       getattr(report, 'pk', None), exc_info=True)
        return None


def _envoyer_un_lot(report, adresses, lecteurs):
    """Un rendu, un message, une ligne d'historique. Vrai si le message part."""
    from .diffusion_views import envoyer_lien
    from .envois_periodes import peut_exporter_fichier

    whatsapp = report.canal == 'whatsapp'
    erreur, statut = '', ''
    try:
        content, title, filename, content_type = (
            rendre_rapport(report, lecteurs))
        if content is None:
            erreur = MOTIF_RENDU
        elif not all(peut_exporter_fichier(c) for c in lecteurs):  # D23
            erreur = MOTIF_SANS_EXPORT
        elif whatsapp:  # le lien, jamais la pièce jointe
            if not envoyer_lien(report, adresses[0], lecteurs):
                erreur = MOTIF_WHATSAPP
        else:
            # Toute la liste : l'appel historique, inchangé.
            groupe = ({} if adresses == report.recipient_list()
                      else {'destinataires': adresses})
            if not _send_report_email(report, content, title, filename,
                                      content_type, **groupe):
                erreur = MOTIF_BACKEND
    except DestinataireRefuse as exc:
        erreur = str(exc)
    except RapportVide:
        erreur, statut = MOTIF_RIEN, 'rien_a_envoyer'
    except Exception:  # un destinataire en échec n'arrête pas les suivants
        logger.warning('email_saved_reports: échec sur un destinataire du '
                       'rapport %s', report.pk, exc_info=True)
        erreur = MOTIF_RENDU
    journaliser_envoi(report, report.canal, adresses,
                      statut or ('echec' if erreur else 'envoye'), erreur)
    return not erreur


def _horodater(report, now):
    """Un envoi à la demande ne décale jamais la cadence."""
    if not getattr(report, 'envoi_manuel', False):
        report.last_sent_at = now
        report.save(update_fields=['last_sent_at'])


def _envoyer_a_chacun(report, destinataires, now):
    """F25 — chaque compte interne à part, avec SES droits ; jamais une adresse
    ni un numéro sans compte actif. Vrai si au moins un message est parti ;
    ``last_sent_at`` est posé dès le premier."""
    whatsapp = report.canal == 'whatsapp'
    partager = partager_numeros if whatsapp else partager_destinataires
    inconnues, internes, desactives = partager(report.company, destinataires)
    parti = False
    for adresse, comptes in internes:
        if _envoyer_un_lot(report, [adresse], comptes) and not parti:
            parti = True
            _horodater(report, now)
    for adresse in desactives:
        journaliser_envoi(report, report.canal, [adresse], 'echec', MOTIF_DESACTIVE)
    for adresse in inconnues:
        journaliser_envoi(report, report.canal, [adresse], 'echec',
                          MOTIF_NUMERO_INCONNU if whatsapp else MOTIF_INCONNUE)
    return parti


def _due_schedules(now):
    """Cadences dues à l'instant `now` (Casablanca).

    La tâche est planifiée chaque jour (06:00) et le lundi (06:00). Pour rester
    robuste quelle que soit l'horloge réelle d'invocation, on considère « daily »
    toujours dû, « weekly » dû le lundi (le mardi pour finir un envoi
    interrompu), et
    « monthly » (NTDATA38) dû les jours du mois pouvant porter un envoi."""
    due = {'daily'}
    if now.weekday() in (0, 1):  # lundi ; mardi : fin d'un envoi interrompu
        due.add('weekly')  # affiné par rapport dans `_rapport_est_du`.
    due.add('monthly')  # affiné par rapport dans `_rapport_est_du`.
    return due


def _heure_ok(report, now):
    """Fenêtre horaire du rapport (NTDATA38).

    `heure_envoi` NULL = comportement HISTORIQUE : aucune contrainte d'heure,
    le rapport part au passage du planificateur. Renseignée, ACEL31 (D-ACEL-1 =
    heure_respectee) : dû dès que l'heure locale est ATTEINTE (passage manqué
    ⇒ passage suivant) ; une seule ligne par jour (`_deja_journalise_ce_jour`)."""
    heure = getattr(report, 'heure_envoi', None)
    return heure is None or now.hour >= int(heure)


def _jour_du(report, jour):
    """``jour`` est-il un jour d'envoi de la cadence du rapport ?"""
    if report.schedule == 'monthly':
        return jour.day == int(getattr(report, 'jour_du_mois', 1) or 1)
    return report.schedule != 'weekly' or jour.weekday() == 0


def _debut_de_l_envoi(report, now):
    """Minuit du jour d'envoi : aujourd'hui, ou hier quand aujourd'hui n'en est
    pas un (un envoi arrêté tard le soir se finit le lendemain)."""
    from datetime import timedelta
    minuit = now.replace(hour=0, minute=0, second=0, microsecond=0)
    hier = minuit - timedelta(days=1)
    return hier if not _jour_du(report, minuit) and _jour_du(report, hier) else minuit


def _lignes_de_l_envoi(report, now):
    """``(canal, destinataires, heure)`` de l'historique de l'envoi en cours."""
    from datetime import timedelta
    from .models import EnvoiRapport
    demain = now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    return list(EnvoiRapport.objects.filter(
        company_id=report.company_id, saved_report=report,
        envoye_le__gte=_debut_de_l_envoi(report, now), envoye_le__lt=demain
    ).exclude(erreur__startswith=MARQUE_MANUEL).values_list('canal', 'destinataires', 'envoye_le'))


def destinataires_du_canal(report):
    return (report.whatsapp_list() if report.canal == 'whatsapp'
            else report.recipient_list())


def _adresses_restantes(report, now):
    """Destinataires (une fois chacun) sans ligne d'historique pour cet envoi : chaque adresse a
    la sienne, un envoi interrompu reprend donc aux suivantes, sans doublon
    (ni la casse ni le nom affiché ne comptent, comme au partage des lots)."""
    lignes = _lignes_de_l_envoi(report, now)
    if any(canal != report.canal or not adresses for canal, adresses, _ in lignes):
        return []  # autre canal ou « aucun destinataire » : une ligne clôt l'envoi
    cle = cle_numero if report.canal == 'whatsapp' else cle_adresse
    if lignes and report.updated_at > min(heure for *_, heure in lignes):
        return []  # liste modifiée depuis : la nouvelle sert au prochain envoi
    vues = {cle(a) for _, adresses, _ in lignes for a in adresses.split(', ')}
    restantes = []
    for adresse in destinataires_du_canal(report):
        if cle(adresse) not in vues:
            vues.add(cle(adresse))
            restantes.append(adresse)
    return restantes


def _deja_journalise_ce_jour(report, now):
    """ACEL31 — rien ne reste à tenter pour cet envoi."""
    return bool(_lignes_de_l_envoi(report, now)) and not _adresses_restantes(report, now)


def _deja_envoye_ce_mois(report, now):
    """Anti-doublon de la cadence mensuelle : un mois = un envoi.

    Le jour d'envoi peut voir le planificateur passer plusieurs fois ;
    `last_sent_at` (déjà horodaté à chaque envoi réussi) suffit à ne pas
    renvoyer le même rapport mensuel deux fois."""
    dernier = getattr(report, 'last_sent_at', None)
    if dernier is None:
        return False
    try:
        local = dernier.astimezone(now.tzinfo) if now.tzinfo else dernier
    except (ValueError, TypeError):  # pragma: no cover - défensif
        local = dernier
    # Un envoi fini le lendemain compte pour le mois où il a commencé.
    debut = _debut_de_l_envoi(report, local)
    return (debut.year, debut.month) == (now.year, now.month)


def _envoi_interrompu(report, now):
    """Envoi commencé, arrêté avant le dernier destinataire."""
    return bool(_lignes_de_l_envoi(report, now) and _adresses_restantes(report, now))


def _rapport_est_du(report, now):
    """Vrai si CE rapport doit partir à l'instant `now` (Casablanca).

    Affine la sélection grossière par cadence : fenêtre horaire (`heure_envoi`)
    et, pour le mensuel, jour du mois + anti-doublon. Les cadences historiques
    (`daily`/`weekly`) restent INCHANGÉES tant qu'aucune heure n'est posée."""
    if report.schedule == 'none':
        return False
    if _envoi_interrompu(report, now):
        return True
    if not _jour_du(report, now):
        return False
    if report.schedule == 'monthly' and _deja_envoye_ce_mois(report, now):
        return False
    return _heure_ok(report, now) and not _deja_journalise_ce_jour(report, now)


def diffuser(report, now, adresses, manuel=False):
    """Un envoi complet d'un rapport (cadence ou à la demande) : période,
    causes de suspension, canal, puis UN seul avis au propriétaire en cas
    d'échec. Vrai si un message est parti."""
    from .envois_periodes import periode_pour, prevenir_proprietaire

    # Repris le lendemain, un envoi garde la période de son jour de départ.
    jour = now if manuel else _debut_de_l_envoi(report, now)
    report.periode_envoi = periode_pour(report, jour.date())
    report.envoi_manuel = manuel
    report.echecs_envoi = []
    try:
        return _diffuser_sur_le_canal(report, now, adresses)
    finally:
        if report.echecs_envoi:
            prevenir_proprietaire(report, report.echecs_envoi)


def _diffuser_sur_le_canal(report, now, adresses):
    canal = getattr(report, 'canal', 'email')
    cause = (CAUSE_PROPRIETAIRE_INACTIF if _proprietaire_inactif(report)
             else _motif_du_genre(report))
    if cause:  # ADRG156 / ADRG158 / ADRG159 / D23 — avant tout canal
        journaliser_envoi(report, canal, destinataires_du_canal(report), 'echec', cause)
        return False
    # NTDATA39 — canal WhatsApp : un LIEN tokenisé, jamais la pièce jointe, et
    # un NO-OP TOTAL tant que le canal n'est pas armé.
    if canal == 'whatsapp':
        return _diffuser_par_whatsapp(report, now, adresses)
    destinataires = report.recipient_list()
    if not destinataires:
        journaliser_envoi(report, 'email', destinataires, 'sans_destinataire',
                          'Aucune adresse destinataire configurée.')
        return False
    if not _is_email_configured():
        journaliser_envoi(report, 'email', destinataires, 'non_configure',
                          "Email non configuré (aucune clé d'envoi) — "
                          'aucun message envoyé.')
        return False
    # NTDATA37 — la cible peut être un dashboard (PDF), une requête ou un
    # rapport croisé (XLSX) ; le rendu dit sous quel nom et type MIME il part.
    return _envoyer_a_chacun(report, adresses, now)


def _diffuser_par_whatsapp(report, now, numeros):
    from apps.notifications.services import whatsapp_bsp_actif

    if not report.whatsapp_list():
        journaliser_envoi(report, 'whatsapp', [], 'sans_destinataire',
                          'Aucun numéro WhatsApp configuré.')
        return False
    if not whatsapp_bsp_actif():
        journaliser_envoi(report, 'whatsapp', report.whatsapp_list(), 'non_configure',
                          'Canal WhatsApp non configuré (WHATSAPP_BSP_ENABLED + '
                          'credentials) — aucun envoi.')
        return False
    return _envoyer_a_chacun(report, numeros, now)


@shared_task(name='reporting.email_saved_reports')
def email_saved_reports():
    """Envoie par email les rapports sauvegardés dus. Renvoie le nb d'envois.

    Sélectionne les rapports dont `schedule` est dû et qui ont un destinataire,
    les rend en .xlsx et les envoie. NO-OP propre si l'email n'est pas configuré
    (aucun envoi). Idempotent : seul `last_sent_at` est horodaté sur envoi réussi."""
    from authentication.selectors import active_companies
    from .models import SavedReport

    now = _casablanca_now()
    due = _due_schedules(now)
    sent = 0
    try:
        # APFS63 — une société suspendue ne reçoit plus aucun rapport.
        reports = list(SavedReport.objects.filter(
            schedule__in=due, company__in=active_companies()))
    except Exception:  # pragma: no cover - défensif
        logger.warning('email_saved_reports: chargement des rapports impossible',
                       exc_info=True)
        return 0

    for report in reports:
        try:
            # NTDATA38 — fenêtre fine (heure d'envoi, jour du mois, anti-doublon
            # mensuel) par-dessus la sélection grossière par cadence.
            if not _rapport_est_du(report, now):
                continue
            if diffuser(report, now, _adresses_restantes(report, now)):
                sent += 1
        except Exception:  # pragma: no cover - défensif par rapport
            logger.warning('email_saved_reports: échec sur le rapport %s',
                           getattr(report, 'pk', None), exc_info=True)
            continue
    logger.info('email_saved_reports: %s rapport(s) envoyé(s) (cadences=%s)',
                sent, ','.join(sorted(due)))
    return sent
