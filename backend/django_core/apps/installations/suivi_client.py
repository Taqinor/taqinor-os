"""ACHT1370 — ce que voit le client de son chantier (contrat
``contract_samples/chantier_suivi_client.json``). UN constructeur, deux portes
aux réponses identiques : ``GET chantiers/{id}/suivi-client/`` (personnel) et
la clé ``suivi_client`` du lien public « technicien en route » (sans compte).

LISTE BLANCHE : seules les clés de ``CLES`` sortent ; aucun prix, aucune marge,
aucun montant, aucun produit, aucun identifiant de connexion. Lecture seule :
aucun jeton n'est créé ici. Confirmation de date (ACHT1902) et nouvelles
(ACHT1903) attendent une décision : servies ``None`` / ``[]``.

Rejeu C1 — ``pose.date_debut`` et l'équipe viennent de ``date_de_pose`` (règle
unique : intervention de pose non annulée la plus proche, sinon
``date_pose_prevue``). Étape : celle du STATUT du chantier
(``STATUT_ORDER``), rien d'autre — la fiche et le client disent la même étape.

Rejeu N3 — une arrivée enregistrée (``arrivee_site_le``) ne fait plus sauter
l'étape : elle sert seulement ``pose.equipe_sur_place`` (arrivée AUJOURD'HUI
sur une intervention de pose non annulée, pas encore rentrée au dépôt)."""
from django.utils import timezone

from core.dates import aujourd_hui_local

from .date_de_pose import date_de_pose, fin_de_pose, intervention_de_pose
from .models import Installation, Intervention

#: Les sept étapes dites avec les MOTS DU CLIENT (exception voulue de la
#: maquette TelClient) ; ordre et clés = ``Installation.STATUT_ORDER``.
MOTS_DU_CLIENT = {
    'signe': ('Devis signé', 'date_signature'),
    'materiel_commande': ('Matériel commandé', 'date_materiel_commande'),
    'planifie': ('Pose planifiée', None),
    'en_cours': ('Pose', 'date_pose_reelle'),
    'installe': ('Mise en service', 'date_mise_en_service'),
    'receptionne': ('Réception avec vous', 'date_reception'),
    'cloture': ('Dossier complet et garanties', 'date_cloture'),
}

CLES = ('societe', 'client_nom', 'etape_courante', 'etapes', 'pose', 'equipe',
        'nouvelles', 'documents', 'conseiller')


def _iso(valeur):
    return valeur.isoformat() if valeur else None


def _prenom(user):
    """Prénom seul ; jamais l'identifiant de connexion ni un e-mail."""
    prenom = (getattr(user, 'first_name', '') or '').strip() if user else ''
    return prenom if prenom and '@' not in prenom else None


def nom_public(user):
    """ACHT1519 — une personne nommée au CLIENT : prénom et nom saisis, sinon
    ``None``. Jamais l'identifiant de connexion, un courriel (ni sa partie
    avant « @ ») ni un repli sur la raison sociale : le bloc est alors omis."""
    if user is None:
        return None
    nom = ' '.join(p for p in ((getattr(user, 'first_name', '') or '').strip(),
                               (getattr(user, 'last_name', '') or '').strip()) if p)
    interdits = {(getattr(user, 'username', '') or '').strip().lower(),
                 (getattr(user, 'email', '') or '').strip().lower(),
                 (getattr(user, 'email', '') or '').split('@')[0].strip().lower()}
    if not nom or '@' in nom or nom.lower() in interdits - {''}:
        return None
    return nom


def arrivee_a_venir(intervention, jour=None):
    """ACHT1519 — vrai si l'arrivée de ``intervention`` est encore à venir :
    datée d'aujourd'hui ou plus tard ET sans arrivée sur site enregistrée.
    Jamais une « arrivée prévue » dans le passé."""
    if intervention is None or intervention.date_prevue is None:
        return False
    return (intervention.date_prevue >= (jour or aujourd_hui_local())
            and intervention.arrivee_site_le is None)


