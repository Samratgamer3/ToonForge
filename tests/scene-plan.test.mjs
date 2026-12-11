import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, validateScenePlan } from '../src/scene-plan.mjs';

const validPlan={fps:24,width:540,height:960,scenes:[
  {duration:2,environment:{type:'forest'},characters:[{id:'hero'}],captions:[{start:0,end:1,text:'Hello'}]},
  {duration:3,environment:{type:'room'},characters:[]}
]};

test('valid plan passes validation',()=>assert.deepEqual(validateScenePlan(validPlan),[]));
test('timeline calculates scene boundaries and total duration',()=>{
  const timeline=buildTimeline(validPlan);
  assert.equal(timeline.duration,5);
  assert.equal(timeline.scenes[0].start,0);
  assert.equal(timeline.scenes[0].end,2);
  assert.equal(timeline.scenes[1].start,2);
  assert.equal(timeline.scenes[1].end,5);
});
test('invalid duration is rejected with a helpful message',()=>{
  const plan=structuredClone(validPlan);plan.scenes[0].duration=0;
  assert.match(validateScenePlan(plan).join(' '),/duration must be greater than zero/);
  assert.throws(()=>buildTimeline(plan),/Invalid ToonForge scene plan/);
});
test('caption cannot extend beyond its scene',()=>{
  const plan=structuredClone(validPlan);plan.scenes[0].captions[0].end=3;
  assert.match(validateScenePlan(plan).join(' '),/ends after its scene duration/);
});
test('characters require stable identifiers',()=>{
  const plan=structuredClone(validPlan);plan.scenes[0].characters[0].id='';
  assert.match(validateScenePlan(plan).join(' '),/needs a stable id/);
});

test('speech intervals must fit inside the scene',()=>{
  const plan=structuredClone(validPlan);plan.scenes[0].characters[0].speech=[{start:0.2,end:3}];
  assert.match(validateScenePlan(plan).join(' '),/speech\[0\] must be a valid/);
});
