"""D3 / XS-F9 — « Garantie : qui paie ? » : matériel, main-d'œuvre, déplacement.

Chaque ligne : ``{ligne, verdict, fin, source, decide_par, decide_le, motif}``,
jugée à ``Ticket.date_reference_couverture`` (aujourd'hui sans ticket).
``trois_lignes`` est PURE ; ``couverture_ticket`` et ``couverture_equipement``
lui rassemblent les faits.

Règles : le matériel se calcule de la fin de garantie de l'équipement ; la
main-d'œuvre et le déplacement restent « à confirmer » tant que personne n'a
décidé et ne sont JAMAIS « payant » d'office (ASAV91) ; un contrat de
maintenance ne rend « couvert » que ce qu'il écrit ; en cas de doute, « à
confirmer ».
"""
from datetime import date

from django.db import transaction
from django.utils import timezone

from apps.audit.recorder import record_field_change
from apps.parametres.selectors import nom_intervenant
from authentication.scoping import scope_queryset

from .activity import log_note
from .droits_contrat import droits_restants
from .models import Ticket
from .pieces_ticket import pieces_facturables

LIGNES = ('materiel', 'main_oeuvre', 'deplacement')
LIBELLES = {'materiel': 'Matériel', 'main_oeuvre': "Main-d'œuvre",
            'deplacement': 'Déplacement'}
COUVERT, PAYANT, A_CONFIRMER = 'couvert', 'payant', 'a_confirmer'

_RIEN_ECRIT = "Rien d'écrit au dossier"


def _ligne(verdict, source, fin=None, **decision):
    return {'verdict': verdict, 'fin': fin, 'source': source,
            'decide_par': None, 'decide_le': None, 'motif': '', **decision}


def _materiel(date_reference, equipement, contrat):
    if equipement is None:
        return _ligne(A_CONFIRMER, 'Aucun équipement désigné')
    fin = equipement.date_fin_garantie_effective
    if not fin:
        return _ligne(A_CONFIRMER,
                      "Garantie de l'équipement sans date au dossier")
    source = ('Garantie légale' if fin == equipement.date_fin_garantie_legale
              else "Garantie de l'équipement")
    if date_reference < fin:
        return _ligne(COUVERT, source, fin)
    if contrat is None or contrat['pieces_pct'] == 0:
        return _ligne(PAYANT, source, fin)
    # Garantie finie mais contrat en cours : seul « 100 % » écrit couvre.
    if contrat['pieces_pct'] == 100:
        return _ligne(COUVERT, 'Contrat de maintenance, pièces à 100 %',
                      contrat['fin'])
    return _ligne(A_CONFIRMER,
                  'Contrat de maintenance : part des pièces à confirmer')


def _travail(cle, contrat, chantier):
    """Main-d'œuvre ou déplacement : le contrat s'il l'écrit, sinon rien."""
    if contrat is not None:
        couvert, source = contrat[cle]
        if couvert:
            return _ligne(COUVERT, source, contrat['fin'])
        return _ligne(A_CONFIRMER, source)
    if cle == 'main_oeuvre' and chantier:
        return _ligne(A_CONFIRMER, 'Garantie de pose')
    return _ligne(A_CONFIRMER, _RIEN_ECRIT)


def derniere_decision(journal, cle):
    """La dernière entrée du journal pour cette ligne, ou ``None``."""
    for entree in reversed(journal or []):
        if entree.get('ligne') == cle:
            return entree
    return None


def _decidee(entree, origine, date_reference):
    fin = date.fromisoformat(entree['fin']) if entree.get('fin') else None
    if entree['verdict'] == COUVERT and fin and fin < date_reference:
        return _ligne(A_CONFIRMER, f'{origine}, couverture terminée', fin)
    le = entree.get('le')
    return _ligne(
        entree['verdict'], origine, fin,
        decide_par=entree.get('par_nom') or None,
        decide_le=date.fromisoformat(le[:10]) if le else None,
        motif=entree.get('motif', ''))


def trois_lignes(date_reference, *, equipement=None, contrat=None,
                 chantier=False, journal_ticket=(), journal_equipement=()):
    """PURE. La dernière décision du ticket l'emporte sur celle de
    l'équipement ; sans décision, le calcul."""
    calcul = {
        'materiel': _materiel(date_reference, equipement, contrat),
        'main_oeuvre': _travail('main_oeuvre', contrat, chantier),
        'deplacement': _travail('deplacement', contrat, chantier),
    }
    journaux = ((journal_ticket, 'Décision sur ce ticket'),
                (journal_equipement, "Décision sur l'équipement"))
    lignes = []
    for cle in LIGNES:
        retenue = calcul[cle]
        for journal, origine in journaux:
            entree = derniere_decision(journal, cle)
            if entree is not None:
                retenue = _decidee(entree, origine, date_reference)
                break
        lignes.append({'ligne': cle, **retenue})
    return lignes


def _droits_du_contrat(ticket, contrat):
    """(main-d'œuvre, déplacement) : ``(couvert, source)`` d'après les quotas
    ÉCRITS. Un quota vide ne prouve rien ici : « à confirmer »."""
    preventif = ticket.type == Ticket.Type.PREVENTIF
    cle = 'visites_restantes' if preventif else 'deplacements_restants'
    restant = droits_restants(
        contrat, ticket.date_reference_couverture.year, ticket=ticket)[cle]
    if restant is None:
        doute = (False, 'Contrat de maintenance : nombre inclus non précisé')
    elif restant <= 0:
        doute = (False, "Contrat de maintenance : quota de l'année épuisé")
    else:
        doute = None
    if preventif:
        visite = doute or (True, 'Visite comprise au contrat de maintenance')
        return visite, visite
    main_oeuvre = (False, "Contrat de maintenance : main-d'œuvre non précisée")
    return main_oeuvre, doute or (True,
                                  'Déplacement compris au contrat de maintenance')


