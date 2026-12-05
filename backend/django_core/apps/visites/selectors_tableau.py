"""AVIS70 — le tableau de bord du responsable des visites (lecture seule).

Moteur des deux lectures publiques ``selectors.tableau_de_bord_visites`` et
``selectors.liste_tableau_de_bord`` (les autres modules passent par ``selectors``,
jamais par ce fichier ; la vue n'y lit que ses constantes). Rangé à part pour que ``selectors.py``
ne franchisse pas 2 000 lignes."""

# ── AVIS70 — LE TABLEAU DE BORD DU RESPONSABLE ───────────────────────────────
#
# Contrat : ``contract_samples/tableau_de_bord.json`` (chiffres) et
# ``tableau_de_bord_liste.json`` (la liste derrière chaque chiffre). UNE
# fonction (``_entrees_tableau``) range chaque visite dans ses indicateurs ;
# le tableau COMPTE ces entrées et la liste les MONTRE — un chiffre cliqué
# ouvre donc exactement les visites qu'il compte. Aucun prix, aucun montant.
# Devis lus par ``ventes.selectors``, renvois par ``crm.selectors``.

#: Fenêtres servies, en jours.
PERIODES_TABLEAU = (30, 90)

#: Les quatre délais du parcours : (id, libellé, départ, arrivée).
DELAIS_TABLEAU = (
    ('lead_planifiee', 'Lead → visite planifiée',
     'Création du lead', 'Visite planifiée'),
    ('planifiee_faite', 'Visite planifiée → faite',
     'Visite planifiée', 'Visite terminée sur le terrain'),
    ('faite_validee', 'Visite faite → validée',
     'Visite terminée sur le terrain', "Feu vert du bureau d'études"),
    ('validee_devis', 'Visite validée → devis envoyé',
     "Feu vert du bureau d'études", 'Premier devis envoyé ensuite'),
)

#: Indicateur → titre de la liste filtrée.
INDICATEURS_TABLEAU = {
    'planifiees': 'Visites planifiées',
    'faites': 'Visites faites',
    'validees': 'Visites validées',
    'premier_coup': 'Validées du premier coup',
    'avec_renvoi': 'Validées après un renvoi « à refaire »',
    'annulees': 'Visites annulées',
    'non_tenues': 'Rendez-vous passés sans visite',
    'en_attente_revue': 'Terminées, en attente de revue',
    **{f'delai_{cle}': f'Délai {libelle}'
       for cle, libelle, _d, _a in DELAIS_TABLEAU},
}

#: Technicien du filtre ``technicien=aucun`` : visite sans assigné.
SANS_TECHNICIEN = 'aucun'


def _jours_entre(debut, fin):
    return (fin - debut).total_seconds() / 86400


def _jour_metier(instant):
    from django.utils import timezone

    from core.dates import TZ_METIER

    return timezone.localtime(instant, TZ_METIER).date()


def _mediane_p80(valeurs):
    """Médiane et 80e centile (rang le plus proche), en jours au dixième ;
    ``(None, None)`` sans échantillon — jamais un zéro inventé."""
    import math
    import statistics

    if not valeurs:
        return None, None
    tries = sorted(valeurs)
    p80 = tries[math.ceil(0.8 * len(tries)) - 1]
    return round(statistics.median(tries), 1), round(p80, 1)


