# 거리 측정

출발지와 도착지를 검색해 선택하면 자동차 이동 거리와 경로를 표시하는 정적 웹앱입니다.

## 실행

`index.html`을 브라우저에서 열거나, 프로젝트 폴더에서 로컬 정적 서버를 실행합니다. 별도의 빌드 명령이나 서버 환경변수는 필요하지 않습니다.

## Vercel 배포

1. 이 폴더의 파일을 GitHub 저장소에 올립니다.
2. Vercel에서 **Add New → Project**를 선택하고 저장소를 Import합니다.
3. Framework Preset은 **Other**로 둡니다. Build Command와 Output Directory는 비워 둔 채 Deploy를 누릅니다.

이 프로젝트는 정적 파일만 제공하므로 Redis, API 키, 별도의 환경변수가 필요하지 않습니다.

## 사용하는 서비스와 유의사항

- 장소 검색: [OpenStreetMap Nominatim](https://nominatim.org/release-docs/latest/api/Search/)
- 자동차 경로 및 거리: [OSRM 공개 데모 서버](https://project-osrm.org/)
- 배경 지도: [OpenStreetMap](https://www.openstreetmap.org/copyright)

공개 지오코딩·경로·타일 서버는 사용량 정책과 가용성에 따라 제한되거나 일시적으로 응답하지 않을 수 있으며, 상용 서비스용 SLA를 제공하지 않습니다. Nominatim 공개 서버는 초당 요청 수 제한이 있으므로 장소 검색은 버튼을 눌렀을 때만 실행됩니다. 배포 시 각 서비스의 최신 사용 정책을 확인하세요.
