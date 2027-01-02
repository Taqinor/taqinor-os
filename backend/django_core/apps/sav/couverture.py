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

from django.utils import timezone

from authentication.scoping import scope_queryset

from .droits_contrat import droits_restants
from .models import Ticket
from .pieces_ticket import MAIN_OEUVRE, pieces_facturables

LIGNES = ('materiel', 'main_oeuvre', 'deplacement')
LIBELLES = {'materiel': 'Matériel', 'main_oeuvre': "Main-d'œuvre",
            'deplacement': 'Déplacement'}
ARTICLES = {'materiel': 'le matériel', 'main_oeuvre': "la main-d'œuvre",
            'deplacement': 'le déplacement'}
#: Une intervention non annulée à l'un de ces statuts : on s'est déplacé.
VISITE_FAITE = ('sur_site', 'terminee', 'validee')
SANS_TAUX = ("La main-d'œuvre relevée n'est pas sur la facture : aucun taux "
             'horaire SAV dans les paramètres.')
SANS_DEPLACEMENT = ('La facture automatique ne porte pas le déplacement : '
                    'ajoutez-le dans Ventes.')
RIEN_RELEVE = "Aucune pièce ni heure n'est relevée sur ce ticket."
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


def travail_tranche(ticket):
    """Matériel ET main-d'œuvre décidés, sur le ticket ou l'appareil, par une
    décision encore valable. Aucune requête : sert la liste."""
    journaux = [porteur.couverture_decisions
                for porteur in (ticket, ticket.equipement) if porteur]
    for cle in ('materiel', 'main_oeuvre'):
        entrees = [derniere_decision(journal, cle) for journal in journaux]
        retenue = next((e for e in entrees if e is not None), None)
        if retenue is None or _decidee(
                retenue, '', ticket.date_reference_couverture,
        )['verdict'] == A_CONFIRMER:
            return False
    return True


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


def _facturable(ticket, cle, document):
    """Le document automatique porterait-il une ligne de cette nature ? Le
    déplacement n'y figure jamais ; le devis ne porte pas la main-d'œuvre."""
    if cle == 'materiel':
        return bool(pieces_facturables(ticket))
    return (cle == 'main_oeuvre' and document == 'facture'
            and (ticket.heures_main_oeuvre or 0) > 0)


def regle_a_distance(ticket):
    """Dit « à distance » et personne ne s'est déplacé : d'anciens tickets
    portent ce canal sans que personne ne l'ait choisi. Une visite seulement
    prévue, ou annulée, ne compte pas."""
    return (ticket.canal_resolution == Ticket.CanalResolution.A_DISTANCE
            and not ticket.interventions.filter(
                annulee=False, statut__in=VISITE_FAITE).exists())


def tickets_regles_a_distance(tickets):
    """``regle_a_distance`` pour un queryset de tickets."""
    visites = Ticket.objects.filter(
        interventions__annulee=False, interventions__statut__in=VISITE_FAITE)
    return tickets.filter(
        canal_resolution=Ticket.CanalResolution.A_DISTANCE,
    ).exclude(pk__in=visites.values('pk'))


def _lignes(ticket):
    """Les lignes qui comptent : pas de déplacement quand tout s'est réglé à
    distance."""
    return [ligne for ligne in couverture_ticket(ticket)['lignes']
            if ligne['ligne'] != 'deplacement' or not regle_a_distance(ticket)]


def _decidees(ticket):
    """``{ligne: verdict}`` des seules lignes DÉCIDÉES par un responsable."""
    return {ligne['ligne']: ligne['verdict']
            for ligne in _lignes(ticket) if ligne['decide_le']}


def _noms(cles):
    noms = [LIBELLES[cle] for cle in cles]
    return ' et '.join([', '.join(noms[:-1])] * (len(noms) > 1) + noms[-1:])


