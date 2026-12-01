import test from 'node:test';
import assert from 'node:assert/strict';
import PinCircleEngine, { PIN, normalizeAngle, angleDiff, validatePinSave } from './PinCircleEngine.js';

/** 按 50ms 单帧上限分批推进 */
const advance = (engine, ms) => {
  let left = ms;
  while (left > 0) {
    const d = Math.min(left, 50);
    engine.tick(d);
    left -= d;
  }
};

/** 连续 tick 推进到飞针落位（单帧上限 50ms，180ms 飞行需 4 拍） */
const landPin = (engine) => advance(engine, 200);

const closeTo = (actual, expected, eps = 1e-6, msg) => {
  assert.ok(Math.abs(actual - expected) <= eps, msg || `${actual} 与 ${expected} 不接近`);
};

test('start：第 1 关、3 根针目标、盘面为空、进入 playing', () => {
  const e = new PinCircleEngine();
  e.start();
  assert.equal(e.state, PIN.STATE.PLAYING);
  assert.equal(e.level, 1);
  assert.equal(e.score, 0);
  assert.equal(e.required, PIN.BASE_REQUIRED);
  assert.equal(e.remaining, PIN.BASE_REQUIRED);
  assert.equal(e.pins.length, 0);
  assert.equal(e.discAngle, 0);
  assert.equal(e.direction, 1);
  assert.equal(e.canShoot, true);
});

test('tick 推进圆盘旋转，单帧上限 50ms', () => {
  const e = new PinCircleEngine();
  e.start();
  e.tick(1000);
  closeTo(e.discAngle, PIN.BASE_SPEED * 0.05);
});

test('射针期间不可重复射针，落位后扣除目标针数', () => {
  const e = new PinCircleEngine();
  e.start();
  assert.equal(e.shoot(), true);
  assert.equal(e.isFlying, true);
  assert.equal(e.shoot(), false);
  landPin(e);
  assert.equal(e.isFlying, false);
  assert.equal(e.pins.length, 1);
  assert.equal(e.score, PIN.SCORE_PIN);
  assert.equal(e.remaining, PIN.BASE_REQUIRED - 1);
});

test('落针后 120ms 冷却内不可再次射针', () => {
  const e = new PinCircleEngine();
  e._dir = 0;
  e.start();
  e._dir = 0;
  e.shoot();
  landPin(e);
  assert.equal(e.shoot(), false);
  advance(e, 150);
  assert.equal(e.shoot(), true);
});

test('落点与已有针夹角过小 → 碰撞结束', () => {
  let over = null;
  const e = new PinCircleEngine({ onGameOver: (info) => { over = info; } });
  e._dir = 0;
  e.start();
  e._dir = 0;
  e.shoot();
  landPin(e);
  advance(e, 150); // 清冷却，方向为 0 不旋转
  e.shoot();
  landPin(e);
  assert.equal(e.state, PIN.STATE.OVER);
  assert.equal(over.reason, 'collision');
  assert.equal(over.pins, 1);
});

test('插满本关目标 → 过关、分数加成、关卡与目标递增', () => {
  const e = new PinCircleEngine();
  e._dir = 0;
  e.start();
  const angles = [0, 0.6, 1.2];
  for (const a of angles) {
    e._discAngle = a;
    assert.equal(e.shoot(), true);
    landPin(e);
    advance(e, 150); // 清冷却
  }
  assert.equal(e.level, 2);
  assert.equal(e.required, PIN.BASE_REQUIRED + 1);
  assert.equal(e.inserted, 0);
  assert.equal(e.pins.length, 3);
  // 3 根针 30 分 + 过关 50 + 10×1
  assert.equal(e.score, 30 + PIN.SCORE_LEVEL + PIN.SCORE_LEVEL_STEP);
  closeTo(e.speed, PIN.BASE_SPEED + PIN.SPEED_STEP);
});

