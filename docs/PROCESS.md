# Design log: how this portfolio evolves

This is a running record of what I change on my portfolio, why I change it, and how I decide what to do next. I'm keeping it public so that anyone reviewing my work can see the reasoning behind the result as well as the result itself.

---

## Why treat a portfolio like a product

A portfolio is a product with one job: help a hiring manager decide, within a few minutes, whether to talk to me. It has users (recruiters, design leads, peers), a core task (understand who I am and judge the quality of my work), and success measures (time to the first case study, case studies read to the end, contact made).

So I work on it the way I'd work on anything I design:

1. **Review** the live site from the user's side, asking what a recruiter sees in the first 30 seconds and where they get stuck.
2. **Find the biggest gap**, the one issue that most weakens their impression.
3. **Fix it in a small, reversible change.**
4. **Ship and record it** here and in the commit message.
5. **Repeat.**

Small iterations mean the site is always live and always in a usable state, and every change can be traced and undone.

---

## How iterations happen

- **Feedback.** Each round starts from a structured review of the live site from a recruiter's point of view. That covers clarity of positioning, how fast the work can be reached, the depth of case studies, and the quality of visual evidence. Recent reviews pointed to *surgical* rather than structural gaps: too few accessible case studies, stock imagery where real UI screenshots belong, and too little visible UI work on the homepage.
- **Versions are kept, not overwritten.** When a page is substantially redesigned, the previous version moves to `archive/` instead of being deleted. The archive shows how my positioning and visual language developed.
- **Commits are written as design notes.** Every commit message explains *what* changed and *why*. Reading `git log` should feel like reading a changelog written by a designer.

---

## Iteration history

### Homepage
The `archive/pages/` folder holds the earlier homepages:

| Version | File | Positioning in the page title |
|---|---|---|
| Early | `archive/pages/indexOld.html` | "Senior UX & Product Designer Portfolio" |
| v1 | `archive/pages/indexv1.html` | "Product Designer" |
| Current | `index.html` | "UX Designer" |

**Why it changed:** each version narrowed the message. The current homepage leads with one clear identity (UX Designer), puts the strongest case study first (MahaRERA), and separates professional work from academic projects so reviewers can tell them apart at a glance.

### MahaRERA case study
- **First draft:** `archive/maharera-case1-old/`. It was a single long page built around images.
- **Current:** `projects/maharera/maharera-case-study.html`. It's restructured into chapters with section navigation and data visuals (D3.js) so the impact of the work is visible rather than only described.

**Why it changed:** a regulatory platform serving a whole state is complex. The first draft explained it. The redesign helps a reviewer *scan* it: problem, users, decisions, outcomes.

---

## Update — 15 October 2026: repository restructure

**What I did**
- Moved every file not used by the live homepage or MahaRERA case study into `archive/`. That includes old homepages, the coming-soon page, unused icons and logos, and large media files such as a 12 MB 3D model and a 4.5 MB GIF.
- Separated the homepage from projects. Homepage images now live in `assets/home/`, and each project gets its own folder, `projects/<name>/`, with its own `assets/`.
- Fixed navigation: the homepage's MahaRERA card linked to a page that didn't exist, and the case study had no way back to the homepage. Both now work.
- Replaced `sitemap.xml`, which was actually a copy of an HTML page, with a valid sitemap so search engines can index the site.
- Added this log and a README.

**Why**
The repo had grown to 50 loose files in one folder, which made it hard to tell what was live and easy to break. A clean structure makes the next iterations faster, such as adding the Imagine As You Read and FocusXR case studies. It also makes the repo itself something I'm comfortable showing, because how a designer organises their own work says something about how they'll organise a team's.

**Next**
- Bring the Imagine As You Read case study back from the archive into `projects/imagine-as-you-read/` and link it from the homepage.
- Build the About page the homepage navigation already points to.
- Replace placeholder stock images on the homepage cards with real UI screenshots from each project.

---

## Update — 15 October 2026 (afternoon): new case study and About page

