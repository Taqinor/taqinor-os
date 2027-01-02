"""PT-24 (D-PP-24) — « Votre dossier » : la page par lien du client, sans compte.

Un seul lien ouvert par client, 30 jours (la durée des liens de partage,
D-PP-12). Tout ce que la page lit vient des sélecteurs du portail, bornés à la
société et au client DU LIEN : rien n'est jamais pris dans la requête."""
import secrets
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .models import LienDossierClient

DUREE_JOURS = 30


def _ouverts(company, client_id):
    return LienDossierClient.objects.filter(
        company=company, client_id=client_id, revoque_le__isnull=True,
        expire_le__gt=timezone.now())


def lien_ouvert(company, client_id):
    return _ouverts(company, client_id).first()


def ouvrir(company, client, user):
    """Le lien ouvert du client, prolongé à 30 jours ; créé s'il n'en a pas."""
    from . import demande_dossier
    with transaction.atomic():
        type(client).objects.select_for_update().filter(pk=client.pk).values('pk').first()
        lien = lien_ouvert(company, client.pk)
        if lien is None:
            lien = LienDossierClient(
                company=company, client=client, token=secrets.token_urlsafe(32), cree_par=user)
        lien.expire_le = timezone.now() + timedelta(days=DUREE_JOURS)
        lien.save()
        demande_dossier.terminer(company, client.pk, user)
        return lien


def fermer(company, client_id):
    return _ouverts(company, client_id).update(revoque_le=timezone.now())


def resoudre(token):
    """Le lien de ce jeton s'il ouvre encore quelque chose, sinon ``None``."""
    if not token:
        return None
    return (LienDossierClient.objects.select_related('company', 'client')
            .filter(token=token, revoque_le__isnull=True, expire_le__gt=timezone.now(),
                    company__actif=True, client__is_anonymized=False).first())


def noter_ouverture(lien):
    """PT-45 — première et dernière ouverture, l'heure seulement."""
    maintenant = timezone.now()
    lignes = LienDossierClient.objects.filter(pk=lien.pk)
    lignes.filter(premiere_ouverture__isnull=True).update(premiere_ouverture=maintenant)
    lignes.update(derniere_ouverture=maintenant)


def liens_de_dossier(company, clients):
    """PT-44 — les liens « Votre dossier » ouverts, et le dernier lien fermé d'un client
    qui en demande un nouveau ; même forme que les liens de suivi."""
    from apps.installations.nom_client import nom_affiche_client

    from .demande_dossier import jours_des_demandes
    demandes, maintenant, dits, lignes = jours_des_demandes(company), timezone.now(), set(), []
    for lien in (LienDossierClient.objects.select_related('client')
                 .filter(company=company, client__in=clients, client__is_anonymized=False)
                 .filter(Q(revoque_le__isnull=True, expire_le__gt=maintenant) | Q(client_id__in=demandes))
                 .order_by('-date_creation', '-pk')):
        ouvert = lien.revoque_le is None and lien.expire_le > maintenant
        if lien.client_id in dits:
            continue
        dits.add(lien.client_id)
        lignes.append({
            'type': 'dossier', 'id': lien.pk, 'client': lien.client_id,
            'client_nom': nom_affiche_client(lien.client.prenom, lien.client.nom),
            'chantier': None, 'objet': None, 'lieu': None, 'ouvert': ouvert, 'annule': False,
            'expire_le': lien.expire_le, 'premiere_ouverture': lien.premiere_ouverture,
            'derniere_ouverture': lien.derniere_ouverture, 'demande_le': demandes.get(lien.client_id),
            'coupe': None,
        })
    return lignes


