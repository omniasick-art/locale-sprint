# Locale Sprint / 세계에 닿는 첫 900단어

해외시장에 진입하는 작은 브랜드와 번역가가 **AI 질문 관측 데이터를 실제 콘텐츠 현지화 작업**으로 변환하는 독립 서비스입니다. 순위 대시보드가 아니라 한정된 작성 분량을 근거 있는 작업에 배분하는 편집 워크플로입니다.

## 사용 흐름

1. 북미/일본/한국 시장과 브랜드 검색.
2. 해당 시장에서 등록된 브랜드 및 카테고리 선택.
3. 최신 완료 관측 질문 중 브랜드 또는 분야 관련성을 보수적으로 확인한 최대 6개에서 실제 포함 횟수 확인.
4. 분량 예산 조절 → 규칙 기반 작성 작업 재배정 → 공식 사실 검증과 작성 완료 체크.
5. CSV 또는 Markdown 작업지시서 다운로드. 각 질문에는 GenRank 원본 링크와 관측 날짜가 포함됩니다.

키가 없는 상태에서는 **가상 브랜드와 가상 관측값만** 표시합니다. 실제 데이터처럼 제시하지 않습니다.

## 실행 및 테스트

Node.js 20 이상. 설치해야 할 외부 종속성은 없습니다.

```sh
npm test
npm start
# http://localhost:8787
```

실제 API 사용은 환경 변수 `GENRANK_API_KEY`를 호스팅 환경의 Secret으로 설정해야 합니다. API 토큰을 소스, 브라우저 스크립트, 공개 저장소, README, 동영상 등에 기록하지 마십시오. 키가 없는 상태에서의 SSR 라우트 통합 테스트와 실제 API 응답 스키마 모의 테스트는 `test/app.test.mjs`입니다. 선택적으로 Playwright 및 Chromium이 있는 컴퓨터에서 `node scripts/browser-smoke.cjs`를 실행해 데스크톱·모바일 조작과 내보내기를 검증할 수 있습니다. `CHROMIUM_PATH`에 설치된 Chromium 실행 파일 경로를 지정하세요.

## Cloudflare Workers 무료 배포 (별도 프로젝트)

기존 사이트 또는 기존 Worker를 수정하지 마십시오. 새로운 Worker만 만듭니다.

### Dashboard 방식 (CLI 설치 불필요)

1. Cloudflare Dashboard → Workers & Pages → 새 Worker 생성 → 고유 이름 (예: locale-sprint).
2. Edit Code에서 샘플 Worker 코드를 저장소의 **dist/worker.mjs** 전체 내용으로 교체합니다. `node scripts/bundle.mjs`로 소스 모듈을 단일 파일로 다시 생성할 수 있습니다.
3. 설정 > Variables and Secrets > Add → Secret 유형 → 이름 **GENRANK_API_KEY** → 실제 API 키를 입력. 공개 일반 변수 또는 소스 내부 값으로 저장하지 마십시오.
4. 저장·배포 후 새 Worker의 workers.dev URL을 엽니다. 기존 사이트에 route 또는 custom domain을 연결하지 않습니다.
5. 등록된 브랜드를 실제 검색하고 해당 시장의 카테고리 선택 후 질문의 관측 주차, 원본 링크, 포함/응답 수가 나타나는지 확인합니다. UI에서 API 키와 원본 답변 전문이 노출되지 않는지도 점검합니다. 키가 없을 때는 샘플만 보이므로 실제 API 연결 전에는 공모전 제출 준비가 끝난 것이 아닙니다.

### Wrangler CLI 방식

`wrangler.toml`은 신규 Worker를 위한 구성입니다. 사용자가 해당 Cloudflare 계정을 승인한 환경에서만 실행합니다. 무료 Worker 한도 내 사용을 전제로 하며 유료 업그레이드를 실행하지 않습니다.

```sh
npx wrangler deploy
npx wrangler secret put GENRANK_API_KEY
```

두 번째 명령은 대화식으로 토큰을 입력합니다. 토큰을 명령행 인수 또는 git에 넣지 마십시오.

## 데이터 처리 및 방법론

