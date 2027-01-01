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
import logging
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


# ── Rendu d'un rapport → (en-têtes, lignes). Borné à la société. ─────────────

def _company_filter(company):
    """Filtre société d'un rendu. AANA27 — un rapport SANS société ne voit
    RIEN (filtre vide) : jamais ``{}``, qui rendait les données de TOUTES les
    sociétés (258 lignes, produits de 2 sociétés, dans un e-mail ou un lien
    public)."""
    if company is None:
        return {'pk__in': []}
    return {'company': company}


def render_sales(report):
    """Funnel des leads par étape (miroir léger de reports.sales_report)."""
    from apps.crm import stages as stage_mod
    from apps.crm.models import Lead

    co = _company_filter(report.company)
    leads = Lead.objects.filter(is_archived=False, **co)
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


def rendre_dashboard_html(report, dashboard):
    """Le HTML du PDF d'un tableau de bord (fonction PURE, testable seule).

    Un widget en ERREUR est affiché AVEC son message : un tableau de bord qui
    tait un widget cassé ment par omission. Un widget sans ligne affiche
    « aucune donnée » plutôt qu'un cadre vide.
    """
    from types import SimpleNamespace

    from core.dashboard_data import executer_dashboard
    from core.data_explorer import DatasetInconnu, DatasetNonAutorise, exiger_export_dataset

    from .rapport_builder import sans_cles_interdites, spec_sans_champs_gated

    # AANA25 — un PDF de tableau de bord part par e-mail et par lien PUBLIC :
    # les champs sous permission (``gated_fields``) de chaque widget sont
    # retirés de sa spec AVANT exécution, puis de ses lignes.
    layout = dict(dashboard.layout or {})
    widgets_purges = []
    refus = {}  # ADRG146 — widget dont le propriétaire n'a pas l'export du jeu
    for index, widget in enumerate(layout.get('widgets') or []):
        jeu = jeu_du_widget(widget, report.company) if isinstance(widget, dict) else None
        if jeu:
            try:
                exiger_export_dataset(jeu, report.owner)
            except (DatasetNonAutorise, DatasetInconnu) as exc:
                ident = widget.get('id') or f'widget-{index}'
                refus[ident] = str(exc)  # non exécuté : bloc d'erreur, jamais tu
                widget = {'id': ident, 'titre': widget.get('titre', '')}
            else:
                widget = {**widget, 'spec': spec_sans_champs_gated(
                    jeu, widget.get('spec'))}
        widgets_purges.append(widget)
    layout['widgets'] = widgets_purges
    donnees = executer_dashboard(
        SimpleNamespace(layout=layout), report.company, report.owner)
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


def _rendre_dashboard(report):
    """``(bytes, titre, filename, content_type)`` du PDF d'un dashboard."""
    dashboard = report.resoudre_cible()
    if dashboard is None:
        return None, None, None, None
    html = rendre_dashboard_html(report, dashboard)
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


def _rendre_saved_query(report):
    """``(bytes, titre, filename, content_type)`` du XLSX d'une requête."""
    from core import data_explorer

    from .export_fichier import ligne_coupure, octets_xlsx, plafond_atteint
    from .rapport_builder import (
        _sans_colonnes_interdites, spec_sans_champs_gated,
    )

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
        lignes = data_explorer.run_query(
            requete.dataset, report.company, report.owner,
            spec_sans_champs_gated(requete.dataset, requete.spec))
    except Exception:
        logger.warning('email_saved_reports: exécution de la requête %s en '
                       'échec (rapport %s)', requete.pk, report.pk,
                       exc_info=True)
        return None, None, None, None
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
    if lecture_du_genre_refusee(report.target_kind, report.owner):
        return (f"Le propriétaire n'a pas le droit de lecture du module "
                f"{MODULE_DU_GENRE[report.target_kind]} : envoi suspendu.")
    return MOTIF_SANS_EXPORT_STOCK if _export_du_genre_refuse(report) else ''


def _export_du_genre_refuse(report):
    from core.data_explorer import DatasetNonAutorise, exiger_export_dataset
    if lecture_du_genre_refusee(report.target_kind, report.owner):
        return True
    try:
        if report.target_kind in JEU_DU_GENRE:
            exiger_export_dataset(JEU_DU_GENRE[report.target_kind], report.owner)
    except DatasetNonAutorise:
        return True
    return False