def _entrees_tableau(company, periode, maintenant):
    """``{indicateur: [{'id', 'jour', 'technicien', 'jours'}]}`` sur la
    fenêtre ``periode`` jours finissant à ``maintenant``. ``jour`` = jour
    métier de l'événement qui range la visite (sert la semaine) ; ``jours`` =
    la durée mesurée (délais, âge de l'attente) ou ``None``."""
    from datetime import timedelta

    from django.db.models import Q

    from apps.crm import selectors as crm
    from apps.ventes import selectors as ventes

    from .models import VisiteTerrain

    S = VisiteTerrain.Statut
    debut = maintenant - timedelta(days=periode)
    debut_jour, aujourd_hui = _jour_metier(debut), _jour_metier(maintenant)
    lignes = list(VisiteTerrain.objects.filter(company=company).filter(
        Q(created_at__gte=debut) | Q(date_realisee__gte=debut)
        | Q(statut=S.VALIDEE, validee_le__gte=debut - timedelta(days=365))
        | Q(statut=S.TERMINEE) | Q(statut=S.ANNULEE, updated_at__gte=debut)
        | Q(statut=S.BROUILLON, date_prevue__gte=debut_jour,
            date_prevue__lt=aujourd_hui),
    ).values('id', 'lead_id', 'commercial_id', 'statut', 'created_at',
             'updated_at', 'date_realisee', 'validee_le', 'date_prevue',
             'en_route_le', 'arrivee_le', 'lead__date_creation',
             'lead__date_creation_origine'))
    lead_ids = {v['lead_id'] for v in lignes}
    renvois = crm.renvois_de_visite_par_lead(company, lead_ids)
    envois = {}
    for devis in ventes.devis_envoyes_par_lead(company, lead_ids):
        envois.setdefault(devis['lead_id'], []).append(devis['date_envoi'])

    entrees = {cle: [] for cle in INDICATEURS_TABLEAU}

    def ranger(cle, v, instant_ou_jour, jours=None):
        jour = (instant_ou_jour if not hasattr(instant_ou_jour, 'tzinfo')
                else _jour_metier(instant_ou_jour))
        entrees[cle].append({'id': v['id'], 'jour': jour,
                             'technicien': v['commercial_id'], 'jours': jours})

    for v in lignes:
        cree, faite, validee = (v['created_at'], v['date_realisee'],
                                v['validee_le'])
        if cree >= debut:
            ranger('planifiees', v, cree)
            # Arrivée réelle du lead (`Lead.date_origine`) : la date d'origine
            # importée quand elle existe, sinon la création de la fiche.
            lead_cree = (v['lead__date_creation_origine']
                         or v['lead__date_creation'])
            if lead_cree is not None and lead_cree <= cree:
                ranger('delai_lead_planifiee', v, cree,
                       _jours_entre(lead_cree, cree))
        if faite is not None and faite >= debut:
            ranger('faites', v, faite)
            if faite >= cree:
                ranger('delai_planifiee_faite', v, faite,
                       _jours_entre(cree, faite))
        if v['statut'] == S.VALIDEE and validee is not None:
            if validee >= debut:
                ranger('validees', v, validee)
                renvoyee = any(cree <= t <= validee
                               for t in renvois.get(v['lead_id'], ()))
                ranger('avec_renvoi' if renvoyee else 'premier_coup',
                       v, validee)
                if faite is not None and faite <= validee:
                    ranger('delai_faite_validee', v, validee,
                           _jours_entre(faite, validee))
            envoi = min((d for d in envois.get(v['lead_id'], ())
                         if d >= validee), default=None)
            if envoi is not None and envoi >= debut:
                ranger('delai_validee_devis', v, envoi,
                       _jours_entre(validee, envoi))
        if v['statut'] == S.ANNULEE and v['updated_at'] >= debut:
            # Une visite annulée est gelée : sa dernière écriture EST
            # l'annulation.
            ranger('annulees', v, v['updated_at'])
        if (v['statut'] == S.BROUILLON and v['date_prevue'] is not None
                and debut_jour <= v['date_prevue'] < aujourd_hui
                and v['en_route_le'] is None and v['arrivee_le'] is None):
            ranger('non_tenues', v, v['date_prevue'])
        if v['statut'] == S.TERMINEE:
            ranger('en_attente_revue', v, faite or v['updated_at'],
                   _jours_entre(faite or v['updated_at'], maintenant))
    return entrees, debut_jour, aujourd_hui


def _nom_utilisateur(utilisateur):
    return utilisateur.get_full_name() or utilisateur.username


