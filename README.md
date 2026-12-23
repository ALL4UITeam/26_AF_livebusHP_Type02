# LIVEBUS 홈페이지 type02

AI 버스정보 서비스 LIVEBUS(올포랜드 × LG유플러스)의 서비스 소개 페이지. 한 페이지(`index.html`)에 3D 서비스 소개와 도입 문의 양식이 함께 있다.
Vite + 바닐라 JS. 3D 는 three.js r128(CDN 스크립트)을 쓰고, npm 런타임 의존성은 없다.

## 실행
```bash
npm install
npm run dev      # 개발 서버 → http://localhost:5173/26_AF_livebusHP_Type02/
npm run build    # dist/
npm run preview  # 빌드 결과 확인
```

## 구조
```
index.html                     페이지 전체: 3D 장면 위의 문구·내비게이션, 도입 문의 양식(패널)
src/journey/                   소스 전부. 파일별 설명과 동작은 src/journey/README.md
  main.js                      진행(휠 한 번에 한 장면)·카메라·그리기
  bus.js, cabin.js             버스와 실내
  bus-cabin.glb                버스 실내 모델(tools/bus-cabin.source.glb 를 줄여 담은 것. 방법은 src/journey/README.md 의 '성능')
  world.js                     도로·도시·교통·조명
  node.js, stop.js, lines.js   정보 노드, 정류장 안내기·스마트폰·정보 전달, 선·점 그리기
  withus.js, withus.config.js, logos/   도입 기관(WITH US) 장면의 유리 배너, 기관 목록(여기만 고치면 된다), 로고 그림
  inquiry.js, inquiry.config.js, inquiry.css   도입 문의 양식과 연결 정보
  lineup.js, lineup.config.js, lineup.css      BIT 장비 라인업(전체 화면). 장비 목록은 lineup.config.js 만 고치면 된다
  journey.css, poster.jpg      화면 모양, 3D 를 쓸 수 없을 때의 대체 이미지
  vendor/gltf-loader.r128.js   three.js r128 의 GLTFLoader(MIT)
  vendor/meshopt-decoder.js    meshoptimizer 의 디코더(MIT): 줄여 담은 실내 모델을 푼다
tools/make_cabin.py            버스 실내 모델을 만드는 Blender 스크립트(배포에는 들어가지 않는다)
tools/bus-cabin.source.glb     줄이기 전의 실내 모델 원본(배포에는 들어가지 않는다)
vite.config.js                 배포 경로(base)
.github/workflows/build.yml    빌드와 GitHub Pages 배포
```

