#!/usr/bin/env node
// script*.json 검증: 파싱 → 스키마 → 타임라인 → 가이드라인 규칙.
//   node scripts/validate.mjs [--strict] [파일...]

import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateSchema } from './lib/json-schema.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const SCHEMA = readJson(join(ROOT, 'schema/script.schema.json'));

// 가이드라인에 수치가 없어 이 저장소에서 정한 값 (SCHEMA.md 참고)
export const FPS = 30;
export const HEADLINE_MAX = 35;

export const PROFILES = {
  // GUIDELINES.md
  moneylab: {
    match: /^4060_moneylab/,
    duration: [35, 38],
    ttsSpeed: 1.25,
    ttsVoice: /urgent/i,
    bgmDuckingDb: -24,
    ending: [['pinned-comment', /고정\s*댓글/, '고정댓글 블로그 확인 유도'], ['loop', /루프/, '첫 장면 무한 루프']],
    forbidden: [],
  },
  // JOJOLIFE_GUIDELINES.md
  jojolife: {
    match: /^jojo/i,
    duration: [30, 40],
    ending: [['profile-link', /프로필.*블로그/, '프로필 블로그 링크 안내'], ['loop', /루프/, '무한 루프']],
    forbidden: ['교대근무', '교대 근무'],
  },
};

const seconds = (mmss) => {
  const [m, s] = mmss.split(':').map(Number);
  return m * 60 + s;
};

/**
 * 파싱된 대본 1건을 검사한다.
 * level: error(구조 오류, 항상 실패) | rule(가이드라인 위반, 기준선 허용 가능) | warn(참고)
 */
export function validateScript(data) {
  const issues = [];
  const add = (level, rule, message) => issues.push({ level, rule, message });

  for (const message of validateSchema(data, SCHEMA)) add('error', 'schema', message);
  if (issues.length) return issues; // 구조가 깨지면 이후 검사는 의미가 없다

  const { meta, scenes } = data;

  // 타임라인
  const idKey = 'scene' in scenes[0] ? 'scene' : 'cut';
  let previousEnd = null;
  scenes.forEach((scene, i) => {
    const label = `${idKey} ${i + 1}`;
    if (scene[idKey] !== i + 1) add('error', 'sequence', `${label}: "${idKey}" 번호가 1부터 연속되지 않음`);
    const [start, end] = scene.time.split('-').map(seconds);
    if (start >= end) add('error', 'timeline', `${label}: 시작이 끝보다 빠르지 않음 (${scene.time})`);
    if (previousEnd === null) {
      if (start !== 0) add('error', 'timeline', `${label}: 첫 장면은 00:00에 시작해야 함`);
    } else if (start < previousEnd) {
      add('error', 'timeline', `${label}: 앞 장면과 시간이 겹침 (${scene.time})`);
    } else if (start - previousEnd > 1) {
      add('error', 'timeline', `${label}: 앞 장면과 ${start - previousEnd}초 공백`);
    } else if (start - previousEnd === 1) {
      add('warn', 'timeline-gap', `${label}: 앞 장면과 1초 공백 표기 (${scene.time})`);
    }
    previousEnd = end;

    const length = [...scene.headline_top].length;
    if (length > HEADLINE_MAX) add('warn', 'headline-length', `${label}: 상단 자막 ${length}자 (권장 ${HEADLINE_MAX}자 이하)`);
  });
  if (previousEnd !== meta.duration_seconds) {
    add('error', 'timeline', `마지막 장면 종료 ${previousEnd}초 ≠ duration_seconds ${meta.duration_seconds}`);
  }

  // 영상 규격
  if (meta.aspect_ratio !== '9:16') add('rule', 'aspect-ratio', `화면비 ${meta.aspect_ratio} (9:16 필요)`);
  if (meta.resolution !== '1080x1920') add('rule', 'resolution', `해상도 ${meta.resolution} (1080x1920 필요)`);
  if (meta.fps !== FPS) add('rule', 'fps', `fps ${meta.fps} (${FPS} 필요)`);

  const profile = Object.values(PROFILES).find((p) => p.match.test(data.project));
  if (!profile) {
    add('error', 'profile', `가이드라인을 알 수 없는 project: ${data.project}`);
    return issues;
  }

  const [min, max] = profile.duration;
  if (meta.duration_seconds < min || meta.duration_seconds > max) {
    add('rule', 'duration', `러닝타임 ${meta.duration_seconds}초 (${min}~${max}초 필요)`);
  }

  // 오디오
  const { audio } = meta;
  if (profile.ttsSpeed !== undefined && audio.tts_speed !== profile.ttsSpeed) {
    add('rule', 'tts-speed', `TTS 속도 ${audio.tts_speed} (${profile.ttsSpeed}배속 필요)`);
  }
  if (profile.ttsVoice && !profile.ttsVoice.test(audio.tts_voice)) {
    add('rule', 'tts-voice', `TTS 음성 "${audio.tts_voice}" (긴급 앵커 하이톤 필요)`);
  }
  if (profile.bgmDuckingDb !== undefined) {
    if (audio.bgm_ducking_db !== profile.bgmDuckingDb) {
      add('rule', 'bgm-ducking', `BGM 더킹 ${audio.bgm_ducking_db}dB (${profile.bgmDuckingDb}dB 필요)`);
    }
    if (!audio.bgm_style) add('rule', 'bgm-style', 'bgm_style 없음 (빠른 템포 긴장감 BGM 필요)');
  }

  // 훅: 0초 패턴 인터럽트
  if (!/줌\s*인|흔들|플래시/.test(scenes[0].visual_direction)) {
    add('rule', 'hook', '첫 장면 visual_direction에 패턴 인터럽트(줌인/흔들림/플래시) 없음');
  }

  // 이미지에 들어가는 자막은 영문 배제
  scenes.forEach((scene, i) => {
    if (/[A-Za-z]/.test(scene.headline_top)) add('rule', 'headline-english', `${idKey} ${i + 1}: 상단 자막에 영문 포함`);
  });

  // 엔딩
  const last = scenes.at(-1);
  const endingText = `${last.headline_top} ${last.narration} ${last.visual_direction}`;
  for (const [name, pattern, label] of profile.ending) {
    if (!pattern.test(endingText)) add('rule', `ending-${name}`, `마지막 장면에 "${label}" 없음`);
  }

  // 금지 표현
  const allText = JSON.stringify([meta.title, scenes]);
  for (const word of profile.forbidden) {
    if (allText.includes(word)) add('rule', 'forbidden-word', `금지 표현 포함: "${word}"`);
  }

  return issues;
}

