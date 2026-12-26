"""L'envoi d'une commande au fournisseur : n'est « envoyée » que ce qui part.

Ouvrir WhatsApp avec ``marquer: false`` ne change rien ; c'est la réponse de
la personne (« confirmer-envoi ») qui fait passer la commande en « envoyée ».
Chaque départ, et chaque courriel qui n'est pas parti, s'écrit au fil de la
commande avec la personne et l'heure.

ASTK292 — chaque tentative s'écrit aussi dans ``EnvoiCommande`` : par courriel,
AVANT l'envoi (hors de toute transaction qui l'annulerait), puis conclue. Une
tentative jamais conclue veut dire « on ne sait pas » : rien n'est renvoyé sans
que la personne le demande.
"""
import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import F
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers
from rest_framework.response import Response

from core.user_display import nom_affiche

from .corps_achats import BcfEnvoyerEmailCorps
from .models_envois import EnvoiCommande
from .serializers import BonCommandeFournisseurSerializer
from .services import bcf_en_retard, log_bcf_chatter

logger = logging.getLogger(__name__)

# Canal reçu → la façon de le dire au fil de la commande.
CANAUX = {
    'whatsapp': 'par WhatsApp',
    'courriel': 'par courriel',
    'telephone': 'par téléphone',
    'autre': 'autrement',
}

PAS_PARTIE = "Pas partie : le courriel n'a pas pu partir"
# Passé ce délai, une tentative non conclue n'est plus « en cours ».
DUREE_EN_COURS = timedelta(minutes=2)


class LienWhatsappCorps(serializers.Serializer):
    """``POST bons-commande-fournisseur/{id}/whatsapp/`` (tout facultatif)."""
    marquer = serializers.BooleanField(required=False)
    relance = serializers.BooleanField(required=False)


class EnvoyerEmailCorps(BcfEnvoyerEmailCorps):
    """``POST bons-commande-fournisseur/{id}/envoyer-email/`` (tout facultatif)."""
    renvoyer = serializers.BooleanField(required=False)
    relance = serializers.BooleanField(required=False)


class ConfirmerEnvoiCorps(serializers.Serializer):
    """``POST bons-commande-fournisseur/{id}/confirmer-envoi/``."""
    canal = serializers.ChoiceField(choices=list(CANAUX))


def tracer_envoi(bon_commande, canal, user):
    """Écrit au fil « Envoyée par <canal>, le … par … »."""
    quand = timezone.localtime().strftime('%d/%m/%Y à %H:%M')
    log_bcf_chatter(bon_commande, user=user,
                    body=f'Envoyée {CANAUX[canal]}, le {quand} par {nom_affiche(user)}')


def tracer_echec_courriel(bon_commande, user):
    """Courriel non parti : dit au fil d'une commande restée en brouillon."""
    if bon_commande.statut == bon_commande.Statut.BROUILLON:
        log_bcf_chatter(bon_commande, user=user, body=PAS_PARTIE)


def noter(bc, user, canal, reussi, **champs):
    """Une ligne de plus : « envoi » en brouillon, « relance » ensuite.

    À appeler AVANT de changer le statut de la commande."""
    genre = (EnvoiCommande.Genre.ENVOI if bc.statut == bc.Statut.BROUILLON
             else EnvoiCommande.Genre.RELANCE)
    return EnvoiCommande.objects.create(
        company=bc.company, bon_commande=bc, genre=genre, canal=canal,
        par=user, reussi=reussi, **champs)


def refus_de_relance(bc):
    """409 s'il n'y a rien à relancer (commande pas envoyée ou plus attendue)."""
    if bc.statut == bc.Statut.ENVOYE and any(li.quantite_restante for li in bc.lignes.all()):
        return None
    return Response({'detail': "Rien à relancer : cette commande n'est pas en attente de livraison."},
                    status=409)


