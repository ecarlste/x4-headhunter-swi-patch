// Tests for the one parser of the runner's test list (tools/selftest/test-list.mjs), on a
// hand-written Tests.$list. Run: node --test tools/selftest/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTestList } from './test-list.mjs';

const xml = `<cue name="Tests" namespace="this">
  <actions>
    <set_value name="$list" exact="[
          table[$id = 'hq-spike', $row = 'hq-spike', $cue = HQ_Spike, $runs = ['showcase']],
          table[$id = '19+ changed owner', $row = '19+', $cue = Stand_Down, $ending = 'changed owner', $runs = ['showcase', 'universe']],
          table[$id = '11, 12', $row = '11, 12', $cue = Map_Labels, $runs = ['universe']]
        ]"/>
  </actions>
</cue>`;

test('readTestList gives each Tests.$list entry its id, cue and runs, in the list order', () => {
    assert.deepEqual(readTestList(xml), [
        { id: 'hq-spike', cue: 'HQ_Spike', runs: ['showcase'] },
        { id: '19+ changed owner', cue: 'Stand_Down', runs: ['showcase', 'universe'] },
        { id: '11, 12', cue: 'Map_Labels', runs: ['universe'] },
    ]);
});

test('readTestList refuses a script with no Tests.$list', () => {
    assert.throws(() => readTestList('<mdscript/>'), /no Tests\.\$list/);
});
