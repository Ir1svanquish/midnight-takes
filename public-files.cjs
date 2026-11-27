'use strict';

const files=new Set([
 'index.html','rehearsal.html','ghost-actions.html','ghost-actions.js','ghost-actions.css',
 'studio-ui.css','studio.css','director.css','engine.js','reels.js','english-cues.js',
 'cue-policy.js','stage.js','ghost-idle.js','pumpkin-props.js','desk.js','director-engine.js',
 'director.js','readback-client.js','ghost-flight.js','ghost-flight.css','induction.js',
 'induction-desk.js','induction.css','preparation.js','preparation.css','opening-sequence.js',
 'progress.js','stats.js','stats.css',
 'assets/fusion-pixel.woff2','assets/pumpkin-tip.png','assets/ghostlight-mark.svg',
 'assets/midnight-takes-wordmark.webp',
]);
const contentSecurityPolicy="default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

module.exports={files,contentSecurityPolicy};
