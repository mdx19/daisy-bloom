# Daisy Bloom

A never-wilting daisy bouquet, rendered live in the browser on a 2D canvas: petals built from sine-modulated widths and shaped with a cup profile and smoothstep, yellow-orange speckled centres, tapered green stems and leaves, a champagne-gold bow with a moving sheen, drifting petals and sparkles, a warm gold lighting pass near the end, and a scrolling Python code panel underneath. Fixed 9:16 frame, 15-second loop.

Live: https://daisy-bloom-rose.vercel.app

## Run it

No build step and no dependencies. Serve the folder and open it:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 (or open the deployed URL above). Opening `index.html` straight from the filesystem also works in most browsers only if you change the script tag from `/app.js` to `app.js`, since the current path is root-absolute for the deployed site.

`?t=9` on the URL freezes a single frame at that second, which is handy for stills.

## Files

- `index.html` - the page: a full-viewport canvas on a near-black background.
- `app.js` - the whole renderer and animation loop (Canvas 2D, plain JavaScript).

The Python in the scrolling panel is illustrative; the render itself is JavaScript using the same maths.
