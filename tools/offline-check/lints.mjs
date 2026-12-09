// Three load-error lints x4-modkit core doesn't have yet (x4-modkit#191), each a load error that
// cost an in-game run: a property lookup straight on a unit value, an unescaped parenthesis in a
// <t>, and a cue with only non-event conditions that isn't checked by time or once. They read
// the judged layers through core's readers: raw script lines through the layer's sources, text
// through core's merged text, and cues through core's merged view of each MD script (Head
// Hunter's as the patch leaves it, and the layers' own).
import { closeCatalogs, listSourceFiles, mergedFile, mergedText, readSourceFile, resolveStack } from 'x4-modkit';

// The files each judged layer ships (its top source winning), as { layer, gamePath, source },
// leaving out the ones the game never reads (core's patch check fails those as unread)
async function judgedFiles(stack, judge) {
    const files = [];
    for (const layer of stack.layers.filter((l) => judge.includes(l.id))) {
        const unread = new Set(layer.unread.map((u) => u.gamePath.toLowerCase()));
        const top = new Map();
        for (const source of layer.sources) {
            for (const gamePath of await listSourceFiles(source)) {
                if (!unread.has(gamePath.toLowerCase())) top.set(gamePath.toLowerCase(), { layer: layer.id, gamePath, source });
            }
        }
        files.push(...top.values());
    }
    return files;
}

const place = (at) => `${at.layer}: ${at.gamePath}${at.line ? `:${at.line}` : ''}`;

// X4 refuses a property lookup straight on a value with a unit, at load ("Property lookup on
// numeric unit expression not allowed, parentheses required"): "($x)Cr.formatted" and
// "100Cr.formatted" must be "(($x)Cr).formatted". Read in every attribute value of the MD and AI
// scripts (own and diffs), quoted strings left out, on the line X4 gives.
const unitLookup = /(?:\)|(?<![\w$.])\d+(?:\.\d+)?)\s*(?:Cr|ct|km|ms|min|mps|deg|rad|m|s|h)\.[A-Za-z_$]/;
async function unitLookups(files) {
    const bad = [];
    const scripts = files.filter((f) => /(^|\/)(md|aiscripts)\/[^/]+\.xml$/i.test(f.gamePath));
    for (const { layer, gamePath, source } of scripts) {
        const lines = new TextDecoder().decode(await readSourceFile(source, gamePath)).split(/\r?\n/);
        lines.forEach((line, i) => {
            for (const [, value] of line.matchAll(/="([^"]*)"/g)) {
                if (unitLookup.test(value.replace(/'[^']*'/g, "''"))) {
                    bad.push(`${place({ layer, gamePath, line: i + 1 })}: a property lookup on a numeric unit expression needs parentheses: ${value}`);
                }
            }
        });
    }
    return { count: scripts.length, bad };
}

// Languages to merge the text in, so that each judged text file is read: each language file's
// own, and for a neutral t/0001.xml one its layer ships no language file for
const LANGUAGES = ['044', '049', '033', '039', '034', '007', '042', '048', '055', '080', '081', '082', '086', '088'];
function textLanguages(files) {
    const languages = new Set();
    for (const { layer, gamePath } of files) {
        const own = /^t\/\d{4}-l(\d{3})\.xml$/i.exec(gamePath);
        if (own) languages.add(own[1]);
        else if (/^t\/\d{4}\.xml$/i.test(gamePath)) {
            const shipped = new Set(files.filter((f) => f.layer === layer).map((f) => /^t\/\d{4}-l(\d{3})\.xml$/i.exec(f.gamePath)?.[1]));
            languages.add(LANGUAGES.find((l) => !shipped.has(l)));
        }
    }
    return [...languages].sort();
}

// X4's text files read "(...)" as a comment and drop it; the game's own text files write \( and
// \). Every <t> a judged layer writes, in the text as the stack merges it.
async function textParens(stack, judge, files) {
    const bad = new Set();
    let count = 0;
    for (const language of textLanguages(files)) {
        let text;
        try {
            text = await mergedText(stack, language);
        } catch {
            continue; // a broken text file: core's layer-files check fails it
        }
        for (const { page, t, text: value, at } of [...text.entries, ...text.overwritten].filter((e) => judge.includes(e.at.layer))) {
            count++;
            if (/(?<!\\)[()]/.test(value)) {
                bad.add(`${place(at)}: t ${page}/${t} has an unescaped parenthesis (X4 drops "(...)" as a comment; write \\( and \\)): ${value}`);
            }
        }
    }
    return { count, bad: [...bad] };
}

const elements = (node) => (node.children ?? []).filter((n) => n.type === 'element');
const descendants = (node) => elements(node).flatMap((el) => [el, ...descendants(el)]);
const attribute = (el, name) => el.attributes.find(([n]) => n === name)?.[1];

// A cue whose conditions are all non-event ones must be checked by time (checkinterval,
// checktime) or once (onfail), or X4 refuses it at load ("Found non-event condition ..., event
// condition required"). Every cue in each MD script a judged layer ships or patches, as the stack
// merges it, that a judged layer wrote or changed (the cue or its conditions).
async function cueConditions(stack, judge, files) {
    const bad = [];
    let count = 0;
    const scripts = [...new Set(files.filter((f) => /(^|\/)md\/[^/]+\.xml$/i.test(f.gamePath)).map((f) => f.gamePath))];
    for (const gamePath of scripts) {
        let merged;
        try {
            merged = await mergedFile(stack, gamePath);
        } catch {
            continue; // a broken script: core's layer-files check fails it
        }
        for (const cue of merged.nodes.flatMap((n) => (n.type === 'element' ? [n, ...descendants(n)] : [])).filter((el) => el.name === 'cue')) {
            const conditions = elements(cue).find((el) => el.name === 'conditions');
            if (!conditions) continue;
            const checks = descendants(conditions);
            const ours = [cue, conditions, ...checks].find((el) => judge.includes(el.at.layer));
            if (!ours) continue;
            count++;
            if (!checks.length || checks.some((c) => c.name.startsWith('event_'))) continue;
            if (['checkinterval', 'checktime', 'onfail'].some((a) => attribute(cue, a) !== undefined)) continue;
            bad.push(`${place(ours.at)}: cue ${attribute(cue, 'name')} has only non-event conditions: give it checkinterval, checktime or onfail (X4: event condition required)`);
        }
    }
    return { count, bad };
}

// The three lints on the judged layers of the stack top + extraLayers in the install: { notes,
// bad }, each bad line starting with the layer and file, or { notChecked } with the reason when
// the stack can't be built (core's own checks report why)
export async function checkLoadErrorLints(install, { top, extraLayers = [] }, judge) {
    try {
        let stack;
        try {
            stack = await resolveStack(install, top, { extraLayers });
        } catch (error) {
            return { notChecked: error.message };
        }
        const files = await judgedFiles(stack, judge);
        const units = await unitLookups(files);
        const parens = await textParens(stack, judge, files);
        const cues = await cueConditions(stack, judge, files);
        const bad = [...units.bad, ...parens.bad, ...cues.bad];
        const notes = bad.length ? [] : [`load-error lints: ${units.count} MD and AI scripts, ${parens.count} texts and ${cues.count} cues pass (until x4-modkit#191)`];
        return { notes, bad };
    } finally {
        await closeCatalogs();
    }
}
