// The copy check: the standing rule, no Head Hunter code in the repo (CODING_STANDARDS.md). A
// repo-specific check, not core's: it is Head Hunter's own business, and a generic "identical to
// a lower layer" helper in x4-modkit waits until a second repo wants one.
// Head Hunter is read from the install X4_PATH names, through core's stack and source readers
// (its loose files and catalogs alike), never copied into the repo. The repo's diffs are parsed
// here: core's merged view doesn't expose a diff's ops or the hh-copy comment above one, so
// @xmldom/xmldom stays a dependency for this check.
import fs from 'node:fs';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { listSourceFiles, readSourceFile, resolveStack } from 'x4-modkit';
import { HH_ID } from '../ids.mjs';

// The root element of XML text, or null if it doesn't parse (core's layer-files check reports
// the repo's own broken files). A leading byte-order mark is skipped.
function xmlRoot(text) {
    try {
        const doc = new DOMParser({
            onError: (level, message) => {
                throw new Error(`${level}: ${message}`);
            },
        }).parseFromString(text.replace(/^﻿/, ''), 'text/xml');
        return doc.documentElement ?? null;
    } catch {
        return null;
    }
}

const elementChildren = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 1);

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

// How a report line names a diff op: its file, tag, sel and (if any) if
function opLabel(rel, op) {
    const cond = op.getAttribute('if');
    return `${rel}: <${op.tagName} sel="${op.getAttribute('sel') ?? ''}"${cond === null ? '' : ` if="${cond}"`}>`;
}

// Every *.xml under dir, at any depth, sorted, as paths relative to dir with / separators
function xmlFiles(dir) {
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

// Head Hunter's code as the install has it: every element of every XML file in its layer, as a
// subtree key. Throws core's error (a ModkitError) when the install or Head Hunter in it can't be
// read; the command reports that as couldn't check.
export async function readHeadHunter(install) {
    const stack = await resolveStack(install, HH_ID);
    const hh = stack.layers.find((l) => l.id === HH_ID);
    const known = new Set();
    let files = 0;
    for (const source of hh.sources) {
        for (const gamePath of await listSourceFiles(source)) {
            if (!gamePath.toLowerCase().endsWith('.xml')) continue;
            const root = xmlRoot(new TextDecoder().decode(await readSourceFile(source, gamePath)));
            if (!root) continue;
            files++;
            for (const el of [root, ...Array.from(root.getElementsByTagName('*'))]) known.add(subtreeKey(el));
        }
    }
    return { known, files, folder: hh.folder };
}

// The copy check on one extension folder: an element an add or replace op writes (or any element
// inside one that has element children of its own: a copied one-line param inside new code is
// fine, a copied block isn't) and holds a value must not equal, as a whole subtree, an element
// anywhere in Head Hunter (from readHeadHunter). An intentional copy needs an
// <!-- hh-copy: reason --> comment directly above its op. Returns { notes, bad }.
export function checkCopies(extDir, headHunter) {
    const notes = [];
    const bad = [];
    for (const rel of xmlFiles(extDir)) {
        const diff = xmlRoot(fs.readFileSync(path.join(extDir, rel), 'utf8'));
        if (diff?.tagName !== 'diff') continue;
        for (const op of elementChildren(diff).filter((el) => ['add', 'replace'].includes(el.tagName))) {
            const copies = [];
            const visit = (el, top) => {
                if ((top || elementChildren(el).length) && holdsValue(el) && headHunter.known.has(subtreeKey(el))) copies.push(el);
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
