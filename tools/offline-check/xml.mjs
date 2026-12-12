// The XML helpers the repo-specific checks share (copies.mjs, at-optional.mjs): the repo's own
// files parsed with @xmldom/xmldom, since core doesn't expose a diff's ops or their line numbers.
import fs from 'node:fs';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';

// The root element of XML text, or null if it doesn't parse (core's layer-files check reports
// the repo's own broken files). A leading byte-order mark is skipped.
export function xmlRoot(text) {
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
