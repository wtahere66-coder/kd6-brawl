# KD6-Brawl — stats Brawl Stars

Site de fan : profil des joueurs, classements (mondial / pays / par brawler), méta (tier list calculée) et événements en cours.

## Pages
- **Profil** : recherche par tag, trophées, victoires, club, brawlers (puissance / rang), 25 dernières parties, taux de victoire récent.
- **Classements** : top 200 joueurs, clubs ou par brawler, mondial ou par pays.
- **Méta** : tier list S→D et tableau (victoires, popularité) calculés à partir des parties classées des 100 meilleurs joueurs mondiaux, filtrable par mode. Recalculée toutes les heures.
- **Événements** : rotation actuelle des cartes + meilleurs brawlers pour chaque mode.

## Historique et suivi automatique
- Chaque profil consulté est enregistré dans le dossier `data/` (trophées, pseudo, parties).
- Les comptes listés dans `TRACK_TAGS` (dans `.env`, séparés par des virgules ; par défaut `2Y2L0UC0LL`) sont enregistrés automatiquement **toutes les heures** tant que le serveur tourne.
- L'onglet **Tendances** affiche les courbes et l'historique des pseudos à partir de ces données.

## Lancer le site
1. Installer **Node.js 18+** : https://nodejs.org
2. Créer une clé sur https://developer.brawlstars.com (compte gratuit).
   La clé est liée à l'**adresse IP** de la machine qui fait les requêtes : mets l'IP publique de ton PC (ou de ton serveur).
3. Copier `.env.example` en `.env` et coller la clé dans `BRAWL_API_KEY=`.
4. Lancer :
   ```
   npm start
   ```
5. Ouvrir http://localhost:3000

Sans clé, le site tourne en **mode démo** avec des données fictives. Tu peux aussi ouvrir `public/index.html` directement dans le navigateur pour voir le design.

## Pourquoi un serveur ?
L'API officielle refuse les appels venant directement d'un navigateur et la clé doit rester secrète. `server.js` sert le site, appelle l'API avec ta clé et met les réponses en cache.

## Mise en ligne
Héberge-le sur un serveur avec une IP fixe (VPS, Railway, Render avec IP statique…), et ajoute cette IP à ta clé API.

*Contenu non officiel, non affilié à Supercell. Voir la politique de contenu des fans de Supercell.*
