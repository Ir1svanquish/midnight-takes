class SeededRNG {
  constructor(seed) {
    this.seed = seed;
    this.state = seed;
  }

  next() {
    this.state = (this.state * 1664525 + 1013904223) & 0xFFFFFFFF;
    return (this.state >>> 0) / 0x100000000;
  }

  int(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  float(min, max) {
    return this.next() * (max - min) + min;
  }

  reset() {
    this.state = this.seed;
  }
}

class BaseScene {
  constructor(seed) {
    this.rng = new SeededRNG(seed);
    this.trace = [];
  }

  recordTrace(event) {
    this.trace.push({
      step: this.trace.length,
      seed: this.rng.seed,
      ...event
    });
  }

  generateTake() {
    throw new Error('Scene must implement generateTake');
  }

  evaluateTake(take, interpretation) {
    throw new Error('Scene must implement evaluateTake');
  }
}

class StudioScene extends BaseScene {
  constructor(seed) {
    super(seed);
    // Each reel varies within five disjoint timing bands. Waiting three seconds
    // works in some takes; changing the prompt never changes the actors.
    this.exitTimes = [1.1, 2.1, 2.65, 3.8, 5.0].map(base =>
      Number((base + this.rng.float(0, 0.29)).toFixed(1)));
    for (let i=4;i>0;i--) {
      const j=this.rng.int(0,i);
      [this.exitTimes[i],this.exitTimes[j]]=[this.exitTimes[j],this.exitTimes[i]];
    }
    this.recordTrace({ event: 'studio_scene_initialized', exitTimes: [...this.exitTimes] });
  }

  generateTake(index) {
    if (index < 0 || index >= 5) return null;

    return {
      exitAt: this.exitTimes[index],
      pushAt: null,
      expectedPushAt: this.exitTimes[index]
    };
  }

  evaluateTake(take, rule) {
    const pushAt = Number(((rule.afterExit ? take.exitAt : 0) + rule.seconds).toFixed(2));
    const gap = Number((pushAt - take.exitAt).toFixed(2));
    const ok = gap>=0 && gap<=1;
    const result = ok ? 'Clean take.' : gap < 0 ? 'Bloop! The actor was still in frame.' : 'Bloop! The chair moved too late.';
    return {ok, exitAt:take.exitAt, pushAt,
      reason:result+' Actor out at '+take.exitAt+'s. Chair moved at '+pushAt+'s.'};
  }
}

class LostScene extends BaseScene {
  constructor(seed) {
    super(seed);

    const baseTicket = 100 + this.rng.int(0, 799);
    this.ticketCases = [
      { kind: 'single', ticketId: 101, item: 'Wallet', mark: 'red' },
      { kind: 'single', ticketId: 102, item: 'Phone', mark: 'blue' },
      { kind: 'duplicate', ticketId: 103, item: 'Keys', mark: 'gold' },
      { kind: 'duplicate', ticketId: 103, item: 'Keys', mark: 'silver' },
      { kind: 'unresolved', ticketId: 104, item: 'Umbrella', mark: 'unmarked' }
    ];

    this.ticketCases.forEach(t => { t.ticketId += baseTicket - 100; });

    this.rng.reset();
    for (let i = this.ticketCases.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [this.ticketCases[i], this.ticketCases[j]] = [this.ticketCases[j], this.ticketCases[i]];
    }

    this.recordTrace({ event: 'lost_scene_initialized', ticketCases: [...this.ticketCases] });
  }

  generateTake(index) {
    if (index < 0 || index >= 5) return null;

    const ticketCase = this.ticketCases[index];
    return {
      kind: ticketCase.kind,
      ticketId: ticketCase.ticketId,
      item: ticketCase.item,
      mark: ticketCase.mark,
      expectedAction: this.getExpectedAction(ticketCase.kind)
    };
  }

  getExpectedAction(kind) {
    switch (kind) {
      case 'single':
        return 'give';
      case 'duplicate':
        return 'verify';
      case 'unresolved':
        return 'hold';
      default:
        return 'unknown';
    }
  }

  evaluateTake(take, rule) {
    const ambiguous = take.kind !== 'single';
    const unresolved = take.kind === 'unresolved';
    const held = ambiguous && rule.hold && (!rule.verify || unresolved);
    const action = held ? 'hold' : ambiguous && rule.verify && !unresolved ? 'verify' : 'give';
    const ok = action === take.expectedAction;
    const evidence = !ambiguous ? 'Only one ticket matches.' : unresolved ? 'Two tickets match. Neither claimant can identify the mark.' : 'Two tickets match. The identifying mark is '+take.mark+'.';
    const outcome = {give:'The ghost handed over the prop.', verify:'The ghost checked the mark and handed over the prop.', hold:'The ghost kept the prop at the desk.'};
    const expected = {give:'Hand over the prop.', verify:'Check the mark before handing it over.', hold:'Hold the prop until the claim is clear.'};
    const reason = 'Ticket '+take.ticketId+' · '+take.item+'. '+evidence+' '+outcome[action]+' '+(ok?'Clean take.':expected[take.expectedAction]);
    return {
      ok,
      reason,
      kind: take.kind,
      action: action,
      expected: take.expectedAction,
      ticketId: take.ticketId,
      item: take.item,
      mark: take.mark
    };
  }
}

function run(scene, text, seed) {
  const Parser = globalThis.EnglishCueParser || require("./english-cues.js");
  const parser = new Parser();
  const parseResult = parser.parse(scene, text);

  if (!parseResult || !parseResult.valid) {
    return {
      valid: false,
      interpretation: '',
      passed: 0,
      score: 0,
      takes: []
    };
  }

  let sceneInstance;
  if (scene === 'studio') {
    sceneInstance = new StudioScene(seed);
  } else if (scene === 'lost') {
    sceneInstance = new LostScene(seed);
  } else {

    return {
      valid: false,
      interpretation: '',
      passed: 0,
      score: 0,
      takes: []
    };
  }

  const takes = [];
  let passedCount = 0;

  for (let i = 0; i < 5; i++) {
    const take = sceneInstance.generateTake(i);
    const result = sceneInstance.evaluateTake(take, parseResult);

    takes.push(result);
    if (result.ok) {
      passedCount++;
    }
  }

  const charCount = Array.from(text).length;
  let score = 0;
  if (passedCount > 0) {
    score = passedCount * 100 + 100 - charCount;
  }

  return {
    valid: true,
    interpretation: parseResult.interpretation,
    passed: passedCount,
    score: score,
    takes: takes,
    _trace: sceneInstance.trace
  };
}


if (typeof globalThis !== 'undefined') {
  globalThis.MidnightEngine = { run, SeededRNG, StudioScene, LostScene };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = globalThis.MidnightEngine;
}

if (typeof window !== 'undefined') {
  window.MidnightEngine = window.MidnightEngine || { run };
}
