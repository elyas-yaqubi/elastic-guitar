// Audio output (Tone.js). Milestone 1 only unlocks the audio context; the
// plucked-string synth pool arrives in Milestone 3.

import * as Tone from 'tone';

/**
 * Browsers keep audio suspended until the user interacts with the page, so this
 * must be called from inside the Start button's click handler, before any
 * `await`, or the browser may refuse.
 */
export function unlockAudio(): Promise<void> {
  return Tone.start();
}
