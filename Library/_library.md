---
title: Library Manifest
type: atlas-library-manifest
tags: [frontier-atlas, atlas-book, library]
created: 2026-07-05
updated: 2026-07-05
---

# 책장 (Library) — Manifest

작업 하나 = **책 한 권**. 관련된 책들은 **섹터(shelf)** 로 묶입니다. 이 파일이 섹터↔책
구성을 추적합니다. 뷰: `node "03_Resources/Frontier-Atlas/build-atlas-html.mjs"` → `atlas-library.html`(+ `publish/index.html`).

## 섹터 & 책 목록

| 섹터 | 책 | 상태 | 갱신 |
|------|----|------|------|
| 00 - 서재 안내 | 이 책장 사용법 | guide | 2026-07-05 |
| 01 - 수리통계학 | 확률·분포 기초 / 통계적 추정 / 가설검정 / 분산분석 ANOVA | champion | 2026-07-05 |
| 02 - 독서 노트 | Atomic Habits / The ONE Thing | champion | 2026-07-05 |
| 03 - 리서치·방법 | 증권사 리포트 무료 입수법 / 토론 브레인 네트워크(아이디어) | live·provisional | 2026-07-05 |
| 04 - 프로젝트 기록 | HFT 전략 탐색 / Muffler / Spark | live | 2026-07-05 |

총 5 섹터 · 12권.

## 서술 방식

- **학습 노트**(수리통계학·독서): 학습 스타일 — 한 줄 요지 → 비유 → 단계 → 그림 → 실제 활용 → 흔한 실수.
- **프로젝트 기록**(HFT·Muffler·Spark): 진행/인사이트 요약(작업 기록용). raw·민감 세부는 제외, 인사이트만.

## 뷰어

- `node "03_Resources/Frontier-Atlas/build-atlas-html.mjs"` → `atlas-library.html` 재생성 + `publish/index.html` 동기화.
- 배포: `publish/index.html`을 GitHub Pages repo에 올리면 갱신. (가이드: `DEPLOY.md`)
