# Research notes: air instruments before Tensile

Before writing any code I went through about twenty projects that let you play an instrument in the air with a camera: GitHub repos, hackathon entries, a Stanford course paper, blog posts and LinkedIn posts. The goal was to find what people liked, where they got stuck, and what nobody had done yet.

## What exists

### Chord strummers

| Project | How it works | Strengths | Where it falls short |
|---|---|---|---|
| [AirChords](https://github.com/RonitSachdev/AirChords) | Python, MediaPipe, finger count picks one of 5 chords, sends MIDI | Editable chords, works with any synth | Needs an external synth, no strumming, right hand only |
| [Stanford CS231N "AirGtr"](https://cs231n.stanford.edu/papers/text_file_840587651-CS231N_Project-7.pdf) | MediaPipe + ResNet18 for hand states, wrist velocity for strums | Careful evaluation | Rule-based finger counting at 41%, a 400 ms strum cooldown, MIDI output |
| [playthenote Air Guitar](https://playthenote.com/instruments/air-guitar) | Browser, finger-count chords, vertical strum, synthesized | Runs in the browser, nothing to install | Six fixed chords, needs both hands visible, strum sensitivity is touchy |
| [air-instrument.pages.dev](https://air-instrument.pages.dev/guitar) | Browser, song library with scoring | Game-like practice mode | Chord switching by hand position only |
| [LavishMittal/air-guitar](https://github.com/LavishMittal/air-guitar) | Browser, recorded CC0 samples, 8 chord gestures, rhythm patterns | Realistic recorded tone | Sample library to load, gestures to memorise |
| [OpenCV body-pose guitar](https://mct-master.github.io/motion-capture/2021/04/17/stephedg-airguitar.html) | Python, body landmarks, hip-anchored guitar overlay | Guitar follows your body | Three chords, jumpy scaling, notes retriggering |
| "I built a guitar with Python" (Medium) | Python, finger count + palm velocity, pygame MP3s | Simple to follow | The author notes it doesn't sound like a guitar and strum sensitivity is hard to tune |
| [AirJam (LA Hacks 2019)](https://devpost.com/software/air-jam-o2shwg) | OpenPose + cloud classifier | Several instruments | Around 10 s of cloud delay to switch instruments |

### Strings in the air

| Project | Notes |
|---|---|
| [404rush/air-strings](https://github.com/404rush/air-strings) | TypeScript, Karplus–Strong in an AudioWorklet, eleven instruments. The most complete of the group |
| [rootless-dev/air-strings](https://github.com/rootless-dev/air-strings), [sbgowtham/iron-man-air-guitar](https://github.com/sbgowtham/iron-man-air-guitar) and similar | Python + OpenCV desktop apps: pinch to draw a string, pluck it |

## Patterns I noticed

1. **Most are Python desktop apps.** Great for learning, but nobody can try them from a link, which is exactly what a portfolio project or a LinkedIn post needs.
2. **Fast strums get missed.** Checking where a fingertip is in each frame loses strums that jump over a string between frames. Cooldowns of 400 ms (to stop double triggers) make it worse.
3. **Jitter vs. lag.** Raw landmarks shake; heavy smoothing makes playing feel late.
4. **Sound is the weak spot.** Either MP3 samples that don't respond to how you play, or MIDI that needs another app.
5. **One instrument per project.** Free strings *or* a chord guitar, never both, and no percussion.
6. **No way to share the result** except screen-recording it yourself.

## What Tensile does differently

| Gap | Tensile's answer |
|---|---|
| Desktop only | A static web app: open a link, allow the camera, play |
| Missed strums | Swept-segment hit tests between frames, strums rolled in order, one pick per hand |
| Jitter vs. lag | One Euro filter: smooth when still, fast when moving |
| Flat sound | Extended Karplus–Strong strings with velocity, pick position and bends; a modal tabla synth |
| One instrument | Free strings, six-string guitar, harp and sitar voices, and a tabla pair with a Teentaal groove |
| Hard to share | Built-in recorder in 9:16 for LinkedIn and Reels, and share links that rebuild your strings |
| Just a toy | Blueprint view shows the real physics: length in cm, frequency, and string tension from Mersenne's law |
