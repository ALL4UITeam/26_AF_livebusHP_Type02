/**
 * WITH US(도입 기관) 장면의 내용. 기관이 늘거나 바뀌면 이 파일만 고치면 된다. 설명은 README.md.
 *
 * orgs  : 배너에 들어가는 기관. 적힌 순서대로, 모두 같은 크기의 칸에 들어간다.
 *   name : 기관 이름(화면 읽기 프로그램과 링크의 설명에 쓴다)
 *   logo : 로고 그림. 바탕이 흰색이거나 투명한 PNG·SVG 면 된다(이름 글자가 들어 있는 가로형 로고를 권한다).
 *          주소는 아래처럼 new URL('./logos/파일이름', import.meta.url).href 로 적는다(빌드할 때 그림 파일이 함께 들어간다).
 *          지금 들어 있는 것은 시안 캡처에서 오려낸 임시 그림이라 흐리다. 원본을 받으면 src/journey/logos 의 같은 이름 파일을 바꾸면 된다.
 *   url  : 운영 중인 서비스 화면의 주소. 적으면 로고 옆에 ↗ 가 붙고, 타일을 누르면 새 창으로 열린다. 비워 두면 누를 수 없는 타일이 된다.
 * style : 'glass' = 유리 타일에 로고를 흰색 한 가지로(포인터를 올리면 원래 색으로 켜진다) / 'white' = 환한 흰 타일에 로고를 원래 색으로
 * logo  : 타일에 무엇을 넣을지.
 *   'chip' = 심벌을 원래 색으로(흰 칩 위에) + 이름은 글자로 쓴다. 로고 그림이 작아서 흐릴 때 쓴다(지금).
 *   'mark' = 심벌을 흰색 한 가지로 + 이름은 글자로 / 'name' = 이름만 글자로
 *   'logo' = 로고 그림을 그대로(이름 글자까지 그림). 원본처럼 큰 그림을 받으면 이것으로 바꾼다.
 *   심벌은 가로형 로고 그림의 왼쪽(이름 글자 앞의 빈틈까지)을 자동으로 오려 쓴다. 못 찾으면 이름만 나온다.
 * next  : 로고 다음에 붙는 마지막 칸(누르면 도입 문의 양식이 열린다). 지금은 쓰지 않는다(null).
 */

export const WITHUS = {
  style: 'glass',
  logo: 'chip',
  title: 'WITH US',
  note: (n) => `AI 라이브버스와 함께하는 ${n}개 기관`,
  next: null,   // 2026-12-21 에 뺐다. 다시 넣으려면 { label: '다음은 여기', sub: '도입 문의' }
  orgs: [
    { name: '한양대학교병원', logo: new URL('./logos/hanyang.png', import.meta.url).href, url: 'https://hyumc.livebus.ai/' },
    { name: '홍천군', logo: new URL('./logos/hongcheon.png', import.meta.url).href, url: 'https://hongcheon.livebus.ai/' },
    { name: '완주군', logo: new URL('./logos/wanju.png', import.meta.url).href, url: 'https://wanju.livebus.ai/' },
    { name: '아산시', logo: new URL('./logos/asan.png', import.meta.url).href, url: '' },
    { name: '음성군', logo: new URL('./logos/eumseong.png', import.meta.url).href, url: '' },
    { name: '진천군', logo: new URL('./logos/jincheon.png', import.meta.url).href, url: '' },
    { name: '괴산군', logo: new URL('./logos/goesan.png', import.meta.url).href, url: '' },
    { name: '칠곡군', logo: new URL('./logos/chilgok.png', import.meta.url).href, url: '' },
    { name: '성주군', logo: new URL('./logos/seongju.png', import.meta.url).href, url: '' },
    { name: '고령군', logo: new URL('./logos/goryeong.png', import.meta.url).href, url: '' },
    { name: '청도군', logo: new URL('./logos/cheongdo.png', import.meta.url).href, url: '' },
  ],
};
