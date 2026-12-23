/**
 * LIVEBUS 도입 문의 양식 — 서비스 화면 위에 열리는 패널(index.html 의 #inquiry-panel).
 *
 * - 열기: [data-inquiry-open] 버튼(위쪽의 '도입 문의', 마지막 장면의 '도입 문의하기'). 닫기: 닫기 버튼, 바깥 영역, Esc.
 *   장비 라인업의 '이 장비로 문의'는 show(버튼, { service, line }) 으로 연다: 관심 서비스와 문의 내용의 첫 줄(장비 이름)이 채워진 채로 열린다.
 *   열려 있는 동안 뒤의 화면은 조작되지 않고(inert) 장면도 넘어가지 않는다(main.js 가 open 을 본다). 닫으면 열었던 버튼으로 초점이 돌아간다.
 * - 입력 확인: 보내기를 누를 때 전체를, 칸을 떠날 때 그 칸을 확인한다. 오류는 해당 칸 바로 아래에 적는다.
 * - 전송: inquiry.config.js 에 수신 주소와 동의 문구가 모두 있을 때만 POST(JSON)로 보낸다. 입력값을 주소(URL)에 싣지 않는다.
 * - 상태: 서버가 2xx 로 응답한 경우에만 '접수 완료'를 보인다. 실패하면 입력값을 그대로 두고 다시 보낼 수 있다.
 * - 중복 방지: 보내는 동안과 접수된 뒤에는 다시 보내지지 않는다. 같은 문의에는 같은 requestId 가 붙는다.
 */
import { INQUIRY, isConfigured } from './inquiry.config.js';

