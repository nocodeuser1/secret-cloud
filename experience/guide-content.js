/* ==========================================================================
   The Secret Cloud · Editable Field Guide & Micro-Instructions
   (experience/guide-content.js)

   HOW TO UPDATE INSTRUCTIONS AS THE APP EVOLVES:
   1. Edit any page title, body copy, bullets, or legend row below.
   2. Add or remove entries in `pages` (the Field Guide modal automatically
      rebuilds its chapter tabs, page dots, illustrations, and Next/Prev flow).
   3. Bump `version` (for example "2026.12.13") for each edition. Set
      autoShowOnFirstVisit to true to open new editions automatically.
   ========================================================================== */
window.SECRET_CLOUD_GUIDE = {
  version: "2026.12.13",
  autoShowOnFirstVisit: false,

  header: {
    stamp: "Field Guide",
    edition: "VOL. 01",
    skipLabel: "Close",
    closeInsideLabel: "Close",
    prevLabel: "\u2190 Back",
    nextLabel: "Next \u2192",
    finishBeforeEntryLabel: "Choose a place",
    finishInsideAppLabel: "Back to field"
  },

  // -------------------------------------------------------------------------
  // Swipeable / Clickable Illustrated Instruction Pages
  // `art` selects the built-in animated vector plate:
  //   "arrival" | "triad" | "weave" | "legend"
  // -------------------------------------------------------------------------
  pages: [
    {
      id: "arrival",
      tab: "Arrive",
      eyebrow: "01 · A FIRST LISTEN",
      title: "A song you can <em>walk through</em>",
      art: "arrival",
      lead: "Put on headphones. Turn your head with your phone and listen for the instruments moving around you.",
      steps: [
        { kicker: "Pick a place", text: "Where I stand uses your GPS. Choose a park to explore from home." },
        { kicker: "Take a few steps", text: "In a preview, tap Walk or hold it to keep moving. On a computer, use the arrow keys or WASD." },
        { kicker: "Look around", text: "Drag to turn. Ground shows the sound rings. Horizon puts the lights at eye level." }
      ]
    },
    {
      id: "triad",
      tab: "Walk",
      eyebrow: "02 · MIX WITH YOUR FEET",
      title: "Find <em>the perfect spot</em>",
      art: "triad",
      lead: "Each ring holds one part of the song, called a stem. Step closer to bring it up in the mix.",
      steps: [
        { kicker: "Light three diamonds", text: "Visit each stem to light a diamond. Tap the diamonds for a bearing to the next one." },
        { kicker: "Stand in the overlap", text: "Where the three rings meet, you can hear the whole arrangement in stereo." },
        { kicker: "Find the Quiet Stone", text: "Look just off the path. The instruments fade here, leaving a single voice." }
      ]
    },
    {
      id: "weave",
      tab: "Play",
      eyebrow: "03 · ADD YOUR OWN PART",
      title: "Cut a <em>tape loop</em>",
      art: "weave",
      lead: "Open Play and glide across the seven notes. Each voice fits the same D major ninth chord.",
      steps: [
        { kicker: "Try a voice", text: "Start with Bowed Glass. Slide up for brightness or tilt your phone to open the filter." },
        { kicker: "Record a take", text: "Tap Weave, then play. Your 7.5-second take repeats here. Walk back to hear it again." },
        { kicker: "Hold a chord", text: "Turn on Hold and tap a few notes. Tap each one again to let it go." }
      ]
    },
    {
      id: "legend",
      tab: "Controls",
      eyebrow: "04 · QUICK REFERENCE",
      title: "Inside <em>the instrument</em>",
      art: "legend",
      lead: "Tap ? to return to these pages whenever you like.",
      legend: [
        { badge: "Park / Friends", desc: "Change the weather or invite a friend." },
        { badge: "World / Radar", desc: "See the terrain or trace its contours." },
        { badge: "Expand / Ground", desc: "Look down from above, then return." },
        { badge: "Shape / Notes", desc: "Tune a stem or leave a field note." },
        { badge: "+ Drop", desc: "Plant a synth, recording or audio file." },
        { badge: "Echoes", desc: "Find a show, a QR card or Eyes-Up." }
      ]
    }
  ],

  // -------------------------------------------------------------------------
  // Centralized Live Coaching Hints (Edit here to reword in-app micro-copy)
  // -------------------------------------------------------------------------
  hints: {
    ribbonIdle: "Glide up for shimmer. Tap Weave to cut a tape loop.",
    ribbonArmed: "Play a note to start your 7.5-second loop.",
    ribbonRecording: "Recording. Tap Stop to finish early.",
    ribbonHold: "Tap notes to hold them. Tap again to release.",
    proxPerfect: "\u2726 Perfect Spot · stereo mix aligned",
    proxSanctuary: "Full volume · Shape or Play",
    proxSwelling: "Walk closer to hear more · {db} dB",
    proxAhead: "Straight ahead · walk into the ring",
    proxTurn: "Turn {dir} {deg}° toward glowing stem",
    proxOutsideArea: "Outside soundscape · quiet air (tap Park \u25BE to tune here)"
  }
};
