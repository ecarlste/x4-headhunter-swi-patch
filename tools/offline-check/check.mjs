// The repo-specific offline checks for the patch and the check helper, which x4-modkit core
// doesn't run (yet): the content.xml policy, three load-error lints (until x4-modkit#191) and the
// copy check. Each check returns { notes, bad }: notes are fine, bad lines fail the check.
import fs from 'node:fs';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';

// Every *.xml under dir, at any depth, sorted, as paths relative to dir with / separators
export function xmlFiles(dir) {
    const found = [];
    const walk = (rel) => {
        for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            const child = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(child);
            else if (entry.name.endsWith('.xml')) found.push(child);
        }
    };
    walk('');
    return found.sort();
}

// A DOM of text, throwing on any parse error or warning. A leading byte-order mark (SWI's
// libraries/gamestarts.xml has one, and X4 reads it) is skipped.
export function parseXml(text) {
    text = text.replace(/^﻿/, '');
    const doc = new DOMParser({
        onError: (level, message) => {
            throw new Error(`${level}: ${message}`);
        },
    }).parseFromString(text, 'text/xml');
    if (!doc.documentElement) throw new Error('no root element');
    return doc;
}

// The root element of the XML file at file, or null if it can't be read or parsed (core's
// layer-files check reports why)
export function xmlRoot(file) {
    try {
        return parseXml(fs.readFileSync(file, 'utf8')).documentElement;
    } catch {
        return null;
    }
}

const elementChildren = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 1);

// How a report line names a diff op: its file, tag, sel and (if any) if
function opLabel(rel, op) {
    const cond = op.getAttribute('if');
    return `${rel}: <${op.tagName} sel="${op.getAttribute('sel') ?? ''}"${cond === null ? '' : ` if="${cond}"`}>`;
}

// The content.xml policy: the extension ships off (only profile 90000401 turns it on), and
// requires each id in requires (an optional dependency doesn't fix the load order it's there for,
// until x4-modkit#185 says otherwise). Core's layer-files check checks the id is the folder's.
export function checkContent(extDir, requires) {
    const file = path.join(extDir, 'content.xml');
    if (!fs.existsSync(file)) return { notes: [], bad: ['no content.xml'] };
    const content = xmlRoot(file);
    if (!content) return { notes: [], bad: [] }; // core's layer-files check fails it
    const bad = [];
    const id = content.getAttribute('id');
    const enabled = content.getAttribute('enabled');
    if (enabled !== '0' && enabled !== 'false') bad.push(`content.xml: enabled="${enabled ?? ''}": it must ship off (enabled="0")`);
    const deps = elementChildren(content).filter((el) => el.tagName === 'dependency');
    for (const want of requires) {
        const dep = deps.find((el) => el.getAttribute('id') === want);
        if (!dep) bad.push(`content.xml: no dependency on ${want}`);
        else if (['true', '1'].includes(dep.getAttribute('optional'))) bad.push(`content.xml: the dependency on ${want} is optional; it must be required`);
    }
    const notes = bad.length ? [] : [`content.xml: id ${id}, off by default, requires ${requires.join(', ')}`];
    return { notes, bad };
}

