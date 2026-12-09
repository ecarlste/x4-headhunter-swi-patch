// The hunter roster is written twice: in the patch (its replace of Head Hunter's $HunterFactions,
// in extensions/chillheadhunter/md/headhunterhunted.xml) and in the check helper (its Roster
// cue's $factions, in md/hh_swi_checks.xml). compareRosters says where the two differ.
// Both are read through x4-modkit core's merged view, as the game sees them: Head Hunter's script
// with the patch applied, and the helper's own script, on the install the caller names.
import { mergedFile, resolveStack } from 'x4-modkit';

const HUNTED = 'extensions/chillheadhunter/md/headhunterhunted.xml';
const HELPER_FILE = 'md/hh_swi_checks.xml';
const PATCH_ID = 'hh_swi_patch';

// The factions an MD list literal names, e.g. "[faction.a, faction.b]" -> ['faction.a', 'faction.b']
const listItems = (text) => text.trim().replace(/^\[|\]$/g, '').split(',').map((s) => s.trim()).filter(Boolean);

// The one element sel matches in gamePath as merged, or null if there isn't exactly one
async function mergedElement(stack, gamePath, sel) {
    const { nodes } = await mergedFile(stack, gamePath, { sel });
    return nodes.length === 1 && nodes[0].type === 'element' ? nodes[0] : null;
}
const attribute = (element, name) => element?.attributes.find(([key]) => key === name)?.[1] ?? null;

// { shared, patchOnly, helperOnly }: the factions both rosters name, and those only one names
// (each in its roster's order). install is the game install (X4_PATH); patch and helper are
// their extension folders. Rejects if either roster can't be found, or the patch doesn't set it.
export async function compareRosters({ install, patch, helper }) {
    const stack = await resolveStack(install, helper, { extraLayers: [patch] });
    const hunters = await mergedElement(stack, HUNTED, "//cue[@name='SpawnHunters']/actions/set_value[@name='$HunterFactions']");
    // Head Hunter's own roster, unpatched, isn't the patch's
    if (hunters?.at.layer !== PATCH_ID) throw new Error(`no $HunterFactions replace in the patch's ${HUNTED}`);
    const roster = await mergedElement(stack, HELPER_FILE, "//cue[@name='Roster']/actions/set_value[@name='$factions']");
    const helperText = attribute(roster, 'exact');
    if (helperText === null) throw new Error(`no Roster cue $factions in the helper's ${HELPER_FILE}`);
    const patchList = listItems(attribute(hunters, 'exact') ?? '');
    const helperList = listItems(helperText);
    return {
        shared: patchList.filter((f) => helperList.includes(f)),
        patchOnly: patchList.filter((f) => !helperList.includes(f)),
        helperOnly: helperList.filter((f) => !patchList.includes(f)),
    };
}