def _rendre_legacy(report):
    """Les 3 rapports FIGÉS — rendu inchangé, au format .xlsx."""
    renderer = _RENDERERS.get(report.target_kind)
    # AANA27 — aussi gardé ici : `render_report_xlsx` y entre directement.
    if renderer is None or getattr(report, 'company_id', None) is None or _export_du_genre_refuse(report):
        return None, None, None, None
    try:
        headers, rows = renderer(report)
    except Exception:  # pragma: no cover - défensif (modèle/requête)
        logger.warning('email_saved_reports: rendu %r en échec (rapport %s)',
                       report.target_kind, report.pk, exc_info=True)
        return None, None, None, None
    try:
        from apps.records.xlsx import workbook_bytes
        title = report.get_target_kind_display()
        return (workbook_bytes(headers, rows, sheet_title=title), title,
                f'{report.target_kind}.xlsx', MIME_XLSX)
    except Exception:  # pragma: no cover - dépend d'openpyxl
        logger.warning('email_saved_reports: sérialisation xlsx en échec '
                       '(rapport %s)', report.pk, exc_info=True)
        return None, None, None, None


CAUSE_PROPRIETAIRE_INACTIF = 'Propriétaire du rapport désactivé : envoi suspendu.'  # ADRG156


def _proprietaire_inactif(report):
    return report.owner_id is not None and not report.owner.is_active


def rendre_rapport(report):
    """NTDATA37 — rend N'IMPORTE QUELLE cible : ``(bytes, titre, nom, mime)``.

    ``(None, None, None, None)`` quand la cible est introuvable ou le rendu
    impossible — l'appelant journalise alors un envoi en échec AVEC son motif,
    plutôt que d'envoyer une pièce jointe vide.
    """
    from .models import SavedReport

    # AANA27 — un rapport sans société n'a AUCUN rendu (ni e-mail, ni lien).
    if getattr(report, 'company_id', None) is None or _proprietaire_inactif(report):
        return None, None, None, None
    if report.target_kind == SavedReport.TargetKind.DASHBOARD:
        return _rendre_dashboard(report)
    if report.target_kind == SavedReport.TargetKind.QUERY:
        return _rendre_saved_query(report)
    return _rendre_legacy(report)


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
                       content_type=None):
    """Envoie la pièce jointe aux destinataires via le backend configuré.

    NO-OP (renvoie False) si l'email n'est pas configuré ou sans destinataire.
    Best-effort : toute exception est capturée, jamais propagée.

    NTDATA37 — ``filename``/``content_type`` sont facultatifs et retombent sur
    le .xlsx historique : un appelant d'avant ce lot obtient EXACTEMENT le même
    message. Un PDF de tableau de bord servi sous un nom .xlsx ne s'ouvrirait
    nulle part, d'où ces deux paramètres."""
    recipients = report.recipient_list()
    if not recipients or not _is_email_configured():
        return False
    try:
        from django.conf import settings
        from django.core.mail import EmailMessage, get_connection

        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', '') or 'noreply@erp.local'
        subject = f'Rapport : {report.name}'[:300]
        body = (f'Bonjour,\n\nVeuillez trouver ci-joint le rapport « {report.name} » '
                f'({title}).\n\nCordialement.')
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
    try:
        return EnvoiRapport.objects.create(
            company=report.company,
            saved_report=report,
            canal=canal,
            destinataires=', '.join(destinataires or []),
            statut=statut,
            erreur=(erreur or '')[:2000],
        )
    except Exception:  # pragma: no cover - défensif
        logger.warning('journaliser_envoi: écriture impossible (rapport %s)',
                       getattr(report, 'pk', None), exc_info=True)
        return None


def _due_schedules(now):
    """Cadences dues à l'instant `now` (Casablanca).

    La tâche est planifiée chaque jour (06:00) et le lundi (06:00). Pour rester
    robuste quelle que soit l'horloge réelle d'invocation, on considère « daily »
    toujours dû, « weekly » dû uniquement le lundi (weekday() == 0), et
    « monthly » (NTDATA38) dû les jours du mois pouvant porter un envoi."""
    due = {'daily'}
    if now.weekday() == 0:  # lundi
        due.add('weekly')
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


