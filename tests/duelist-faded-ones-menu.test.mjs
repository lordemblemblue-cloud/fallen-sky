import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMPAIGN_ID, STAGES } from '../src/components/duelist/campaign/fadedOnes/campaign.mjs';

const menu = readFileSync(new URL('../src/components/duelist/menu/DuelistStoryMenu.jsx', import.meta.url), 'utf8');

test('Faded Ones briefing uses the actual campaign and leaves existing operations intact', () => {
  assert.equal(CAMPAIGN_ID, 'faded-ones');
  assert.equal(STAGES.length, 23);
  assert.equal(new Set(STAGES.map(s => s.title)).size, STAGES.length);
  assert.match(menu, /title: 'The Faded Ones'/);
  assert.match(menu, /id: CAMPAIGN_ID/);
  assert.match(menu, /parts: STAGES\.map\(stage => \[stage\.title, stage\.objective\]\)/);
  assert.match(menu, /\.\.\.STORY_MISSIONS,/);
  assert.match(menu, /STORY_OPERATIONS\.map\(\(item, index\)/);
});

test('unregistered campaign cannot use legacy solo or crew deployment', () => {
  assert.match(menu, /briefingOnly: true/);
  assert.match(menu, /if \(briefingOnly\) return;/);
  assert.match(menu, /\{briefingOnly \? <>/);
  assert.match(menu, /disabled><Play size=\{17\}\/> Mission in development/);
  assert.match(menu, /<\/\> : <>[\s\S]*?Play solo[\s\S]*?Create private crew/);
});
