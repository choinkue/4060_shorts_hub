import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateScript, validateFile, applyBaseline, listScriptFiles } from '../scripts/validate.mjs';
import { validateSchema } from '../scripts/lib/json-schema.mjs';

const CLI = fileURLToPath(new URL('../scripts/validate.mjs', import.meta.url));

// 모든 규칙을 통과하는 최소 대본
function good() {
  return {
    project: '4060_moneylab_shorts',
    episode: '99_test',
    meta: {
      title: '테스트',
      duration_seconds: 36,
      aspect_ratio: '9:16',
      resolution: '1080x1920',
      fps: 30,
      audio: { tts_voice: 'high_tone_urgent', tts_speed: 1.25, bgm_style: 'fast', bgm_ducking_db: -24 },
    },
    scenes: [
      { cut: 1, time: '00:00-00:18', headline_top: '긴급', headline_color: '#FF0000', narration: '확인하세요', visual_direction: '줌인', sfx: 'pop' },
      { cut: 2, time: '00:18-00:36', headline_top: '끝', headline_color: '#FF0000', narration: '고정댓글 블로그 확인', visual_direction: '첫 장면 루프', sfx: 'pop' },
    ],
  };
}
const rulesOf = (mutate) => {
  const data = good();
  mutate(data);
  return validateScript(data).map((i) => i.rule);
};

test('정상 대본은 지적 사항이 없다', () => {
  assert.deepEqual(validateScript(good()), []);
});

const cases = [
  ['필수 필드 누락', (d) => delete d.meta.fps, 'schema'],
  ['정의되지 않은 필드', (d) => { d.scenes[0].narraton = 'x'; }, 'schema'],
  ['scene과 cut 동시 사용', (d) => { d.scenes[0].scene = 1; }, 'schema'],
  ['타입 오류', (d) => { d.meta.fps = '30'; }, 'schema'],
  ['색상 형식', (d) => { d.scenes[0].headline_color = 'red'; }, 'schema'],
  ['시간 형식', (d) => { d.scenes[0].time = '0-18'; }, 'schema'],
  ['번호 불연속', (d) => { d.scenes[1].cut = 3; }, 'sequence'],
  ['시간 겹침', (d) => { d.scenes[1].time = '00:17-00:36'; }, 'timeline'],
  ['긴 공백', (d) => { d.scenes[1].time = '00:21-00:36'; }, 'timeline'],
  ['총 길이 불일치', (d) => { d.meta.duration_seconds = 37; }, 'timeline'],
  ['1초 공백', (d) => { d.scenes[1].time = '00:19-00:36'; }, 'timeline-gap'],
  ['화면비', (d) => { d.meta.aspect_ratio = '16:9'; }, 'aspect-ratio'],
  ['해상도', (d) => { d.meta.resolution = '720x1280'; }, 'resolution'],
  ['fps', (d) => { d.meta.fps = 24; }, 'fps'],
  ['러닝타임', (d) => { d.meta.duration_seconds = 39; d.scenes[1].time = '00:18-00:39'; }, 'duration'],
  ['TTS 속도', (d) => { d.meta.audio.tts_speed = 1.1; }, 'tts-speed'],
  ['TTS 음성', (d) => { d.meta.audio.tts_voice = 'calm'; }, 'tts-voice'],
  ['BGM 더킹', (d) => { d.meta.audio.bgm_ducking_db = -22; }, 'bgm-ducking'],
  ['BGM 스타일', (d) => delete d.meta.audio.bgm_style, 'bgm-style'],
  ['훅', (d) => { d.scenes[0].visual_direction = '정지 화면'; }, 'hook'],
  ['자막 길이', (d) => { d.scenes[0].headline_top = '가'.repeat(36); }, 'headline-length'],
  ['자막 영문', (d) => { d.scenes[0].headline_top = 'IRP 절세'; }, 'headline-english'],
  ['고정댓글', (d) => { d.scenes[1].narration = '구독'; }, 'ending-pinned-comment'],
  ['루프', (d) => { d.scenes[1].visual_direction = '종료'; }, 'ending-loop'],
  ['알 수 없는 프로젝트', (d) => { d.project = 'other'; }, 'profile'],
];
for (const [name, mutate, rule] of cases) {
  test(`위반 검출: ${name}`, () => assert.ok(rulesOf(mutate).includes(rule), rulesOf(mutate).join(',')));
}

test('조조라이프 프로필은 자체 규칙을 쓴다', () => {
  const rules = rulesOf((d) => {
    d.project = 'jojolife_shorts';
    d.meta.audio.tts_speed = 1.0;
    d.scenes[0].narration = '교대근무';
  });
  assert.deepEqual(rules.sort(), ['ending-profile-link', 'forbidden-word']);
});

test('지원하지 않는 스키마 키워드는 조용히 넘기지 않는다', () => {
  assert.throws(() => validateSchema('a', { enum: ['b'] }), /지원하지 않는/);
});

test('깨진 JSON은 parse 오류', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'script-')), 'script_bad.json');
  writeFileSync(path, '{}{}');
  assert.equal(validateFile(path)[0].rule, 'parse');
});

test('기준선: 알려진 rule만 허용하고, 해결된 항목은 stale', () => {
  const results = [{ file: 'a.json', issues: [
    { level: 'rule', rule: 'fps', message: 'm' },
    { level: 'error', rule: 'schema', message: 's' },
  ] }];
  const out = applyBaseline(results, [
    { file: 'a.json', rule: 'fps', message: 'm' },
    { file: 'a.json', rule: 'schema', message: 's' },
    { file: 'a.json', rule: 'hook', message: 'gone' },
  ]);
  assert.equal(out.known.length, 1);
  assert.equal(out.failures[0].rule, 'schema');
  assert.equal(out.stale.length, 2);
});

test('저장소의 모든 대본은 구조 오류가 없다', () => {
  const files = listScriptFiles();
  assert.ok(files.length >= 3);
  for (const file of files) {
    assert.deepEqual(validateFile(file).filter((i) => i.level === 'error'), [], file);
  }
});

test('CLI: 기본 실행은 통과, --strict는 알려진 위반으로 실패', () => {
  assert.equal(spawnSync(process.execPath, [CLI]).status, 0);
  assert.equal(spawnSync(process.execPath, [CLI, '--strict']).status, 1);
  assert.equal(spawnSync(process.execPath, [CLI, '--stirct']).status, 2);
});

test('package.json에 의존성이 없다', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});