def texte_relance(bc):
    """Le message de relance : référence, date prévue, retard s'il y en a un et
    reste attendu. Aucun prix."""
    prevue = bc.date_confirmee_fournisseur or bc.date_livraison_prevue
    quand = f', prévue le {prevue.strftime("%d/%m/%Y")},' if prevue else ''
    if bcf_en_retard(bc):
        jours = (timezone.now().date() - prevue).days
        debut = (f'Notre commande {bc.reference}{quand} est en retard de '
                 f'{jours} jour{"s" if jours > 1 else ""}.\n\nNous attendons encore :')
    else:
        debut = f'Nous attendons encore notre commande {bc.reference}{quand} :'
    reste = '\n'.join(
        f'- {li.produit.nom if li.produit_id else li.designation} : {li.quantite_restante}'
        for li in bc.lignes.all() if li.quantite_restante)
    nom = bc.fournisseur.nom if bc.fournisseur_id else ''
    return (f'Bonjour {nom},\n\n{debut}\n{reste}\n\n'
            'Merci de nous confirmer la date de livraison.\n\nCordialement,')


def _compter_relance(bc):
    """Le SEUL compteur : une relance confirmée partie."""
    type(bc).objects.filter(pk=bc.pk, company=bc.company).update(nb_relances=F('nb_relances') + 1)


def confirmer_relance(bc, canal, user):
    """« L'avez-vous envoyée ? » après une relance ouverte sur ce canal.

    L'appelant tient le verrou sur la commande et a vérifié qu'elle est envoyée."""
    attente = bc.envois.filter(
        company=bc.company, genre=EnvoiCommande.Genre.RELANCE,
        canal=canal, reussi=None).last()
    if attente is None:
        return False
    attente.reussi, attente.par = True, user
    attente.save(update_fields=['reussi', 'par', 'updated_at'])
    _compter_relance(bc)
    quand = timezone.localtime().strftime('%d/%m/%Y à %H:%M')
    log_bcf_chatter(bc, user=user,
                    body=f'Relancée {CANAUX[canal]}, le {quand} par {nom_affiche(user)}')
    return True


def _quand(instant):
    return serializers.DateTimeField().to_representation(instant)


def _etat(envoi):
    return {True: 'parti', False: 'echec', None: 'inconnu'}[envoi.reussi]


def _resume(envoi):
    return {'etat': _etat(envoi), 'canal': envoi.canal or None,
            'le': _quand(envoi.tente_le), 'par': nom_affiche(envoi.par),
            'erreur': envoi.erreur or None}


def rejouer(bc, cle, marquer):
    """La réponse déjà donnée pour cette clé, ou ``None`` si elle est neuve.

    Courriel parti mais commande pas encore écrite (coupure) : on l'achève."""
    if not cle:
        return None
    envoi = bc.envois.filter(company=bc.company, cle=cle).first()
    if envoi is None:
        return None
    if envoi.code_reponse is not None:
        return Response(envoi.reponse, status=envoi.code_reponse)
    if envoi.reponse:
        return _achever(bc, envoi, marquer)
    return _refus_sans_issue(envoi)


def _refus_sans_issue(envoi):
    """409 d'une tentative non conclue : en cours, puis au sort inconnu."""
    if not envoi.erreur and timezone.now() - envoi.tente_le < DUREE_EN_COURS:
        return Response({'detail': 'Envoi en cours, patientez.',
                         'code': 'envoi_en_cours'}, status=409)
    quand = timezone.localtime(envoi.tente_le).strftime('%d/%m/%Y à %H:%M')
    return Response({
        'detail': (f'Envoi par courriel tenté le {quand} par {nom_affiche(envoi.par)} : '
                   'on ne sait pas si la commande est partie. Vérifiez avant de renvoyer.'),
        'code': 'envoi_inconnu', 'derniere_tentative': _resume(envoi),
    }, status=409)


def _verrouiller(bc):
    return type(bc).objects.select_for_update().get(pk=bc.pk, company=bc.company)


def _reserver(bc, user, cle, renvoyer, marquer):
    """La tentative écrite avant de partir : ``(ligne, None)`` ou ``(None, refus)``.

    Verrou sur la commande : deux demandes simultanées n'envoient qu'une fois."""
    with transaction.atomic():
        bc = _verrouiller(bc)
        deja = rejouer(bc, cle, marquer)
        if deja is not None:
            return None, deja
        dernier = bc.envois.filter(company=bc.company, canal='courriel').last()
        if dernier is not None and dernier.reussi is None and not renvoyer:
            return None, _refus_sans_issue(dernier)
        return noter(bc, user, 'courriel', None, cle=cle or ''), None


