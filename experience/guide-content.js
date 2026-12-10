/* ==========================================================================
   The Secret Cloud · Editable Field Guide & Micro-Instructions
   (experience/guide-content.js)

   HOW TO UPDATE INSTRUCTIONS AS THE APP EVOLVES:
   1. Edit any page title, body copy, bullets, or legend row below.
   2. Add or remove entries in `pages` (the Field Guide modal automatically
      rebuilds its chapter tabs, page dots, illustrations, and Next/Prev flow).
   3. Bump `version` (for example "2026.10.2") whenever you want returning
      testers to automatically see the updated Field Guide on their next visit.
   ========================================================================== */
window.SECRET_CLOUD_GUIDE = {
  version: "2026.10.1",
  autoShowOnFirstVisit: true,

  header: {
    stamp: "SECRET CLOUD · GUIDE",
    edition: "DRAFT · V1",
    skipLabel: "Skip",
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
      lead: "Wherever you travel, if a park or trailhead holds a Secret Cloud soundscape, your phone quietly lets you know so you can tap once and walk in.",
      steps: [
        {
          kicker: "Put headphones in & walk",
          text: "On mobile, live GPS and compass motion turn on natively. As you physically walk and turn, stems pan across your ears."
        },
        {
          kicker: "Gradual, welcoming entry",
          text: "Crossing into a sound area lights the inner brass frame and swells the music in gently from a distant breeze to full warmth."
        },
        {
          kicker: "Eyes up, phone at ease",
          text: "Use Horizon to follow the light through the canopy, or Ground to see the concentric sound rings around your feet."
        }
      ]
    },
    {
      id: "triad",
      tab: "02 · Walk Mix",
      eyebrow: "02 · MIXING WITH YOUR FEET",
      title: "Walk three stems into <em>The Perfect Spot</em>",
      art: "triad",
      lead: "Each instrument of a piece is anchored to a different tree, creek bend, or outcrop. Your footsteps are the faders.",
      steps: [
        {
          kicker: "Awaken the 3 stems",
          text: "Walk into the three main instrument rings. Each one lights a golden diamond on the Walk 3 Stems crest at top-left."
        },
        {
          kicker: "Stand in The Perfect Spot",
          text: "Step into the overlap where all three rings meet to hear the full stereo mix lock into alignment like standing inside a record."
        },
        {
          kicker: "Unveil the Quiet Stone",
          text: "Aligning the stems unveils a tight-radius Quiet Stone off the path, where the wide music hushes for a close word in the ground."
        }
      ]
    },
    {
      id: "weave",
      tab: "03 · Play",
      eyebrow: "03 · CO-COMPOSING WITH THE PLACE",
      title: "Chime in live &amp; <em>weave firefly loops</em>",
      art: "weave",
      lead: "Open Play anytime to improvise along with the soundscape on an ethereal granular pad tuned in key (zero wrong notes).",
      steps: [
        {
          kicker: "Slide & tilt for shimmer",
          text: "Touch or glide across the 7 harmonic plates (Warm Pad, Bowed Glass, or Grain Pluck). Slide higher or tilt your phone to bloom the filter."
        },
        {
          kicker: "Weave a loop into a tree",
          text: "Tap \u25CF Weave and play a 7.5-second phrase. Your melody anchors to that exact GPS spot as glowing fireflies that replay when you walk near."
        },
        {
          kicker: "Hold drone or Shape stems",
          text: "Tap Hold for a hands-free chord while walking, or tap Shape inside any placed ring to dial its Microcosm grain, warmth, and radius."
        }
      ]
    },
    {
      id: "legend",
      tab: "04 · Controls",
      eyebrow: "04 · INSTRUMENT AT A GLANCE",
      title: "Every control on <em>one page</em>",
      art: "legend",
      lead: "Tap the ? button in the top corner anytime to reopen this guide as we refine the instrument.",
      legend: [
        { badge: "Horizon / Ground", desc: "First-person sound-light vs. 3D ground rings." },
        { badge: "World / Radar", desc: "Satellite canopy vs. dark contour radar (+ AR Cam)." },
        { badge: "Play & \u25CF Weave", desc: "Improvise in D Maj9 or anchor a firefly loop." },
        { badge: "Shape & Stones", desc: "Dial a drop's grain, warmth, pitch, or Stone note." },
        { badge: "+ Drop & Park Pill", desc: "Place new audio rings, switch parks, or weather." },
        { badge: "Echoes", desc: "Nearby bearings, QR invites, and unlocked live tapes." }
      ]
    }
  ],

  // -------------------------------------------------------------------------
  // Centralized Live Coaching Hints (Edit here to reword in-app micro-copy)
  // -------------------------------------------------------------------------
  hints: {
    ribbonIdle: "Touch or glide to chime in (always in key) · Slide higher for shimmer · Tap \u25CF Weave to leave a loop here",
    ribbonArmed: "Touch any note plate to begin a 7.5s phrase anchored to this exact GPS spot...",
    ribbonRecording: "Weaving your melody into these trees... tap \u25CF Weaving to lock loop early",
    ribbonHold: "Hold is active · tap plates to latch or release a hands-free chord drone while walking",
    proxPerfect: "\u2726 Perfect Spot · stereo mix aligned",
    proxSanctuary: "In 0 dB center · tap Shape or Play",
    proxSwelling: "Swelling ({db} dB) · walk in or Play",
    proxAhead: "Straight ahead · walk into the ring",
    proxTurn: "Turn {dir} {deg}° toward glowing stem"
  }
};
