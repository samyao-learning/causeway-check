# Causeway check

An ad-free page with live camera photos of the Woodlands and Tuas checkpoints between Singapore and Johor.

It is a plain static site with no build step and no keys. The browser loads the photos from data.gov.sg (Land Transport Authority traffic images) and checks for new ones every minute while the page is open.

- `app.js`: camera list, refresh and long weekend dates (add new dates each year)
- `style.css`: look and layout

Hosted with GitHub Pages: Settings > Pages > Deploy from a branch > `main`, `/ (root)`.
