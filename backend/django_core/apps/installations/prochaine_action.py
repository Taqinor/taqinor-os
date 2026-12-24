"""ACHT1001 — « Prêt à poser ? » et « Prochaine action » d'un chantier,
calculés au SERVEUR (contrat ``contract_samples/chantier_pret_a_poser.json``).

Lecture seule, à la lecture du détail : lit ``compute_chantier_readiness``
(jamais réécrit) et la vente par la façade ``apps.ventes.selectors``. Une
valeur sans source est ``None`` ; aucun montant sans ``ventes_voir``."""
from .models import Installation
from .services import compute_chantier_readiness

_MOIS = ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
         'sept.', 'oct.', 'nov.', 'déc.')
#: Gestes qui ouvrent un écran d'argent : aucun bouton sans les montants.
_GESTES_VENTE = {'demander_acompte', 'facturer_etape'}
#: Rejeu R2 — ce qui manque quand la pose a une date mais personne pour poser.
EQUIPE_A_CHOISIR = 'équipe à choisir'


def voit_montants_vente(user):
    """``ventes_voir`` ET ``prix_vente_voir`` ; un compte hérité sans rôle fin
    garde l'accès historique (même repli que ``can_view_sale_prices``)."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if not getattr(user, 'role_id', None):
        return True
    codes = user.role.permissions or []
    return 'ventes_voir' in codes and 'prix_vente_voir' in codes


def _jour(d):
    return f'{d.day} {_MOIS[d.month - 1]}'


def _action(cle, libelle, detail, geste, montants):
    return {'cle': cle, 'libelle': libelle, 'detail': detail,
            'geste': None if geste in _GESTES_VENTE and not montants else geste}


def preparation_chantier(installation, user):
    """``{'pret_a_poser': {...}, 'prochaine_action': {...}|None}`` d'UN
    chantier : la variante en lot appliquée à une liste d'un élément, donc la
    MÊME définition que la synthèse, le planning et la fiche."""
    return preparations_chantiers([installation], user)[installation.pk]


def preparations_chantiers(installations, user):
    """LA définition de « prêt à poser » (critique I4) : ``{pk: préparation}``
    pour une liste de chantiers. Quatre points : acompte reçu
    (``acompte_paye_pour_devis``), matériel sans manque (une seule source :
    ``carte_chantier.resumes_materiel``, en lot), dossier 82-21
    (``compute_chantier_readiness``), date de pose (``date_de_pose``, règle
    unique, une requête groupée).

    Requêtes : matériel, état de vente et acompte (ACHT1991,
    ``acomptes_payes_par_devis``, lu une fois pour toute la liste) en nombre
    CONSTANT ; le dossier réglementaire reste lu par chantier."""
    from apps.ventes.selectors import acomptes_payes_par_devis, etat_vente_map
    from .carte_chantier import resumes_materiel
    from .date_de_pose import date_retenue, equipe_de_pose, poses_retenues

    installations = list(installations)
    poses = poses_retenues(installations)
    montants = voit_montants_vente(user)
    resumes = resumes_materiel(installations)
    avec_devis = [i.devis for i in installations if i.devis_id]
    etats = etat_vente_map(avec_devis, user) if avec_devis else {}
    # Un devis d'une autre société n'ouvre jamais la porte (même garde que
    # ``acompte_paye_pour_devis``, qui filtrait sur ``company``).
    acomptes = acomptes_payes_par_devis(
        [i.devis for i in installations
         if i.devis_id and i.devis.company_id == i.company_id]) if avec_devis else {}
    # ACHT1902 — confirmation de la date par le client, en lot (deux requêtes).
    from .confirmation_pose import confirmations_date_pose
    confirmations = {c['installation']: c for c in confirmations_date_pose(installations)}
    out = {}
    for installation in installations:
        etat = etats.get(installation.devis_id) if installation.devis_id else None
        acompte = acomptes.get(installation.devis_id, False)
        # besoins=[] : le matériel est déjà lu en lot ; la lecture ne sert ici
        # qu'au dossier 82-21 (verdict et détail).
        lecture = compute_chantier_readiness(installation, besoins=[])
        pose = poses.get(installation.pk)
        out[installation.pk] = _assembler(
            installation, resumes.get(installation.pk), etat, acompte, lecture,
            montants, date_retenue(installation, pose), equipe_de_pose(pose),
            confirmations.get(installation.pk))
    return out


def _assembler(installation, resume, etat, acompte, lecture, montants, date, equipe,
               confirmation=None):
    """Rejeu R2 — « Date et équipe » n'est acquis qu'avec une date ET une
    équipe (``date_de_pose.equipe_de_pose``) ; sans équipe, la valeur le dit."""
    nb_manques = (resume or {}).get('manques') or 0
    dossier = next(c for c in lecture['checks'] if c['cle'] == 'dossier')
    points = [
        ('acompte', acompte, 'Acompte reçu',
         etat['paye_ttc'] if acompte and montants and etat else None),
        ('materiel', nb_manques == 0, 'Matériel complet',
         f"{resume['lignes_ok']} / {resume['lignes_total']}" if resume else None),
        ('dossier_82_21', lecture['dossier']['ok'], 'Dossier réseau (loi 82-21)',
         dossier['detail']),
        ('date_equipe', date is not None and equipe is not None, 'Date et équipe',
         f"{_jour(date)} · {equipe or EQUIPE_A_CHOISIR}" if date else None),
    ]
    pret = {'ok': all(p[1] for p in points),
            'nombre_ok': sum(1 for p in points if p[1]), 'total': len(points),
            'points': [{'cle': c, 'ok': bool(ok), 'libelle': lib, 'valeur': val}
                       for c, ok, lib, val in points]}
    return {'pret_a_poser': pret,
            'prochaine_action': _prochaine(installation, points, dossier, nb_manques,
                                           etat, montants, date, confirmation)}


def _action_de_pose(installation, date, confirmation, montants):
    """Tout est prêt : « poser », sauf si le client n'a pas encore confirmé la
    date (``confirmation_pose``, la source unique) : « confirmer la pose »,
    avec la raison en détail."""
    etat = (confirmation or {}).get('etat')
    if etat == 'a_confirmer':
        return _action('confirmer_pose', _confirmer_avec(installation),
                       f"Pose du {_jour(date)} : le client n'a pas encore confirmé.",
                       None, montants)
    if etat == 'autre_date_proposee':
        from datetime import date as _date
        proposee = _date.fromisoformat(confirmation['date_proposee'])
        return _action('confirmer_pose', _confirmer_avec(installation),
                       f'Pose du {_jour(date)} : le client propose plutôt le {_jour(proposee)}, '
                       'à confirmer avec lui.',
                       None, montants)
    return _action('poser', f'Poser le {_jour(date)}', None, 'ouvrir_planning', montants)


def _confirmer_avec(installation):
    from .nom_client import nom_affiche_client
    client = getattr(installation, 'client', None)
    nom = nom_affiche_client(client.prenom, client.nom) if client is not None else None
    return f'Confirmer la pose avec {nom}' if nom else 'Confirmer la pose avec le client'


def _prochaine(installation, points, dossier, nb_manques, etat, montants, date,
               confirmation=None):
    S = Installation.Statut
    statut = Installation.canonical_statut(installation.statut)
    if installation.annule or statut == S.CLOTURE:
        return None
    if statut in (S.SIGNE, S.MATERIEL_COMMANDE, S.PLANIFIE):
        manquant = next((p[0] for p in points if not p[1]), None)
        if manquant == 'acompte':
            return _action('demander_acompte', "Demander l'acompte", None,
                           'demander_acompte', montants)
        if manquant == 'materiel':
            return _action('commander_manques', 'Commander le matériel manquant',
                           f'{nb_manques} référence(s) en pénurie.',
                           'commander_manques', montants)
        if manquant == 'dossier_82_21':
            return _action('dossier_82_21', 'Faire avancer le dossier réseau',
                           dossier['detail'], None, montants)
        if manquant == 'date_equipe':
            return _action('fixer_date_pose', "Choisir l'équipe de pose" if date
                           else 'Fixer la date de pose', None, 'fixer_date_pose', montants)
        return _action_de_pose(installation, date, confirmation, montants)
    if statut == S.EN_COURS:
        return _action('terminer_pose', 'Terminer la pose', None,
                       'donner_nouvelles', montants)
    if statut == S.INSTALLE:
        return _action('fixer_reception', 'Fixer la réception avec le client',
                       None, 'fixer_reception', montants)
    echeance = (etat or {}).get('prochaines_echeances') or []
    if echeance:
        return _action('facturer_etape', f"Facturer : {echeance[0]['libelle']}",
                       None, 'facturer_etape', montants)
    return _action('cloturer', 'Clôturer le chantier', None, None, montants)
