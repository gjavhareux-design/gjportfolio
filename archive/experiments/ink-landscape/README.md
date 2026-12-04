# Experiment: ink landscape in the hero (December 2026)

A small sumi-e style ink painting, generated fresh on every visit and on every Reset, painted into the empty right-middle of the homepage hero beside the headline. It was tried, liked, and parked for later.

**The full working version of the site with it switched on** is on the branch `experiment/ink-landscape`.

## What it paints

Chosen at random each time, after a set of ink-and-watercolour reference images:

- misty grey mountain ridges fading into mist, running off the right edge of the page
- sometimes a red sun wash
- an ink-and-earth rock with dry-brush water lines (some run off the edge)
- one ink tree: leaning, a drooping willow, or an angular plum, grown branch by branch, with a pale wet bleed under the heavy strokes
- sparse sienna leaves, red blossoms or pale-pink blossoms
- sometimes a few birds

It paints itself in stages over about six seconds after the preloader: washes, ground, the tree growing, then leaves and birds. Reset fades it out and paints a new one. A resize redraws the same painting instantly. Not drawn on screens narrower than 900px.

## How to switch it back on

1. Move `ink-landscape.js` back to `assets/home/`.
2. In `index.html`, add the canvas inside the hero's `.wc-layer`, right after `#wc-splatter`:
   ```html
   <canvas id="wc-ink"></canvas>
   ```
3. Add the CSS next to the other hero rules:
   ```css
   #wc-ink { mix-blend-mode: multiply; }
   ```
4. Load the script after `watercolor-hero.js`:
   ```html
   <script src="assets/home/ink-landscape.js" defer></script>
   ```
5. The experiment also made the hero borderless, so the landscape can run off the right edge. To match, remove the taped border from `watercolor-hero.js` (see the commit "Watercolor hero: remove the taped border").

For quick checks, `?ink=instant` on the page URL shows the finished painting at once instead of animating it.
