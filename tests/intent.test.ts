import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectMode } from '../shared/intent.js';
test('Auto routes the requested output, not incidental media words', () => {
  for (const [prompt, mode] of [
    ['generate a video of waves', 'video'],
    ['Draw a dog', 'image'],
    ['make me a logo for my website', 'image'],
    ['Can you make a photo gallery?', 'agent'],
    ['Create a website with a video', 'agent'],
    ['explain how to create a video', 'chat'],
    ['write a video script', 'chat'],
    ['hello', 'chat'],
  ])
    assert.equal(detectMode(prompt), mode, prompt);
  assert.equal(detectMode('Change the headline', true), 'agent');
});
