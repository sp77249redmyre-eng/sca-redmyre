
let _qN, _qI;

// Inline font-size styles so selected sizes are retained in saved HTML —
// same approach as Announcements/Complaints editors. (2026-12-06 추가)
let _qSizeStyle;
function _ensureQuoteSizeStyle() {
  if (_qSizeStyle || !window.Quill) return;
  _qSizeStyle = Quill.import('attributors/style/size');
  _qSizeStyle.whitelist = ['13px', '15px', '17px', '20px', '24px', '30px'];
  Quill.register(_qSizeStyle, true);
}

function _buildQuoteSizeSelect(quill, toolbar) {
  const sel = document.createElement('select');
  sel.className = 'quote-font-size-select';
  sel.setAttribute('aria-label', 'Text size');
  sel.title = 'Text size';
  [['13px','13 px'],['15px','15 px'],['17px','17 px'],['20px','20 px'],['24px','24 px'],['30px','30 px']].forEach(([value,label]) => {
    const o = document.createElement('option');
    o.value = value; o.textContent = label;
    sel.appendChild(o);
  });
  sel.value = '15px';
  toolbar.insertBefore(sel, toolbar.firstChild);

  let lastRange = { index: 0, length: 0 };
  quill.on('selection-change', range => {
    if (range) {
      lastRange = range;
      const current = quill.getFormat(range).size;
      sel.value = _qSizeStyle.whitelist.includes(current) ? current : '15px';
    }
  });
  sel.addEventListener('pointerdown', () => {
    const r = quill.getSelection();
    if (r) lastRange = r;
  });
  sel.addEventListener('change', () => {
    const value = sel.value;
    const maxIndex = Math.max(0, quill.getLength() - 1);
    const index = Math.min(lastRange.index, maxIndex);
    const length = Math.min(lastRange.length, maxIndex - index);
    quill.focus();
    quill.setSelection(index, length, 'silent');
    if (length > 0) quill.formatText(index, length, 'size', value, 'user');
    else quill.format('size', value, 'user');
    quill.setSelection(index + length, 0, 'silent');
    lastRange = { index: index + length, length: 0 };
  });
}

window._initQuill = function(notes, note){
  const notesTA = document.getElementById('quoteNotes');
  const intTA = document.getElementById('quoteInternalNote');
  if(!_qN){
    _ensureQuoteSizeStyle();
    const nd = document.createElement('div'); nd.id='_qNDiv'; notesTA.parentNode.insertBefore(nd, notesTA); notesTA.style.display='none';
    const id = document.createElement('div'); id.id='_qIDiv'; intTA.parentNode.insertBefore(id, intTA); intTA.style.display='none';
    _qN = new Quill('#_qNDiv',{theme:'snow',modules:{toolbar:[['bold','italic',{color:[]}]]},placeholder:'Brief description visible to voters…'});
    _qI = new Quill('#_qIDiv',{theme:'snow',modules:{toolbar:[['bold','italic',{color:[]}]]},placeholder:'Private notes for committee...'});
    _qN.on('text-change',()=>{ notesTA.value=_qN.root.innerHTML; });
    _qI.on('text-change',()=>{ intTA.value=_qI.root.innerHTML; });

    // 글자 크기 드롭다운 추가 (2026-12-06) — 이미지 삽입은 저장 방식(비공개 버킷 서명URL 1시간 만료)
    // 확인 필요해서 별도 확인 후 진행, 이번엔 글자 크기만 우선 추가.
    _buildQuoteSizeSelect(_qN, _qN.getModule('toolbar').container);
    _buildQuoteSizeSelect(_qI, _qI.getModule('toolbar').container);
  }
  _qN.root.innerHTML = window.sanitizeNoteHtml(notes || '');
  _qI.root.innerHTML = window.sanitizeNoteHtml(note || '');
};
