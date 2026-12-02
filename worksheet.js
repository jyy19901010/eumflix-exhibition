/* ===== 활동지 =====
   도장 10개를 다 모은 학생이 학번·이름과 함께 감상문·서답형 퀴즈를 써서 구글 시트 '활동지' 탭으로 보내요.
   쓰던 내용은 이 기기에 임시 저장돼서, 창을 닫았다 열어도 남아 있어요.
   문항은 config.js의 worksheet에서 바꿔요. */
const WS = (function () {
  const C = CFG.worksheet || {};
  const FIELDS = (C.fields || []).map((f, i) => Object.assign({ type: 'long', min: 0, max: 500, hint: '', group: '' }, f, { key: 'f' + i }))
    .filter(f => String(f.label || '').trim());
  const ON = !!(CFG.guestbookUrl && FIELDS.length);
  let sending = false;

  function draft() { return store.get('pae-ws-draft', {}) || {} }
  function saveDraft(d) { store.set('pae-ws-draft', d) }

  function open() {
    if (!ON) return;
    QZ.key = null; QZ.open = false;
    const d = draft(), sent = store.get('pae-ws-sent', null);
    qzBody.innerHTML = '';
    qzBody.appendChild(el('div', 'qz-kicker', '음플릭스 온라인 전시'));
    qzBody.appendChild(el('h2', null, C.title || '감상 활동지'));
    if (C.intro) qzBody.appendChild(el('p', 'qz-sub', C.intro));
    if (sent) qzBody.appendChild(el('p', 'ws-note', `${new Date(sent.date).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}에 이미 냈어요. 고쳐서 다시 내면 새로 낸 것도 선생님께 같이 가요.`));

    const form = el('form', 'ws-form'); form.noValidate = true;
    const who = el('div', 'ws-who');
    const mk = (id, label, ph, max) => {
      const w = el('label', 'ws-f'); w.appendChild(el('span', 'ws-l', label));
      const i = document.createElement('input'); i.id = id; i.maxLength = max; i.placeholder = ph; i.autocomplete = 'off'; i.value = d[id] || store.get('pae-' + id, '') || '';
      w.appendChild(i); who.appendChild(w); return i
    };
    const sid = mk('ws-sid', '학번', '예) 10203', 10), sname = mk('ws-name', '이름', '이름', 10);
    form.appendChild(who);

    const inputs = [];
    let curGroup = null;
    FIELDS.forEach((f, n) => {
      if (f.group && f.group !== curGroup) { curGroup = f.group; form.appendChild(el('h3', 'ws-g', f.group)) }
      const w = el('label', 'ws-f');
      w.appendChild(el('span', 'ws-l', `${n + 1}. ${f.label}`));
      const box = f.type === 'short' ? document.createElement('input') : document.createElement('textarea');
      if (f.type !== 'short') { box.rows = 4; box.className = 'qz-ta' }
      box.maxLength = f.max || 500; box.placeholder = f.hint || ''; box.value = d[f.key] || '';
      const cnt = el('div', 'qz-cnt', ''); const upd = () => { cnt.textContent = `${box.value.length}/${box.maxLength}` + (f.min ? ` · ${f.min}자 이상` : '') }; upd();
      box.addEventListener('input', () => { upd(); const dd = draft(); dd[f.key] = box.value; saveDraft(dd) });
      w.appendChild(box); w.appendChild(cnt); form.appendChild(w); inputs.push({ f, box });
    });
    [sid, sname].forEach(i => i.addEventListener('input', () => { const dd = draft(); dd[i.id] = i.value; saveDraft(dd) }));

    const msg = el('p', 'qz-fb no', ''); form.appendChild(msg);
    const row = el('div', 'qz-row'); const go = el('button', 'qz-main', sent ? '다시 내기' : '선생님께 내기'); go.type = 'submit';
    const bk = el('button', 'qz-ghost', '나중에 쓸게요'); bk.type = 'button'; bk.onclick = closeQuiz; row.append(go, bk); form.appendChild(row);
    form.onsubmit = e => {
      e.preventDefault(); if (sending) return;
      const s = sid.value.trim(), nm = sname.value.trim();
      if (!s) { msg.textContent = '학번을 써 주세요.'; sid.focus(); return }
      if (!nm) { msg.textContent = '이름을 써 주세요.'; sname.focus(); return }
      for (const { f, box } of inputs) {
        const v = box.value.trim();
        if (v.length < (f.min || 0)) { msg.textContent = f.min > 1 ? `${f.label.slice(0, 20)}… — ${f.min}자 이상 써 주세요.` : `${f.label.slice(0, 20)}… — 답을 써 주세요.`; box.focus(); return }
      }
      sending = true; go.disabled = true; msg.className = 'qz-fb'; msg.textContent = '보내는 중…';
      const body = { kind: 'ws', sid: s, name: nm, nick: myName || nickOf(myA, myB), seen: seen.size, quiz: store.get('pae-quiz-best', null), dev: devId,
        answers: inputs.map(({ f, box }) => ({ label: f.label, v: box.value.trim() })) };
      fetch(CFG.guestbookUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
        .then(r => r.json()).then(r => {
          if (r && r.ok) { store.set('pae-ws-sid', s); store.set('pae-ws-name', nm); store.set('pae-ws-sent', { date: Date.now() }); done() }
          else { msg.className = 'qz-fb no'; msg.textContent = (r && r.msg) || '보내지 못했어요. 잠시 뒤에 다시 해 주세요.' }
        }).catch(() => { msg.className = 'qz-fb no'; msg.textContent = '인터넷 연결을 확인하고 다시 내 주세요. 쓴 내용은 그대로 남아 있어요.' })
        .finally(() => { sending = false; go.disabled = false });
    };
    qzBody.appendChild(form); qzEl.hidden = false; qzEl.querySelector('.qz-card').scrollTop = 0;
    (sid.value ? (inputs[0] && inputs[0].box) : sid)?.focus();
  }

  function done() {
    qzBody.innerHTML = '';
    qzBody.appendChild(el('div', 'qz-badge', '📮'));
    qzBody.appendChild(el('h2', null, '활동지를 냈어요!'));
    qzBody.appendChild(el('p', 'qz-sub', '선생님께 잘 전달됐어요. 고치고 싶으면 다시 열어서 내도 돼요.'));
    const row = el('div', 'qz-row');
    const ed = el('button', 'qz-ghost', '활동지 다시 보기'); ed.type = 'button'; ed.onclick = open;
    const bk = el('button', 'qz-main', '전시실로 돌아가기'); bk.type = 'button'; bk.onclick = closeQuiz;
    row.append(ed, bk); qzBody.appendChild(row); qzEl.hidden = false
  }

  /* 버튼 하나 만들어 주기 (도장판·퀴즈 결과 화면에서 씀) */
  function button(cls, before) {
    if (!ON) return null;
    const b = el('button', cls || 'qz-main', store.get('pae-ws-sent', null) ? '📝 활동지 (낸 것 고치기)' : '📝 활동지 쓰기'); b.type = 'button';
    b.onclick = () => { if (before) before(); open() }; return b
  }
  return { on: ON, open, button }
})();