**출처: GenRank.com** ([API 공식 문서](https://www.genrank.com/data/api)). 실제 사용 API:

- GET /api/v2/entities/search (목표 시장 및 브랜드명)
- GET /api/v2/entities/{id}/overview (등록 분야 확인)
- GET /api/v2/categories/{key}/questions (최대 30개 후보, 작업은 최대 6개)
- GET /api/v2/questions/results?slugs=...&language=... (공식 bulk 최신 완료 주차 정상 응답, 최대 6개를 1회 요청)

각 질의에서 선택 브랜드 ID가 포함된 응답 수 / 정상이며 엔티티 목록이 존재하는 응답 수를 표시합니다. 분모가 없으면 미측정으로 표시합니다. 시장별 질문 및 엔티티 ID, 수집 주기가 다르므로 시장 간 직접 비교를 하지 않습니다. 카테고리 후보는 엔티티 overview 질문 슬러그 교집합 또는 브랜드/제품명 및 분야명과 확인 가능한 키워드 일치가 있는 경우만 추천/비교/선택/구매 의도별 최대 6개 선택합니다. 제품명에 여러 토큰이 있을 때 브랜드명 일부 일치만으로 통과시키지 않습니다. 명확한 연관을 확인하기 어려운 후보는 자동 배정하지 않습니다. 이것은 의미적 관련성의 완전한 보장이 아니므로 사용자 제외 기능을 유지합니다. 자체 우선순위 공식은 앱의 방법론 페이지에 공개합니다. 숫자는 실제 매출, 인간 검색 수요 또는 언급 증가를 보장하지 않습니다. 작성 방향은 질문 의도 기반의 템플릿으로 생성되며 해당 제품의 실제 성능이나 가격 정보를 추측하지 않습니다.

서버가 API 토큰을 직접 사용하며 브라우저에는 토큰이 전달되지 않습니다. 무제한 API proxy가 없고 브랜드·카테고리·질문 엔드포인트만 서버가 호출합니다. 6시간 이하 LRU 메모리 캐시(최대 400개·4 MiB·개별 128 KiB)와 Workers Cache API를 사용하고, 요청 파라미터·슬러그 순서를 정규화하며 동일 요청을 병합합니다. bulk 응답에는 원본 AI 답변 텍스트를 캐시하지 않고 집계 정보만 남깁니다. 429에는 Retry-After 기반 30초~5분 isolate별 cooldown을 적용하고 대량 개별 재시도를 하지 않습니다. isolate별 캐시와 backoff는 글로벌 할당량 보장이 아닙니다. 질문 누락은 미측정으로, bulk 자체 오류는 오류 안내로 구분합니다. 샘플로 자동 전환하지 않습니다. API 응답 원문은 화면에서 반복하지 않으며 공식 질문 원본으로 연결합니다. 외부 응답값은 HTML 이스케이프 처리합니다.

## 소스 목록

- src/api.mjs — API 클라이언트, 캐싱 및 오류
- src/core.mjs — 관측 집계, 우선순위 및 작업 배정
- src/fixtures.mjs — 가상 샘플
- src/server.mjs — SSR 라우트, 메타데이터, 근거 링크
- src/ui.mjs — 반응형 UI와 브라우저 상호작용
- src/node.mjs — 로컬 Node HTTP 진입점
- src/worker.mjs — Cloudflare Worker 진입점
- scripts/bundle.mjs — 대시보드 배포용 단일 파일 생성
- dist/worker.mjs — 생성된 배포본 (비밀값 없음)

GenRank 개발·영상 공모전 2027 개발 트랙을 위해 새로 제작한 독립 앱입니다. GenRank의 공식 서비스는 아닙니다.


## V2 변경 및 검증

이 저장소는 2026-12-30 공개 배포한 V2 소스입니다. V1과 동일 UI 흐름을 유지하되 질문 관련성과 API 호출량을 개선했습니다.

- 실제 사용 검증(2026-12-30 KST, 북미 Samsung S90F): V2 공개 앱에서 2026-11-29 관측 질문 6개와 관련성이 낮은 후보 2개 자동 제외를 확인했습니다. OLED TV와 TV 브랜드 신뢰성 질문의 포함은 각각 0/6, 나머지 4문항은 각각 1/6이었습니다. 900단어 배분 5건(각 180단어), 사용자가 예산형 TV 질문을 직접 제외하고 600단어로 변경한 배분 4건(180+180+180+60), 두 번의 실제 CSV 내보내기를 확인했습니다.
- 작업실 최초 호출 기준 overview + category questions + bulk 결과 1회 = 최대 3회, V1의 최대 8회 대비 감소. 검색 포함 일반 최초 흐름은 최대 4회입니다. API 공식 문서의 bulk 경로는 최대 50개까지 지원하나 앱은 6개만 사용합니다. 개별 조회 fan-out fallback은 없습니다.
- 공식 공모전 한도는 일요일 기본 한도(분당 10, 일 100, 월 1,000)에 유의합니다. 실제 API quota 및 배포 캐시는 별도 환경에서 확인해야 합니다.
- npm test는 기존 6개와 V2 회귀 6개를 포함하여 총 12개 테스트. 테스트 API 응답은 모의 데이터이며 실제 GenRank 결과로 제시하지 않습니다.
- node scripts/bundle.mjs로 dist/worker.mjs를 재생성. 공개 사이트에서 API 키를 주입하는 별도 호스팅 어댑터에는 구조 변경 없이 이 번들만 교체 가능. 실제 키/클라우드 프로젝트 ID는 이 저장소에서 관리하지 않습니다.

세부 테스트는 test/app.test.mjs 및 test/v2.test.mjs 참조. 공개 앱의 실데이터 검증과 모의 API 테스트는 서로 구분합니다.

## 공모전 체험 주소 / Contest deployment

https://locale-sprint-genrank.jeonggook-ki-9067.chatgpt.site/

공개된 앱은 이 저장소의 Worker 코어를 사용합니다. `hosting-adapter/`에는 배포 환경에 맞춘 최종 서버 어댑터와 D1 스키마를 함께 제공합니다. `node hosting-adapter/build.mjs`는 공개 실행 코드만 생성합니다. 실제 배포 환경에서는 `GENRANK_API_KEY`를 서버 secret으로 설정하거나 별도의 승인된 암호화 저장소를 사용합니다. API 키, 암호화 키, 배포 프로젝트 ID, 개인 데이터는 포함하지 않습니다. 앱은 GenRank.com API의 관측 데이터를 사용하며 GenRank.com 공식 서비스가 아닙니다.