def _garantie_chantier_levee(ticket, user, override, decision, verdicts,
                             document):
    """« Garantie de chantier à confirmer » (409) : les lignes tranchées
    répondent à la question, pour ce que le document porterait (le devis
    annonce toujours la main-d'œuvre)."""
    from .services import decision_facturation as decision_du_ticket

    if decision['http'] != 409:
        return decision
    travail = ('materiel', 'main_oeuvre')
    portees = (travail if document == 'devis' else
               [cle for cle in travail if _facturable(ticket, cle, document)]
               or travail)
    tout_couvert = all(verdicts[cle] == COUVERT for cle in portees)
    return decision_du_ticket(
        ticket, user, override,
        retenue=(Ticket.Couverture.GARANTIE if tout_couvert
                 else Ticket.Couverture.FACTURABLE))


def _sans_ligne_oubliee(ticket, decision, verdicts):
    """Ce qui est « payant » et que la facture automatique ne portera pas :
    la phrase à montrer, ou un refus s'il n'y a rien d'autre à facturer."""
    from apps.parametres.models import CompanyProfile

    heures = _facturable(ticket, 'main_oeuvre', 'facture')
    taux = CompanyProfile.get(ticket.company).taux_horaire_sav or 0
    oublis = []
    if heures and taux <= 0 and not decision['couvert']:
        oublis.append(SANS_TAUX)
    if verdicts.get('deplacement') == PAYANT:
        oublis.append(SANS_DEPLACEMENT)
    if (heures and taux > 0) or _facturable(ticket, 'materiel', 'facture'):
        return ({**decision, 'avertissement': ' '.join(oublis)}
                if oublis else decision)
    if not oublis:
        oublis.append(SANS_TAUX if heures else RIEN_RELEVE)
    return {**decision, 'refuse': True, 'http': 409, 'detail': (
        f"{' '.join(oublis)} La facture serait vide : préparez-la dans "
        'Ventes.')}


def decision_facturation(ticket, user, override=False, *, document='facture'):
    """La décision d'ASAV2, complétée par les trois lignes (D3). Tant qu'une
    ligne est « à confirmer », rien ne part, pour personne : ni facture à tort,
    ni main-d'œuvre offerte. Ensuite, la facture (ou le devis) automatique est
    tout à 0 DH ou tout au prix : si cela contredit une ligne, décidée ou
    calculée, on refuse en disant quoi faire."""
    from .services import decision_facturation as decision_du_ticket

    toutes = _lignes(ticket)
    verdicts = {ligne['ligne']: ligne['verdict'] for ligne in toutes}
    reste = [cle for cle, verdict in verdicts.items()
             if verdict == A_CONFIRMER]
    if reste:
        return {
            'refuse': True, 'http': 409, 'couverture': ticket.couverture,
            'couvert': False, 'detail': (
                f'{_noms(reste)} : à confirmer. Avant la facture ou le devis, '
                'un responsable ou un administrateur décide dans « Garantie : '
                'qui paie ? », avec un motif.')}
    decision = _garantie_chantier_levee(
        ticket, user, override, decision_du_ticket(ticket, user, override),
        verdicts, document)
    if decision['refuse']:
        return decision
    contraire = PAYANT if decision['couvert'] else COUVERT
    # Le document automatique ne porte jamais le déplacement : à 0 DH, il
    # effacerait un déplacement décidé « payant ».
    lignes = [ligne for ligne in toutes
              if ligne['verdict'] == contraire
              and (_facturable(ticket, ligne['ligne'], document)
                   or (ligne['ligne'] == 'deplacement'
                       and contraire == PAYANT))]
    if not lignes:
        return (_sans_ligne_oubliee(ticket, decision, verdicts)
                if document == 'facture' else decision)
    mot = 'décidé' if all(li['decide_le'] for li in lignes) else 'noté'
    automatique = ('mettrait tout à 0 DH' if decision['couvert']
                   else 'ferait tout payer')
    return {**decision, 'refuse': True, 'http': 409, 'detail': (
        f"{_noms(li['ligne'] for li in lignes)} : {mot} « {contraire} ». Le "
        f'document automatique {automatique}. Préparez-le à la main dans '
        'Ventes, ou changez la décision de couverture.')}


