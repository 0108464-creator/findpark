# FindPark
정충원 (20212025) — 한남대학교 기말 프로젝트

목적지 주변 주차장 탐색과 주차 실패 방지를 위한 대안 추천 MVP.

## 실행
- Node.js 20 이상, npm ci, npm run dev (시연 모드).
- Vercel: Root Directory `findpark-app`, Vite, npm run build, dist.
- 환경변수 PARKING_API_KEY: 공공데이터포털 발급 키. 서버 전용. Git에 키를 올리지 않는다.
- GitHub Pages 원래 루트 proposal.html 및 index.html은 변경하지 않는다.

## 데이터
한국교통안전공단 주차정보 제공 API (https://www.data.go.kr/data/15099883/openapi.do), 시설/운영/실시간 정보를 관리 ID로 연결. 실제 모드는 빠른 검색 6개 목적지의 해당 행정구역 내 3km 이내 최대 100개 시설이며, 페이지 조회는 각 API 12페이지 이내로 제한. API 원천 갱신 시각 미제공, 실제 빈자리 보장 안 됨. 오류 또는 매칭되지 않은 잔여면은 미확인. 시연 모드는 가상.
도착 시간은 가정된 차량·도보·대기시간 추정치이며 실제 경로/교통 예측이 아니다. 맞춤 추천은 시간, 요금, 도보, 잔여면 기준. 사업성은 검증되지 않은 가설.