test('过关后旋转方向反转、速度提升', () => {
  const e = new PinCircleEngine();
  e.start();
  const angles = [0, 0.6, 1.2];
  for (const a of angles) {
    e._discAngle = a;
    e.shoot();
    landPin(e);
    advance(e, 150);
  }
  assert.equal(e.level, 2);
  assert.equal(e.direction, -1);
  closeTo(e.speed, PIN.BASE_SPEED + PIN.SPEED_STEP);
});

test('速度随关卡递增且不超过上限', () => {
  const e = new PinCircleEngine();
  e.start();
  e._level = 10;
  closeTo(e.speed, PIN.MAX_SPEED);
});

test('pause 冻结旋转与飞针，resume 后继续', () => {
  const e = new PinCircleEngine();
  e.start();
  e.shoot();
  e.tick(50);
  const angle = e.discAngle;
  assert.equal(e.pause(), true);
  assert.equal(e.state, PIN.STATE.PAUSED);
  e.tick(1000);
  assert.equal(e.discAngle, angle);
  assert.equal(e.pins.length, 0);
  assert.equal(e.resume(), true);
  assert.equal(e.state, PIN.STATE.PLAYING);
  advance(e, 150);
  assert.equal(e.pins.length, 1);
});

test('非 playing 态射针被忽略', () => {
  const e = new PinCircleEngine();
  assert.equal(e.shoot(), false);
  e.start();
  e.pause();
  assert.equal(e.shoot(), false);
});

test('存档快照与恢复：恢复为 paused 且关卡/盘面保留', () => {
  const e = new PinCircleEngine();
  e._dir = 0;
  e.start();
  e.shoot();
  landPin(e);
  advance(e, 150);
  e._discAngle = 0.6;
  e.shoot();
  landPin(e);
  const snap = e.getSnapshot();
  assert.equal(validatePinSave(snap), true);

  const e2 = new PinCircleEngine();
  assert.equal(e2.restore(snap), true);
  assert.equal(e2.state, PIN.STATE.PAUSED);
  assert.equal(e2.level, snap.level);
  assert.equal(e2.score, snap.score);
  assert.equal(e2.pins.length, snap.pins.length);
  assert.equal(e2.inserted, snap.inserted);
  assert.equal(e2.resume(), true);
  assert.equal(e2.state, PIN.STATE.PLAYING);
});

test('validatePinSave 拒绝坏档', () => {
  assert.equal(validatePinSave(null), false);
  assert.equal(validatePinSave({ v: 2 }), false);
  const base = { v: 1, level: 1, score: 0, discAngle: 0, pins: [], inserted: 0, required: 3, dir: 1 };
  assert.equal(validatePinSave(base), true);
  assert.equal(validatePinSave({ ...base, level: 0 }), false);
  assert.equal(validatePinSave({ ...base, score: -1 }), false);
  assert.equal(validatePinSave({ ...base, discAngle: Number.NaN }), false);
  assert.equal(validatePinSave({ ...base, pins: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), false);
  assert.equal(validatePinSave({ ...base, pins: [7] }), false);
  assert.equal(validatePinSave({ ...base, required: 2 }), false);
  assert.equal(validatePinSave({ ...base, inserted: 3 }), false);
  assert.equal(validatePinSave({ ...base, dir: 0 }), false);
});

test('角度工具：归一化到 [0,2π)，夹角取最小圆弧', () => {
  closeTo(normalizeAngle(-Math.PI / 2), (Math.PI * 3) / 2);
  closeTo(normalizeAngle(Math.PI * 4), 0);
  closeTo(angleDiff(0.1, Math.PI * 2 - 0.1), 0.2);
  closeTo(angleDiff(0, Math.PI), Math.PI);
});

test('盘面针数达到上限时判负', () => {
  const e = new PinCircleEngine();
  e.start();
  e._pins = new Array(PIN.MAX_PINS).fill(0).map((_, i) => (i / PIN.MAX_PINS) * Math.PI * 2);
  e.shoot();
  landPin(e);
  assert.equal(e.state, PIN.STATE.OVER);
});
