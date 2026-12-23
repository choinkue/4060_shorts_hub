# 4060_shorts_hub

특가·절약 쇼츠 기획 JSON과 운영 가이드라인 저장소입니다.

- 대본: `script*.json` (구조는 [SCHEMA.md](SCHEMA.md))
- 가이드라인: [GUIDELINES.md](GUIDELINES.md), [JOJOLIFE_GUIDELINES.md](JOJOLIFE_GUIDELINES.md)

## 사용법

Node.js 20 이상이 필요하며 설치할 패키지는 없습니다.

```bash
npm run validate
```

```bash
npm test
```

파일 하나만 검사:

```bash
node scripts/validate.mjs script_v2.json
```

기준선 없이 남은 위반을 모두 실패로 보기:

```bash
npm run validate -- --strict
```

## 결과 읽는 법

| 구분 | 의미 | 종료 코드 |
|---|---|---|
| 실패 | JSON·스키마·타임라인 오류, 새 가이드라인 위반 | 1 |
| 알려진 위반 | `validation-baseline.json`에 등록된 기존 위반 | 0 |
| 경고 | 참고 사항 | 0 |

대본을 고쳐 위반이 사라지면 `validation-baseline.json`의 해당 항목도 지워야 통과합니다. 새 대본 파일은 이름을 `script`로 시작하면 자동으로 검사됩니다.

GitHub Actions(`.github/workflows/validate.yml`)가 push와 PR마다 `validate`와 `test`를 실행합니다.
