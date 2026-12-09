# LineFlow MVP 실제 검증 기록

작성일: 2026-11-06 KST
데이터셋: `src/data/lineflow_demo.json` · `SYNTHETIC_DEMO_ONLY`

## 실행 환경

```bash
cd ~/projects/lineflow
npm test -- --run src/lib/demoData.integration.test.ts
npm run lint
npm test
npm run build
```

브라우저 E2E는 현재 Hermes Chromium이 `libnspr4.so` 누락으로 실행되지 않아 수행하지 못했다. 아래 결과는 실제 JSON을 앱의 분석 함수로 읽는 Vitest 통합 테스트 및 프로젝트 품질 게이트 결과다.

| ID | 입력·행동 | 기대 결과 | 실제 결과 | 증거 | 판정 |
|---|---|---|---|---|---|
| T01 | 제공 JSON의 `pipeline` 전체와 `11월 + DCI` 필터를 `filterPipeline`·`summarizePipeline`에 전달 | 전체 28건, 1,234.10백만원, 가중 668.96백만원. 필터 2건, 90.20백만원, 가중 72.16백만원 | 기대값과 일치 | `src/lib/demoData.integration.test.ts` 첫 테스트 | PASS |
| T02 | 제공 JSON의 `quotes`를 `summarizeQuotes`에 전달 | 진행중 9, 수주 6, 실주 7, 수주율 46.153846% (진행중 제외) | 기대값과 일치 | `src/lib/demoData.integration.test.ts` 둘째 테스트 | PASS |
| T03 | 제공 JSON의 `surveys`를 `summarizeSurveys`에 전달 | 가능 10, 조건부가능 5, 불가 6, 미처리 5, 보류 0 = 총 26 | 기대값과 일치 | `src/lib/demoData.integration.test.ts` 셋째 테스트 | PASS |
| Q01 | 전체 테스트·TypeScript 검사·프로덕션 빌드 | 회귀 없음, 오류 0, 배포 번들 생성 | Vitest 6파일·25테스트 통과, `tsc --noEmit` 통과, Vite 빌드 통과 | 최종 터미널 실행 로그 | PASS |

## 데이터 무결성 별도 확인

`python3 hermes_input/LineFlow_Demo/validate_demo_data.py`를 실행했다. 제공 스크립트가 `dataset_type == SYNTHETIC_DEMO_ONLY`와 각 테이블 ID·지표 무결성을 확인했고 T01~T03의 원본 기준값을 출력했다.

## 화면 수동 검증 상태

- 구현됨: `/pipeline`, `/quote-analysis`, `/surveys` 화면과 필터·상세/집계 UI.
- 미실행: 브라우저에서의 클릭·필터 변경·새로고침 및 캡처. Chromium 공유 라이브러리 문제로 차단됨.
- 따라서 이 문서는 브라우저 캡처 PASS를 주장하지 않는다.
