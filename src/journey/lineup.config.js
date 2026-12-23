/**
 * BIT 장비 라인업 화면의 내용. 장비가 늘거나 바뀌면 이 파일만 고치면 된다. 설명은 README.md 의 'BIT 장비 라인업'.
 *
 * groups  : 분류. 위쪽의 분류 단추와 카드의 분류 이름에 쓴다. 분류가 하나 이하이면 분류 단추는 나오지 않는다.
 *   id    : 장비의 group 에 적는 값
 *   name  : 화면에 보이는 이름
 * devices : 장비. 적힌 순서대로 카드가 놓인다.
 *   id      : 영문 소문자와 하이픈. 주소나 화면에는 나오지 않는다
 *   name    : 장비 이름
 *   group   : 속한 분류의 id
 *   rep     : true 면 '대표' 표시가 붙는다(3D 장면에 서 있는 장비)
 *   image   : 제품 사진. new URL('./lineup/파일이름', import.meta.url).href 로 적는다(빌드할 때 그림 파일이 함께 들어간다).
 *             비워 두면 art 의 선 그림이, 그것도 없으면 '사진 준비 중' 그림이 나온다
 *   art     : 사진이 없을 때 쓰는 선 그림의 이름(lineup.js 의 ART). 지금은 'ebit-solar' 하나
 *   summary : 한두 문장의 설명. 확인된 내용만 적는다. 비워 두면 나오지 않는다
 *   specs   : 사양. [['항목', '내용'], …]. 비워 두면 '상세 사양은 준비 중입니다.' 가 나온다
 *
 * draft: true 인 분류와 장비는 자리 표시다. 개발 서버(npm run dev)와 주소에 ?draft 를 붙였을 때만 보이고,
 * 배포된 화면에는 나오지 않는다. 실제 내용으로 바꾼 뒤에는 draft 줄을 지운다.
 *
 * 2026-12-22 기준: 확인된 장비는 eBIT 태양광형 하나다(브로슈어). 분류 이름, 나머지 장비, 사진, 사양은 자료를 받기 전이라 모두 자리 표시다.
 */

export const LINEUP = {
  name: 'BIT',
  title: 'BIT 장비 라인업',
  desc: '정류장 환경에 맞는 장비를 살펴보세요.',
  groups: [
    { id: 'g1', name: '분류 1', draft: true },
    { id: 'g2', name: '분류 2', draft: true },
    { id: 'g3', name: '분류 3', draft: true },
  ],
  devices: [
    { id: 'ebit-solar', name: 'eBIT 태양광형', group: 'g1', rep: true, image: '', art: 'ebit-solar', summary: '', specs: [] },
    { id: 'd02', name: '장비 02', group: 'g1', draft: true },
    { id: 'd03', name: '장비 03', group: 'g1', draft: true },
    { id: 'd04', name: '장비 04', group: 'g1', draft: true },
    { id: 'd05', name: '장비 05', group: 'g2', draft: true },
    { id: 'd06', name: '장비 06', group: 'g2', draft: true },
    { id: 'd07', name: '장비 07', group: 'g2', draft: true },
    { id: 'd08', name: '장비 08', group: 'g3', draft: true },
    { id: 'd09', name: '장비 09', group: 'g3', draft: true },
    { id: 'd10', name: '장비 10', group: 'g3', draft: true },
  ],
};
