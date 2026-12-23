#!/usr/bin/env python3
"""Crochet PreToolUse de Claude Code : deux refus mecaniques, zero texte charge en session.

Mesure (audit du cout de la campagne L5 calepinage, 23/12/2026) :
  * des lanes de construction et des tris tournaient sur Opus alors que la regle du depot
    les donne a Sonnet (lane Opus ~3,5 $ contre ~0,65 $ pour une lane Sonnet) ;
  * les sous-agents ont un cache de 5 minutes : une attente de ~10 minutes dans une boucle
    (`timeout 590 bash -c 'until ...; do sleep 5; done'`) fait reecrire tout leur contexte
    au retour (0 a 17 % du cout d'une session).

Regles (lit le JSON du crochet sur stdin, repond par le JSON de refus documente) :
  1. outil Agent/Task : `lane-legere` ou `trieur-leger` lance avec un modele opus ou fable
     est refuse, sauf si le prompt contient `MODEL-REASON:` suivi d'une raison.
  2. outil Bash, DANS un sous-agent seulement (`agent_id` present) : une attente au premier
     plan de plus de 270 s (`sleep N` seul, ou `timeout N` autour d'une boucle d'attente)
     est refusee. Une vraie commande longue (suite de tests) n'est jamais refusee.

Toute erreur de lecture laisse passer (sortie 0, rien d'ecrit) : ce crochet ne doit jamais
bloquer une session a cause de lui-meme.
"""
import json
import re
import sys

ATTENTE_MAX_S = 270
AGENTS_SONNET = ('lane-legere', 'trieur-leger')
MODELES_CHERS = ('opus', 'fable')
MARQUE_RAISON = re.compile(r'MODEL-REASON:\s*\S')

_UNITES = {'': 1, 's': 1, 'm': 60, 'h': 3600}
_SLEEP = re.compile(r'(?:^|[;&|(\s])sleep\s+(\d+(?:\.\d+)?)([smh]?)\b')
_TIMEOUT = re.compile(r'(?:^|[;&|(\s])timeout\s+(?:-\S+\s+)*(\d+(?:\.\d+)?)([smh]?)\b')
_BOUCLE = re.compile(r'\b(?:until|while)\b')


def _secondes(valeur, unite):
    return float(valeur) * _UNITES[unite]


def refus_agent(entree):
    """Raison du refus d'un appel Agent, ou None."""
    type_agent = str(entree.get('subagent_type') or '')
    modele = str(entree.get('model') or '').lower()
    if type_agent not in AGENTS_SONNET:
        return None
    if not any(cher in modele for cher in MODELES_CHERS):
        return None
    if MARQUE_RAISON.search(str(entree.get('prompt') or '')):
        return None
    return (
        f"{type_agent} sur « {modele} » refusé : ce type d'agent tourne sur Sonnet "
        "(construction, correction, tri). Retire `model` de l'appel, ou, si la lane est à "
        "haut risque ou a déjà échoué sur Sonnet, ajoute au prompt une ligne "
        "`MODEL-REASON: <raison>`. Un verdict qui coche une tâche se demande à "
        "`verificateur-leger`, pas ici."
    )


def refus_attente(entree):
    """Raison du refus d'une commande Bash d'attente lancee par un sous-agent, ou None."""
    if entree.get('run_in_background'):
        return None
    commande = str(entree.get('command') or '')
    boucle = bool(_BOUCLE.search(commande))
    duree = 0.0
    for valeur, unite in _SLEEP.findall(commande):
        if not boucle:
            duree = max(duree, _secondes(valeur, unite))
    if boucle and 'sleep' in commande:
        durees = [_secondes(v, u) for v, u in _TIMEOUT.findall(commande)]
        # boucle d'attente sans `timeout` : la duree est inconnue, on laisse passer.
        duree = max(durees) if durees else 0.0
    if duree <= ATTENTE_MAX_S:
        return None
    return (
        f"Attente de {int(duree)} s refusée : au-delà de {ATTENTE_MAX_S} s ton cache de "
        "5 minutes expire et tout ton contexte est réécrit au retour. Borne l'attente à "
        f"{ATTENTE_MAX_S} s au plus (`timeout 240 bash -c '…'`), puis regarde l'état et "
        "relance une attente courte si besoin."
    )


def decision(evenement):
    """Raison du refus pour l'evenement PreToolUse recu, ou None (laisser passer)."""
    outil = evenement.get('tool_name')
    entree = evenement.get('tool_input')
    if not isinstance(entree, dict):
        return None
    if outil in ('Agent', 'Task'):
        return refus_agent(entree)
    if outil == 'Bash' and evenement.get('agent_id'):
        return refus_attente(entree)
    return None


def main():
    try:
        evenement = json.load(sys.stdin)
        raison = decision(evenement) if isinstance(evenement, dict) else None
    except Exception:  # noqa: BLE001 - ne jamais bloquer une session par ce crochet
        return 0
    if raison:
        json.dump({'hookSpecificOutput': {
            'hookEventName': 'PreToolUse',
            'permissionDecision': 'deny',
            'permissionDecisionReason': raison,
        }}, sys.stdout, ensure_ascii=False)
    return 0


if __name__ == '__main__':
    sys.exit(main())
