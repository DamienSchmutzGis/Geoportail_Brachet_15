# Géoportail Villa Sugiez

Petit géoportail statique (aucun serveur nécessaire) : orthophoto drone, MNS ombré issu du nuage
de points, coupes avec exports et vue 3D. Tout est en **LV95 (EPSG:2056)**, sur la même grille de
tuiles que swisstopo, donc les fonds de plan officiels se superposent exactement.

## Fonctions

- Fonds swisstopo : carte nationale, SWISSIMAGE, mensuration officielle (en option)
- Orthophoto drone (pixel de 0,6 cm) et MNS ombré du LiDAR (5 cm), avec opacité réglable
- Coordonnées E/N et altitude sous le curseur
- **Coupe** : tracer un axe (clic par sommet, double-clic ou Entrée pour terminer, Échap pour annuler),
  largeur du couloir réglable. Le profil utilise **tous** les points du nuage (10,4 millions).
  - zoom molette, déplacement à la souris, double-clic pour recadrer
  - couleurs réelles / altitude / écart à l'axe, échelle 1:1 ou surhaussée
  - exports **CSV** (distance, E, N, Z, écart, RVB), **PNG**, **SVG**, **DXF 2D** (profil en mètres,
    distance en X et altitude en Y) et **DXF 3D** (points et ligne en coordonnées LV95)
- **Vue 3D** du nuage (1,5 million de points) avec le plan de coupe

## Projet maison BF 1608

Données issues du projet QGIS `Maison_BF1608.qgz` (`outils/projet.py`) :
- sur la carte : bien-fonds 1608, zones ZV / ZL / ZRFD, zone constructible, emprise du bâtiment projeté
  (clic = attributs), bâtiments existants ;
- dans les coupes : coupe du bâtiment 3D (murs, toiture, dalles, fenêtres, sous-sol en option) et ligne du
  terrain projeté (terrassement), aussi dans les exports SVG, PNG et DXF (un calque par élément) ;
- dans la vue 3D : maquette du bâtiment et surface du terrain projeté, superposables au nuage drone.

### Calage altimétrique du nuage drone
Les altitudes du nuage drone d'origine étaient environ 130 m trop basses et le modèle penchait
(≈ 9 % vers l'est, 2 % vers le nord), un défaut classique sans points d'appui au sol.
Le nuage a été recalé sur le terrain swisstopo du projet par un plan ajusté hors bâtiments
(`outils/calage_altimetrique.py`) : dZ = 130.570 + 0.0931·(E−2575030) + 0.0225·(N−1201115),
écart-type résiduel 15 cm. Pour le prochain vol, quelques points d'appui mesurés au GNSS
supprimeront ce besoin.

## Mise en ligne sur GitHub Pages

Le dossier contient environ 1 700 fichiers (≈ 125 Mo) ; l'envoi par le site web de GitHub est limité
à 100 fichiers à la fois, donc passe par Git ou par GitHub Desktop.

```bash
cd geoportail
git init
git add .
git commit -m "Géoportail Villa Sugiez"
git branch -M main
git remote add origin https://github.com/<ton-compte>/geoportail-sugiez.git
git push -u origin main
```

Puis sur GitHub : **Settings → Pages → Source : Deploy from a branch → main / (root)**.
Le site sera disponible sous `https://<ton-compte>.github.io/geoportail-sugiez/` après une minute ou deux.

Pour tester en local : `python -m http.server` dans le dossier, puis ouvrir http://localhost:8000
(ouvrir `index.html` par double-clic ne fonctionne pas, le navigateur bloque le chargement des données).

> ⚠️ Un dépôt GitHub Pages gratuit est **public** : n'importe qui avec le lien voit l'orthophoto et
> le nuage de points de la parcelle.

## Structure

```
index.html, style.css, app.js, viewer3d.js   application
data/ortho/{z}/{x}/{y}.webp                  tuiles de l'orthophoto
data/mns/{z}/{x}/{y}.webp                    tuiles du MNS ombré
data/mns.bin                                 grille d'altitude 5 cm (curseur)
data/pts/{col}_{ligne}.bin                   points par carré de 4 m (outil de coupe)
data/nuage3d.bin                             sous-échantillon pour la 3D
data/lidar.json                              métadonnées (dont la correction altimétrique)
data/projet/                                 projet maison BF 1608 (plan, bâtiment 3D, terrain projeté)
outils/                                      scripts Python pour régénérer les données
```

## Mettre à jour les données (nouveau vol)

```bash
pip install laspy rasterio numpy opencv-python-headless pillow
cd outils
python ortho.py mon_orthophoto.tif ../data/ortho
python calage_altimetrique.py mon_nuage.las terrain_projete.tif maison_BF1608.gpkg   # affiche a,b,c
python lidar.py mon_nuage.las ../data a,b,c
python projet.py maison_BF1608.gpkg terrain_projete.tif ../data/projet
```

L'orthophoto et le LAS doivent être en EPSG:2056. Supprimer `data/ortho`, `data/mns` et `data/pts`
avant de relancer si l'emprise change.

Format d'un fichier `data/pts/*.bin` : `n` points, d'abord `n × (x, y, z)` en uint16 little-endian
(x, y en mm depuis le coin de la tuile, z en mm au-dessus de `zmin`), puis `n × (r, g, b)` en uint8.