def _lignes_a_facturer(ticket, user, decidees):
    """Les lignes que le client doit encore payer. Une ligne décidée suit sa
    décision, les autres la décision du ticket ; pièces et main-d'œuvre ne
    comptent que si elles sont relevées, le déplacement que s'il est décidé
    « payant ». Récidive non facturable : rien (XFSM15)."""
    from apps.installations.selectors import (
        consommations_appliquees_du_ticket)
    from .services import decision_facturation as decision_du_ticket

    releve = []
    if ticket.pieces.exists() or any(
            c.quantite for c in consommations_appliquees_du_ticket(
                ticket.company, ticket.id)):
        releve.append('materiel')
    if (ticket.heures_main_oeuvre or 0) > 0:
        releve.append('main_oeuvre')
    if decidees.get('deplacement') == PAYANT:
        releve.append('deplacement')
    if not releve or ticket.non_facturable:
        return []
    decision = decision_du_ticket(ticket, user)
    d_office = (COUVERT if decision['refuse'] or decision['couvert']
                else PAYANT)
    return [cle for cle in releve if decidees.get(cle, d_office) == PAYANT]


def refus_cloture(ticket, user):
    """ACSV60/ACSV111 — la phrase qui refuse de clôturer un ticket à facturer
    resté sans facture, sinon ``''``. Une ligne décidée (D3) l'emporte ; quand
    la facture automatique ne peut pas suivre, la phrase dit quoi faire."""
    if ticket.facture_id_ext:
        return ''
    decidees = _decidees(ticket)
    lignes = _lignes_a_facturer(ticket, user, decidees)
    if not lignes:
        return ''
    refus = 'Impossible de clôturer : ticket facturable sans facture'
    if not decidees:
        return f"{refus} (pièces ou main-d'œuvre à facturer)."
    refus = f'{refus} ({_noms(lignes).lower()} à facturer).'
    automatique = decision_facturation(ticket, user)
    if automatique['refuse']:
        return (f"{refus} {automatique['detail']} Un responsable peut ensuite "
                'clôturer sans facture en écrivant pourquoi, par exemple le '
                'numéro de la facture faite à la main.')
    if 'deplacement' in lignes:
        return f'{refus} {SANS_DEPLACEMENT}'
    return refus


def _nature(designation):
    """La ligne de couverture dont relève une ligne de facture."""
    if designation.startswith(MAIN_OEUVRE):
        return 'main_oeuvre'
    if designation.lower().startswith('déplacement'):
        return 'deplacement'
    return 'materiel'


def avertissement_facture(ticket, ligne, verdict):
    """La facture du ticket existe déjà et dit l'inverse de la décision : la
    phrase à montrer, sinon ``''``. Lecture seule, la facture n'est jamais
    modifiée ; aucun montant dans la phrase."""
    from apps.ventes.selectors import get_facture_scoped

    facture = ticket.facture_id_ext and get_facture_scoped(
        ticket.company, ticket.facture_id_ext)
    if not facture or facture.statut == 'annulee':
        return ''
    fait_payer = any(li.total_ht > 0 for li in facture.lignes.all()
                     if _nature(li.designation) == ligne)
    if fait_payer == (verdict == PAYANT):
        return ''
    if facture.statut == 'brouillon':
        sujet = 'Une facture en brouillon'
        suite = "corrigez-la dans Ventes avant de l'envoyer"
    else:
        sujet = f'La facture {facture.reference}'
        suite = 'voyez avec la personne qui suit les factures'
    return (f"{sujet} existe déjà sur ce ticket et "
            f"{'fait' if fait_payer else 'ne fait pas'} payer {ARTICLES[ligne]}. "
            f"Elle n'est pas corrigée par cette décision : {suite}.")