def _achever(bc, envoi, marquer):
    """Courriel parti : la tentative, la commande et le fil s'écrivent ensemble.

    La commande est relue sous verrou : annulée pendant l'envoi, elle le reste."""
    with transaction.atomic():
        bc = _verrouiller(bc)
        envoi = bc.envois.select_related('par').get(pk=envoi.pk, company=bc.company)
        if envoi.code_reponse is not None:
            return Response(envoi.reponse, status=envoi.code_reponse)
        sortie = dict(envoi.reponse)
        if bc.statut == bc.Statut.ANNULE:
            sortie['detail'] += (' La commande a été annulée pendant l’envoi :'
                                 ' elle reste annulée.')
        sortie['statut'] = (bc.Statut.ENVOYE if bc.statut == bc.Statut.BROUILLON
                            else bc.statut)
        reponse = _conclure(envoi, True, 200, sortie)
        marquer(bc)
        tracer_envoi(bc, 'courriel', envoi.par)
    return reponse


def _conclure(envoi, reussi, code, corps_reponse, erreur=''):
    envoi.reussi, envoi.code_reponse = reussi, code
    envoi.reponse, envoi.erreur = corps_reponse, (erreur or '')[:200]
    envoi.save(update_fields=['reussi', 'code_reponse', 'reponse', 'erreur', 'updated_at'])
    if reussi and envoi.genre == EnvoiCommande.Genre.RELANCE:
        _compter_relance(envoi.bon_commande)
    return Response(corps_reponse, status=code)


def _partir(bc, user, saisie, to_email):
    """Rend le PDF puis envoie : ``(ok, log)``, ``(False, None)`` sans PDF."""
    from apps.ventes.services import log_supplier_email
    from .utils.pdf_fournisseur import generate_bcf_pdf

    # AMSG70 (C-AMSG-030) — le corps promet « ci-joint » : PDF indisponible ⇒
    # rien ne part (jumeau AFAC42).
    try:
        piece = generate_bcf_pdf(bc)
    except Exception:  # noqa: BLE001 — journalisé, refus nommé (D-ENF22-BLE001)
        logger.warning('envoyer_email : PDF indisponible, envoi refusé', exc_info=True)
        return False, None
    fournisseur_nom = bc.fournisseur.nom if bc.fournisseur_id else ''
    relance = saisie.get('relance')
    sujet = (saisie.get('sujet') or '').strip() or (
        f'{"Relance : bon" if relance else "Bon"} de commande {bc.reference}')
    texte = (saisie.get('corps') or '').strip() or (texte_relance(bc) if relance else (
        f'Bonjour {fournisseur_nom},\n\n'
        f'Veuillez trouver ci-joint notre bon de commande {bc.reference}.\n\n'
        f'Merci de nous confirmer la disponibilité.\n\n'
        f'Cordialement,'))
    return log_supplier_email(
        company=bc.company, to_email=to_email, sujet=sujet, corps=texte,
        attachment=piece, attachment_name=f'{bc.reference}.pdf',
        reference=bc.reference, user=user)


