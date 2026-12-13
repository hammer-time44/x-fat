# neuralnetwork-1

A study hub for exam subjects (db-fat, cn-fat, os-fat and so on), drawn as a small neural network. Each subject is a large coloured bubble. Tap it to open its links, exam date, progress and notes, or visit its own `<name>.vercel.app` site.

<p align="center">
  <img src="docs/screenshot.png" width="320" alt="The FAT Links home screen: five coloured subject bubbles connected like a neural network">
</p>

Plain HTML, CSS and JavaScript. No build step and no dependencies. It follows the device's light and dark mode.

## Features

- One bubble per subject, with its `<name>.vercel.app` address underneath
- Exam countdown chip on each bubble, orange within 7 days and red within 3
- Progress ring, pin, colour and notes for every subject
- Extra links per subject, tagged as PDF, video, doc, GitHub or web
- Search across subject names, links and notes
- Summary strip with the next exam, last opened subject and average progress
- Backup and restore as plain text, to move your data between devices

## Gestures

| Action                   | Result                          |
| ------------------------ | ------------------------------- |
| Tap a bubble             | Open its sheet                  |
| Double-tap a bubble      | Visit its site                  |
| Hold, then drag a bubble | Swap places with another bubble |
| Swipe a link left        | Delete the link                 |
| Drag a sheet down        | Close it                        |
| `Esc`                    | Close the open sheet            |

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
# or
python3 -m http.server 8000
```

## Project structure

```
.
├── index.html                  Page markup
├── favicon.svg
├── css/styles.css              Styles, light and dark themes
├── js/app.js                   All behaviour: layout, drawing, sheets, storage
├── docs/screenshot.png         Image used in this README
├── .github/workflows/pages.yml Deploys to GitHub Pages
└── package.json                Helper scripts only, nothing to install
```

## Put it on GitHub

```bash
git init
git add .
git commit -m "Add neural network link hub"
git branch -M main
git remote add origin https://github.com/<your-username>/neuralnetwork-1.git
git push -u origin main
```

## Deploy

### GitHub Pages

1. In the repo on GitHub, open Settings, then Pages.
2. Under Build and deployment, set Source to **GitHub Actions**.
3. Push to `main`. The workflow checks the JavaScript and publishes the site. The address shows on the workflow run, usually `https://<your-username>.github.io/neuralnetwork-1/`.

### Vercel

Import the repo in Vercel, keep the framework preset as **Other**, and leave the build command and output directory empty.

## Your data

Subjects and links are saved in the browser's local storage under the key `fat-link-hub-v2`. They stay on the device and browser where you added them, and are not stored in the repo. Use the three-dot button, then **Copy All**, to back them up, and paste the text on another device to restore.

## Customise

- **Starting subjects:** edit the `DEFAULTS` line in `js/app.js`. It only applies the first time the app opens in a browser.
- **Site address:** each subject's address comes from `siteHost()` in `js/app.js`. Change `.vercel.app` there to use another domain.
- **Colours:** the seven subject colours are `--c0` to `--c6` at the top of `css/styles.css`.
- **Formatting:** `npm run format` formats all files with Prettier. `npm run check` checks the JavaScript syntax and formatting.
