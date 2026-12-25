"""Lot 4 (maquette Reception, « Remis au client aujourd'hui ») — les pièces que
l'on coche en les remettant au client.

Une coche n'est pas la présence d'une pièce au dossier (``services.
assemble_handover_pieces``) : c'est le geste « remis en main propre ». Elle est
gardée par le JOURNAL du chantier (``InstallationActivity``), sans table à part :
une ligne par geste, l'état d'une pièce est celui de sa dernière ligne, avec
qui et quand. Rien n'est réécrit ni effacé."""
from types import SimpleNamespace

from .models import Installation, InstallationActivity

#: ``InstallationActivity.field`` d'une coche : ce préfixe, puis la clé de la pièce.
PREFIXE = 'remise_client:'
REMIS, PAS_REMIS = 'Remis au client', 'Pas remis'
#: Les mots du client pour les pièces que le pack nomme autrement (ceux de l'écran).
LIBELLES = {'as_built': "Schéma de l'installation",
            'commissioning': "Certificat des essais de l'installation",
            'monitoring': "Identifiants de l'application",
            # RC8-5 — ni numéro de loi ni sigle de chantier devant le client.
            'dossier_8221': "Dossier administratif de l'installation",
            'pv_mise_sous_tension': 'Compte rendu de mise en marche',
            'note_structure': 'Vérification de la solidité du support'}


def numeros_de_serie(installation):
    """``{releves, attendus}`` — LE compte de ``serials_attendus_intervention``
    (elle ne lit de l'intervention que son chantier et sa société) ; ``None``
    sans produit à numéro de série dans la nomenclature."""
    from .selectors import serials_attendus_intervention
    compte = serials_attendus_intervention(SimpleNamespace(
        pk=None, installation=installation, company=installation.company))
    if not compte['nb_attendus']:
        return None
    return {'releves': compte['nb_releves'], 'attendus': compte['nb_attendus']}


def notice(installation):
    """``{titre}`` de la notice d'utilisation rangée au chantier (document
    « Manuel d'exploitation et maintenance ») ; ``None`` : aucune n'existe."""
    document = next((d for d in installation.inst_documents.all()
                     if d.type_doc == 'manuel_om'), None)
    return {'titre': document.titre} if document is not None else None


def pieces_a_remettre(installation):
    """``{cle: (libellé, au dossier ?)}`` — les lignes de l'écran : les pièces
    du pack (les garanties en trois lignes hors pompage, « Non concerné »
    écarté), la notice et les numéros de série."""
    from .services import assemble_handover_pieces
    agricole = installation.type_installation == Installation.TypeInstallation.AGRICOLE
    lignes = {}
    for p in assemble_handover_pieces(installation)['pieces']:
        if p['type'] == 'garanties' and not agricole:
            pose = (installation.garantie_installation_mois or 0) > 0
            lignes['garantie-panneaux'] = ('Garantie des panneaux', p['present'])
            lignes['garantie-onduleur'] = ("Garantie de l'onduleur", p['present'])
            lignes['garantie-pose'] = ('Garantie de pose', pose)
        elif p.get('reference') != 'Non concerné':
            lignes[p['type']] = (LIBELLES.get(p['type'], p['libelle']), bool(p['present']))
    series = numeros_de_serie(installation)
    lignes['notice'] = ("Notice simple d'utilisation", notice(installation) is not None)
    lignes['numeros_serie'] = (
        'Numéros de série', bool(series) and series['releves'] >= series['attendus'])
    return lignes


def _derniers_gestes(installation):
    """``{cle: ligne}`` — la dernière ligne du journal de chaque pièce cochée
    ou décochée ; vide : personne n'a jamais rien coché. Une requête."""
    dernieres = {}
    for a in (InstallationActivity.objects
              .filter(installation=installation, field__startswith=PREFIXE)
              .select_related('user').order_by('id')):
        dernieres[a.field.removeprefix(PREFIXE)] = a
    return dernieres


def coches(installation, gestes=None):
    """``{cle: {le, par}}`` des pièces remises : la dernière ligne du journal
    de chaque pièce fait foi."""
    from django.utils import timezone

    from .nom_client import nom_personne
    gestes = _derniers_gestes(installation) if gestes is None else gestes
    return {cle: {'le': timezone.localtime(a.created_at).isoformat(timespec='seconds'),
                  'par': nom_personne(a.user)}
            for cle, a in gestes.items() if a.new_value == REMIS}


def bloc_remise(installation, peut_cocher):
    """La clé ``remise`` de ``chantier_reception.json``. ``compte_presentes`` :
    PV de réception signé et aucune case jamais touchée (chantier reçu avant les
    cases) : l'écran compte les pièces au dossier, jamais « 0 sur N »."""
    from .selectors_recette import pv_reception_signe
    gestes = _derniers_gestes(installation)
    return {'peut_cocher': bool(peut_cocher), 'remis': coches(installation, gestes),
            'compte_presentes': not gestes and pv_reception_signe(installation),
            'numeros_serie': numeros_de_serie(installation),
            'notice': notice(installation)}


def acces_du_client(installation, user):
    """D-CHL5-46 — la clé ``acces_client`` de ``chantier_reception.json`` :
    l'accès du client à son espace, dit au bureau seul (``None`` sinon).
    ``peut_creer`` : la garde de la route de création (administrateur)."""
    from apps.portail.selectors import acces_portail_client

    from .permissions import peut_ecrire_au_client
    if not installation.client_id or not (user.is_admin_role or peut_ecrire_au_client(user)):
        return None
    acces = acces_portail_client(installation.company_id, installation.client_id)
    etat = {None: 'absent', True: 'actif', False: 'retire'}[acces]
    return {'etat': etat, 'peut_creer': bool(etat == 'absent' and user.is_admin_role)}


def fige_par_le_pv(installation, cle, remis):
    """ACHT1973 — le client a signé le PV de réception avec cette pièce cochée :
    la décocher réécrirait ce qu'il a reçu. Cocher reste libre (le PV signé est
    lui-même une pièce à remettre) ; redemander le même état ne change rien."""
    from .selectors_recette import pv_reception_signe
    return not remis and cle in coches(installation) and pv_reception_signe(installation)


def noter(installation, cle, libelle, remis, user):
    """Écrit la coche au journal (rien si l'état est déjà celui demandé)."""
    if (cle in coches(installation)) == remis:
        return
    avant, apres = (PAS_REMIS, REMIS) if remis else (REMIS, PAS_REMIS)
    InstallationActivity.objects.create(
        company=installation.company, installation=installation, user=user,
        kind=InstallationActivity.Kind.MODIFICATION, field=f'{PREFIXE}{cle}',
        field_label=libelle, old_value=avant, new_value=apres)
