// The repo-specific offline checks for the patch and the check helper, which x4-modkit core
// doesn't run (yet): the content.xml policy and three load-error lints (until x4-modkit#191). The
// copy check is in copies.mjs. Each check returns { notes, bad }: notes are fine, bad lines fail
// the check.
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