**What I did**
- Shipped **v3 of the MahaRERA case study**. It's a fuller, chaptered story covering the two products, user groups, research methods, survey and usability results, and a six-frame storyboard of the old website. v2 moved to `archive/maharera-v2/`. The URL didn't change, so existing links keep working.
- Added the **About page** that the homepage navigation was already pointing to.
- Filed every new upload by the page that owns it. Shared files (stylesheet, Three.js, avatar, thumbnails) went to `assets/shared/`.
- Replaced the placeholder photo on the Imagine As You Read homepage card with the real app mockup.
- Fixed "home" links on the new pages, which pointed to an old filename.

**Why**
The case study is the core of the portfolio, so it gets versioned rather than overwritten. Each version reads more like evidence and less like a description. A single-owner rule for files keeps the structure from drifting back into one flat folder as more projects arrive.

**Still to add**
- Case study images not uploaded yet: the About-MahaRERA intro graphic, three user photos, five old-site pain-point images and the hero image.
- About page: one project thumbnail (`concept-800.webp`) and testimonial photos. The testimonials fall back to initials until the photos are added.

---

## Update — 15 October 2026 (afternoon): real project visuals on the homepage

**What I did**
- Replaced the placeholder thumbnails on the homepage's academic project cards with each project's key visual: **Imagine As You Read** and **FocusXR**.
- Added a new project card, **XP Sarthi**, an AI-powered AR travel companion. The academic grid is now an even 2 × 2: Imagine, FocusXR, XP Sarthi, then ZenSphere (in progress).
- Changed the academic cards from 3:2 to 16:9 frames so the key visuals show in full. The 3:2 frame cropped the project names and logos at the left edge.

**Why**
Stock and placeholder images were one of the clearest gaps in earlier reviews of the site. A reviewer judges a project card in a second or two, so the thumbnail should be the project itself, not a random photo. Matching the frame to the artwork keeps each project's name readable at a glance.

**Next**
- Write up the Imagine As You Read, FocusXR and XP Sarthi case studies in `projects/<name>/` and link the cards to them. The cards currently link to `#`.

---

## Update — 15 October 2026 (afternoon): two more case studies

**What I did**
- Published the **Imagine As You Read** case study (`projects/imagine-as-you-read/`), rebuilt from the earlier draft in the archive. It covers research numbers, personas, MoSCoW prioritisation, four prototype fidelities, usability results and the two iterations they drove.
- Published **FocusXR** (`projects/focusxr/`) as a clearly labelled *concept study*, built from my Kingston University assignment on social superpowers in XR. It covers the research behind it, Kolb's learning cycle, the six superpowers, and the risks a real version would have to handle.
- Both pages use the same page system and five chapters as the MahaRERA case study (Introduction, Discover, Define, Develop, Deliver), so every case study reads the same way.
- On the homepage, FocusXR moved to the end of the academic grid, after ZenSphere, and is tagged "Concept". The case studies now link to each other in a loop.

**Why**
A consistent structure lets a reviewer compare projects instead of re-learning each page. Labelling FocusXR as a concept, and saying plainly that its visuals are AI-generated and nothing was tested, keeps the portfolio honest about what each project is evidence of. Tested work comes first in the grid; speculative work comes last.

**Next**
- Add real screens from the Imagine As You Read Figma prototype to its case study, plus a link to the prototype.
- Write up XP Sarthi and ZenSphere.

---

## Update — 26 October 2026: About page on phones

**What was wrong**
On a phone, the About page could be zoomed out and dragged sideways, and the journey globe ran ahead of the story. It showed the next city while you were still reading about the previous one.

**What I found**
Both problems had one cause. A hidden screen-reader label inside each testimonial link was positioned against the whole page instead of its scrolling row, so the page laid out about 1,770px wide on a 390px screen. The wider page also made the browser report the screen as roughly 3,400px tall, which made the globe's step changes fire early.

**What I changed**
- Scrolling rows now contain everything inside them, so the page is exactly as wide as the screen.
- On portrait phones, the globe switches to a new stop once its heading is clearly in view below the pinned globe, and the stop you just finished fades less.
- In landscape, phones get the side-by-side layout instead of a globe squeezed into a thin strip.

**Why it matters**
Most portfolio visits from recruiters happen on phones. A page that slides sideways reads as unfinished, and a story whose map disagrees with the text undoes the one interaction designed to make that section memorable.

