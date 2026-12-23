/**
 * BIT 장비 라인업 — 서비스 화면을 덮고 열리는 전체 화면(내용은 lineup.config.js, 모양은 lineup.css).
 *
 * - 열기: [data-lineup-open] 버튼(BIT 장면의 '장비 라인업 보기'), 주소 끝의 #lineup. 닫기: 닫기 버튼, Esc.
 *   열려 있는 동안 뒤의 화면은 조작되지 않고(inert) 장면도 넘어가지 않는다(main.js 가 open 을 본다). 닫으면 열었던 버튼으로 초점이 돌아간다.
 * - 구성: 분류 단추 → 장비 카드(그리드) → 고른 장비의 상세. 넓은 화면에서는 상세가 오른쪽에 늘 보이고(처음에는 첫 장비),
 *   좁은 화면에서는 카드를 눌렀을 때 아래에서 올라온다.
 * - '이 장비로 문의': 라인업을 닫고 도입 문의 양식을 연다. 관심 서비스는 BIT, 문의 내용 맨 위에 장비 이름 한 줄이 들어간다(inquiry.js 의 show).
 * - 자리 표시(draft)인 분류와 장비는 개발 서버와 ?draft 에서만 보인다. 보일 장비가 하나도 없으면 여는 버튼도 숨긴다.
 * - covering: 화면을 완전히 덮은 동안 true. main.js 가 이 동안 3D 를 그리지 않는다(뒤가 보이지 않으므로).
 */
import { LINEUP } from './lineup.config.js';

