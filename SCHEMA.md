# 대본 JSON 공통 스키마

`script*.json` 파일의 구조입니다. 기계 검증 기준은 [`schema/script.schema.json`](schema/script.schema.json)이며, 정의되지 않은 필드는 오타로 보고 실패 처리합니다. 필드를 추가하려면 스키마를 함께 고치세요.

## 최상위

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `project` | 문자열 | O | 적용 가이드라인 결정 (`4060_moneylab…` → GUIDELINES.md, `jojo…` → JOJOLIFE_GUIDELINES.md) |
| `episode` | 문자열 | O | `01_영문_소문자` 형식 |
| `meta` | 객체 | O | 영상 규격 |
| `scenes` | 배열 | O | 장면 1개 이상 |

## `meta`

| 필드 | 타입 | 필수 | 예시 |
|---|---|---|---|
| `title` | 문자열 | O | |
| `duration_seconds` | 정수 | O | `38` |
| `aspect_ratio` | `N:N` | O | `"9:16"` |
| `resolution` | `WxH` | O | `"1080x1920"` |
| `fps` | 정수 | O | `30` |
| `pacing` | 문자열 | | `"fast_dynamic_retention_style"` |
| `audio.tts_voice` | 문자열 | O | `"high_tone_urgent_korean_news_host"` |
| `audio.tts_speed` | 숫자 0.5~2 | O | `1.25` |
| `audio.bgm_ducking_db` | 0 이하 숫자 | O | `-24` |
| `audio.tts_pitch` | 문자열 | | `"high_energetic"` |
| `audio.bgm_style` | 문자열 | | `"fast_tension_urgency_beat"` |

## `scenes[]`

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `scene` 또는 `cut` | 정수 | 하나만 | 1부터 연속. `script.json`·`script_01.json`은 `scene`, `script_v2.json`은 `cut` |
| `time` | `MM:SS-MM:SS` | O | 겹침 불가, 첫 장면 `00:00`, 마지막 종료 = `duration_seconds` |
| `headline_top` | 문자열 | O | 상단 자막 |
| `headline_color` | `#RRGGBB` | O | |
| `narration` | 문자열 | O | TTS 대본 |
| `visual_direction` | 문자열 | O | 화면 연출 |
| `sfx` | 영문 소문자·숫자·`_` | O | 효과음 ID |

## 가이드라인 규칙

| 규칙 ID | moneylab | jojolife |
|---|---|---|
| `aspect-ratio`, `resolution` | 9:16, 1080x1920 | 동일 |
| `duration` | 35~38초 | 30~40초 |
| `tts-speed` | 1.25 | 검사 안 함 |
| `tts-voice` | 이름에 `urgent` 포함 (긴급 앵커 하이톤) | 검사 안 함 |
| `bgm-ducking`, `bgm-style` | -24dB, `bgm_style` 있음 | 검사 안 함 |
| `hook` | 첫 장면 연출에 줌인/흔들림/플래시 | 동일 |
| `headline-english` | 상단 자막 영문 없음 | 동일 |
| `ending-*` | 고정댓글 유도, 무한 루프 | 프로필 블로그 링크, 무한 루프 |
| `forbidden-word` | 없음 | "교대근무" |

### 가이드라인에 없어 저장소에서 정한 값

- `fps`: 30 (현재 대본 3개의 공통값)
- `headline-length`: 상단 자막 35자 초과 시 **경고** (현재 최장 33자)
- `timeline-gap`: 장면 사이 1초 공백 표기(`00:00-00:04` → `00:05-…`)는 **경고**, 2초 이상은 오류
- `headline-english`는 "이미지 내 영문 배제" 원칙을, `hook`은 jojolife에도 같은 기준을 적용한 해석입니다.

### 자동 검사하지 않는 항목

자막 글꼴·크기·아웃라인, 2초 단위 줌, 3D 모션, 실제 영상의 BGM 음량, 쉬운 비유 사용, 조조라이프의 직장명·심판 배정 노출 및 모자이크, 내용의 사실 여부는 사람이 확인해야 합니다.
