// The repo-specific offline checks for the patch and the check helper, which x4-modkit core
// doesn't run (yet): the content.xml policy. The copy check is in copies.mjs and the three
// load-error lints in lints.mjs. Each check returns { notes, bad }: notes are fine, bad lines fail
// the check.
import fs from 'node:fs';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';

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