def envoyer_courriel(bc, user, saisie, to_email, cle, marquer):
    """Tente un envoi par courriel et le conclut. ``marquer`` passe la commande
    « envoyée ». Rend la réponse ; une tentative interrompue reste « inconnue »."""
    envoi, refus = _reserver(bc, user, cle, saisie.get('renvoyer'), marquer)
    if refus is not None:
        return refus
    try:
        ok, log = _partir(bc, user, saisie, to_email)
    except Exception as exc:
        envoi.erreur = f'Envoi interrompu ({type(exc).__name__})'[:200]
        envoi.save(update_fields=['erreur', 'updated_at'])
        raise
    bc.refresh_from_db(fields=['statut'])  # a pu changer pendant l'envoi
    if log is None:
        tracer_echec_courriel(bc, user)
        detail = "PDF du bon de commande indisponible : rien n'est parti."
        return _conclure(envoi, False, 502, {'detail': detail}, detail)
    if not ok:
        # AAPV46 : l'e-mail n'est pas parti -> le BCF reste en brouillon.
        tracer_echec_courriel(bc, user)
        suite = ('le bon de commande reste en brouillon'
                 if bc.statut == bc.Statut.BROUILLON else 'la commande ne change pas')
        return _conclure(envoi, False, 502, {
            'detail': f"L'e-mail n'est pas parti : {suite}.",
            'log_id': log.id, 'email_statut': log.statut, 'statut': bc.statut,
        }, getattr(log, 'erreur', '') or "Le courriel n'a pas pu partir")
    # Le départ est noté d'abord : un rejeu de la clé saura achever.
    envoi.reponse = {'detail': f'Email envoyé à {to_email}.',
                     'log_id': log.id, 'email_statut': log.statut}
    envoi.save(update_fields=['reponse', 'updated_at'])
    return _achever(bc, envoi, marquer)


def etat_affiche(bc):
    """L'état montré d'une commande : le SEUL calcul (reste abandonné compris)."""
    statut = bc.Statut
    fixes = {statut.ANNULE: 'annulee', statut.BROUILLON: 'brouillon', statut.RECU: 'recue'}
    if bc.statut in fixes:
        return fixes[bc.statut]
    if bc.est_entierement_recu:
        return 'recue'
    if bcf_en_retard(bc):
        return 'en_retard'
    if any(ligne.quantite_recue > 0 for ligne in bc.lignes.all()):
        return 'recue_en_partie'
    return 'confirmee' if bc.date_confirmee_fournisseur else 'envoyee'


class EnvoiResumeSerializer(serializers.Serializer):
    etat = serializers.CharField(help_text='jamais, parti, echec ou inconnu')
    canal = serializers.CharField(allow_null=True)
    le = serializers.DateTimeField(allow_null=True)
    par = serializers.CharField(allow_null=True)
    erreur = serializers.CharField(allow_null=True)


class DerniereRelanceSerializer(serializers.Serializer):
    canal = serializers.CharField(allow_null=True)
    le = serializers.DateTimeField()
    par = serializers.CharField(allow_null=True)


@extend_schema_serializer(component_name='BonCommandeFournisseur')  # même composant publié
class BcfSuiviSerializer(BonCommandeFournisseurSerializer):
    """La commande, avec son envoi, sa dernière relance et son état montré."""
    envoi = serializers.SerializerMethodField()
    derniere_relance = serializers.SerializerMethodField()
    etat_affiche = serializers.SerializerMethodField()
    created_by_username = serializers.SerializerMethodField()

    class Meta(BonCommandeFournisseurSerializer.Meta):
        fields = [*BonCommandeFournisseurSerializer.Meta.fields,
                  'envoi', 'derniere_relance', 'etat_affiche']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_created_by_username(self, bc):
        return nom_affiche(bc.created_by)

    @extend_schema_field(EnvoiResumeSerializer)
    def get_envoi(self, bc):
        envois = [e for e in bc.envois.all() if e.genre == EnvoiCommande.Genre.ENVOI]
        if envois:
            return _resume(envois[-1])
        # Commande partie avant qu'on l'écrive : on le dit, sans rien inventer.
        partie = (bc.statut in (bc.Statut.ENVOYE, bc.Statut.RECU)
                  or any(ligne.quantite_recue > 0 for ligne in bc.lignes.all()))
        return {'etat': 'parti' if partie else 'jamais', 'canal': None, 'le': None,
                'par': None, 'erreur': None}

    @extend_schema_field(DerniereRelanceSerializer(allow_null=True))
    def get_derniere_relance(self, bc):
        parties = [e for e in bc.envois.all()
                   if e.genre == EnvoiCommande.Genre.RELANCE and e.reussi]
        if not parties:
            return None
        resume = _resume(parties[-1])
        return {cle: resume[cle] for cle in ('canal', 'le', 'par')}

    @extend_schema_field(serializers.CharField())
    def get_etat_affiche(self, bc):
        return etat_affiche(bc)
