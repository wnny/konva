# 🎨 Yumi Draw (유미 드로우)

> 빠르고 가벼운 나만의 웹 기반 크리에이티브 드로잉 보드 🖌️

[![Svelte 5](https://img.shields.io/badge/Svelte_5-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)](https://svelte.dev/)
[![Konva.js](https://img.shields.io/badge/Konva.js-0D83CD?style=for-the-badge&logo=javascript&logoColor=white)](https://konvajs.org/)
[![GitHub Pages](https://img.shields.io/badge/Deployed_on-GitHub_Pages-222222?style=for-the-badge&logo=github&logoColor=white)]()

Yumi Draw는 **Svelte 5**의 최신 상태 관리(Runes)와 **Konva.js** 캔버스 엔진을 결합해 만든 웹 기반 스케치북입니다. 무거운 설치나 로그인 없이 브라우저에서 바로 아이디어를 스케치하고 고화질 이미지로 저장할 수 있습니다.

## ✨ 주요 기능 (Features)

- **다양한 드로잉 도구**: 펜, 반투명 형광펜, 지우개, 직선, 사각형, 원/타원(외곽선·채움 전환 및 `Shift` 비율·각도 정렬 지원)
- **브러시 커서 & 커스텀 팔레트**: 줌 배율에 연동되는 실시간 브러시 커서 미리보기, 10종 추천 색상 팔레트, 컬러 피커, 도구별 굵기(1px~60px) 및 투명도 조절
- **스마트 레이어 & 배경/그리드**: 배경·드로잉·프리뷰·그리드 레이어 분리, 4:3 / 16:9 / 1:1 캔버스 비율, 화이트·아이보리·다크·투명 배경 및 모눈 그리드 토글
- **부드러운 줌 & 화면 이동(Pan)**: 마우스 휠 확대/축소, 모바일 두 손가락 핀치 줌 & 팬, `Space + 드래그` / 손바닥 도구 이동, 화면 맞춤(`0`) 지원
- **Undo / Redo & 브라우저 자동 저장**: 최대 100단계 실행 취소·다시 실행, `localStorage` 자동 저장, 복구 가능한 전체 지우기 확인 모달
- **멀티 포맷 내보내기**: 현재 줌·팬 상태와 무관한 원본 2× 고화질 PNG, 투명 배경 PNG, **AI 학습용 224×224 PNG** 리사이징 저장 및 클립보드 복사
- **키보드 단축키 & 반응형 Glassmorphism UI**: 데스크톱과 모바일 모두에 최적화된 플로팅 툴바와 단축키 안내 모달(`?`)

## ⌨️ 주요 단축키

| 단축키 | 기능 |
| --- | --- |
| `P` / `B`, `H`, `E` | 펜 / 형광펜 / 지우개 |
| `L`, `R`, `C` | 직선 / 사각형 / 원·타원 |
| `Shift + 드래그` | 45° 직선 · 정사각형 · 정원 |
| `V` 또는 `Space + 드래그` | 화면 이동 (Pan) |
| `[` / `]` | 브러시 굵기 조절 |
| `Ctrl+Z` / `Ctrl+Shift+Z` | 실행 취소 / 다시 실행 |
| `+` / `-` / `0` | 확대 / 축소 / 화면에 맞춤 |
| `G` / `Ctrl+S` / `?` | 그리드 토글 / PNG 저장 / 단축키 도움말 |

## 🛠️ 기술 스택 (Tech Stack)

- **Framework**: SvelteKit (Svelte 5 Runes)
- **Language**: TypeScript, CSS3
- **Canvas Engine**: Konva.js
- **Testing**: Vitest
- **Deployment**: GitHub Pages (`@sveltejs/adapter-static`)
- **Typography**: Asta Sans (Google Fonts)

## 🚀 시작하기 (Getting Started)

```bash
# 패키지 설치
pnpm install

# 개발 서버 실행
pnpm run dev

# 타입 체크 & 유닛 테스트 & 프로덕션 빌드
pnpm run check
pnpm run test
pnpm run build
```