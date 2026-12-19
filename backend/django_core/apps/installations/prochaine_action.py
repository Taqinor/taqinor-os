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
    """``{'pret_a_poser': {...}, 'prochaine_action': {...}|None}``."""
    from apps.stock.services import compute_besoin_materiel
    from apps.ventes.selectors import acompte_paye_pour_devis, etat_vente

    montants = voit_montants_vente(user)
    besoins = compute_besoin_materiel(installation)
    lecture = compute_chantier_readiness(installation, besoins=besoins)
    etat = etat_vente(installation.devis) if installation.devis_id else None
    acompte = acompte_paye_pour_devis(installation.devis_id, installation.company)
    nb_manques = lecture['materiel']['nb_manques']
    dossier = next(c for c in lecture['checks'] if c['cle'] == 'dossier')
    date = installation.date_pose_prevue
    responsable = installation.technicien_responsable
    points = [
        ('acompte', acompte, 'Acompte reçu',
         etat['paye_ttc'] if acompte and montants and etat else None),
        ('materiel', nb_manques == 0, 'Matériel complet',
         f'{len(besoins) - nb_manques} / {len(besoins)}' if besoins else None),
        ('dossier_82_21', lecture['dossier']['ok'], 'Dossier réseau (loi 82-21)',
         dossier['detail']),
        ('date_equipe', date is not None, 'Date et équipe',
         ' · '.join(filter(None, [_jour(date), responsable and (
             responsable.first_name or responsable.username)])) if date else None),
    ]
    pret = {'ok': all(p[1] for p in points),
            'nombre_ok': sum(1 for p in points if p[1]), 'total': len(points),
            'points': [{'cle': c, 'ok': bool(ok), 'libelle': lib, 'valeur': val}
                       for c, ok, lib, val in points]}
    return {'pret_a_poser': pret,
            'prochaine_action': _prochaine(installation, points, dossier, nb_manques,
                                           etat, montants)}


def _prochaine(installation, points, dossier, nb_manques, etat, montants):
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
            return _action('fixer_date_pose', 'Fixer la date de pose', None,
                           'fixer_date_pose', montants)
        return _action('poser', f'Poser le {_jour(installation.date_pose_prevue)}',
                       None, 'ouvrir_planning', montants)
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