---

## Update — 28 October 2026: MahaRERA problem statements, in full

**What I did**
- Gave each MahaRERA persona (Priya the homebuyer, Rajesh the promoter, Sneha the agent) a photo and the full set of "How might we" questions that came out of the Define stage: 9, 10 and 12 questions, each grouped into three themes.
- Changed the three narrow cards to one full-width card per persona, with the person and problem on the left and the numbered questions on the right.

**Why**
One summary HMW per user hid how much framing work sat behind each design decision. The grouped questions show the range of opportunities considered and how they cluster, and the themes link straight to the features built in the Deliver chapter, such as smart search, status badges and agent verification. Putting a face to each statement keeps the questions anchored to a real person rather than a role.

---

## Update — 2 November 2026: first article

**What I did**
- Published my first long-form article, *We Redesigned a Government Platform for 6 Million Users. Here's What Designing for a Regulator Looks Like.* (`articles/designing-for-a-regulator.html`).
- Linked it as the first card in the About page's "Blogs & write-ups" row, replacing a placeholder link with real content.
- Added the page to `sitemap.xml`.

**Why**
The case study shows *what* I did on MahaRERA. The article shows *how I think* about it: six lessons on designing inside a regulator, written in a lighter editorial voice for readers who won't sit through a full case study. It reuses the case study's images from `projects/maharera/assets/` rather than copying them, following the one-owner rule.


## Update — 2 November 2026: article typography

**What changed**
- The article now uses the portfolio's type system (Inter only, headings at weight 600 with tight tracking) instead of the Syne display font.
- Common editorial sizes: 40px title, 20px standfirst, 18px body (17px on phones), 26px section headings, 18px sub-headings.
- The hero image and all figures now sit within the reading column (760px) in a 16:9 frame, instead of filling the screen.
- Removed the drop cap, the highlighted word in the title, and the card styling around lists and notes, so the page reads as an article rather than a landing page.

**Why**
The first version looked more like a campaign page than something to read. An article should feel calm and familiar: one typeface, a clear title → section → sub-heading hierarchy, and images that support the text instead of competing with it.


## Update — 3 December 2026: watercolor hero