// Lint: X4 refuses a property lookup straight on a value with a unit, at load ("Property
// lookup on numeric unit expression not allowed, parentheses required"): "($x)Cr.formatted" and
// "100Cr.formatted" must be "(($x)Cr).formatted". Read in every attribute value of the
// extension's MD and AI scripts (its own and its diffs), quoted strings left out; a line number
// as X4 gives it.
const unitLookup = /(?:\)|(?<![\w$.])\d+(?:\.\d+)?)\s*(?:Cr|ct|km|ms|min|mps|deg|rad|m|s|h)\.[A-Za-z_$]/;
export function checkUnitLookups(extDir) {
    const bad = [];
    const scripts = xmlFiles(extDir).filter((r) => /(^|\/)(md|aiscripts)\//.test(r));
    for (const rel of scripts) {
        const lines = fs.readFileSync(path.join(extDir, rel), 'utf8').split(/\r?\n/);
        lines.forEach((line, i) => {
            for (const [, value] of line.matchAll(/="([^"]*)"/g)) {
                if (unitLookup.test(value.replace(/'[^']*'/g, "''"))) {
                    bad.push(`${rel}(${i + 1}): a property lookup on a numeric unit expression needs parentheses: ${value}`);
                }
            }
        });
    }
    return { notes: bad.length ? [] : [`${scripts.length} MD and AI scripts: no property lookup on a unit value`], bad };
}

// Lint: X4's text files read "(...)" as a comment and drop it; the game's own text files
// write \( and \). Every <t> in the extension's text files (t/, its own and its diffs).
export function checkTextParens(extDir) {
    const bad = [];
    const files = xmlFiles(extDir).filter((r) => /(^|\/)t\//.test(r));
    for (const rel of files) {
        const root = xmlRoot(path.join(extDir, rel));
        if (!root) continue; // core's layer-files check fails it
        for (const t of Array.from(root.getElementsByTagName('t'))) {
            if (/(?<!\\)[()]/.test(t.textContent)) {
                bad.push(`${rel}: t ${t.getAttribute('id')} has an unescaped parenthesis (X4 drops "(...)" as a comment; write \\( and \\)): ${t.textContent}`);
            }
        }
    }
    return { notes: bad.length || !files.length ? [] : [`${files.length} text files: parentheses escaped`], bad };
}

// Lint: a cue whose conditions are all non-event ones must be checked by time (checkinterval,
// checktime) or once (onfail), or X4 refuses it at load ("Found non-event condition ..., event
// condition required"). Every cue in the extension's MD scripts and MD diffs.
export function checkCueConditions(extDir) {
    const bad = [];
    for (const rel of xmlFiles(extDir).filter((r) => /(^|\/)md\//.test(r))) {
        const root = xmlRoot(path.join(extDir, rel));
        if (!root) continue; // core's layer-files check fails it
        for (const cue of Array.from(root.getElementsByTagName('cue'))) {
            const conditions = Array.from(cue.childNodes).find((n) => n.nodeType === 1 && n.tagName === 'conditions');
            if (!conditions) continue;
            const checks = Array.from(conditions.getElementsByTagName('*'));
            if (!checks.length || checks.some((c) => c.tagName.startsWith('event_'))) continue;
            if (['checkinterval', 'checktime', 'onfail'].some((a) => cue.hasAttribute(a))) continue;
            bad.push(`${rel}: cue ${cue.getAttribute('name')} has only non-event conditions: give it checkinterval, checktime or onfail (X4: event condition required)`);
        }
    }
    return { notes: [], bad };
}

// Whether a node is text or CDATA that isn't blank: a value, not layout
const isValueText = (n) => (n.nodeType === 3 || n.nodeType === 4) && n.data.trim() !== '';

// An element as a comparable string: its tag, its attributes (in name order) and its children,
// elements and non-blank text in order; comments, layout, spacing next to punctuation inside a
// value ([2013, 2111] is [2013,2111]) and doubled spaces don't count, but a space between two
// words does ("a b" is not "ab")
const unspaced = (s) => s.trim().replace(/\s*([^\w\s])\s*/g, '$1').replace(/\s+/g, ' ');
function subtreeKey(el) {
    const attrs = Array.from(el.attributes).map((a) => `${a.name}=${JSON.stringify(unspaced(a.value))}`).sort();
    const children = Array.from(el.childNodes).flatMap((n) => {
        if (n.nodeType === 1) return [subtreeKey(n)];
        if (isValueText(n)) return [JSON.stringify(unspaced(n.data))];
        return [];
    });
    return `<${el.tagName} ${attrs.join(' ')}>${children.join('')}</>`;
}

// Whether an element or anything in it holds a value (an attribute or text): one that holds none,
// like <conditions><event_cue_signalled/></conditions>, is bare structure, not Head Hunter's code
const holdsValue = (el) => el.attributes.length > 0 || Array.from(el.childNodes).some((n) => (n.nodeType === 1 ? holdsValue(n) : isValueText(n)));

// The reason in an <!-- hh-copy: reason --> comment directly above op, or null if there's none
function copyMarker(op) {
    let prev = op.previousSibling;
    while (prev && prev.nodeType === 3 && !prev.data.trim()) prev = prev.previousSibling;
    if (prev?.nodeType !== 8) return null;
    return /^\s*hh-copy:\s*(\S.*?)\s*$/s.exec(prev.data)?.[1] ?? null;
}

// The copy check: the standing rule, no Head Hunter code in the repo. An element an add or replace op
// writes (or any element inside one that has element children of its own: a copied one-line
// param inside new code is fine, a copied block isn't) and holds a value must not equal, as a
// whole subtree, an element anywhere in the installed Head Hunter at hhDir (read at run time,
// never copied into the repo). An intentional copy needs an <!-- hh-copy: reason --> comment
// directly above its op.
export function checkCopies(extDir, hhDir) {
    const notes = [];
    const bad = [];
    const known = new Set();
    if (!fs.existsSync(hhDir)) return { notes, bad }; // the command reports the missing install
    for (const rel of xmlFiles(hhDir)) {
        const root = xmlRoot(path.join(hhDir, rel));
        if (!root) continue;
        for (const el of [root, ...Array.from(root.getElementsByTagName('*'))]) known.add(subtreeKey(el));
    }
    for (const rel of xmlFiles(extDir)) {
        const diff = xmlRoot(path.join(extDir, rel));
        if (!diff) continue; // core's layer-files check fails it
        if (diff.tagName !== 'diff') continue;
        for (const op of elementChildren(diff).filter((el) => ['add', 'replace'].includes(el.tagName))) {
            const copies = [];
            const visit = (el, top) => {
                if ((top || elementChildren(el).length) && holdsValue(el) && known.has(subtreeKey(el))) copies.push(el);
                else elementChildren(el).forEach((child) => visit(child, false));
            };
            elementChildren(op).forEach((el) => visit(el, true));
            if (!copies.length) continue;
            const reason = copyMarker(op);
            const head = opLabel(rel, op);
            for (const el of copies) {
                if (reason) notes.push(`${head}: copies <${el.tagName}> from Head Hunter (hh-copy: ${reason})`);
                else bad.push(`${head}: <${el.tagName}> is a copy of one in Head Hunter: write it here, or give the reason in an <!-- hh-copy: reason --> comment directly above the op`);
            }
        }
    }
    return { notes, bad };
}