export function validateFile(path) {
  let data;
  try {
    data = readJson(path);
  } catch (error) {
    return [{ level: 'error', rule: 'parse', message: `JSON 파싱 실패: ${error.message}` }];
  }
  return validateScript(data);
}

export const listScriptFiles = (dir = ROOT) =>
  readdirSync(dir).filter((name) => /^script.*\.json$/.test(name)).sort().map((name) => join(dir, name));

const keyOf = (file, issue) => JSON.stringify([file, issue.rule, issue.message]);

/** 기준선(기존에 알려진 가이드라인 위반)을 적용한다. 'rule' 수준만 허용할 수 있다. */
export function applyBaseline(results, baseline) {
  const unused = new Map(baseline.map((entry) => [keyOf(entry.file, entry), entry]));
  const failures = [];
  const known = [];
  const warnings = [];
  for (const { file, issues } of results) {
    for (const issue of issues) {
      const item = { file, ...issue };
      if (issue.level === 'warn') warnings.push(item);
      else if (issue.level === 'rule' && unused.delete(keyOf(file, issue))) known.push(item);
      else failures.push(item);
    }
  }
  const checked = new Set(results.map((r) => r.file));
  const stale = [...unused.values()].filter((entry) => checked.has(entry.file));
  return { failures, known, warnings, stale };
}

function main(argv) {
  const unknown = argv.filter((a) => a.startsWith('--') && a !== '--strict');
  if (unknown.length) {
    console.error(`알 수 없는 옵션: ${unknown.join(' ')}`);
    return 2;
  }
  const strict = argv.includes('--strict');
  const args = argv.filter((a) => !a.startsWith('--'));
  const files = args.length ? args : listScriptFiles();
  if (!files.length) {
    console.error('검사할 script*.json 파일이 없습니다.');
    return 1;
  }

  const results = files.map((path) => ({ file: basename(path), issues: validateFile(path) }));
  const baseline = strict ? [] : readJson(join(ROOT, 'validation-baseline.json'));
  const { failures, known, warnings, stale } = applyBaseline(results, baseline);

  const print = (title, items) => {
    if (!items.length) return;
    console.log(`\n${title} (${items.length})`);
    for (const i of items) console.log(`  ${i.file} [${i.rule}] ${i.message}`);
  };
  print('실패', failures);
  print('알려진 위반 (기준선)', known);
  print('경고', warnings);
  print('해결되었으니 validation-baseline.json에서 지울 항목', stale);

  const ok = !failures.length && !stale.length;
  console.log(`\n파일 ${files.length}개 검사: ${ok ? '통과' : '실패'}`);
  return ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