def lieux_des_ventes(lien):
    """CAS-1 — ``({devis: lieu}, {facture: lieu})``, vides si le client n'a qu'un chantier :
    à deux installations, une facture dit pour laquelle elle est."""
    from apps.facturation.selectors import factures_non_annulees_des_devis
    from apps.installations.lieu_du_chantier import lieux_du_client
    from apps.installations.selectors import devis_ids_des_chantiers
    lieux = lieux_du_client(lien.company_id, lien.client_id)
    if not lieux:
        return {}, {}
    par_devis = {devis: lieux[chantier] for chantier, devis
                 in devis_ids_des_chantiers(lien.company, lieux).items()}
    return par_devis, {f.pk: par_devis[f.devis_id] for f in factures_non_annulees_des_devis(
        lien.company, list(par_devis)).filter(client_id=lien.client_id)}


def factures(lien, lieux):
    """Les factures du client : total, règlements reçus, reste, virement annoncé."""
    from apps.ventes.selectors import facture_du_client_portail, factures_du_client_portail
    from apps.ventes.selectors_portail import (
        reglements_du_client_portail, virement_facture_portail,
    )

    from . import avis_virement
    lignes = factures_du_client_portail(lien.company, lien.client_id)
    annonces = avis_virement.avis_en_cours(
        lien.company, [(f['id'], f['montant_du']) for f in lignes if f['payable']])
    recus = reglements_du_client_portail(lien.company, lien.client_id)
    return [{
        **{cle: f[cle] for cle in ('id', 'reference', 'statut', 'statut_display',
                                   'date_emission', 'date_echeance', 'montant_ttc',
                                   'montant_du', 'montant_exigible', 'payable')},
        'lieu': lieux.get(f['id']),
        'reglements': recus.get(f['id'], []),
        'virement': virement_facture_portail(facture_du_client_portail(
            lien.company, lien.client_id, f['id'])) if f['payable'] else None,
        'virement_annonce': avis_virement.servi(annonces.get(f['id'])),
    } for f in lignes]


def visite_du_devis(lien, devis):
    """PAR-1 — « visite d'abord, signature après » : où en est la visite d'un devis envoyé
    que le client ne peut pas encore signer. ``None`` : devis signable, répondu ou expiré,
    ou visite dont le jour est passé sans que rien ne dise qu'elle a eu lieu."""
    from apps.crm.cadence_selectors import etat_visite_client
    from apps.ventes.selectors import date_validite_effective
    from apps.ventes.selectors_portail import devis_du_client_portail_obj
    if devis['statut'] != 'envoye' or devis['a_signer'] or devis['reponse'] or not devis['url']:
        return None
    objet = devis_du_client_portail_obj(lien.company, lien.client_id, devis['id'])
    fin, aujourd_hui = date_validite_effective(objet), timezone.localdate()
    if objet is None or (fin and fin < aujourd_hui):
        return None
    visite = (etat_visite_client(objet.lead) if objet.lead_id
              else {'etat': 'a_demander', 'date_prevue': None, 'heure_debut': None})
    jour = visite['date_prevue'] and str(visite['date_prevue'])[:10]
    if jour and jour < aujourd_hui.isoformat():
        return None
    return {'etat': visite['etat'], 'date_prevue': jour,
            'heure_debut': visite['heure_debut'] and str(visite['heure_debut'])[:5]}


def a_faire(lignes_devis, lignes_factures):
    """PT-28 — ce qui attend le client : un devis à signer, une visite à demander (PAR-1),
    une facture à régler. Un virement déjà annoncé n'attend plus que le bureau."""
    return [
        {'type': 'signer_devis', 'id': d['id'], 'reference': d['reference'], 'url': d['url']}
        for d in lignes_devis if d['a_signer'] and not d['reponse']
    ] + [
        {'type': 'demander_visite', 'id': d['id'], 'reference': d['reference'], 'url': d['url'] + '#signer'}
        for d in lignes_devis if (d.get('visite') or {}).get('etat') == 'a_demander'
    ] + [
        {'type': 'regler_facture', 'id': f['id'], 'reference': f['reference'],
         'montant': f['montant_exigible'], 'date_echeance': f['date_echeance']}
        for f in lignes_factures if f['payable'] and not f['virement_annonce']
    ]


