// The '@' with '?' check (#52): X4 refuses an MD or AI script expression term that combines '@'
// with '?' at load ("'@' cannot be combined with '?'"; showcase run 14), so the file never runs.
// '?' alone already tolerates a missing value. A repo check until x4-modkit core has the rule,
// as it has unit-lookup.
// It reads every *.xml directly in an md/ or aiscripts/ folder of the extension (also under
// extensions/<folder>/; X4 loads no subfolder), whole scripts and diffs alike: every attribute
// value and text, except a diff op's own attributes (sel, if, pos and the rest), whose
// [@attr='...'] is XPath, not an expression. Quoted strings don't count.
import fs from 'node:fs';
import path from 'node:path';
import { xmlFiles, xmlRoot } from './xml.mjs';

// A term: '@', then anything but a space, a separator, an operator or a quote, ending in '?'.
// A '?' inside a {...} lookup still counts as the term's (it errs towards flagging).
const TERM = /@[^\s,()[\]"='+\-*/<>!:|&]*\?/g;
// Quoted strings blanked to the same length, so a term's index is its place in the original
const unquoted = (s) => s.replace(/'[^']*'/g, (q) => `'${q.slice(1, -1).replace(/[^\n]/g, ' ')}'`);
// Each term in s, with its line, s starting on line first
const terms = (s, first) => Array.from(unquoted(s).matchAll(TERM), (m) => ({ term: m[0], line: first + (s.slice(0, m.index).match(/\n/g) ?? []).length }));

const isScript = (rel) => /(^|\/)(md|aiscripts)\/[^/]+\.xml$/i.test(rel);

const WHY = "combines '@' with '?': X4 refuses it at load; '?' alone already tolerates a missing value";

// The check on one extension folder. Returns { notes, bad }.
export function checkAtOptional(extDir) {
    const bad = [];
    const files = xmlFiles(extDir).filter(isScript);
    for (const rel of files) {
        const root = xmlRoot(fs.readFileSync(path.join(extDir, rel), 'utf8'));
        if (!root) continue; // core's layer-files check fails it
        const isDiff = root.tagName === 'diff';
        const visit = (el) => {
            const op = isDiff && el.parentNode === root;
            const flag = (s, first, where) => terms(s, first).forEach(({ term, line }) => bad.push(`${rel}:${line}: ${where}: ${term} ${WHY}`));
            if (!op) for (const a of Array.from(el.attributes)) flag(a.value, a.lineNumber, `<${el.tagName} ${a.name}>`);
            for (const n of Array.from(el.childNodes)) {
                if (n.nodeType === 1) visit(n);
                else if (n.nodeType === 3 || n.nodeType === 4) flag(n.data, n.lineNumber, `<${el.tagName}> text`);
            }
        };
        visit(root);
    }
    const notes = bad.length || !files.length ? [] : [`'@' with '?': none in ${files.length} MD and AI script files`];
    return { notes, bad };
}
