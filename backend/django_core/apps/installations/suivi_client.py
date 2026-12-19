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

from .date_de_pose import date_de_pose, intervention_de_pose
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
    etapes = []
    for i, cle in enumerate(ordre):
        libelle, champ_date = MOTS_DU_CLIENT[cle]
        etat = 'fait' if i < rang or tout_fait else ('en_cours' if i == rang else 'a_venir')
        date = _iso(getattr(installation, champ_date)) if champ_date else None
        etapes.append({'cle': cle, 'libelle': libelle, 'etat': etat, 'date': date})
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
    debut, fin = date_de_pose(installation), installation.date_pose_fin_prevue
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
            'date_fin': _iso(fin if fin and (debut is None or fin >= debut) else None),
            'duree_jours': installation.duree_pose_jours,
            'fenetre_debut': _iso(getattr(pose_interv, 'fenetre_debut', None)),
            'fenetre_fin': _iso(getattr(pose_interv, 'fenetre_fin', None)),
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
