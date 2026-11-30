# Midnight Takes requirements

## Player flow

- Start from an English-language theater programme with rules for both modes.
- Open the stage with the clapper and curtain sequence. Use the header tabs for direct mode switching. The curtain transition shares one music player across both modes, and each mode resumes its own round.
- Use the wordmark to return to the programme. Provide a shared sound toggle and honor reduced-motion preferences.
- Retain the open curtains at the edges of the game when the browser viewport is at least 1920 pixels wide.

## Take It Literally

- Generate one hidden rule and three visible demonstration takes per case. Give each accepted hypothesis five fresh tests against that same rule.
- Infer rules from the starting scenery or the pumpkin actor's departure. Easy uses one condition. Medium combines two with AND or OR. Hard uses three, including the actor's exit direction, with optional grouping. Two conditions can describe the same rug length. New cases grade whether the ghost pushes or stays still.
- Start the guided tutorial on Easy. Finishing it unlocks difficulty selection for the next case.
- Give each case six guesses. A 5/5 result solves the case; earlier solves earn more stars. Show the rule when the case ends.
- Keep the test history available. Open missed takes on the example ghost and let the player compare it with their cue. Offer a one-time comparison when repeated low scores meet the in-game criteria.
- Treat unclear, canceled, failed, and equivalent repeat hypotheses as free. Deduplicate committed tests and keep the active case in its signed server session.

## Behind the Scene

- Generate a visually distinct working set and reference. Accept English directions for the actor, chair, three distinct floor pumpkins, rug, and light.
- Project floor placement, apparent size, and overlap from shared stage depth. Expose light position and color, and the rug's position, dimensions, and rotation.
- Return bounded structured edits. Use the working set and up to three recent applied directions to resolve follow-ups.
- Show visual similarity as a percentage and score the fraction of the opening gap closed. The opening set earns zero and a perfect match earns 1,000 before fees, with diminishing rewards near a match. Deduct fees for applied directions in tenths of a point. Fees rise with word count and later turns. Give up to ten applied directions per round and allow the player to wrap earlier.
- Commit an applied edit and its fee together before playback. Preserve the working scene, score, and direction journal in the browser. Keep unclear, failed, canceled, and visually unchanged directions free.

## Interpretation and service

- Keep the TIL target rule and test cases in the game engine. Keep the BTS reference in the game. Pass mode-specific cue contracts to the reader.
- Validate returned rules or edit operations before execution. Compute scores and replays in deterministic game code.
- Serve both modes through one Node service with signed browser sessions, request limits, bounded concurrency, timeouts, and cancellation.
- Load model credentials from the server environment. Support hosted cloud readers and a Kiro CLI adapter for local development.

## Earlier design records

[Director's desk](design.md), [reels](reels.md), [premiere](premiere.md), and [Picture Director](picture-director.md) document earlier iterations. This file defines the two-mode release.

