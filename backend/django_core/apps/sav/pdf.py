"""Rapport PDF d'intervention SAV (N45) — rendu à la volée via WeasyPrint,
EXACTEMENT le même pipeline que les factures (apps/ventes/utils/pdf : branding
société + template Jinja2 + WeasyPrint). On ne stocke pas ce rapport : il est
généré et streamé à la demande.

CÔTÉ CLIENT : aucun prix d'achat, aucune marge — jamais. Les pièces (si le
modèle en porte un jour) n'affichent que désignation/marque/quantité.
"""
import re

from apps.parametres.selectors import nom_intervenant

from apps.ventes.utils.pdf import (
    _company_context, _render_html, _html_to_pdf,
)

import logging

from .dateutils import legale_seule_au

logger = logging.getLogger(__name__)

_EMAIL_RE = re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+')


def _lu(texte):
    """P47-01 — texte libre tel que le lecteur de la requête le lit : pour un
    profil interne sans le droit des montants, l'expression du montant est
    remplacée (LE point de masque de l'écran, ``core.texte_libre``)."""
    from core.texte_libre import sans_montant
    return sans_montant(texte or '')


def _document(texte):
    """Le même point de passage, mode DOCUMENT : sur un PDF remis au client,
    jamais la mention interne (la ligne qui porte un vrai montant part)."""
    from core.texte_libre import pour_document
    return pour_document(texte or '')


def _interventions_payload(ticket, lire=_lu):
    """Comptes rendus des interventions liées (diagnostic + travail réalisé)."""
    rows = []
    for itv in ticket.interventions.all():
        rows.append({
            'type': itv.get_type_intervention_display(),
            'date': itv.date_realisee or itv.date_prevue,
            # ASAV34 — nom d'intervenant, jamais l'identifiant de connexion.
            'technicien': nom_intervenant(
                itv.technicien, ticket.company) or None,
            'compte_rendu': lire(itv.compte_rendu),
        })
    return rows


def _pieces_payload(ticket, lire=_lu):
    """Pièces consommées — JAMAIS de prix d'achat ni de marge côté client.

    Lecture DÉFENSIVE : le modèle Ticket ne porte pas (encore) de pièces ; on
    lit `ticket.pieces` si la relation existe, sinon liste vide."""
    manager = getattr(ticket, 'pieces', None)
    if manager is None:
        return []
    try:
        rows_qs = manager.select_related('produit').all()
    except Exception:
        logger.warning("pieces payload : échec ignoré, comportement dégradé", exc_info=True)
        try:
            rows_qs = manager.all()
        except Exception:
            logger.warning("pieces payload : échec ignoré, comportement dégradé", exc_info=True)
            return []
    rows = []
    for p in rows_qs:
        produit = getattr(p, 'produit', None)
        rows.append({
            'designation': lire(produit.nom) if produit else '—',
            'marque': lire(produit.marque) if produit else '',
            'quantite': getattr(p, 'quantite', None),
        })
    return rows


def _worksheet_payload(ticket, lire=_lu):
    """ZMFG6 — Champs typés remplis (avec leur valeur) de la feuille de
    maintenance du ticket, s'il en existe une. Renvoie ``None`` (section
    omise du PDF) si aucune feuille n'est attachée — comportement inchangé
    pour tout ticket sans worksheet (fonctionnalité gatée)."""
    worksheet = getattr(ticket, 'worksheet', None)
    if worksheet is None:
        return None
    valeurs = worksheet.valeurs or {}
    rows = []
    for champ in (worksheet.modele.champs or []):
        cle = champ.get('cle')
        rows.append({
            'libelle': lire(champ.get('libelle', cle)),
            'type': champ.get('type', 'texte'),
            'valeur': (lire(valeurs.get(cle)) if isinstance(valeurs.get(cle), str)
                       else valeurs.get(cle)),
        })
    return {
        'modele_nom': lire(worksheet.modele.nom),
        'complete': worksheet.complete,
        'champs': rows,
    }