**What changed**
- The homepage hero's landscape photo (`wide.webp`, now in `archive/assets/images/home-hero-wide.webp`) is replaced by a watercolor painting on cold-press paper: burnt sienna, ochre and indigo washes bleeding into each other in the top-left corner and from the top-right down to the middle, with splatters. The code is in `assets/home/watercolor-hero.js`.
- Visitors can paint on it. Click and drag paints with a wet round brush; a click (or a tap on a phone) drops a loaded bloom of paint. Swatches pick sienna, indigo, ochre or clear water, and Reset fades the painting away and drops a new one.
- Hero text switched from white to dark ink (#262422 / #484440) so it reads on paper.

**How it works, and why it's built this way**
The first prototype layered animated colour shapes on top of each other. It read as two separate pigments floating on a liquid surface, not paint on paper. So the background is now a small paint simulation, inspired by how wet brushes behave in Krita:
- **Paper.** Every pixel has a fibre height and a permeability. Water soaks further along fibres and stops in ragged lines where the paper resists, so edges look like paper, not like a blur.
- **Water and pigment.** Pigment travels with the water. Two colours that touch while wet mix inside the wet film (wet-on-wet); on dry paper the edge stays crisp.
- **Drying.** The rim of a wet area dries first, so water flows outward and leaves a darker edge, just like a real wash. Once dry, paint stays put. Brushing water over it lifts and blends it again.
- **Colour.** Pigments are mixed the way glazes are (each absorbs light), so sienna over indigo gives a believable dark, not a grey overlay. Indigo granulates into the paper tooth more than sienna.
- **Brush.** The brush smudges the wet paint beneath it along the stroke, lays down its colour, tapers in at the start, slims when moved fast, and runs dry the further it goes, leaving a broken dry-brush texture.

**Care for performance and access**
- The simulation only runs while something is wet, the hero is on screen and the tab is visible, so a finished painting costs nothing.
- The opening painting is different on every visit: about fourteen random drops of sienna, ochre and indigo land one after another in the top-left corner and down the top-right edge, using exactly the same paint behaviour as a visitor's click. They spread, run into each other while wet, and dry. Reset fades the paint away and drops a new painting.
- The headline area is kept light at every screen size, using the real position of the text.

**Why**
The hero should say "designer who also paints" before anyone reads a word. A landscape photo didn't connect to me; a watercolor surface does, and letting people paint on it gives the first seconds on the site a small moment of delight. The paint has to behave like real watercolor on paper, or the effect reads as a gimmick.

---

## Update — 12 December 2026: MahaRERA case study on the homepage's paper

**What I did**
- Rebuilt the MahaRERA case study as one calm reading column: a short intro with role, timeline, scope and platform, then Overview, Problem, Research, Define, Ideation, Designs, Impact and Lessons, then "Explore more".
- Gave it the homepage's look: the same cream paper and grain, Google Sans, the light glass header, raised paper cards, paper folds between sections, the orange tactile button and the same footer.
- Every picture now sits in an image window cut through raised paper, like the project cards on the homepage. Every chart, number, table and diagram sits in a paper card.
- The header carries the section tabs, which follow you as you read. The circular chapter navigation stays, now with the eight new chapters.
- Removed the images from the header, and replaced the application portal card with one line: "Application portal is not part of this case study".
- Archived the previous version to `archive/maharera-v3/` (noindex, images linked from the project folder).

**Why**
The case study should feel like part of the same portfolio as the homepage, not a separate site. A single column with section tabs is easier to read and skim than wide chapters, and putting pictures in windows and data in cards makes it clear at a glance what is evidence and what is story.

**Follow-up, same day**
- The page and its header use the homepage header's golden-ratio width: 61.8% of the screen (up to 1024px) on laptop, iPad landscape and desktop, and the full width minus 1rem each side on smaller screens. Header, content and footer line up on every screen.
- The header matches the homepage header: logo and name on the left, the current chapter's name in the middle ("MahaRERA · Research"), and the back-to-projects button (it widens into an orange "Projects" pill on hover), divider and avatar menu on the right. Phones keep the logo, chapter name and avatar.
- Body text runs the full width of the column with normal word spacing: left-aligned rather than strictly justified, so no extra space opens up between words, with balanced line breaks so lines end close to the right edge.
- Image windows lost their raised paper frame. Each picture now sits in a frame cut straight into the page, so the paper reads as one continuous sheet.
- The chapter wheel keeps its behaviour, icons, names, animation and reading-progress line, with a new look. It is now a circle, a little smaller, and sits behind the page, seen through a round hole cut in the paper like the image frames. The cut edge casts a soft shadow, there is no inner ring (only the orange progress line), and the icons are small raised paper buttons. When it unrolls into the chapter list, the list is cut into the page the same way.
- Final touches from the preview: a device mockup under the intro paragraph; tag pills, the research/survey/usability illustrations, the About MahaRERA image and the product image removed. The old-website screenshot now scrolls inside its frame with a paper-style scrollbar, and a glass tooltip follows the cursor saying "Click to open the interactive prototype". Animations play whatever the device's reduce-motion setting.

---

## Update — 17 December 2026: MahaRERA case study, clearer story and one type scale

**What I did**
- Set one type scale for the whole page: H1 48px, H2 32px, H3 24px, H4 18px, body 16px, captions 14px. All metric numbers are 28px.
- Rewrote the problem statement and made it the focus of the Problem chapter. The four website failures are now a simple list with icons.
- Replaced the list of 25 "How might we" questions with "From problems to features": what I found, what I asked and what I built.
- Added an impact versus effort matrix, and updated the bull's-eye to list the same features.
- Showed task success before and after as a column chart.
- Carved the hero title into the paper, with grooved icons for role, timeline, scope and platform.
- Removed the user flows section ("Cutting the path to an answer").
- Made the page work by keyboard: every image can be opened and closed without a mouse, and scroll keys respond at once. The homepage has a "Skip to content" link.
- Archived the previous version to `archive/maharera-v4/` (noindex, images linked from the project folder).

**Why**
Text sizes had drifted between sections, and some lists did not show what they led to. One scale makes the page easier to scan, and each finding now leads to a decision.
