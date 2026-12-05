
let _qBody, _qReply, _qEdit;

// Inline font-size styles so selected sizes are retained in saved HTML,
// same approach as the Announcements editor.
let _cplSizeStyle;
function _ensureSizeStyle() {
  if (_cplSizeStyle || !window.Quill) return;
  _cplSizeStyle = Quill.import('attributors/style/size');
  _cplSizeStyle.whitelist = ['13px', '15px', '17px', '20px', '24px', '30px'];
  Quill.register(_cplSizeStyle, true);
}

function _buildSizeSelect(quill, toolbar) {
  const sel = document.createElement('select');
  sel.className = 'cpl-font-size-select';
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
      sel.value = _cplSizeStyle.whitelist.includes(current) ? current : '15px';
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

function _initQ(varRef, taId, placeholder, val, opts) {
  const ta = document.getElementById(taId);
  if (!ta || !window.Quill) return;
  if (!varRef.q) {
    _ensureSizeStyle();
    const d = document.createElement('div');
    ta.parentNode.insertBefore(d, ta);
    ta.style.display = 'none';
    const toolbarItems = [['bold', 'italic'], [{ color: [] }]];
    if (opts && opts.image) toolbarItems.push(['image']);
    varRef.q = new Quill(d, { theme: 'snow', modules: { toolbar: { container: toolbarItems } }, placeholder });
    varRef.q.on('text-change', () => { ta.value = varRef.q.root.innerHTML; });

    const toolbarEl = varRef.q.getModule('toolbar').container;
    toolbarEl.classList.add('cpl-editor-toolbar');
    _buildSizeSelect(varRef.q, toolbarEl);

    if (opts && opts.image) {
      // The actual upload needs supabase, which this generic helper doesn't have —
      // complaints.js listens for this event and does the upload + insertEmbed.
      varRef.q.getModule('toolbar').addHandler('image', () => {
        window.dispatchEvent(new CustomEvent('cpl-insert-image-request', { detail: { taId } }));
      });
      const btn = toolbarEl.querySelector('.ql-image');
      if (btn) { btn.title = 'Insert image'; btn.setAttribute('aria-label', 'Insert image'); }
    }
  }
  varRef.q.root.innerHTML = val || '';
  ta.value = val || '';
}

window._initQuillBody  = (v) => _initQ(_qBody  = _qBody  || {}, 'complaintBody',  'Please describe the issue in detail…', v, {image:true});
window._initQuillReply = (v) => _initQ(_qReply = _qReply || {}, 'adminResponse',  'Type your reply…', v, {image:true});
window._initQuillEdit  = (v) => _initQ(_qEdit  = _qEdit  || {}, 'editMsgText',    'Edit your message…', v, {image:true});

window._getQuill = (taId) => {
  if (taId === 'complaintBody') return _qBody && _qBody.q;
  if (taId === 'adminResponse') return _qReply && _qReply.q;
  if (taId === 'editMsgText') return _qEdit && _qEdit.q;
  return null;
};