def rapport_intervention_pdf(ticket, demandeur=None):
    """Génère le PDF du rapport d'intervention (N45). Renvoie des octets PDF.
    ``demandeur`` : le compte qui l'ouvre ; sans le droit des prix, il n'y lit
    rien que l'écran lui masque (``document_pour``). Rendu à chaque demande,
    jamais gardé : aucun PDF ne passe d'un profil à l'autre."""
    from core.texte_libre import document_pour
    with document_pour(demandeur):
        return _rendre_rapport(ticket)


def _rendre_rapport(ticket):
    context = _company_context(company=ticket.company)
    client = ticket.client
    equipement = ticket.equipement
    # XSAV13 — mention « Garantie légale de conformité — loi 31-08 » quand
    # SEULE la garantie légale (impérative, 12 mois) couvre encore l'appareil.
    # ASAV4 (D-ASAV-6) — jugée à l'ouverture du ticket, pas au jour d'impression.
    garantie_legale_seule = bool(equipement and legale_seule_au(
        equipement.date_fin_garantie_legale, equipement.date_fin_garantie,
        ticket.date_reference_couverture))
    context.update({
        'ticket': ticket,
        'client_nom': (f"{client.nom} {client.prenom or ''}".strip()
                       if client else ''),
        'client': client,
        'installation_reference': (ticket.installation.reference
                                   if ticket.installation else ''),
        'equipement': equipement,
        # Rapport REMIS AU CLIENT : mode document (jamais la mention interne).
        'description': _document(ticket.description),
        'garantie_legale_seule': garantie_legale_seule,
        'interventions': _interventions_payload(ticket, _document),
        # Noms du catalogue : mot pour mot sur le document du client.
        'pieces': _pieces_payload(ticket, str),
        # ZMFG6 — section conditionnelle : None quand pas de worksheet.
        'worksheet': _worksheet_payload(ticket, _document),
        # APDF42 — signature : nom d'intervenant, jamais l'identifiant de
        # connexion (username / e-mail).
        'technicien_signature': nom_intervenant(
            ticket.technicien_responsable, ticket.company) or '',
    })
    html = _render_html('sav_intervention.html', context)
    return _html_to_pdf(html)


def _chatter_payload(ticket):
    """NTSRV28 — historique COMPLET du chatter, du plus ancien au plus récent.

    Le classeur d'intervention se lit dans l'ordre chronologique, pas dans
    l'ordre d'affichage écran (``TicketActivity.Meta.ordering`` = récent
    d'abord)."""
    from .models import TicketActivity

    lignes = (ticket.activites
              .select_related('user')
              .order_by('created_at', 'id'))
    rows = []
    kinds = dict(TicketActivity.Kind.choices)
    outcomes = dict(TicketActivity.OUTCOMES)
    for entree in lignes:
        if entree.kind == TicketActivity.Kind.MODIFICATION:
            # ASAV34 — une valeur historisée contenant « @ » (identifiant de
            # connexion d'un ancien journal) n'est jamais imprimée.
            avant = entree.old_value or '—'
            apres = entree.new_value or '—'
            avant = '—' if '@' in avant else avant
            apres = '—' if '@' in apres else apres
            texte = f'{entree.field_label or entree.field} : {avant} → {apres}'
        else:
            texte = entree.body or ''
        # ASAV34 — un ancien journal peut citer un identifiant de connexion
        # (« Ticket créé par prenom@domaine ») : jamais imprimé sur la fiche.
        auteur = nom_intervenant(entree.user, ticket.company) or '—'
        texte = _EMAIL_RE.sub(auteur, texte)
        rows.append({
            'date': entree.created_at,
            'genre': kinds.get(entree.kind, entree.kind),
            # ASAV34 — nom d'intervenant, jamais l'identifiant de connexion.
            'auteur': auteur,
            'texte': _lu(texte),
            'issue': outcomes.get(entree.outcome, '') if entree.outcome else '',
            'duree_minutes': entree.duree_minutes,
        })
    return rows