def calculer_tableau(company, periode, maintenant=None):
    """AVIS70 — les chiffres du tableau de bord (contrat
    ``tableau_de_bord.json``) de ``company`` sur ``periode`` jours."""
    from datetime import timedelta

    from django.contrib.auth import get_user_model
    from django.utils import timezone

    maintenant = maintenant or timezone.now()
    entrees, debut_jour, aujourd_hui = _entrees_tableau(
        company, periode, maintenant)
    totaux = {cle: len(entrees[cle]) for cle in (
        'planifiees', 'faites', 'validees', 'premier_coup', 'avec_renvoi',
        'annulees', 'non_tenues', 'en_attente_revue')}
    delais = []
    for cle, libelle, depart, arrivee in DELAIS_TABLEAU:
        valeurs = [e['jours'] for e in entrees[f'delai_{cle}']]
        mediane, p80 = _mediane_p80(valeurs)
        delais.append({
            'id': cle, 'libelle': libelle, 'depart': depart,
            'arrivee': arrivee, 'indicateur': f'delai_{cle}',
            'echantillon': len(valeurs), 'mediane_jours': mediane,
            'p80_jours': p80})

    semaines = []
    lundi = debut_jour - timedelta(days=debut_jour.weekday())
    while lundi <= aujourd_hui:
        dimanche = lundi + timedelta(days=6)
        ligne = {'debut': lundi.isoformat(),
                 'libelle': f'Semaine du {lundi:%d/%m}'}
        for cle in ('planifiees', 'faites', 'validees'):
            ligne[cle] = sum(1 for e in entrees[cle]
                             if lundi <= e['jour'] <= dimanche)
        semaines.append(ligne)
        lundi += timedelta(days=7)

    colonnes = ('planifiees', 'faites', 'validees', 'en_attente_revue',
                'annulees', 'non_tenues')
    ids = {e['technicien'] for cle in colonnes for e in entrees[cle]}
    noms = {u.pk: _nom_utilisateur(u) for u in get_user_model().objects.filter(
        company=company, pk__in=[i for i in ids if i is not None])}
    techniciens = []
    for technicien_id in ids:
        ligne = {'technicien_id': technicien_id,
                 'nom': (noms.get(technicien_id, 'Utilisateur retiré')
                         if technicien_id is not None else 'Sans technicien')}
        for cle in colonnes:
            ligne[cle] = sum(1 for e in entrees[cle]
                             if e['technicien'] == technicien_id)
        techniciens.append(ligne)
    techniciens.sort(key=lambda t: (t['technicien_id'] is None,
                                    t['nom'].lower()))

    attente = [e['jours'] for e in entrees['en_attente_revue']]
    return {
        'periode_jours': periode,
        'du': debut_jour.isoformat(),
        'au': aujourd_hui.isoformat(),
        'delais': delais,
        'totaux': totaux,
        'premier_coup_pourcent': (
            round(100 * totaux['premier_coup'] / totaux['validees'])
            if totaux['validees'] else None),
        'en_attente_plus_ancienne_jours': (
            round(max(attente), 1) if attente else None),
        'par_semaine': semaines,
        'par_technicien': techniciens,
        'indicateurs': dict(INDICATEURS_TABLEAU),
    }


def calculer_liste(company, periode, indicateur, *, semaine=None,
                   technicien=None, maintenant=None):
    """AVIS70 — les visites derrière UN chiffre du tableau (contrat
    ``tableau_de_bord_liste.json``) : celles de ``indicateur``, bornées à la
    semaine commençant le lundi ``semaine`` et/ou au ``technicien`` (id, ou
    ``SANS_TECHNICIEN``) ; plus longue durée d'abord pour un délai ou
    l'attente, plus récente d'abord sinon. 200 lignes au plus."""
    from datetime import timedelta

    from django.utils import timezone

    from . import selectors
    from .models import VisiteTerrain

    maintenant = maintenant or timezone.now()
    entrees, _debut, _fin = _entrees_tableau(company, periode, maintenant)
    choisies = entrees[indicateur]
    if semaine is not None:
        choisies = [e for e in choisies
                    if semaine <= e['jour'] <= semaine + timedelta(days=6)]
    if technicien == SANS_TECHNICIEN:
        choisies = [e for e in choisies if e['technicien'] is None]
    elif technicien is not None:
        choisies = [e for e in choisies if e['technicien'] == technicien]
    if any(e['jours'] is not None for e in choisies):
        choisies = sorted(choisies, key=lambda e: -(e['jours'] or 0))
    else:
        choisies = sorted(choisies, key=lambda e: (e['jour'], e['id']),
                          reverse=True)
    choisies = choisies[:selectors.LIMITE_RESUME]
    visites = {v.pk: v for v in VisiteTerrain.objects.filter(
        company=company, pk__in=[e['id'] for e in choisies],
    ).select_related('lead', 'commercial').prefetch_related(
        'medias__attachment')}
    lignes = []
    for e in choisies:
        visite = visites.get(e['id'])
        if visite is None:
            continue
        lignes.append({
            **selectors.ligne_resume_visite(visite),
            'lead_nom': selectors._nom_complet_lead(visite.lead),
            'jour': e['jour'].isoformat(),
            'jours': None if e['jours'] is None else round(e['jours'], 1),
        })
    return {
        'indicateur': indicateur,
        'titre': INDICATEURS_TABLEAU[indicateur],
        'count': len(lignes),
        'results': lignes,
    }
