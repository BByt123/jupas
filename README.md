# JUPAS 2027/28 課程目錄

Browse the 33 ICT and biology-related programmes in `all subject can be choose`. The catalogue includes the course comparison, linked programme notes, and two PDFs for download.

## Open locally

Open `index.html` in a browser from the original project folder. In a fresh checkout, build the site with Node.js 22 or later and open `.pages/index.html`.

```sh
node scripts/build-site.mjs
```

The build refreshes `catalogue-data.js` from the Markdown files and assembles the study guide in `.pages/resources/`. The size and SHA-256 checksum are verified before the PDF is published.

## Publish on GitHub Pages

1. Push this folder to the `main` branch of a GitHub repository with GitHub Pages access.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Run **Deploy JUPAS catalogue to GitHub Pages** from the **Actions** tab. Later pushes to `main` run it automatically.
4. Open the deployment URL shown by the workflow or on the **Settings → Pages** screen.

## Update source material

Edit the comparison Markdown in `all subject can be choose` or its linked programme notes in `jupas subject in md`. Run `node scripts/build-data.mjs` to refresh the catalogue for local use.

The 189 MB `《中六升學指南2026》.pdf` is stored in Git as two binary parts under `resources/guide-parts`, each below the GitHub file limit. GitHub Pages serves the rebuilt PDF under its original name, so the source page links keep working. To update the guide, place the PDF at `resources/《中六升學指南2026》.pdf` and run `node scripts/split-guide.mjs`. Commit the updated parts and manifest.
