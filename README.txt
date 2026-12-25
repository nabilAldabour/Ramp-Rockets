Ramp Rockets
============

Put it on GitHub Pages:
1. On github.com, make a new public repository called RampRockets (leave it empty).
2. Open the repository, press "Add file", then "Upload files".
3. GitHub's website takes at most 100 files per upload, so this folder is split in three.
   Upload them one after another, pressing "Commit changes" after each:
     part1: drag in everything INSIDE part1 (index.html, js, lib, fonts, icons ...)
     part2: drag in the assets folder that is inside part2
     part3: drag in the assets folder that is inside part3
   GitHub puts the two assets folders together by itself.
4. Settings > Pages > Source: "Deploy from a branch", Branch: main, folder: / (root) > Save.
5. After a minute or two the game is at:
   https://nabilaldabour.github.io/RampRockets/

Install it on a phone:
- Android: open the link in Chrome, then the menu (three dots) > "Install app"
  (or "Add to Home screen").
- iPhone: open the link in Safari, then Share > "Add to Home Screen".

After you upload new files, close the installed game and open it twice so it picks
up the new version.

What's inside:
- index.html, style.css, js/, lib/   the game (lib/three.min.js is three.js, MIT licence)
- sw.js, manifest.webmanifest, icons/  offline play and installing
- fonts/                               Saira font (OFL licence, see fonts/LICENSE.txt)
- assets/                              textures, skies and the Doha map
                                       (see assets/CREDITS.txt; map data (c) OpenStreetMap contributors, ODbL)