def _signature_payload(ticket):
    """NTSRV28 — signature client la plus récente parmi les interventions
    liées (FG69), ou ``None`` (section omise du PDF).

    Lecture par la CHAÎNE DE FK (``ticket.interventions``) — jamais un import
    des modèles ``installations``."""
    meilleure = None
    for itv in ticket.interventions.all():
        if not getattr(itv, 'signature_client', None):
            continue
        quand = getattr(itv, 'signe_le', None)
        if meilleure is None or (
                quand and meilleure['signe_le']
                and quand > meilleure['signe_le']) or (
                quand and not meilleure['signe_le']):
            meilleure = {
                'image': itv.signature_client,
                'nom': _lu(getattr(itv, 'signataire_nom', '')),
                'signe_le': quand,
            }
    return meilleure


def fiche_synthese_ticket_pdf(ticket):
    """NTSRV28 — Fiche de synthèse INTERNE d'un ticket SAV (octets PDF).

    Usage : classeur physique d'intervention, transmission assurance /
    garantie. Rendue par WeasyPrint — la MÊME pile que le PDF facture legacy
    (``apps.ventes.utils.pdf``) et surtout PAS le moteur premium réservé aux
    devis client (règle #4). Un test (NTSRV28) vérifie que le nom de ce
    paquet n'apparaît NULLE PART dans ce fichier, pas même en commentaire :
    c'est volontaire, on ne le cite donc pas ici.

    ⚠ AUCUN prix d'achat, AUCUNE marge : la fiche ne contient que des
    désignations, des quantités et l'historique. ``Ticket.cout`` lui-même est
    volontairement ABSENT (c'est un coût interne, et une fiche transmise à un
    assureur n'a pas à le porter) — un test le verrouille.
    """
    context = _company_context(company=ticket.company)
    client = ticket.client
    equipement = ticket.equipement
    context.update({
        'ticket': ticket,
        'client': client,
        'client_nom': (f"{client.nom} {client.prenom or ''}".strip()
                       if client else ''),
        'installation_reference': (ticket.installation.reference
                                   if ticket.installation else ''),
        'equipement': equipement,
        'equipement_nom': (_lu(equipement.produit.nom)
                           if equipement and equipement.produit else ''),
        'description': _lu(ticket.description),
        'cause_nom': _lu(getattr(ticket.cause, 'nom', '')),
        'remede_nom': _lu(getattr(ticket.remede, 'nom', '')),
        'categorie_nom': _lu(getattr(ticket.categorie, 'libelle', '')),
        'statut_label': ticket.get_statut_display(),
        'priorite_label': ticket.get_priorite_display(),
        # ASAV34 — « Technicien » : nom d'intervenant, jamais le username.
        'technicien_nom': nom_intervenant(
            ticket.technicien_responsable, ticket.company),
        'chatter': _chatter_payload(ticket),
        'interventions': _interventions_payload(ticket),
        'pieces': _pieces_payload(ticket),
        'worksheet': _worksheet_payload(ticket),
        'signature': _signature_payload(ticket),
    })
    html = _render_html('sav_fiche_ticket.html', context)
    return _html_to_pdf(html)


def rapport_maintenance_pdf(contrat, visite_date=None):
    """N47 — rapport court de visite de maintenance (PDF, à la demande).

    Client-facing : aucun prix d'achat ni marge. ``visite_date`` est la date
    de la visite (par défaut la dernière visite enregistrée du contrat)."""
    context = _company_context(company=contrat.company)
    client = contrat.client
    periodicite_label = dict(
        contrat.Periodicite.choices).get(contrat.periodicite,
                                         contrat.periodicite)
    context.update({
        'contrat': contrat,
        'client': client,
        'client_nom': (f"{client.nom} {client.prenom or ''}".strip()
                       if client else ''),
        'installation_reference': (contrat.installation.reference
                                   if contrat.installation_id else ''),
        'visite_date': visite_date or contrat.derniere_visite,
        'periodicite_label': periodicite_label,
        'prochaine_visite': contrat.prochaine_visite(),
        'date_renouvellement': contrat.date_renouvellement,
        # Document du client : jamais un montant écrit par le bureau.
        'notes_imprimees': _document(contrat.notes),
    })
    html = _render_html('maintenance.html', context)
    return _html_to_pdf(html)