/* 사진이 없을 때 쓰는 선 그림. ebit-solar: 둥근 받침, 지주, 세로형 화면, 기울어진 태양광 패널(브로슈어의 형태를 단순하게 그린 것) */
const ART = {
  'ebit-solar': '<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M34 22 86 10v7L34 29z"/><path d="M47 19v7M60 16v7M73 13v7"/><path d="M57 27v6M63 26v7"/><rect x="42" y="33" width="36" height="52" rx="3"/><path d="M48 41h24M48 50h24M48 58h16"/><path d="M56 85v19M64 85v19"/><ellipse cx="60" cy="107" rx="17" ry="4"/></g></svg>',
  blank: '<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 6"><rect x="40" y="20" width="40" height="58" rx="3"/><path d="M60 78v26"/><path d="M44 106h32"/></g></svg>',
};

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export function setupLineup({ inquiry } = {}) {
  const openers = [...document.querySelectorAll('[data-lineup-open]')];
  const draft = import.meta.env.DEV || new URLSearchParams(window.location.search).has('draft');
  const groups = LINEUP.groups.filter((g) => draft || !g.draft);
  const devices = LINEUP.devices.filter((d) => draft || !d.draft);
  if (!devices.length) { openers.forEach((b) => { (b.closest('.copy__cta') || b).hidden = true; }); return { open: false, covering: false, show() {}, hide() {} }; }
  const groupName = (id) => groups.find((g) => g.id === id)?.name || '';
  const hasDraft = devices.some((d) => d.draft) || groups.some((g) => g.draft);
  const stage = document.querySelector('.stage');
  const wide = window.matchMedia('(min-width: 900px)');

  /* ── 뼈대 ── */
  const panel = el('div', 'lu'); panel.id = 'lineup-panel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'lu-title');
  const sheet = el('div', 'lu__sheet'); sheet.tabIndex = -1;
  const inner = el('div', 'lu__in');
  const head = el('header', 'lu__head'), headText = el('div');
  const title = el('h2', 'lu__title', LINEUP.title); title.id = 'lu-title';
  const countEl = el('span', 'lu__count');
  title.append(' ', countEl);
  headText.append(el('p', 'lu__name', LINEUP.name), title, el('p', 'lu__desc', LINEUP.desc));
  const close = el('button', 'lu__close'); close.type = 'button'; close.setAttribute('aria-label', '장비 라인업 닫기');
  close.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg>';
  head.append(headText, close);
  inner.append(head);
  if (hasDraft) inner.append(el('p', 'lu__draft', "시안 보기: '분류 n', '장비 nn' 은 자리 표시입니다. 배포된 화면에는 나오지 않습니다."));
  const filters = el('div', 'lu__filters'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', '장비 분류');
  const body = el('div', 'lu__body');
  const grid = el('ul', 'lu__grid');
  const dshade = el('div', 'lu__dshade');
  const detail = el('section', 'lu__detail'); detail.setAttribute('aria-label', '고른 장비'); detail.tabIndex = -1;
  body.append(grid, dshade, detail);
  inner.append(filters, body);
  sheet.append(inner); panel.append(sheet);
  document.body.append(panel);

  /* ── 그림 ── */
  const picture = (d, cls) => {
    const box = el('span', cls);
    if (d.image) { const img = el('img'); img.src = d.image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; box.append(img); }
    else { box.innerHTML = ART[d.art] || ART.blank; if (!ART[d.art]) { box.classList.add('is-blank'); box.append(el('span', 'lu__soon', '사진 준비 중')); } }
    return box;
  };

  /* ── 상태: 고른 분류(null = 전체), 고른 장비 ── */
  let group = null, pick = null;
  const listed = () => devices.filter((d) => !group || d.group === group);
  const chips = [];
  if (groups.length > 1) {
    for (const g of [{ id: null, name: '전체' }, ...groups]) {
      const n = g.id ? devices.filter((d) => d.group === g.id).length : devices.length;
      if (!n) continue;
      const b = el('button', 'lu__chip'); b.type = 'button'; b.append(g.name, el('span', 'lu__chipn', String(n)));
      b.addEventListener('click', () => setGroup(g.id));
      chips.push([g.id, b]); filters.append(b);
    }
  } else filters.hidden = true;

  const cards = new Map();
  const renderGrid = () => {
    grid.textContent = ''; cards.clear();
    for (const d of listed()) {
      const li = el('li'), b = el('button', 'lu__card'); b.type = 'button';
      const thumb = picture(d, 'lu__thumb');
      if (d.rep) thumb.append(el('span', 'lu__badge', '대표'));
      const meta = el('span', 'lu__meta'); meta.append(el('span', 'lu__cname', d.name));
      const gn = groupName(d.group); if (gn) meta.append(el('span', 'lu__cgroup', gn));
      b.append(thumb, meta);
      b.addEventListener('click', () => select(d.id, true));
      cards.set(d.id, b); li.append(b); grid.append(li);
    }
    countEl.textContent = `${listed().length}종`;
    markCards();
  };
  const markCards = () => { for (const [id, b] of cards) b.setAttribute('aria-pressed', String(id === pick)); };
  const markChips = () => { for (const [id, b] of chips) b.setAttribute('aria-pressed', String(id === group)); };

  const renderDetail = () => {
    detail.textContent = '';
    const d = devices.find((x) => x.id === pick);
    panel.classList.toggle('has-pick', Boolean(d));
    if (!d) return;
    const back = el('button', 'lu__dclose'); back.type = 'button'; back.setAttribute('aria-label', '상세 닫기');
    back.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg>';
    back.addEventListener('click', () => { const from = cards.get(pick); select(null); from?.focus({ preventScroll: true }); });
    const text = el('div', 'lu__dtext');
    const gn = groupName(d.group); if (gn || d.rep) { const tags = el('p', 'lu__dtags'); if (d.rep) tags.append(el('span', 'lu__badge', '대표')); if (gn) tags.append(el('span', 'lu__dgroup', gn)); text.append(tags); }
    text.append(el('h3', 'lu__dname', d.name));
    if (d.summary) text.append(el('p', 'lu__dsum', d.summary));
    if (d.specs?.length) { const dl = el('dl', 'lu__specs'); for (const [k, v] of d.specs) { const row = el('div'); row.append(el('dt', '', k), el('dd', '', v)); dl.append(row); } text.append(dl); }
    else text.append(el('p', 'lu__none', '상세 사양은 준비 중입니다.'));
    const actions = el('p', 'lu__actions'), ask = el('button', 'lu__ask'); ask.type = 'button'; ask.append(el('span', '', '이 장비로 문의'));
    ask.addEventListener('click', () => { const from = opener; hide(false); inquiry?.show(from, { service: 'BIT', line: `[문의 장비] ${d.name}` }); });
    actions.append(ask); text.append(actions);
    detail.append(back, picture(d, 'lu__dimg'), text);
  };

  /** 장비를 고른다. byUser: 카드를 눌러서 고른 경우(좁은 화면에서는 상세로 초점을 옮긴다) */
  const select = (id, byUser = false) => {
    pick = id; markCards(); renderDetail();
    if (byUser && id && !wide.matches) detail.focus({ preventScroll: true });
  };
  const setGroup = (id) => {
    group = id; markChips(); renderGrid();
    if (!listed().some((d) => d.id === pick)) select(wide.matches ? listed()[0]?.id ?? null : null); else markCards();
    sheet.scrollTop = Math.min(sheet.scrollTop, filters.offsetTop);
  };
  wide.addEventListener?.('change', () => { if (wide.matches && !pick) select(listed()[0]?.id ?? null); });

  /* ── 열고 닫기 ── */
  let open = false, covering = false, opener = null, hideTimer = 0, coverTimer = 0;
  const setHash = (on) => { try { const u = new URL(window.location.href); u.hash = on ? 'lineup' : ''; window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash); } catch { /* 주소를 바꿀 수 없으면 그대로 둔다 */ } };
  const show = (from) => {
    if (open) return;
    open = true; opener = from || document.activeElement; clearTimeout(hideTimer);
    if (!pick && wide.matches) select(listed()[0]?.id ?? null);
    panel.hidden = false; document.documentElement.classList.add('lu-open');
    if (stage) { stage.inert = true; stage.setAttribute('aria-hidden', 'true'); }
    setHash(true);
    requestAnimationFrame(() => { panel.classList.add('is-open'); sheet.scrollTop = 0; sheet.focus({ preventScroll: true }); });
    coverTimer = setTimeout(() => { covering = true; }, 360);
  };
  const hide = (refocus = true) => {
    if (!open) return;
    open = false; covering = false; clearTimeout(coverTimer);
    panel.classList.remove('is-open'); document.documentElement.classList.remove('lu-open');
    if (stage) { stage.inert = false; stage.removeAttribute('aria-hidden'); }
    setHash(false);
    if (!wide.matches) select(null);
    hideTimer = setTimeout(() => { panel.hidden = true; }, 320);
    if (refocus && opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
  };
  openers.forEach((b) => b.addEventListener('click', () => show(b)));
  close.addEventListener('click', () => hide());
  dshade.addEventListener('click', () => select(null));
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); if (pick && !wide.matches) { const from = cards.get(pick); select(null); from?.focus({ preventScroll: true }); } else hide(); return; }
    if (e.key !== 'Tab') return;                                                            // 초점은 이 화면 안에서만 돈다(좁은 화면에서 상세가 올라와 있으면 상세 안에서만)
    const scope = pick && !wide.matches ? detail : panel;
    const items = [...scope.querySelectorAll('button:not([disabled]), a[href]')].filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === first || at === sheet || at === detail)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  });
  window.addEventListener('hashchange', () => { if (window.location.hash === '#lineup') show(); });

  markChips(); renderGrid();
  if (window.location.hash === '#lineup') show(openers[0]);                                // 주소로 바로 연 경우(main.js 가 같은 조건으로 BIT 장면에 선다)

  return { get open() { return open; }, get covering() { return covering; }, show, hide, devices, groups };
}