def documents(lien, lieux):
    """PT-30 — devis signés, reçus et documents partagés (attestations, notices…),
    chacun sous un nom clair ; ``type`` et ``id`` donnent son adresse."""
    from apps.ged.selectors import documents_partages_client_portail, latest_version
    from apps.ventes.selectors_portail import devis_signes_du_client, recus_du_client
    lignes = [{'type': 'devis-signe', 'id': d['id'], 'nom': f"Devis signé {d['reference']}", 'date': d['date'],
               'lieu': lieux.get(d['id'])}
              for d in devis_signes_du_client(lien.company, lien.client_id)]
    lignes += [{'type': 'recu', 'id': r['id'], 'date': r['date'], 'lieu': None,
                'nom': 'Reçu de paiement' + (f", facture {r['facture']}" if r['facture'] else ', avance')}
               for r in recus_du_client(lien.company, lien.client_id)]
    for doc in documents_partages_client_portail(lien.company, lien.client_id):
        version = latest_version(doc)
        if version is not None:
            lignes.append({'type': 'partage', 'id': doc.pk, 'nom': doc.nom,
                           'date': version.created_at.date(), 'lieu': None})
    return lignes


def garanties(lien):
    """PT-30 — les garanties saisies sur chaque chantier, comme sur la page de suivi."""
    from apps.installations.lieu_du_chantier import lieux_du_client
    from apps.installations.selectors import chantiers_du_client_portail
    from apps.installations.suivi_client import garanties_du_chantier
    lignes, lieux = [], lieux_du_client(lien.company_id, lien.client_id)
    for chantier in chantiers_du_client_portail(lien.company, lien.client_id):
        du_chantier = garanties_du_chantier(lien.company, lien.client_id, chantier['id'])
        if du_chantier:
            lignes.append({'chantier': chantier['reference'], 'lieu': lieux.get(chantier['id']),
                           'garanties': du_chantier})
    return lignes


def chantiers(lien):
    """PAR-4 — la page de suivi de chaque chantier, si son lien existe DÉJÀ et s'ouvre encore :
    c'est là que le client voit les étapes et signale une panne. Aucun lien n'est créé ici ;
    un lien coupé par le bureau ne revient pas."""
    from apps.installations.lieu_du_chantier import lieux_du_client
    from apps.installations.selectors import chantier_du_client_portail_obj, chantiers_du_client_portail
    from apps.installations.suivi_client import _jeton_servi, panne_signalable
    lignes, lieux = [], lieux_du_client(lien.company_id, lien.client_id)
    for ligne in chantiers_du_client_portail(lien.company, lien.client_id):
        chantier = chantier_du_client_portail_obj(lien.company, lien.client_id, ligne['id'])
        jeton = chantier and _jeton_servi(chantier)
        if jeton:
            lignes.append({'id': chantier.pk, 'lieu': lieux.get(chantier.pk),
                           'suivi': f'/intervention/{jeton}', 'panne_signalable': panne_signalable(chantier)})
    return lignes


def dossier(lien):
    """Ce que la page montre (contrat ``dossier_client.json``)."""
    from apps.installations.nom_client import nom_affiche_client
    from apps.parametres.selectors import coordonnees_client
    from apps.ventes.selectors_portail import devis_du_dossier_client
    lieux_devis, lieux_factures = lieux_des_ventes(lien)
    lignes_factures = factures(lien, lieux_factures)
    lignes_devis = [{**d, 'pdf': bool(d.get('pdf')), 'visite': visite_du_devis(lien, d)}
                    for d in devis_du_dossier_client(lien.company, lien.client_id)]
    return {
        'societe': coordonnees_client(lien.company),
        'client_nom': nom_affiche_client(lien.client.prenom, lien.client.nom),
        'expire_le': lien.expire_le,
        'a_faire': a_faire(lignes_devis, lignes_factures),
        'chantiers': chantiers(lien),
        # PT-33 — les devis encore ouverts ; le signé est dans ``documents``.
        'devis': [d for d in lignes_devis if d['statut'] in ('envoye', 'expire')],
        'factures': lignes_factures,
        'documents': documents(lien, lieux_devis),
        'garanties': garanties(lien),
    }