def _equipe_sur_place(installation):
    """Vrai si une intervention de pose non annulée du chantier a son arrivée
    sur site enregistrée AUJOURD'HUI (jour local) et pas de retour au dépôt
    depuis : l'équipe est chez le client en ce moment."""
    jour = timezone.localdate()
    for arrivee, retour in (Intervention.objects
                            .filter(installation=installation, company_id=installation.company_id,
                                    type_intervention=Intervention.Type.POSE, annulee=False,
                                    arrivee_site_le__isnull=False)
                            .values_list('arrivee_site_le', 'retour_depot_le')):
        if timezone.localtime(arrivee).date() == jour and (retour is None or retour < arrivee):
            return True
    return False


def _etapes(installation):
    canon = Installation.canonical_statut(installation.statut)
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    rang = ordre.index(canon) if canon in ordre else 0
    tout_fait = canon == Installation.Statut.CLOTURE
    etapes, derniere = [], None
    for i, cle in enumerate(ordre):
        libelle, champ_date = MOTS_DU_CLIENT[cle]
        etat = 'fait' if i < rang or tout_fait else ('en_cours' if i == rang else 'a_venir')
        date = getattr(installation, champ_date) if champ_date else None
        # ACHT1519 — chronologie croissante dans l'ordre des étapes : une date
        # antérieure à une étape précédente, ou portée par une étape pas
        # encore atteinte, est OMISE (jamais corrigée).
        if date is not None and (etat == 'a_venir' or (derniere is not None and date < derniere)):
            date = None
        derniere = date or derniere
        etapes.append({'cle': cle, 'libelle': libelle, 'etat': etat, 'date': _iso(date)})
    return rang + 1, etapes


def _documents(installation, request):
    """Seulement les comptes rendus dont le lien public EXISTE déjà et est
    servi aujourd'hui (même règle que la page publique du compte rendu)."""
    from apps.ventes.services import public_url

    from .public_views import _rapport_publiable
    docs = []
    interventions = (Intervention.objects
                     .filter(installation=installation, company_id=installation.company_id,
                             lien_rapport_token__isnull=False)
                     .order_by('date_realisee', 'id'))
    for interv in interventions:
        if _rapport_publiable(interv):
            docs.append({
                'libelle': "Compte rendu d'intervention",
                'date': _iso(interv.date_realisee),
                'url': public_url(f'/intervention-rapport/{interv.lien_rapport_token}', request),
            })
    return docs


def _societe(company):
    from apps.parametres.selectors import company_identity
    ident = company_identity(company) if company is not None else {}
    return {'nom': ident.get('nom') or getattr(company, 'nom', None) or None,
            'telephone': ident.get('telephone') or None}


def suivi_client(installation, request=None):
    """Le suivi du chantier tel que le client le voit (liste blanche ``CLES``)."""
    from .selectors import membres_intervention

    etape_courante, etapes = _etapes(installation)
    pose_interv = intervention_de_pose(installation)
    # ACHT1519 — la fin suit la règle unique (``fin_de_pose``), plus la fin
    # prévue brute ; ``a_venir`` et les fenêtres : jamais dans le passé.
    debut = date_de_pose(installation)
    fin = fin_de_pose(installation, debut) if debut is not None else None
    a_venir = None if debut is None else debut >= aujourd_hui_local()
    fenetre = pose_interv if (a_venir and arrivee_a_venir(pose_interv)) else None
    devis = installation.devis if installation.devis_id else None
    conseiller = _prenom(getattr(devis, 'created_by', None))
    client = installation.client if installation.client_id else None
    data = {
        'societe': _societe(installation.company),
        'client_nom': (getattr(client, 'nom', '') or '').strip() or None,
        'etape_courante': etape_courante,
        'etapes': etapes,
        'pose': {
            'date_debut': _iso(debut),
            'date_fin': _iso(fin),
            'duree_jours': installation.duree_pose_jours,
            'fenetre_debut': _iso(getattr(fenetre, 'fenetre_debut', None)),
            'fenetre_fin': _iso(getattr(fenetre, 'fenetre_fin', None)),
            'a_venir': a_venir,
            'confirmation_client': None,  # ACHT1902 — décision attendue.
            'equipe_sur_place': _equipe_sur_place(installation),
        },
        'equipe': ({'chef_prenom': _prenom(pose_interv.technicien),
                    'effectif': len(membres_intervention(pose_interv))}
                   if pose_interv is not None else None),
        'nouvelles': [],  # ACHT1903 — décision attendue.
        'documents': _documents(installation, request),
        'conseiller': {'prenom': conseiller} if conseiller else None,
    }
    return {cle: data[cle] for cle in CLES}
