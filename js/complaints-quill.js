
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

// Inline image-width control (slider + reset), same approach and behavior
// as the Announcements editor's image resize feature: click an inserted
// image to select it, drag the slider to set its width as an inline
// attribute on the <img> (Quill's built-in image blot already supports
// width/height/alt, so no custom blot registration is needed), Reset
// clears it back to natural size.
const _imageControls = {};

function _buildImageSizeControl(quill, toolbar, taId) {
  const control = document.createElement('div');
  control.className = 'cpl-image-size-control';

  const label = document.createElement('span');
  label.className = 'cpl-image-size-label';
  label.textContent = 'Image width';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '80';
  slider.max = '600';
  slider.step = '10';
  slider.value = '300';
  slider.className = 'cpl-image-size-slider';
  slider.setAttribute('aria-label', 'Adjust selected image width');

  const valueEl = document.createElement('span');
  valueEl.className = 'cpl-image-size-value';
  valueEl.textContent = '300 px';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'cpl-image-size-reset';
  resetBtn.textContent = 'Reset';
  resetBtn.title = 'Restore the original image size';

  control.appendChild(label);
  control.appendChild(slider);
  control.appendChild(valueEl);
  control.appendChild(resetBtn);
  toolbar.appendChild(control);

  let selectedIndex = null;

  function getImageAtIndex(index) {
    if (!Number.isInteger(index) || index < 0) return null;
    const [blot] = quill.getLeaf(index);
    return blot && blot.domNode && blot.domNode.tagName === 'IMG' ? blot.domNode : null;
  }

  function selectImage(image) {
    if (!image || !quill.root.contains(image)) return;
    const blot = Quill.find(image);
    if (!blot) return;

    // A freshly-inserted image may not have finished loading yet, which would
    // measure its displayed width as 0. Re-run selection once it loads.
    if (image.tagName === 'IMG' && !image.complete) {
      image.addEventListener('load', () => selectImage(image), { once: true });
    }

    quill.root.querySelectorAll('img.cpl-image-resize-selected')
      .forEach(img => img.classList.remove('cpl-image-resize-selected'));

    selectedIndex = quill.getIndex(blot);
    image.classList.add('cpl-image-resize-selected');

    const editorStyle = window.getComputedStyle(quill.root);
    const paddingLeft = parseFloat(editorStyle.paddingLeft) || 0;
    const paddingRight = parseFloat(editorStyle.paddingRight) || 0;
    const availableWidth = Math.max(80, Math.floor(quill.root.clientWidth - paddingLeft - paddingRight));
    const displayedWidth = Math.round(image.getBoundingClientRect().width);
    const currentWidth = image.complete
      ? Math.min(availableWidth, Math.max(80, displayedWidth))
      : availableWidth;

    slider.min = String(Math.min(80, availableWidth));
    slider.max = String(availableWidth);
    slider.value = String(currentWidth);
    valueEl.textContent = currentWidth + ' px';
    control.classList.add('active');
  }

  function hideControl() {
    control.classList.remove('active');
    quill.root.querySelectorAll('img.cpl-image-resize-selected')
      .forEach(img => img.classList.remove('cpl-image-resize-selected'));
    selectedIndex = null;
  }

  quill.root.addEventListener('click', e => {
    const image = e.target.closest('img');
    if (image && quill.root.contains(image)) selectImage(image);
    else hideControl();
  });

  slider.addEventListener('input', () => {
    if (selectedIndex === null) return;
    const width = Number(slider.value);
    valueEl.textContent = width + ' px';
    quill.formatText(selectedIndex, 1, 'width', String(width), 'user');
    const updated = getImageAtIndex(selectedIndex);
    if (updated) updated.classList.add('cpl-image-resize-selected');
  });

  resetBtn.addEventListener('mousedown', e => e.preventDefault());
  resetBtn.addEventListener('click', () => {
    if (selectedIndex === null) return;
    quill.formatText(selectedIndex, 1, 'width', false, 'user');
    const updated = getImageAtIndex(selectedIndex);
    if (updated) {
      updated.classList.add('cpl-image-resize-selected');
      selectImage(updated);
    }
  });

  _imageControls[taId] = { selectImage, hideControl };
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
      _buildImageSizeControl(varRef.q, toolbarEl, taId);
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

// Called by complaints.js right after it inserts an uploaded image, so the
// image is immediately selected and the width slider appears — same flow
// as the Announcements editor.
window._cplSelectImage = (taId, imgEl) => {
  const ctrl = _imageControls[taId];
  if (ctrl) ctrl.selectImage(imgEl);
};
