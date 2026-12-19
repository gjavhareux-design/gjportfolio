# gjuxdesign.in — UX Portfolio of Ganesh Javhare

**Live site:** [www.gjuxdesign.in](https://www.gjuxdesign.in)

I'm a UX designer based in London with 7+ years of experience designing regulatory and public-facing digital services. Most of that time was spent at **MahaRERA** (Maharashtra Real Estate Regulatory Authority) in Mumbai, working on PropTech and LegalTech products used at population scale. I hold an **MSc in User Experience Design** from Kingston University London and a B.Tech in Town Planning from College of Engineering Pune.

This repository is the source of my portfolio. I design and build it myself, and I treat it like a product: it's versioned, iterated and documented.

---

## Featured work

| Project | What it covers | Link |
|---|---|---|
| **MahaRERA Portal & Website Redesign** | Redesigning a state regulator's public website and portal for homebuyers, promoters and agents | [Read the case study](https://www.gjuxdesign.in/projects/maharera/maharera-case-study.html) |
| **Imagine As You Read** | AI-powered reading companion that turns selected text into visual scenes, only when the reader asks (MSc major project) | [Read the case study](https://www.gjuxdesign.in/projects/imagine-as-you-read/imagine-as-you-read-case-study.html) |
| XP Sarthi *(case study coming soon)* | AI-powered AR travel companion that brings destinations to life with personalised recommendations, real-time storytelling and historical insights | Coming soon |
| **FocusXR** *(concept)* | Conceptual XR classroom giving remote students social superpowers (focus control, rewind, live captions, embedded notes) and lecturers real-time engagement insight | [Read the concept study](https://www.gjuxdesign.in/projects/focusxr/focusxr-case-study.html) |

---

## Repository structure

```
.
├── index.html                  Homepage (must stay at root; GitHub Pages serves from here)
├── about.html                  About page
├── assets/
│   ├── home/                   Images used only by the homepage
│   ├── about/                  Images and map data used only by the About page
│   └── shared/                 Used by more than one page
│       ├── css/                site.css
│       ├── js/                 three.min.js
│       └── images/             Small avatar, project thumbnails
├── articles/                   Blog articles, linked from the About page (images stay with their project)
├── projects/                   One folder per case study: the page + its assets/
│   ├── maharera/               MahaRERA website redesign
│   │   └── numbers.csv         Every result on the MahaRERA page: change a value here and the page updates
│   ├── imagine-as-you-read/    Imagine As You Read (MSc major project)
│   ├── focusxr/                FocusXR (concept study)
│   └── otherworks-gallery/     Other Work: 3D circular virtual art gallery
├── docs/
│   └── PROCESS.md              Design log: what changed, why, and how I iterate
├── archive/                    Earlier versions and unused assets, kept for reference
│   ├── pages/                  Previous homepages, coming-soon page, IYR draft
│   ├── maharera-case1-old/     MahaRERA case study v1
│   ├── maharera-v2/            MahaRERA case study v2
│   ├── maharera-v3/            MahaRERA case study v3 (chaptered layout, live until Dec 2026)
│   ├── unused-uploads/         Uploaded images not yet used by any page
│   ├── styles/                 Saved UI styles to reuse later (e.g. clear fluted-glass header)
│   └── assets/                 Retired icons, logos, media, resumes
├── tools/
│   └── update-sitemap.py       Rebuilds sitemap.xml from the site's pages
├── sitemap.xml                 For search engines (generated; don't edit by hand)
├── robots.txt                  Lets search engines crawl everything except archive/, points to the sitemap
├── CNAME                       Custom domain (www.gjuxdesign.in)
└── googlef879fc9d873e2131.html Google Search Console verification
```

**Conventions**

- **Homepage and projects are kept apart.** Site pages (homepage, About) sit at the root, with their images in `assets/home/` and `assets/about/`. Each project gets its own folder, `projects/<name>/`, with its page and an `assets/` folder, so it can be added, updated or retired as one unit.
- **Every file has one owner.** An image lives with the page or project it belongs to. If another page shows it too, that page links to it there instead of keeping a copy. Only files with no single owner (CSS, scripts, avatar) go in `assets/shared/`.
- **Nothing is deleted outright.** Work that's no longer live moves to `archive/`, so earlier iterations stay visible and recoverable.
- **Every commit explains itself.** Commit messages say what changed and *why*, so the history reads as a design log.
- **The sitemap stays current.** Any change that adds, removes, renames or updates a page also runs `python3 tools/update-sitemap.py`, so search engines always see the real list of pages and when each last changed.

---

## Built with

- Hand-written HTML, CSS and JavaScript
- [Tailwind CSS](https://tailwindcss.com) (homepage)
- [D3.js](https://d3js.org) and IntersectionObserver (case-study data visuals and section navigation)
- Fonts: Google Sans, self-hosted in `assets/fonts/` (homepage; SIL OFL). Other pages still use Google Fonts: Syne, DM Sans, Inter
- Hosted on GitHub Pages with a custom domain

---

## How I work on this site

I iterate on the portfolio in the open, the way I would on a product: review, find the biggest gap, fix it, ship. The full reasoning is in **[docs/PROCESS.md](docs/PROCESS.md)**.

---

## Contact

- Portfolio: [gjuxdesign.in](https://www.gjuxdesign.in). The contact section on the site is the best way to reach me.

© Ganesh Javhare. The design, writing and case-study content in this repository are my own work. Please don't reuse them without permission.
