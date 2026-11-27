/**
 * Midnight Takes - English Cue Parser
 * Interprets English director instructions for the ghost crew.
 */

class EnglishCueParser {
  /**
   * Parse English director cue
   * @param {string} scene - 'studio' or 'lost'
   * @param {string} text - Input English instruction
   * @returns {object|null} Parse result or null (invalid cue)
   */
  parse(scene, text) {
    // Validate input
    if (typeof text !== 'string' || !text.trim()) {
      return null;
    }
    
    // Check Unicode length (1-100 characters including spaces and punctuation)
    const charCount = Array.from(text).length;
    if (charCount < 1 || charCount > 100) {
      return null;
    }
    
    // Normalize text: trim, normalize Unicode, handle case-insensitive matching
    const numbers = ['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
    const normalizedText = text.trim().normalize('NFKC').replace(/[.!]+$/, '').replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b(?=\s+seconds?\b)/gi, word => String(numbers.indexOf(word.toLowerCase()))).trim();
    
    if (scene === 'studio') {
      return this._parseStudioCue(normalizedText);
    } else if (scene === 'lost') {
      return this._parseLostCue(normalizedText);
    }
    
    return null;
  }

  /**
   * Parse studio scene cues
   * @private
   */
  _parseStudioCue(text) {
    // Case-insensitive matching for full phrases
    
    // Pattern 1: "Wait X seconds then push the chair"
    let match = /^wait\s+(\d+(?:\.\d+)?)\s+seconds?[,]?\s+(?:then\s+)?(?:push|move)\s+(?:the\s+)?chair$/i.exec(text);
    if (match) {
      const seconds = parseFloat(match[1]);
      if (!isNaN(seconds) && seconds >= 0 && seconds <= 15) {
        return {
          valid: true,
          afterExit: false,
          seconds: seconds,
          interpretation: seconds === 0 ? 
            'Immediately push the chair.' : 
            `Wait ${seconds} second${seconds !== 1 ? 's' : ''} then push the chair.`
        };
      }
    }
    
    // Pattern 2: "Push the chair after the actor exits" (implicit 0 seconds after exit)
    if (/^push\s+(?:the\s+)?chair\s+after\s+(?:the\s+)?actor\s+exits$/i.test(text)) {
      return {
        valid: true,
        afterExit: true,
        seconds: 0,
        interpretation: 'Push the chair immediately after the actor exits.'
      };
    }
    
    // Pattern 3: "Push after exit" (short form)
    if (/^push\s+after\s+exit$/i.test(text)) {
      return {
        valid: true,
        afterExit: true,
        seconds: 0,
        interpretation: 'Push the chair immediately after the actor exits.'
      };
    }
    
    // Pattern 4: "Push the chair X seconds after the actor exits"
    match = /^push\s+(?:the\s+)?chair\s+(\d+(?:\.\d+)?)\s+seconds?[,]?\s+after\s+(?:the\s+)?actor\s+exits$/i.exec(text);
    if (match) {
      const seconds = parseFloat(match[1]);
      if (!isNaN(seconds) && seconds >= 0 && seconds <= 15) {
        return {
          valid: true,
          afterExit: true,
          seconds: seconds,
          interpretation: seconds === 0 ?
            'Push the chair immediately after the actor exits.' :
            `Push the chair ${seconds} second${seconds !== 1 ? 's' : ''} after the actor exits.`
        };
      }
    }
    
    // Pattern 5: "Wait X seconds then push" (alternative phrasing)
    match = /^wait\s+(\d+(?:\.\d+)?)\s+seconds?[,]?\s+(?:then\s+)?(?:push|move)$/i.exec(text);
    if (match) {
      const seconds = parseFloat(match[1]);
      if (!isNaN(seconds) && seconds >= 0 && seconds <= 15) {
        return {
          valid: true,
          afterExit: false,
          seconds: seconds,
          interpretation: seconds === 0 ?
            'Immediately push the chair.' :
            `Wait ${seconds} second${seconds !== 1 ? 's' : ''} then push the chair.`
        };
      }
    }
    
    // Pattern 6: "Push immediately" or synonyms
    if (/^(?:push\s+immediately|push\s+right\s+away|push\s+now|push\s+at\s+once)$/i.test(text)) {
      return {
        valid: true,
        afterExit: false,
        seconds: 0,
        interpretation: 'Immediately push the chair.'
      };
    }
    
    // Pattern 7: "Push the chair" (defaults to immediate push at start)
    if (/^push\s+(?:the\s+)?chair$/i.test(text)) {
      return {
        valid: true,
        afterExit: false,
        seconds: 0,
        interpretation: 'Immediately push the chair.'
      };
    }
    
    // Pattern 8: "Once the actor leaves the frame, push the chair"
    if (/^once\s+(?:the\s+)?actor\s+leaves\s+(?:the\s+)?frame,\s+push\s+(?:the\s+)?chair$/i.test(text)) {
      return {
        valid: true,
        afterExit: true,
        seconds: 0,
        interpretation: 'Push the chair immediately after the actor exits.'
      };
    }
    
    return null;
  }

  /**
   * Parse lost & found scene cues
   * @private
   */
  _parseLostCue(text) {
    const clauses = text.toLowerCase().split(/\s*(?:[;,.]|\band\b)\s*/);
    if (!/^return(?:\s+(?:items|props))?\s+by\s+ticket(?:\s+number)?$/.test(clauses.shift())) return null;
    let verify = false;
    let hold = false;
    for (const clause of clauses) {
      if (!verify && /^check (?:identifying )?marks on duplicate(?:s| tickets)$/.test(clause)) verify = true;
      else if (!hold && /^hold (?:if (?:still )?unclear|unresolved claims)$/.test(clause)) hold = true;
      else return null;
    }
    const readback = ['Return each prop by ticket.'];
    if (verify) readback.push('Check the mark when tickets match more than one claimant.');
    if (hold) readback.push(verify ? 'Keep unresolved claims at the desk.' : 'Hold every prop with a duplicate ticket.');
    else readback.push(verify ? 'If the mark is inconclusive, give the prop to the first claimant.' : 'For duplicates, give the prop to the first claimant.');
    return {valid: true, verify, hold, interpretation: readback.join(' ')};
  }
}

// Export for both browser and Node.js environments
if (typeof globalThis !== 'undefined') {
  globalThis.EnglishCueParser = EnglishCueParser;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = EnglishCueParser;
}