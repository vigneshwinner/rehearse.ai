// Smallest checks that fail if the core logic breaks: parser + matcher.
// Run: npm test
import assert from 'node:assert';
import { parseScript, normalizeName, renameCharacter, sceneText } from '../src/lib/fountain.js';
import { similarity, progress, shouldFire, shouldFireFinal, firstWords } from '../src/lib/matcher.js';

// ---- parser ----
const script = `INT. PRECINCT - INTERVIEW ROOM - NIGHT

A metal table. Two chairs.

HOLLOWAY
We can do this the long way.

MARA
(not looking up)
Then sit down. You're making the room small.

HOLLOWAY (V.O.)
Your sister said you'd say something like that.`;

const { items, characters } = parseScript(script);
assert.equal(items[0].type, 'scene');
assert.equal(items[1].type, 'action');
const dlg = items.filter((i) => i.type === 'dialogue');
assert.equal(dlg.length, 3, 'three dialogue blocks');
assert.equal(dlg[1].character, 'MARA');
assert.equal(dlg[1].paren, '(not looking up)');
// alias normalization: HOLLOWAY (V.O.) === HOLLOWAY (eng review C4)
assert.equal(dlg[2].character, 'HOLLOWAY');
assert.equal(characters.length, 2, 'two characters, aliases merged');
assert.equal(normalizeName("JOHN (CONT'D)"), 'JOHN');

// zero-dialogue input → no characters, no crash
const empty = parseScript('Just some prose.\nNo screenplay here.');
assert.equal(empty.characters.length, 0);

// parse-fix merge: fold one character into another, counts recomputed (eng C4)
const merged = renameCharacter(items, 'MARA', 'HOLLOWAY');
assert.equal(merged.characters.length, 1, 'merged down to one character');
assert.equal(merged.characters[0].name, 'HOLLOWAY');
assert.equal(merged.characters[0].lineCount, 3, 'all lines now under HOLLOWAY');
assert.ok(!merged.items.some((i) => i.type === 'dialogue' && i.character === 'MARA'));

// sceneText round-trips enough structure for the breakdown prompt to read as sides
const st = sceneText(items);
assert.ok(st.includes('MARA') && st.includes('INT. PRECINCT'), 'scene text keeps cues + slugs');

// ---- matcher ----
const line = "You keep saying we. There is no we.";
assert.ok(similarity(line, line) === 1, 'identical → 1');
assert.ok(similarity(line, 'totally different words entirely spoken here') < 0.3);

// verbatim read fires in both modes
assert.ok(shouldFire(line, line, { strictness: 'strict' }));
assert.ok(shouldFire(line, line, { strictness: 'loose' }));

// partial read: must NOT fire (dramatic pause mid-line ≠ end of line)
assert.ok(!shouldFire(line, 'You keep saying', { strictness: 'loose' }), 'mid-line must not fire');

// paraphrase fires loose, not strict
const para = "you keep saying we but there's no we";
assert.ok(shouldFire(line, para, { strictness: 'loose' }), 'paraphrase fires in film mode');
assert.ok(!shouldFire(line, para, { strictness: 'strict' }), 'paraphrase held in theatre mode');

// progress is monotonic-ish
assert.ok(progress(line, 'you keep') < progress(line, para));

assert.equal(firstWords('You keep saying we. There is no we.'), 'You keep saying we.');

// ---- final-result fire (speaker stopped talking) ----
// most of the line + stopped speaking → fires, even without tail words
assert.ok(shouldFireFinal(line, 'you keep saying we there is', { strictness: 'loose' }), 'final: most-of-line fires');
// barely started + stopped → does NOT fire (that's a dry, feed it)
assert.ok(!shouldFireFinal(line, 'you keep', { strictness: 'loose' }), 'final: fragment does not fire');
// strict still refuses a loose paraphrase even on final
assert.ok(!shouldFireFinal(line, 'you keep talking about us as a team', { strictness: 'strict' }));

console.log('ok — parser + matcher checks pass');
