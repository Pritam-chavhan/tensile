<div align="center">

# Tensile

**Pull strings out of thin air and play them with your fingers.**<br />
Guitar, harp, sitar and tabla, played in mid-air with your webcam, right in the browser.

[**Live demo → tensile-kappa.vercel.app**](https://tensile-kappa.vercel.app) &nbsp;·&nbsp;
[How it works](#how-it-works) &nbsp;·&nbsp;
[The physics](#the-physics) &nbsp;·&nbsp;
[Run it locally](#run-it-locally)

[![tests](https://github.com/Pritam-chavhan/tensile/actions/workflows/test.yml/badge.svg)](https://github.com/Pritam-chavhan/tensile/actions/workflows/test.yml)
![no build step](https://img.shields.io/badge/build-none-1f2937)
![dependencies](https://img.shields.io/badge/dependencies-0-1f2937)
![license](https://img.shields.io/badge/license-MIT-1f2937)

<img src="docs/demo.gif" alt="Tensile: pulling strings out of the air, plucking them, blueprint view, guitar chords and the tabla" width="760" />

<sub>Rendered from the app itself, driven by a scripted hand path. Open the live demo to play it with your own hands.</sub>

</div>

---

## What it is

Pinch with both hands and pull them apart: a glowing string appears between your fingers and stays in the air when you let go. Swipe a fingertip through it and it rings. Longer strings are lower, exactly like a real string at fixed tension. Pinch a string in the middle and pull sideways to bend the note.

Switch to **Guitar** and six strings line up: hold up fingers on one hand for a chord, strum with the other. Switch to **Tabla** and a brass bayan and rosewood dayan appear: strike down onto them and the bols (ना Na, तिं Tin, गे Ge, धा Dha…) light up in Devanagari while a Teentaal groove keeps time.

Then pick **where** you play. You are cut out of your camera and set down in a village chaupal under a banyan tree, at a paan shop on a street corner, at a highway dhaba, in a local bar or on a Diwali rooftop, with a small crowd sitting around you. They listen. Heads nod and wobble with the beat, a good run gets claps, and when you stop after a big passage they applaud, someone whistles and a **वाह वाह!** floats up.

Every sound is **synthesized from physics in real time**, the applause included. There are no audio samples or photos in this repository: every scene and every person in the crowd is drawn in code.

<table>
  <tr>
    <td><img src="docs/scene-chaupal.jpg" alt="Village chaupal at dusk: a crowd on a durrie under a banyan tree, applauding" /></td>
    <td><img src="docs/scene-paan.jpg" alt="Paan shop at night with regulars standing around and a वाह bubble" /></td>
  </tr>
  <tr>
    <td><img src="docs/scene-dhaba.jpg" alt="Highway dhaba with charpais, a tandoor and a painted truck" /></td>
    <td><img src="docs/scene-bar.jpg" alt="Local bar with a backlit bottle shelf, a neon sign and cricket on TV" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/scene-diwali.jpg" alt="Diwali rooftop with diyas, a star lantern, fireworks and kids with sparklers" width="50%" /></td>
  </tr>
</table>

## Features

| | |
|---|---|
| 🪢 **Strings mode** | Pinch with both hands to pull a string out of the air. Length sets the pitch (24 notes of the scale you pick). Move or retune a string by its glowing ends, drop an end in the bin to remove it. |
| 🎸 **Guitar mode** | Six strings in standard tuning. Chord hand: 1 to 5 fingers = G, C, D, Em, Am; a fist mutes. Strum hand plays them, down or up, rolled in the right order. |
| 🪘 **Tabla mode** | Realistic dayan and bayan with zones (rim = Na, middle = Tin, centre = Tun), flat-hand strokes (Te, Ke), two-hand bols (Dha, Dhin), bayan **meend** (slide to bend the bass) and a **Teentaal theka** you can play over in any mode. |
| 🏡 **Scenes** | Village chaupal, paan shop, highway dhaba, local bar, Diwali rooftop, neon studio, or just your camera in its real colours. MediaPipe's selfie segmenter cuts you out so the scene sits behind you. Bulbs breathe with the music, the tube light flickers, fireworks burst when you hit hard. |
| 👏 **A crowd that listens** | Seated and standing people lit by the stage, each with their own temperament: nods, head wobbles, claps, cheers, phones up, kids with phuljhadis, a sleeping dog who looks up when it gets loud. Stop after a real passage and they applaud (synthesized, a few hundred claps), with a whistle and **वाह वाह!**, **क्या बात है!**, **एक और!** |
| 🧹 **Clear all** | Hold both open palms up for a second, or press the button: every string snaps and falls away. |
| 〰️ **Bend** | Pinch a string's middle and pull: it sounds, and the pitch rises with the stretch (up to a fourth), then springs back. |
| 🎻 **Voices** | Guitar, harp (bright, long ringing) and sitar, with a jawari-style buzz modelled inside the string loop. |
| 🎼 **Scales and raags** | Hirajoshi, major and minor pentatonic (Bhupali), Raag Yaman, Raag Bhairav, or **fretless** pure physics. |
| 📐 **Blueprint view** | An engineering-drawing overlay: dimension lines with each string's real length in cm (measured from your hand size), its note, frequency and the tension a steel string would need. |
| 🔁 **Looper** | One button: record a phrase, it repeats, keep layering on top. |
| 🎬 **Built-in recorder** | Records picture and sound to MP4/WebM, in 16:9 or **9:16 for LinkedIn, Reels and Shorts**, with a framing guide. |
| 🔗 **Share link** | Your strings, encoded in the URL. Anyone who opens it gets your instrument. |
| 🖱️ **No camera?** | Mouse and touch work too: drag to make strings, sweep across to play, click the drums. |
| 🔒 **Private** | Hand tracking runs on your device. No video ever leaves the browser. |

<table>
  <tr>
    <td><img src="docs/pull-a-string.jpg" alt="Pulling a new string between two pinching hands" /></td>
    <td><img src="docs/strings.jpg" alt="A fingertip sweeping through strings, leaving light trails" /></td>
  </tr>
  <tr>
    <td><img src="docs/guitar.jpg" alt="Guitar mode playing a D chord" /></td>
    <td><img src="docs/tabla.jpg" alt="Tabla mode with the Teentaal ticker" /></td>
  </tr>
  <tr>
    <td><img src="docs/blueprint.jpg" alt="Blueprint view with dimension lines, frequency and tension" /></td>
    <td><img src="docs/bend.jpg" alt="Bending a string by pulling its middle" /></td>
  </tr>
</table>

## How it works

```mermaid
flowchart LR
  cam[Webcam] --> mp[MediaPipe Hand Landmarker<br/>21 points per hand, GPU]
  mp --> f[One Euro filter<br/>steady but snappy]
  f --> g[Gestures<br/>pinch with hysteresis,<br/>finger count, strikes]
  g --> d[Swept-segment<br/>pluck detection]
  d --> w[AudioWorklet<br/>extended Karplus–Strong]
  g --> t[Tabla synth<br/>Raman harmonics]
  w --> mix[Body EQ → reverb → limiter]
  t --> mix
  mix --> out[Speakers + recorder]
  g --> r[Canvas 2D renderer<br/>modal strings, glints, trails]
  cam --> seg[MediaPipe selfie segmenter<br/>every other frame]
  seg --> r
  d --> crowd[Crowd<br/>excitement, applause]
  crowd --> r
  crowd --> mix
```

A few decisions that make it feel like an instrument instead of a demo:

- **Swept plucks.** Most air-guitar projects check whether a fingertip *is* on a string in each frame. At 30 fps a quick strum jumps clean over the strings between frames and nothing plays. Tensile treats each fingertip's movement between frames as a line segment and intersects it with every string, so fast strums always land. Several crossings in one frame are sorted by when they happened and played a few milliseconds apart, so a strum rolls low to high like a real one.
- **One pick per hand.** Four fingers sweeping through six strings still sound each string once, like a pick, instead of four times.
- **One Euro filter.** Landmarks jitter by a pixel or two. A plain low-pass would hide that but make strums lag. The [One Euro filter](https://gery.casiez.net/1euro/) smooths hard when your hand is still and gets out of the way when it moves fast.
- **Pinch hysteresis.** It takes a firm pinch to start a string and a clear release to drop it, so strings never flicker into existence.
- **Audio on its own thread.** The string bank runs in an `AudioWorklet`, so a pluck never waits for the next video frame.
- **A crowd with a sense of timing.** Every note adds a little excitement, which drains away over a few seconds. A pause after a real passage is read as the end of a song: that is when they applaud, not in the middle of your solo.
- **Cheap depth of field.** Each scene's background is painted once per screen size and softened; the crowd is repainted on every other frame at half size (the people nearest the camera even smaller), so the upscale blurs them for free and you stay the sharpest thing in the picture.
- **Graceful fallbacks.** GPU tracking falls back to CPU, the newest MediaPipe release falls back to the previous one, and a page opened with [`?selftest`](https://tensile-kappa.vercel.app/?selftest) checks your setup without a camera.

## The physics

I studied civil engineering, where a cable under tension is a structural element. A guitar string is the same object at a smaller scale, so Tensile leans into the physics instead of faking it.

**Pitch from length (Mersenne's law).** A string's fundamental is

$$f = \frac{1}{2L}\sqrt{\frac{T}{\mu}}$$

At fixed tension *T* and mass per length *μ*, halving the length doubles the pitch. In **fretless** mode Tensile uses this law directly; in a scale it snaps to the nearest note on a log axis, which is how we hear pitch. **Blueprint view** inverts the law, $T = 4\mu L^2 f^2$, to show the tension a steel string of that length would need, with the length measured in real centimetres from MediaPipe's metric hand landmarks.

**The sound: extended Karplus–Strong.** A burst of noise circulates in a delay line one period long; a gentle low-pass in the loop makes high harmonics die first, which is what a plucked string does (Karplus & Strong, 1983). Tensile adds the Jaffe–Smith extensions: an allpass filter for exact tuning (tests check every note to within 3 cents), a pick-position comb (plucking near the end sounds thin, the middle sounds round), a pick-velocity low-pass (fast swipes are louder *and* brighter) and a decay time that depends on pitch. The sitar voice adds a gentle cubic bend inside the loop, so loud notes buzz like a jawari bridge and the buzz fades as the note dies.

**What you see is the same physics.** The drawn string is the sum of standing waves $\sin(n\pi x)$ with amplitudes $b_n \propto \sin(n\pi\beta)/n^2$ for a pluck at position β, each harmonic decaying at its own rate. Two glints run from the pluck point to the ends and back, which is d'Alembert's travelling-wave solution of the same equation.

**Why a tabla sounds pitched.** A plain drum's overtones are inharmonic, so it thuds. The tabla's black syahi loads the membrane so its overtones line up near 1 : 2 : 3 : 4 : 5, which C. V. Raman explained in the 1920s and 30s. The tabla synth builds each bol from exactly those harmonics, and the nodal circles of the ringing modes light up on the drum head when you play Na or Tin.

## How it compares

I looked at about twenty air-instrument projects before building this one (GitHub, Devpost, papers, blog posts and LinkedIn). They fall into two groups:

- **Chord strummers:** [AirChords](https://github.com/RonitSachdev/AirChords) (Python, sends MIDI), Stanford CS231N's [AirGtr](https://cs231n.stanford.edu/papers/text_file_840587651-CS231N_Project-7.pdf) (ResNet for finger counts), [playthenote's Air Guitar](https://playthenote.com/instruments/air-guitar) (browser, finger-count chords), [LavishMittal/air-guitar](https://github.com/LavishMittal/air-guitar) (recorded samples, rhythm patterns), an [OpenCV body-pose guitar](https://mct-master.github.io/motion-capture/2021/04/17/stephedg-airguitar.html).
- **Strings in the air:** [404rush/air-strings](https://github.com/404rush/air-strings), [rootless-dev/air-strings](https://github.com/rootless-dev/air-strings), [sbgowtham/iron-man-air-guitar](https://github.com/sbgowtham/iron-man-air-guitar) and several similar repos.

| | Typical project | Tensile |
|---|---|---|
| Where it runs | Python desktop app (OpenCV + pygame) | A link in the browser, nothing to install |
| Fast strums | Per-frame position check, misses notes | Swept segments, rolled in order |
| Hand jitter | Raw landmarks | One Euro filter |
| Sound | MP3 samples or MIDI out | Physically modelled strings and drums |
| Instruments | One | Free strings, guitar, harp, sitar voices, tabla |
| Expression | Note on or off | Velocity, pick position, bends, meend |
| Learning | None | Blueprint view of the real physics |
| Sharing | Screen-record it yourself | Built-in 9:16 recorder and share links |
| Setting | Your room | Your room, or a chaupal, paan shop, dhaba, bar or Diwali rooftop with a live crowd |

## Controls

| Gesture | What it does |
|---|---|
| Pinch both hands, pull apart, let go | Make a string |
| Swipe a fingertip through a string | Pluck it (faster = louder, brighter) |
| Pinch a glowing end and drag | Move or retune the string (drop it in the bin to remove) |
| Pinch a string's middle and pull | Bend the note |
| Guitar: chord hand 1–5 fingers, fist | G, C, D, Em, Am; mute |
| Tabla: strike down onto a drum | Na, Tin, Tun (dayan zones), Ge (bayan); flat hand = Te, Ke |
| Tabla: slide across the bayan after Ge | Meend, the bass bends up |
| Hold both open palms up, still, for a second | Clear all strings |

Keys: <kbd>G</kbd> mode · <kbd>I</kbd> instrument · <kbd>S</kbd> scale · <kbd>B</kbd> blueprint · <kbd>L</kbd> loop · <kbd>T</kbd> theka · <kbd>[</kbd> <kbd>]</kbd> tempo · <kbd>R</kbd> record · <kbd>Z</kbd> undo · <kbd>C</kbd> clear · <kbd>Space</kbd> strum · <kbd>1</kbd>–<kbd>5</kbd> chords · <kbd>V</kbd> scene · <kbd>A</kbd> crowd on or off · <kbd>F</kbd> full screen. Tabla: <kbd>D</kbd> Ge, <kbd>F</kbd> Ke, <kbd>J</kbd> Na, <kbd>K</kbd> Tin, <kbd>U</kbd> Tun, <kbd>N</kbd> Te.

## Run it locally

No build step and no dependencies. You need Node 18+ only for the tiny dev server and the tests.

```bash
git clone https://github.com/Pritam-chavhan/tensile.git
cd tensile
npm start        # serves http://localhost:5173 (camera works on localhost)
npm test         # 48 tests: tuning, decay, pluck detection, gestures, tabla, crowd, looper, share links
```

Any static server works too, as long as the page is on `localhost` or HTTPS (browsers only give camera access there). Hand tracking needs WebGL, so keep hardware acceleration on. Deploying is just uploading the folder; the live demo is on Vercel.

## Project structure

```
index.html, styles.css      page shell, glass toolbar, splash, help
src/main.js                 wires camera, gestures, strings, sound and pictures
src/tracking/               MediaPipe hand tracker and selfie segmenter, One Euro filter, pinch + finger count
src/strings.js              string model, modal vibration, swept pluck detector
src/tabla.js                drum layout, zones, bols, strike detection, Teentaal
src/music.js                scales and raags, length → pitch, Mersenne tension, chords
src/audio/ksCore.js         extended Karplus–Strong (shared by the worklet and the tests)
src/audio/stringWorklet.js  one voice per string on the audio thread
src/audio/drums.js          tabla synthesis and the theka scheduler
src/audio/crowd.js          synthesized applause and whistles
src/audio/engine.js         body resonance, hall reverb, limiter, recorder tap
src/render/                 canvas renderer, tabla drawing, scenes and the crowd
src/looper.js, recorder.js, share.js
tests/                      node:test suites
```

## Roadmap

- Tanpura drone under the strings
- MIDI out, so Tensile can play any synth or DAW
- Two-player mode over WebRTC
- A guided "learn a raag" path in Blueprint view

## References

- K. Karplus and A. Strong, "Digital Synthesis of Plucked-String and Drum Timbres", *Computer Music Journal*, 1983
- D. Jaffe and J. O. Smith, "Extensions of the Karplus–Strong Plucked-String Algorithm", *Computer Music Journal*, 1983
- G. Casiez, N. Roussel and D. Vogel, "1€ Filter: A Simple Speed-based Low-pass Filter for Noisy Input in Interactive Systems", CHI 2012
- C. V. Raman, "The Indian musical drums", *Proceedings of the Indian Academy of Sciences*, 1934
- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)

## Author

Built by **Pritam Chavhan**, civil engineer turned AI builder ([LinkedIn](https://www.linkedin.com/in/pritam-chavhan-8581b6421) · [portfolio](https://pritamchavhan.vercel.app) · [GitHub](https://github.com/Pritam-chavhan)).

Released under the [MIT License](LICENSE).
