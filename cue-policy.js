(function (globalThis) {
  'use strict';

  var STUDIO_ON = ['start', 'exit', 'bell', 'first', 'last', 'never'];
  var STUDIO_ONLY = ['all', 'amber', 'mint'];
  var LOST_ACTION = ['give', 'hold', 'verify'];
  var LOST_COLOR = ['none', 'red', 'blue', 'gold'];

  function isPlainObject(o) {
    return o !== null && typeof o === 'object' && !Array.isArray(o) && Object.prototype.toString.call(o) === '[object Object]';
  }

  function validPolicy(scene, p) {
    if (!isPlainObject(p)) return false;
    if (scene === 'studio') {
      if (Object.keys(p).length !== 3) return false;
      if (!('on' in p) || !('delay' in p) || !('only' in p)) return false;
      if (typeof p.on !== 'string' || !STUDIO_ON.includes(p.on)) return false;
      if (p.delay !== 'random' && (typeof p.delay !== 'number' || !Number.isFinite(p.delay) || p.delay < 0 || p.delay > 15)) return false;
      if (typeof p.only !== 'string' || !STUDIO_ONLY.includes(p.only)) return false;
      if (p.on === 'never') {
        if (p.delay !== 0) return false;
        if (p.only !== 'all') return false;
      }
    } else if (scene === 'lost') {
      if (Object.keys(p).length !== 4) return false;
      if (!('single' in p) || !('duplicate' in p) || !('unresolved' in p) || !('holdColor' in p)) return false;
      if (typeof p.single !== 'string' || !LOST_ACTION.includes(p.single)) return false;
      if (typeof p.duplicate !== 'string' || !LOST_ACTION.includes(p.duplicate)) return false;
      if (typeof p.unresolved !== 'string' || !LOST_ACTION.includes(p.unresolved)) return false;
      if (typeof p.holdColor !== 'string' || !LOST_COLOR.includes(p.holdColor)) return false;
    }
    else return false;
    return true;
  }

  function describePolicy(scene, p) {
    if (scene === 'studio') {
      if (p.on === 'never') return 'I will keep the chair still throughout the take.';
      const signal = {start:'filming starts',exit:'the actor exits',bell:'the bell rings',first:'the first signal arrives (bell or exit)',last:'both the bell and the exit have happened'}[p.on];
      const timing=p.delay==='random'?'a random 0–4s after ':p.delay?p.delay+'s after ':'when ';
      return 'I will push the chair '+timing+signal+'. '+
        (p.only==='all'?'Every lamp colour.':'Only on '+p.only+' takes; otherwise I will keep still.');
    }
    const actions={give:'release by ticket',verify:'check the mark before release',hold:'hold at the desk'};
    return (p.holdColor==='none'?'':'Always hold '+p.holdColor+' tickets. ')+
      'Unique: '+actions[p.single]+'. Matching tickets: '+actions[p.duplicate]+'. Unresolved: '+actions[p.unresolved]+'.';
  }

  var MidnightPolicy = {
    validPolicy: validPolicy,
    describePolicy: describePolicy
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MidnightPolicy;
  }
  globalThis.MidnightPolicy = MidnightPolicy;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