export function setupInquiry() {
  const panel = document.querySelector('#inquiry-panel');
  if (!panel) return { open: false, show() {}, hide() {} };
  const sheet = panel.querySelector('.inq__sheet'), stage = document.querySelector('.stage');
  const form = panel.querySelector('#inquiry');
  const statusBox = form.querySelector('[data-status]');
  const submit = form.querySelector('.submit');
  const submitLabel = form.querySelector('[data-submit-label]');
  const done = panel.querySelector('[data-done]');
  const consentBox = form.querySelector('[data-consent]');
  const counter = form.querySelector('[data-count]');
  const SUBMIT_TEXT = submitLabel.textContent;

  /* ── 열고 닫기 ── */
  let open = false, opener = null, hideTimer = 0;
  const show = (from, fill) => {
    if (fill) preset(fill);
    if (open) return;
    open = true; opener = from || document.activeElement; clearTimeout(hideTimer);
    panel.hidden = false; document.documentElement.classList.add('inq-open');
    if (stage) { stage.inert = true; stage.setAttribute('aria-hidden', 'true'); }
    requestAnimationFrame(() => { panel.classList.add('is-open'); sheet.scrollTop = 0; sheet.focus({ preventScroll: true }); });
  };
  const hide = () => {
    if (!open) return;
    open = false; panel.classList.remove('is-open'); document.documentElement.classList.remove('inq-open');
    if (stage) { stage.inert = false; stage.removeAttribute('aria-hidden'); }
    hideTimer = setTimeout(() => { panel.hidden = true; }, 320);
    if (opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
  };
  document.querySelectorAll('[data-inquiry-open]').forEach((b) => b.addEventListener('click', () => show(b)));
  panel.querySelectorAll('[data-inq-close]').forEach((b) => b.addEventListener('click', hide));
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); hide(); return; }
    if (e.key !== 'Tab') return;                                                            // 초점은 패널 안에서만 돈다
    const items = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex="0"]')].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ── 개인정보 수집·이용 동의: 확정 문구가 있을 때만 그린다 ── */
  const privacy = INQUIRY.privacy;
  if (privacy) {
    const rows = [['수집 항목', privacy.items], ['수집·이용 목적', privacy.purpose], ['보유·이용 기간', privacy.retention], ['동의 거부 권리', privacy.refusal]].filter(([, v]) => v);
    const title = document.createElement('p'); title.className = 'field__label'; title.id = 'l-consent';
    title.append('개인정보 수집·이용 동의 '); const tag = document.createElement('span'); tag.className = 'tag tag--req'; tag.textContent = '필수'; title.append(tag);
    const dl = document.createElement('dl'); dl.className = 'consent__terms';
    for (const [k, v] of rows) { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; d.append(dt, dd); dl.append(d); }
    const label = document.createElement('label'); label.className = 'check';
    const input = document.createElement('input'); input.type = 'checkbox'; input.name = 'consent'; input.id = 'f-consent'; input.required = true; input.setAttribute('aria-describedby', 'e-consent');
    const text = document.createElement('span'); text.textContent = '개인정보 수집·이용에 동의합니다.';
    label.append(input, text);
    const err = document.createElement('p'); err.className = 'field__error'; err.id = 'e-consent'; err.hidden = true;
    consentBox.append(title, dl, label);
    if (privacy.policyUrl) { const a = document.createElement('a'); a.className = 'consent__link'; a.href = privacy.policyUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '개인정보처리방침 보기'; consentBox.append(a); }
    consentBox.append(err);
    consentBox.hidden = false;
  }
  form.querySelector('[data-unconfigured]').hidden = isConfigured();

  /* ── 입력 확인 ── */
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE = /^\+?[0-9][0-9\s\-()]{6,18}[0-9]$/;
  const value = (name) => (form.elements[name]?.value ?? '').trim();
  const rules = {
    organization: () => (value('organization') ? '' : '기관·기업명을 입력해 주세요.'),
    name: () => (value('name') ? '' : '담당자명을 입력해 주세요.'),
    email: () => { const v = value('email'); return !v ? '이메일을 입력해 주세요.' : EMAIL.test(v) ? '' : '이메일 주소 형식을 확인해 주세요. 예: name@example.com'; },
    phone: () => { const v = value('phone'); return !v || PHONE.test(v) ? '' : '연락처는 숫자와 하이픈(-)으로 입력해 주세요. 예: 02-1234-5678'; },
    message: () => (value('message') ? '' : '문의 내용을 입력해 주세요.'),
    consent: () => { const c = form.elements.consent; return !c || c.checked ? '' : '개인정보 수집·이용에 동의해 주세요.'; },
  };
  const mark = (name, message) => {
    const field = form.querySelector(`[data-field="${name}"]`), err = form.querySelector(`#e-${name}`), input = form.elements[name];
    if (!field || !err) return;
    field.classList.toggle('is-invalid', Boolean(message));
    err.textContent = message; err.hidden = !message;
    if (input && input.setAttribute) { if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
  };
  const check = (name) => { const message = rules[name](); mark(name, message); return !message; };
  for (const name of Object.keys(rules)) {
    const input = form.elements[name];
    if (!input || !input.addEventListener) continue;
    input.addEventListener('blur', () => { if (open) check(name); });
    input.addEventListener(name === 'consent' ? 'change' : 'input', () => { if (form.querySelector(`[data-field="${name}"]`)?.classList.contains('is-invalid')) check(name); });
  }
  const message = form.elements.message;
  const count = () => { counter.textContent = `${message.value.length} / ${message.maxLength}`; };
  message.addEventListener('input', count); count();
  /* 내용을 채워서 여는 경우(장비 라인업의 '이 장비로 문의'): 관심 서비스는 고른 것이 없을 때만 고르고, 문의 내용에는 맨 위에 한 줄을 넣는다.
     사용자가 쓴 글은 지우지 않는다. 앞서 넣었던 줄이 맨 위에 그대로 있으면 새 줄로 바꾼다 */
  let autoLine = '';
  const preset = ({ service, line } = {}) => {
    if (sent) return;
    const radios = form.elements.service;
    if (service && radios && !radios.value) { const r = [...radios].find((x) => x.value === service); if (r) r.checked = true; }
    if (!line) return;
    let text = message.value;
    if (autoLine && text.startsWith(autoLine)) text = text.slice(autoLine.length).replace(/^\n/, '');
    message.value = `${line}\n${text}`.slice(0, message.maxLength); autoLine = line; count();
    if (form.querySelector('[data-field="message"]')?.classList.contains('is-invalid')) check('message');
  };

  /* ── 상태 표시와 전송 ── */
  const setStatus = (text, kind = 'error') => { statusBox.textContent = text; statusBox.dataset.kind = kind; statusBox.hidden = !text; if (text) statusBox.focus({ preventScroll: false }); };
  let sending = false, sent = false;
  const requestId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;   // 같은 문의를 다시 보내도 서버가 한 건으로 볼 수 있게 하는 값
  const setSending = (on) => { sending = on; submit.disabled = on; form.setAttribute('aria-busy', String(on)); submitLabel.textContent = on ? '보내는 중…' : SUBMIT_TEXT; };
  /** 서버로 보내는 내용. 주소(URL)에는 아무것도 싣지 않는다 */
  const buildPayload = () => ({
    requestId,
    organization: value('organization'), name: value('name'), email: value('email'), phone: value('phone'),
    service: value('service') || null, message: value('message'),
    consent: Boolean(form.elements.consent?.checked), consentVersion: INQUIRY.privacy?.version ?? null,
    submittedAt: new Date().toISOString(), source: 'livebus-contact',
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending || sent) return;                      // 중복 전송 방지
    setStatus('');
    const invalid = Object.keys(rules).filter((name) => !check(name));
    if (invalid.length) { form.elements[invalid[0]]?.focus?.(); return; }
    if (!isConfigured()) {
      setStatus('아직 문의를 접수할 수 없습니다. 전송 연결이 설정되지 않아 내용이 전송되지 않았습니다. 입력하신 내용은 이 화면에 그대로 남아 있습니다.', 'blocked');
      return;
    }
    setSending(true);
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), INQUIRY.timeout || 15000);
    try {
      const res = await fetch(INQUIRY.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...INQUIRY.headers },
        body: JSON.stringify(buildPayload()), signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sent = true;                                    // 서버가 접수를 확인한 경우에만
      form.hidden = true; done.hidden = false; done.focus();
      form.reset(); count();
    } catch (err) {
      console.warn('[inquiry] 전송 실패', err?.message || err);
      setStatus(err?.name === 'AbortError'
        ? '응답이 늦어 전송을 마치지 못했습니다. 잠시 뒤 다시 보내 주세요. 입력하신 내용은 그대로 남아 있습니다.'
        : '문의를 보내지 못했습니다. 네트워크 상태를 확인한 뒤 다시 보내 주세요. 입력하신 내용은 그대로 남아 있습니다.');
    } finally {
      clearTimeout(timer);
      setSending(false);
    }
  });

  return { get open() { return open; }, show, hide, buildPayload };
}
