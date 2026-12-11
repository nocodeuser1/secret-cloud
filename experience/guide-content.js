/* ==========================================================================
   The Secret Cloud · Editable Field Guide & Micro-Instructions
   (experience/guide-content.js)

   HOW TO UPDATE INSTRUCTIONS AS THE APP EVOLVES:
   1. Edit any page title, body copy, bullets, or legend row below.
   2. Add or remove entries in `pages` (the Field Guide modal automatically
      rebuilds its chapter tabs, page dots, illustrations, and Next/Prev flow).
   3. Bump `version` (for example "2026.10.3") whenever you want returning
      testers to automatically see the updated Field Guide on their next visit.
   ========================================================================== */
window.SECRET_CLOUD_GUIDE = {
  version: "2026.10.3",
  autoShowOnFirstVisit: true,

  header: {
    stamp: "SECRET CLOUD · GUIDE",
    edition: "FIELD ZINE",
    skipLabel: "Choose Park",
    closeInsideLabel: "Close",
    prevLabel: "\u2190 Back",
    nextLabel: "Next \u2192",
    finishBeforeEntryLabel: "\u2726 Tune In & Enter",
    finishInsideAppLabel: "\u2726 Back to Field"
  },

  // -------------------------------------------------------------------------
  // Swipeable / Clickable Illustrated Instruction Pages
  // `art` selects the built-in animated vector plate:
  //   "arrival" | "triad" | "weave" | "legend"
  // -------------------------------------------------------------------------
  pages: [
    {
      id: "arrival",
      tab: "01 · Arrive",
      eyebrow: "01 · ARRIVING AT ANY PARK",
      title: "Music hidden <em>in real trees</em>",
      art: "arrival",
      lead: "Walk a real park with headphones, or preview any park from home. Your footsteps and compass heading mix the music.",
      steps: [
        {
          kicker: "Headphones in, walk or preview",
          text: "Choose Where I Stand for live GPS around you, or pick a featured park to walk its trails from anywhere."
        },
        {
          kicker: "Gradual, welcoming entry",
          text: "Stepping into a sound ring lights the brass frame and swells that stem gently from a whisper to full warmth."
        },
        {
          kicker: "Horizon light & Ground rings",
          text: "Follow glowing beacons in Horizon, or switch to Ground to see the 3D sound rings around your feet."
        }
      ]
    },
    {
      id: "triad",
      tab: "02 · Walk Mix",
      eyebrow: "02 · MIXING WITH YOUR FEET",
      title: "Walk three stems into <em>The Perfect Spot</em>",
      art: "triad",
      lead: "Each instrument is anchored to a different tree, creek bend, or outcrop. Your footsteps are the faders.",
      steps: [
        {
          kicker: "Awaken the 3 stems",
          text: "Walk into the three main instrument rings to light all three golden diamonds on the top-left crest."
        },
        {
          kicker: "Stand in The Perfect Spot",
          text: "Step where all three rings overlap to hear the full stereo arrangement lock together around you."
        },
        {
          kicker: "Unveil the Quiet Stone",
          text: "Aligning the triad unveils a hidden Quiet Stone off the path where the wide music hushes for a close voice."
        }
      ]
    },
    {
      id: "weave",
      tab: "03 · Play",
      eyebrow: "03 · CO-COMPOSING WITH THE PLACE",
      title: "Chime in live &amp; <em>weave firefly loops</em>",
      art: "weave",
      lead: "Open Play anytime to improvise on an ethereal granular pad tuned in D Major 9 (zero wrong notes).",
      steps: [
        {
          kicker: "Glide & tilt for shimmer",
          text: "Touch across the 7 note plates (Warm Pad, Bowed Glass, or Grain Pluck). Slide higher or tilt your phone to open the filter."
        },
        {
          kicker: "Weave a loop into a tree",
          text: "Tap \u25CF Weave and play a 7.5s phrase. It anchors to your GPS spot as glowing fireflies for the next walker."
        },
        {
          kicker: "Hold drone or Shape stems",
          text: "Latch a hands-free chord with Hold, or tap Shape inside any stem ring to sculpt its grain, warmth, and notes."
        }
      ]
    },
    {
      id: "legend",
      tab: "04 · Controls",
      eyebrow: "04 · INSTRUMENT AT A GLANCE",
      title: "Every control on <em>one page</em>",
      art: "legend",
      lead: "Tap ? in the top-right corner anytime to reopen this field guide.",
      legend: [
        { badge: "Horizon / Ground", desc: "First-person light beacons vs. 3D terrain rings." },
        { badge: "World / Radar", desc: "Satellite canopy vs. dark radar (+ live AR Cam)." },
        { badge: "Play & \u25CF Weave", desc: "Play live in key or anchor a 7.5s firefly loop." },
        { badge: "Shape & Notes", desc: "Sculpt a stem's grain & warmth or leave a note." },
        { badge: "+ Drop & Park \u25BE", desc: "Record mic, drop audio loops, or switch parks." },
        { badge: "Echoes & \u263E Eyes-Up", desc: "Live show tapes, QR cards, and dark pocket mode." }
      ]
    }
  ],

  // -------------------------------------------------------------------------
  // Centralized Live Coaching Hints (Edit here to reword in-app micro-copy)
  // -------------------------------------------------------------------------
  hints: {
    ribbonIdle: "Touch or glide to chime in (always in key) · Slide higher for shimmer · Tap \u25CF Weave to leave a loop",
    ribbonArmed: "Touch any note plate to begin a 7.5s phrase anchored to this exact spot...",
    ribbonRecording: "Weaving your melody into these trees... tap \u25CF Weaving to lock loop early",
    ribbonHold: "Hold is active · tap plates to latch or release a hands-free chord drone while walking",
    proxPerfect: "\u2726 Perfect Spot · stereo mix aligned",
    proxSanctuary: "In 0 dB center · tap Shape or Play",
    proxSwelling: "Swelling ({db} dB) · walk deeper or Play",
    proxAhead: "Straight ahead · walk into the ring",
    proxTurn: "Turn {dir} {deg}° toward glowing stem",
    proxOutsideArea: "Outside soundscape · quiet air (tap Park \u25BE to tune here)"
  }
};
