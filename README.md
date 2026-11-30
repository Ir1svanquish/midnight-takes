<h1 align="center">
  <img src="assets/midnight-takes-logo.webp" width="543" alt="Midnight Takes">
</h1>

<p align="center"><strong>A chair moves. A haunting begins.</strong></p>
<p align="center"><a href="https://midnight-takes.pages.dev/">Play Midnight Takes</a> · No account needed</p>

The director has vanished, the pumpkin actor is still on the clock, and someone has to make that chair move. At Ghostlight Pictures, that someone is a ghost with very particular ideas about when to give the cast a scare.

Midnight Takes is a puzzle game set on a haunted pixel-art soundstage. One game asks you to work out what the ghost is thinking. The other asks you to get the ghost to understand what's in your head.

## Take It Literally

Watch three rehearsal takes. In one, the chair slides across the floor. In another, it stays put. Did the light change? Was the rug longer? Did the actor leave through a different wing?

Write your rule in English and try it on five unseen scenes. When a take goes wrong, replay your version and the example to see what your cue missed. You have **six guesses** to match all five in one go. The first round walks you through an Easy case. Solve a case sooner to earn more stars.

Easy uses one condition. Medium links two with AND or OR. Hard uses three, including the actor's exit direction, and may group them. Each test compares whether the chair moves or stays still.

## Behind the Scene

You have the reference shot. The ghost has your words. Get the working set as close as you can by directing the actor, chair, pumpkins, rug, and lighting.

“Slide the chair a little left” might get it close enough. You can make up to **ten edits**, and every applied direction costs points. Longer cues and later edits cost more. When the chair is almost in the right spot, is another adjustment worth it? Call **That's a wrap** whenever you're happy with the shot. The next round gives you a fresh pair of sets.

## How the ghost works

The game turns English cues into rules or scene edits, using a language model for open-ended directions. It checks the interpretation, scores it, and animates the result. Take It Literally keeps its answer and test scenes on the server. Behind the Scene gives the ghost your working set and recent applied edits, while you hold on to the reference.

## How Kiro was used

Custom Kiro CLI agents define what a cue can change in each mode. The local CLI uses those profiles directly, and the hosted reader uses the same cue formats. Kiro also reviewed recorded playtests for two tricky cases. When a player says “move the chair halfway back,” the ghost needs the direction of the earlier move and permission to touch only the chair. When a player is close to a match, the price of a tiny correction should sometimes outweigh the gain. Both cases are covered by regression tests. [Reader profiles](.kiro/agents/) · [Cue tests](tests/providers.test.cjs) · [Scoring tests](tests/late-directions.test.cjs)

## Run locally

Use Node.js 24 or later. Configure one inference provider on the server, then run:

```sh
node studio-server.cjs
```

Open [the local game](http://127.0.0.1:8767). Both modes use the same Node service. Keep provider credentials in the server environment. [Provider setup and hosting](MULTIPLAYER.md)

Run `node --test` to check the game and readback service. [Project specification](.kiro/specs/midnight-takes/requirements.md)

## License

[MIT](LICENSE). The bundled fonts are distributed under the [SIL Open Font License](assets/LICENSE.txt).