def _faits_contrat(ticket):
    """Ce que le contrat qui couvre le ticket écrit, ou ``None``."""
    reference = ticket.date_reference_couverture
    contrat = ticket._contrat_couvrant(reference)
    if contrat is None or not contrat.couvre_equipement(ticket.equipement):
        return None
    fin = contrat.date_expiration()
    if fin is not None and reference > fin:
        fin = contrat.date_fin_grace()
    main_oeuvre, deplacement = _droits_du_contrat(ticket, contrat)
    return {'pieces_pct': contrat.pieces_couvertes_pct, 'fin': fin,
            'main_oeuvre': main_oeuvre, 'deplacement': deplacement}


def couverture_ticket(ticket):
    equipement = ticket.equipement
    return {
        'date_reference': ticket.date_reference_couverture,
        'ticket': {'id': ticket.pk, 'reference': ticket.reference},
        'lignes': trois_lignes(
            ticket.date_reference_couverture, equipement=equipement,
            contrat=_faits_contrat(ticket),
            chantier=ticket.installation_id is not None,
            journal_ticket=ticket.couverture_decisions,
            journal_equipement=getattr(
                equipement, 'couverture_decisions', None)),
    }


def couverture_equipement(equipement, user):
    """La fiche de l'appareil est jugée comme son dernier ticket ouvert visible
    par ``user`` ; sans ticket, à aujourd'hui."""
    ticket = scope_queryset(
        Ticket.objects.filter(
            company=equipement.company, equipement=equipement, annule=False,
            statut__in=Ticket.OPEN_STATUTS),
        user, ['technicien_responsable', 'created_by'],
    ).order_by('-date_creation', '-pk').first()
    if ticket is not None:
        return couverture_ticket(ticket)
    aujourdhui = timezone.localdate()
    return {
        'date_reference': aujourdhui,
        'ticket': None,
        'lignes': trois_lignes(
            aujourdhui, equipement=equipement,
            chantier=equipement.installation_id is not None,
            journal_equipement=equipement.couverture_decisions),
    }


def _phrase(entree):
    fin = (f" jusqu'au {date.fromisoformat(entree['fin']):%d/%m/%Y}"
           if entree['fin'] else '')
    return (f"Couverture décidée, {LIBELLES[entree['ligne']]} : "
            f"{entree['verdict']}{fin}. Motif : {entree['motif']}")


def ajouter_decision(objet, user, *, ligne, verdict, motif, fin=None):
    """Ajoute une entrée au journal d'un ticket ou d'un équipement. Jamais
    réécrit ; ligne verrouillée : deux décisions simultanées s'ajoutent."""
    with transaction.atomic():
        verrou = type(objet).objects.select_for_update().get(pk=objet.pk)
        entree = {
            'ligne': ligne, 'verdict': verdict, 'motif': motif,
            'fin': fin.isoformat() if fin else None, 'par': user.pk,
            'par_nom': nom_intervenant(user, verrou.company) or '',
            'le': timezone.localtime().isoformat(),
        }
        verrou.couverture_decisions = [
            *(verrou.couverture_decisions or []), entree]
        verrou.save(update_fields=['couverture_decisions',
                                   'date_modification'])
        if isinstance(verrou, Ticket):
            log_note(verrou, user, _phrase(entree))
        else:
            record_field_change(
                verrou, 'couverture_decisions', '', _phrase(entree),
                user=user, field_label='Couverture', detail=_phrase(entree))


def _facturable(ticket, cle, document):
    """Le document automatique porterait-il une ligne de cette nature ? Le
    déplacement n'y figure jamais ; le devis ne porte pas la main-d'œuvre."""
    if cle == 'materiel':
        return bool(pieces_facturables(ticket))
    return (cle == 'main_oeuvre' and document == 'facture'
            and (ticket.heures_main_oeuvre or 0) > 0)


def decision_facturation(ticket, user, override=False, *, document='facture'):
    """La décision d'ASAV2, puis un garde-fou : la facture (ou le devis)
    automatique est tout à 0 DH ou tout au prix. Si cela contredit une ligne
    DÉCIDÉE par un responsable (D3), on refuse en disant quoi faire ; une ligne
    seulement calculée n'arrête rien."""
    from .services import decision_facturation as decision_du_ticket

    decision = decision_du_ticket(ticket, user, override)
    if decision['refuse']:
        return decision
    contraire = PAYANT if decision['couvert'] else COUVERT
    lignes = [LIBELLES[ligne['ligne']]
              for ligne in couverture_ticket(ticket)['lignes']
              if ligne['decide_le'] and ligne['verdict'] == contraire
              and _facturable(ticket, ligne['ligne'], document)]
    if not lignes:
        return decision
    decide = 'couvert' if contraire == COUVERT else 'payant'
    automatique = ('mettrait tout à 0 DH' if decision['couvert']
                   else 'ferait tout payer')
    return {**decision, 'refuse': True, 'http': 409, 'detail': (
        f"{' et '.join(lignes)} : décidé « {decide} ». Le document automatique "
        f"{automatique}. Préparez-le à la main dans Ventes, ou changez la "
        'décision de couverture.')}