def _deja_journalise_ce_jour(report, now):
    """ACEL31 — le rapport a déjà une ligne d'historique ce jour local."""
    from datetime import timedelta
    from .models import EnvoiRapport
    minuit = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return EnvoiRapport.objects.filter(
        company_id=report.company_id, saved_report=report,
        envoye_le__gte=minuit, envoye_le__lt=minuit + timedelta(days=1)).exists()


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
    return (local.year, local.month) == (now.year, now.month)


def _rapport_est_du(report, now):
    """Vrai si CE rapport doit partir à l'instant `now` (Casablanca).

    Affine la sélection grossière par cadence : fenêtre horaire (`heure_envoi`)
    et, pour le mensuel, jour du mois + anti-doublon. Les cadences historiques
    (`daily`/`weekly`) restent INCHANGÉES tant qu'aucune heure n'est posée."""
    cadence = report.schedule
    if cadence == 'none':
        return False
    if cadence == 'weekly' and now.weekday() != 0:
        return False
    if cadence == 'monthly':
        jour = getattr(report, 'jour_du_mois', 1) or 1
        if now.day != int(jour):
            return False
        if _deja_envoye_ce_mois(report, now):
            return False
    return _heure_ok(report, now) and not _deja_journalise_ce_jour(report, now)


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
            cause = (CAUSE_PROPRIETAIRE_INACTIF if _proprietaire_inactif(report)
                     else _motif_du_genre(report))
            if cause:  # ADRG156 / ADRG158 / ADRG159 — avant tout canal
                canal = getattr(report, 'canal', 'email')
                journaliser_envoi(report, canal, report.whatsapp_list() if canal == 'whatsapp'
                                  else report.recipient_list(), 'echec', cause)
                continue
            # NTDATA39 — canal WhatsApp : un LIEN tokenisé, jamais la pièce
            # jointe, et un NO-OP TOTAL tant que le canal n'est pas armé.
            if getattr(report, 'canal', 'email') == 'whatsapp':
                from .diffusion_views import diffuser_whatsapp
                envoyes, detail = diffuser_whatsapp(report)
                numeros = report.whatsapp_list()
                if envoyes:
                    report.last_sent_at = now
                    report.save(update_fields=['last_sent_at'])
                    sent += 1
                    journaliser_envoi(report, 'whatsapp', numeros, 'envoye')
                elif not numeros:
                    journaliser_envoi(report, 'whatsapp', numeros,
                                      'sans_destinataire', detail)
                else:
                    journaliser_envoi(report, 'whatsapp', numeros,
                                      'non_configure', detail)
                continue
            destinataires = report.recipient_list()
            if not destinataires:
                journaliser_envoi(report, 'email', destinataires,
                                  'sans_destinataire',
                                  'Aucune adresse destinataire configurée.')
                continue
            if not _is_email_configured():
                journaliser_envoi(report, 'email', destinataires,
                                  'non_configure',
                                  "Email non configuré (aucune clé d'envoi) — "
                                  'aucun message envoyé.')
                continue
            # NTDATA37 — la cible peut être un dashboard (PDF) ou une requête
            # sauvegardée (XLSX) en plus des 3 rapports figés ; le rendu dit
            # lui-même sous quel nom et quel type MIME il part.
            content, title, filename, content_type = rendre_rapport(report)
            if content is None:
                journaliser_envoi(report, 'email', destinataires, 'echec',
                                  'Rendu du rapport impossible (cible '
                                  'introuvable, format ou données '
                                  'indisponibles).')
                continue
            if _send_report_email(report, content, title, filename,
                                  content_type):
                report.last_sent_at = now
                report.save(update_fields=['last_sent_at'])
                sent += 1
                journaliser_envoi(report, 'email', destinataires, 'envoye')
            else:
                journaliser_envoi(report, 'email', destinataires, 'echec',
                                  "Envoi refusé par le backend email.")
        except Exception:  # pragma: no cover - défensif par rapport
            logger.warning('email_saved_reports: échec sur le rapport %s',
                           getattr(report, 'pk', None), exc_info=True)
            continue
    logger.info('email_saved_reports: %s rapport(s) envoyé(s) (cadences=%s)',
                sent, ','.join(sorted(due)))
    return sent
