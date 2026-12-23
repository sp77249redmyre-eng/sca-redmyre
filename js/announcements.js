import { initLayout } from '/js/layout.js';
const ctx = await initLayout();
if (!ctx) throw new Error('Layout init failed');
const { supabase, user, role, name } = ctx;

const annContentField = document.getElementById('annContent');
// Use inline font-size styles so selected sizes are retained in saved and emailed HTML.
const AnnSizeStyle = Quill.import('attributors/style/size');
AnnSizeStyle.whitelist = ['12px', '14px', '16px', '20px', '24px', '30px'];
Quill.register(AnnSizeStyle, true);

// Persist image purpose and original pixel width inside the announcement HTML.
const AnnParchment = Quill.import('parchment');
const AnnImagePurposeFormat = new AnnParchment.Attributor(
  'annImagePurpose',
  'data-ann-image-purpose',
  { scope: AnnParchment.Scope.INLINE, whitelist: ['notice', 'regular'] }
);
const AnnImageOriginalWidthFormat = new AnnParchment.Attributor(
  'annImageOriginalWidth',
  'data-ann-original-width',
  { scope: AnnParchment.Scope.INLINE }
);
Quill.register(AnnImagePurposeFormat, true);
Quill.register(AnnImageOriginalWidthFormat, true);

const annContentQuill = new Quill('#annContentEditor', {
  theme: 'snow',
  modules: {
    toolbar: {
      container: [
        ['bold', 'italic'],
        [{ color: [] }],
        ['image']
      ]
    }
  },
  placeholder: 'Write your announcement here…'
});

// Quill creates its toolbar as a sibling of #annContentEditor.
// Get the real toolbar from the Quill module rather than querying inside the editor.
const annToolbar = annContentQuill.getModule('toolbar').container;
annToolbar.classList.add('ann-editor-toolbar');

// One reliable native font-size selector: 12px–30px.
const annFontSize = document.createElement('select');
annFontSize.className = 'ann-font-size-select';
annFontSize.setAttribute('aria-label', 'Text size');
annFontSize.title = 'Text size';
[
  ['12px', '12 px'],
  ['14px', '14 px'],
  ['16px', '16 px'],
  ['20px', '20 px'],
  ['24px', '24 px'],
  ['30px', '30 px']
].forEach(([value, label]) => {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  annFontSize.appendChild(option);
});
annFontSize.value = '14px';
annToolbar.insertBefore(annFontSize, annToolbar.firstChild);

let annLastRange = { index: 0, length: 0 };
annContentQuill.on('selection-change', range => {
  if (range) {
    annLastRange = range;
    const currentSize = annContentQuill.getFormat(range).size;
    annFontSize.value = AnnSizeStyle.whitelist.includes(currentSize) ? currentSize : '14px';
  }
});
annFontSize.addEventListener('pointerdown', () => {
  const range = annContentQuill.getSelection();
  if (range) annLastRange = range;
});
annFontSize.addEventListener('change', () => {
  const value = annFontSize.value;
  const maxIndex = Math.max(0, annContentQuill.getLength() - 1);
  const index = Math.min(annLastRange.index, maxIndex);
  const length = Math.min(annLastRange.length, maxIndex - index);
  annContentQuill.focus();
  annContentQuill.setSelection(index, length, 'silent');
  if (length > 0) {
    annContentQuill.formatText(index, length, 'size', value, 'user');
  } else {
    annContentQuill.format('size', value, 'user');
  }
  annContentQuill.setSelection(index + length, 0, 'silent');
  annLastRange = { index: index + length, length: 0 };
});

// Emoji picker: 50 common Unicode emoji, inserted at the saved cursor position.
const emojiButton = document.createElement('button');
emojiButton.type = 'button';
emojiButton.className = 'ann-emoji-toolbar-btn';
emojiButton.textContent = '😀';
emojiButton.setAttribute('aria-label', 'Insert emoji');
emojiButton.title = 'Insert emoji';
const emojiPicker = document.createElement('div');
emojiPicker.className = 'ann-emoji-picker';
emojiPicker.setAttribute('role', 'group');
emojiPicker.setAttribute('aria-label', 'Choose an emoji');
const commonEmoji = [
  '😀','😃','😄','😁','😊','🙂','😉','😍','🤝','👍',
  '🙏','👏','🎉','🎄','🎁','🎈','❤️','💙','⚠️','🚨',
  '📢','📌','📅','🕒','🔔','🔧','🛠️','🧹','🚗','🅿️',
  '🏢','🏠','💧','🔥','❄️','✅','❌','ℹ️','📎','📷',
  '📄','⭐','🌟','☀️','🌧️','🌿','🍀','💡','🔑','🚪'
];
commonEmoji.forEach(emoji => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = emoji;
  button.setAttribute('aria-label', `Insert ${emoji}`);
  button.title = emoji;
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    const maxIndex = Math.max(0, annContentQuill.getLength() - 1);
    const index = Math.min(annLastRange.index, maxIndex);
    const length = Math.min(annLastRange.length, maxIndex - index);
    annContentQuill.focus();
    if (length > 0) annContentQuill.deleteText(index, length, 'user');
    annContentQuill.insertText(index, emoji, 'user');
    const nextIndex = index + emoji.length;
    annContentQuill.setSelection(nextIndex, 0, 'silent');
    annLastRange = { index: nextIndex, length: 0 };
    emojiPicker.classList.remove('open');
  });
  emojiPicker.appendChild(button);
});
emojiButton.addEventListener('mousedown', event => event.preventDefault());
emojiButton.addEventListener('click', () => emojiPicker.classList.toggle('open'));
annToolbar.appendChild(emojiButton);
annToolbar.appendChild(emojiPicker);

const annImageInput = document.createElement('input');
annImageInput.type = 'file';
annImageInput.accept = 'image/jpeg,image/png,image/gif';
annImageInput.style.display = 'none';
annImageInput.setAttribute('aria-label', 'Choose an image for the announcement');
document.body.appendChild(annImageInput);

const annImageExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif'
};
const ANN_INLINE_IMAGE_MAX_SIZE = 10 * 1024 * 1024;

const annImagePurposeOverlay = document.createElement('div');
annImagePurposeOverlay.className = 'ann-html-overlay';
annImagePurposeOverlay.innerHTML = `
  <div class="ann-html-overlay-card" role="dialog" aria-modal="true" aria-labelledby="annImagePurposeTitle" style="width:480px;max-width:92vw;">
    <div class="ann-html-overlay-title" id="annImagePurposeTitle">Choose Image Type</div>
    <p style="margin:0 0 16px;color:#475569;font-size:13px;line-height:1.5;">Choose how this image should be displayed in the announcement.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <button type="button" data-ann-image-purpose="notice" style="flex:1;min-width:170px;padding:13px 12px;border:1px solid #93c5fd;border-radius:8px;background:#eff6ff;color:#1d4ed8;cursor:pointer;text-align:left;">
        <strong style="display:block;font-size:13px;">Notice Image</strong>
        <span style="display:block;margin-top:4px;font-size:11px;font-weight:500;">Fit to announcement width</span>
      </button>
      <button type="button" data-ann-image-purpose="regular" style="flex:1;min-width:170px;padding:13px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;cursor:pointer;text-align:left;">
        <strong style="display:block;font-size:13px;">Regular Image</strong>
        <span style="display:block;margin-top:4px;font-size:11px;font-weight:500;">Keep original size</span>
      </button>
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:14px;">
      <button type="button" data-ann-image-cancel style="padding:7px 13px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#475569;cursor:pointer;">Cancel</button>
    </div>
  </div>
`;
document.body.appendChild(annImagePurposeOverlay);

let annImagePurposeResolver = null;
let annImagePurposeAction = null;
let annPendingImagePurpose = null;

function annChooseImagePurpose() {
  return new Promise(resolve => {
    annImagePurposeResolver = resolve;
    annImagePurposeAction = 'paste';
    annImagePurposeOverlay.classList.add('open');
  });
}

function annShowImagePurposeForFile() {
  annImagePurposeResolver = null;
  annImagePurposeAction = 'file';
  annImagePurposeOverlay.classList.add('open');
}

function annResolveImagePurpose(purpose) {
  const action = annImagePurposeAction;
  const resolve = annImagePurposeResolver;
  annImagePurposeAction = null;
  annImagePurposeResolver = null;
  annImagePurposeOverlay.classList.remove('open');

  if (action === 'file') {
    if (!purpose) return;
    annPendingImagePurpose = purpose;
    annImageInput.click();
    return;
  }

  if (resolve) resolve(purpose);
}

annImagePurposeOverlay.querySelectorAll('[data-ann-image-purpose]').forEach(button => {
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    annResolveImagePurpose(button.dataset.annImagePurpose);
  });
});
annImagePurposeOverlay.querySelector('[data-ann-image-cancel]').addEventListener('click', () => {
  annResolveImagePurpose(null);
});
annImagePurposeOverlay.addEventListener('click', event => {
  if (event.target === annImagePurposeOverlay) annResolveImagePurpose(null);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && annImagePurposeOverlay.classList.contains('open')) {
    annResolveImagePurpose(null);
  }
});

let annImageUploadBusy = false;
let annSelectedImageIndex = null;

const annImageSizeControl = document.createElement('div');
annImageSizeControl.className = 'ann-image-size-control';

const annImageSizeLabel = document.createElement('span');
annImageSizeLabel.className = 'ann-image-size-label';
annImageSizeLabel.textContent = 'Width';

const annImagePurposeSelect = document.createElement('select');
annImagePurposeSelect.className = 'ann-image-purpose-select';
annImagePurposeSelect.setAttribute('aria-label', 'Selected image type');
annImagePurposeSelect.title = 'Image type';
[
  ['', 'Unclassified'],
  ['notice', 'Notice Image'],
  ['regular', 'Regular Image']
].forEach(([value, label]) => {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  annImagePurposeSelect.appendChild(option);
});

const annImageSizeSlider = document.createElement('input');
annImageSizeSlider.type = 'range';
annImageSizeSlider.min = '80';
annImageSizeSlider.max = '600';
annImageSizeSlider.step = '10';
annImageSizeSlider.value = '300';
annImageSizeSlider.className = 'ann-image-size-slider';
annImageSizeSlider.setAttribute('aria-label', 'Adjust selected image width');

const annImageSizeValue = document.createElement('span');
annImageSizeValue.className = 'ann-image-size-value';
annImageSizeValue.textContent = '300 px';

const annImageSizeReset = document.createElement('button');
annImageSizeReset.type = 'button';
annImageSizeReset.className = 'ann-image-size-reset';
annImageSizeReset.textContent = 'Reset';
annImageSizeReset.title = 'Restore the original image size';

annImageSizeControl.appendChild(annImageSizeLabel);
annImageSizeControl.appendChild(annImagePurposeSelect);
annImageSizeControl.appendChild(annImageSizeSlider);
annImageSizeControl.appendChild(annImageSizeValue);
annImageSizeControl.appendChild(annImageSizeReset);
annToolbar.appendChild(annImageSizeControl);

function annGetImageAtIndex(index) {
  if (!Number.isInteger(index) || index < 0) return null;
  const [blot] = annContentQuill.getLeaf(index);
  return blot && blot.domNode && blot.domNode.tagName === 'IMG'
    ? blot.domNode
    : null;
}

function annGetActiveNoticeWidth() {
  const activeNoticeBody = document.querySelector('.ann-main-card .ann-body');
  const activeNoticeWidth = activeNoticeBody?.clientWidth || 0;
  if (activeNoticeWidth > 0) return Math.round(activeNoticeWidth);

  const editorStyle = window.getComputedStyle(annContentQuill.root);
  const paddingLeft = parseFloat(editorStyle.paddingLeft) || 0;
  const paddingRight = parseFloat(editorStyle.paddingRight) || 0;
  return Math.max(
    80,
    Math.floor(annContentQuill.root.clientWidth - paddingLeft - paddingRight)
  );
}

function annSelectBodyImage(image) {
  if (!image || !annContentQuill.root.contains(image)) return;
  const blot = Quill.find(image);
  if (!blot) return;

  annContentQuill.root.querySelectorAll('img.ann-image-resize-selected')
    .forEach(img => img.classList.remove('ann-image-resize-selected'));

  annSelectedImageIndex = annContentQuill.getIndex(blot);
  image.classList.add('ann-image-resize-selected');

  const editorStyle = window.getComputedStyle(annContentQuill.root);
  const paddingLeft = parseFloat(editorStyle.paddingLeft) || 0;
  const paddingRight = parseFloat(editorStyle.paddingRight) || 0;
  const availableWidth = Math.max(
    80,
    Math.floor(annContentQuill.root.clientWidth - paddingLeft - paddingRight)
  );
  const displayedWidth = Math.round(image.getBoundingClientRect().width);
  const currentWidth = Math.min(availableWidth, Math.max(80, displayedWidth));

  annImageSizeSlider.min = String(Math.min(80, availableWidth));
  annImageSizeSlider.max = String(availableWidth);
  annImageSizeSlider.value = String(currentWidth);
  annImageSizeValue.textContent = currentWidth + ' px';
  // Quill stores inline image formats on the wrapping span, not always on the IMG node.
  const imagePurposeWrapper = image.closest('[data-ann-image-purpose]');
  const savedPurpose =
    imagePurposeWrapper?.getAttribute('data-ann-image-purpose') ||
    image.getAttribute('data-ann-image-purpose') ||
    '';
  annImagePurposeSelect.value = ['notice', 'regular'].includes(savedPurpose)
    ? savedPurpose
    : '';
  annImageSizeControl.classList.add('active');
}

function annHideImageSizeControl() {
  annImageSizeControl.classList.remove('active');
  annContentQuill.root.querySelectorAll('img.ann-image-resize-selected')
    .forEach(img => img.classList.remove('ann-image-resize-selected'));
  annSelectedImageIndex = null;
}

annContentQuill.root.addEventListener('click', event => {
  const image = event.target.closest('img');
  if (image && annContentQuill.root.contains(image)) {
    annSelectBodyImage(image);
  } else {
    annHideImageSizeControl();
  }
});

annImagePurposeSelect.style.cssText = 'height:26px;max-width:140px;padding:2px 6px;border:1px solid #bfdbfe;border-radius:5px;background:#fff;color:#183763;font:11px DM Sans,sans-serif;cursor:pointer;';
annImagePurposeSelect.addEventListener('change', () => {
  if (annSelectedImageIndex === null) return;

  const purpose = annImagePurposeSelect.value;
  annContentQuill.formatText(
    annSelectedImageIndex,
    1,
    'annImagePurpose',
    purpose || false,
    'user'
  );

  if (purpose === 'notice') {
    const noticeWidth = annGetActiveNoticeWidth();
    annContentQuill.formatText(
      annSelectedImageIndex,
      1,
      'width',
      String(noticeWidth),
      'user'
    );
  } else if (purpose === 'regular') {
    const image = annGetImageAtIndex(annSelectedImageIndex);
    const originalWidth = Number(
      image?.closest('[data-ann-original-width]')?.getAttribute('data-ann-original-width') ||
      image?.getAttribute('data-ann-original-width') ||
      0
    );
    if (originalWidth > 0) {
      annContentQuill.formatText(
        annSelectedImageIndex,
        1,
        'width',
        String(originalWidth),
        'user'
      );
    }
  }

  const updatedImage = annGetImageAtIndex(annSelectedImageIndex);
  if (updatedImage) annSelectBodyImage(updatedImage);
});

annImageSizeSlider.addEventListener('input', () => {
  if (annSelectedImageIndex === null) return;
  const width = Number(annImageSizeSlider.value);
  annImageSizeValue.textContent = width + ' px';

  annContentQuill.formatText(
    annSelectedImageIndex,
    1,
    'width',
    String(width),
    'user'
  );

  const updatedImage = annGetImageAtIndex(annSelectedImageIndex);
  if (updatedImage) {
    updatedImage.classList.add('ann-image-resize-selected');
  }
});

annImageSizeReset.addEventListener('mousedown', event => event.preventDefault());
annImageSizeReset.addEventListener('click', () => {
  if (annSelectedImageIndex === null) return;

  annContentQuill.formatText(
    annSelectedImageIndex,
    1,
    'width',
    false,
    'user'
  );

  const updatedImage = annGetImageAtIndex(annSelectedImageIndex);
  if (updatedImage) {
    updatedImage.classList.add('ann-image-resize-selected');
    annSelectBodyImage(updatedImage);
  }
});

function annGetImageNaturalWidth(file) {
  return new Promise(resolve => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    const finish = width => {
      URL.revokeObjectURL(objectUrl);
      resolve(Number(width) || 0);
    };
    image.onload = () => finish(image.naturalWidth);
    image.onerror = () => finish(0);
    image.src = objectUrl;
  });
}

async function annUploadBodyImage(file, purpose = 'regular') {
  const extension = annImageExtensions[file.type];
  if (!extension) {
    showToast('Please use a JPG, PNG or GIF image.', true);
    return;
  }
  if (file.size > ANN_INLINE_IMAGE_MAX_SIZE) {
    showToast('Inline images must be 10MB or smaller.', true);
    return;
  }
  if (annImageUploadBusy) {
    showToast('An image is already uploading. Please wait.', true);
    return;
  }

  annImageUploadBusy = true;
  const originalImageWidth = await annGetImageNaturalWidth(file);
  const imageButton = annToolbar.querySelector('.ql-image');
  if (imageButton) imageButton.disabled = true;

  try {
    const filePath = 'ann_inline_' + Date.now() + '_' +
      Math.random().toString(36).slice(2, 8) + '.' + extension;
    const { data: uploadedFile, error: uploadError } = await supabase
      .storage
      .from('announcements')
      .upload(filePath, file, {
        cacheControl: '31536000',
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: imageUrlData } = supabase
      .storage
      .from('announcements')
      .getPublicUrl(uploadedFile.path);

    if (!imageUrlData || !imageUrlData.publicUrl) {
      throw new Error('Could not create a public image URL.');
    }

    const selection = annContentQuill.getSelection() || annLastRange;
    const maxIndex = Math.max(0, annContentQuill.getLength() - 1);
    const insertIndex = Math.min(Math.max(0, selection.index || 0), maxIndex);
    const availableLength = Math.max(0, annContentQuill.getLength() - insertIndex - 1);
    const selectedLength = Math.min(
      Math.max(0, selection.length || 0),
      availableLength
    );

    if (selectedLength > 0) {
      annContentQuill.deleteText(insertIndex, selectedLength, 'user');
    }

    annContentQuill.insertEmbed(insertIndex, 'image', imageUrlData.publicUrl, 'user');

    annContentQuill.formatText(
      insertIndex,
      1,
      'annImagePurpose',
      purpose,
      'user'
    );

    if (originalImageWidth > 0) {
      annContentQuill.formatText(
        insertIndex,
        1,
        'annImageOriginalWidth',
        String(originalImageWidth),
        'user'
      );
    }

    const insertedWidth = purpose === 'notice'
      ? annGetActiveNoticeWidth()
      : originalImageWidth;

    if (insertedWidth > 0) {
      annContentQuill.formatText(insertIndex, 1, 'width', String(insertedWidth), 'user');
    }

    const insertedImage = annGetImageAtIndex(insertIndex);
    if (insertedImage) annSelectBodyImage(insertedImage);
    annContentQuill.setSelection(insertIndex + 1, 0, 'silent');
    annLastRange = { index: insertIndex + 1, length: 0 };
    annContentQuill.focus();
    showToast('Image added to the announcement body ✓');
  } catch (error) {
    console.error('Announcement inline image upload failed:', error);
    showToast(error.message || 'Image upload failed.', true);
  } finally {
    annImageUploadBusy = false;
    if (imageButton) imageButton.disabled = false;
    annImageInput.value = '';
  }
}

const annToolbarModule = annContentQuill.getModule('toolbar');
annToolbarModule.addHandler('image', () => {
  const selection = annContentQuill.getSelection();
  if (selection) {
    annLastRange = { index: selection.index, length: selection.length };
  }
  annShowImagePurposeForFile();
});

const annImageToolbarButton = annToolbar.querySelector('.ql-image');
if (annImageToolbarButton) {
  annImageToolbarButton.title = 'Insert image into the announcement body';
  annImageToolbarButton.setAttribute('aria-label', 'Insert image');
}

annImageInput.addEventListener('change', async () => {
  const file = annImageInput.files && annImageInput.files[0];
  const purpose = annPendingImagePurpose || 'regular';
  annPendingImagePurpose = null;
  if (file) await annUploadBodyImage(file, purpose);
});

annContentQuill.root.addEventListener('paste', async event => {
  const items = Array.from(event.clipboardData?.items || []);
  const imageItem = items.find(item =>
    item.kind === 'file' && Object.prototype.hasOwnProperty.call(annImageExtensions, item.type)
  );
  if (!imageItem) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  const file = imageItem.getAsFile();
  if (!file) return;

  const selection = annContentQuill.getSelection();
  if (selection) {
    annLastRange = { index: selection.index, length: selection.length };
  }
  const purpose = await annChooseImagePurpose();
  if (purpose) await annUploadBodyImage(file, purpose);
}, true);


document.addEventListener('click', event => {
  if (!annToolbar.contains(event.target)) emojiPicker.classList.remove('open');
});

// Raw HTML insert: lets you paste real HTML source (tables, inline-styled
// announcement templates, etc.) and have Quill load it as actual markup
// instead of escaping the angle brackets as plain text.
const htmlButton = document.createElement('button');
htmlButton.type = 'button';
htmlButton.className = 'ann-html-toolbar-btn';
htmlButton.textContent = '</> HTML';
htmlButton.setAttribute('aria-label', 'Insert raw HTML');
htmlButton.title = 'Paste raw HTML source';
annToolbar.appendChild(htmlButton);

const htmlOverlay = document.createElement('div');
htmlOverlay.className = 'ann-html-overlay';
htmlOverlay.innerHTML = `
  <div class="ann-html-overlay-card">
    <div class="ann-html-overlay-title">Paste HTML source</div>
    <textarea class="ann-html-overlay-textarea" placeholder="Paste the full HTML code here..."></textarea>
    <div class="ann-html-overlay-actions">
      <button type="button" class="ann-html-overlay-cancel">Cancel</button>
      <button type="button" class="ann-html-overlay-insert">Insert</button>
    </div>
  </div>
`;
document.body.appendChild(htmlOverlay);

const htmlOverlayTextarea = htmlOverlay.querySelector('.ann-html-overlay-textarea');
const htmlOverlayCancel = htmlOverlay.querySelector('.ann-html-overlay-cancel');
const htmlOverlayInsert = htmlOverlay.querySelector('.ann-html-overlay-insert');
const htmlOverlayTitle = htmlOverlay.querySelector('.ann-html-overlay-title');

function openHtmlSourceEditor(editExisting = false) {
  htmlOverlayTitle.textContent = editExisting ? 'Edit HTML source' : 'Paste HTML source';
  htmlOverlayInsert.textContent = editExisting ? 'Apply changes' : 'Insert';
  htmlOverlayTextarea.value = editExisting && annRawHtml !== null ? annRawHtml : '';
  htmlOverlay.classList.add('open');
  htmlOverlayTextarea.focus();
}

htmlButton.addEventListener('mousedown', event => event.preventDefault());
htmlButton.addEventListener('click', () => openHtmlSourceEditor(false));
htmlOverlayCancel.addEventListener('click', () => {
  htmlOverlay.classList.remove('open');
});
htmlOverlayInsert.addEventListener('click', () => {
  const html = htmlOverlayTextarea.value;
  if (html && html.trim()) {
    enterRawHtmlMode(html);
  }
  htmlOverlay.classList.remove('open');
});
htmlOverlay.addEventListener('click', event => {
  if (event.target === htmlOverlay) htmlOverlay.classList.remove('open');
});


annContentQuill.on('text-change', () => {
  if (annRawHtml !== null) return; // raw-HTML mode: Quill's own DOM is not the source of truth
  annContentField.value = annContentQuill.root.innerHTML;
});

// Raw-HTML mode: Quill only understands the formats it has blots for (bold/italic/
// color/size). Anything else — tables, divs with inline layout styles, images,
// links — gets silently stripped the moment Quill re-syncs its DOM from its
// internal model (e.g. on save). So real HTML notices are kept OUTSIDE Quill
// entirely: stored in annRawHtml and shown read-only in annHtmlPreview, while
// the Quill editor itself stays hidden until raw mode is exited.
let annRawHtml = null;
const annHtmlPreview = document.createElement('div');
annHtmlPreview.className = 'ann-html-preview';
annHtmlPreview.style.display = 'none';
annContentQuill.root.parentElement.insertAdjacentElement('afterend', annHtmlPreview);

const annHtmlPreviewFrame = document.createElement('iframe');
annHtmlPreviewFrame.className = 'ann-html-preview-frame';
annHtmlPreviewFrame.title = 'Rendered announcement preview';
annHtmlPreviewFrame.setAttribute('sandbox', 'allow-same-origin');
annHtmlPreview.appendChild(annHtmlPreviewFrame);

// Keep the HTML source in a separate panel below the rendered Content preview.
const annHtmlSourcePanel = document.createElement('div');
annHtmlSourcePanel.className = 'ann-html-source-panel';
annHtmlSourcePanel.style.cssText = 'display:none;margin-top:10px;padding:12px;border:1px solid #bfdbfe;border-radius:8px;background:#f8fbff;';

const annHtmlSourceHeading = document.createElement('div');
annHtmlSourceHeading.textContent = 'HTML Source';
annHtmlSourceHeading.style.cssText = 'font-size:12px;font-weight:700;color:#1e3a8a;margin-bottom:8px;';

const annHtmlSourceTextarea = document.createElement('textarea');
annHtmlSourceTextarea.className = 'ann-html-source-textarea';
annHtmlSourceTextarea.setAttribute('aria-label', 'Edit announcement HTML source');
annHtmlSourceTextarea.spellcheck = false;
annHtmlSourceTextarea.style.cssText = 'display:block;width:100%;min-height:280px;box-sizing:border-box;padding:12px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;font:12px/1.5 Consolas,Monaco,monospace;resize:vertical;white-space:pre;tab-size:2;';

const annHtmlSourceHint = document.createElement('div');
annHtmlSourceHint.textContent = 'Live preview: changes appear in the Content area above.';
annHtmlSourceHint.style.cssText = 'margin-top:7px;font-size:11px;color:#64748b;';

annHtmlSourcePanel.append(annHtmlSourceHeading, annHtmlSourceTextarea, annHtmlSourceHint);
annHtmlPreview.appendChild(annHtmlSourcePanel);

const annHtmlPreviewActions = document.createElement('div');
annHtmlPreviewActions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;';

const annHtmlPreviewEdit = document.createElement('button');
annHtmlPreviewEdit.type = 'button';
annHtmlPreviewEdit.className = 'ann-html-preview-edit';
annHtmlPreviewEdit.textContent = 'Edit HTML Source';
annHtmlPreviewEdit.style.cssText = 'padding:8px 14px;border:1px solid #2563eb;border-radius:6px;background:#eff6ff;color:#1d4ed8;cursor:pointer;font-size:13px;font-weight:700;';

const annHtmlPreviewExit = document.createElement('button');
annHtmlPreviewExit.type = 'button';
annHtmlPreviewExit.className = 'ann-html-preview-exit';
annHtmlPreviewExit.textContent = 'Switch to Rich Text (HTML content will be removed)';

annHtmlPreviewActions.append(annHtmlPreviewEdit, annHtmlPreviewExit);
annHtmlPreview.appendChild(annHtmlPreviewActions);

function annBuildHtmlPreviewDocument(html) {
  const source = String(html ?? '');
  if (/<html[\s>]/i.test(source)) return source;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
html,body{margin:0;padding:0;width:100%;min-height:100%;background:#fff;}
body{box-sizing:border-box;padding:12px;font-family:Arial,Helvetica,sans-serif;color:#1f2937;overflow-wrap:anywhere;}
img{max-width:100%;height:auto;}
table{max-width:100%;}
</style>
</head>
<body>${source}</body>
</html>`;
}

function annRenderHtmlPreview(html) {
  const previewDocument = annHtmlPreviewFrame.contentDocument;
  const previewHtml = annBuildHtmlPreviewDocument(html);

  if (previewDocument) {
    previewDocument.open();
    previewDocument.write(previewHtml);
    previewDocument.close();
  } else {
    annHtmlPreviewFrame.srcdoc = previewHtml;
  }
}

annHtmlPreviewEdit.addEventListener('click', () => {
  const isOpen = annHtmlSourcePanel.style.display !== 'none';
  if (isOpen) {
    annHtmlSourcePanel.style.display = 'none';
    annHtmlPreviewEdit.textContent = 'Edit HTML Source';
    return;
  }

  annHtmlSourceTextarea.value = annRawHtml ?? '';
  annHtmlSourcePanel.style.display = 'block';
  annHtmlPreviewEdit.textContent = 'Hide HTML Source';
  annHtmlSourceTextarea.focus();
});

annHtmlSourceTextarea.addEventListener('input', () => {
  annRawHtml = annHtmlSourceTextarea.value;
  annContentField.value = annRawHtml;
  annRenderHtmlPreview(annRawHtml);
});

function enterRawHtmlMode(html) {
  annRawHtml = String(html ?? '');
  annContentField.value = annRawHtml;
  annContentQuill.root.parentElement.style.display = 'none';
  annToolbar.style.display = 'none';
  annHtmlSourcePanel.style.display = 'none';
  annHtmlPreviewEdit.textContent = 'Edit HTML Source';
  annHtmlPreview.style.display = 'block';
  annRenderHtmlPreview(annRawHtml);
}
function exitRawHtmlMode() {
  annRawHtml = null;
  annContentQuill.root.parentElement.style.display = '';
  annToolbar.style.display = '';
  annHtmlPreview.style.display = 'none';
  annHtmlPreviewFrame.srcdoc = '';
  annHtmlSourcePanel.style.display = 'none';
  annHtmlSourceTextarea.value = '';
  setAnnouncementContent('');
}
annHtmlPreviewExit.addEventListener('click', exitRawHtmlMode);

function looksLikeRawHtml(value) {
  return /<table[\s>]|<div[^>]*style=/i.test(value || '');
}

function setAnnouncementContent(value = '') {
  if (looksLikeRawHtml(value)) {
    enterRawHtmlMode(value);
    return;
  }
  exitRawHtmlModeSilently();
  annContentQuill.root.innerHTML = value || '';
  annContentField.value = value || '';
  annLastRange = { index: 0, length: 0 };
  annFontSize.value = '14px';
}
function exitRawHtmlModeSilently() {
  annRawHtml = null;
  annContentQuill.root.parentElement.style.display = '';
  annToolbar.style.display = '';
  annHtmlPreview.style.display = 'none';
  annHtmlPreviewFrame.srcdoc = '';
}
function getAnnouncementContent() {
  if (annRawHtml !== null) {
    annContentField.value = annRawHtml;
    return annRawHtml.trim();
  }
  annContentField.value = annContentQuill.root.innerHTML;
  return annContentField.value.trim();
}

async function logActivity(action, record_id = null) {
try {
if (role === 'admin') return;
await supabase.from('audit_logs').insert({
user_email: user.email,
user_role: role,
action,
record_id,
created_at: new Date().toISOString()
});
} catch (e) {}
}
window.logActivity = logActivity;

if (role === 'admin') document.getElementById('addAnnBtn').style.display = 'inline-flex';

const CAT_BADGE = { urgent:'badge-red',maintenance:'badge-yellow',meeting:'badge-blue',reminder:'badge-purple',general:'badge-gray' };
const CAT_EMOJI = { urgent:'🚨',maintenance:'🔧',meeting:'📅',reminder:'🔔',general:'📌' };
let allAnns = [];
let currentFilter = 'all';
let allProfilesList = [];
let viewedMap = {}; // { annId: Set of normalized emails }
let viewedDataLoaded = false;
let currentViewedAnnId = null;
let currentViewedTab = 'notread';

// The IKF mailbox is a management test account, not a resident read-status target.
const ANNOUNCEMENT_TEST_EMAILS = new Set(['ikf.jacob@gmail.com']);

function normalizeAnnouncementEmail(value) {
return String(value || '').trim().toLowerCase();
}

async function refreshViewedData() {
const [profilesResult, logsResult] = await Promise.all([
supabase.from('profiles')
.select('email, full_name, role')
.neq('role', 'admin'),
supabase.from('audit_logs')
.select('user_email, record_id')
.eq('action', 'ANNOUNCEMENT_VIEWED')
.not('record_id', 'is', null)
]);

if (profilesResult.error) throw profilesResult.error;
if (logsResult.error) throw logsResult.error;

const seenEmails = new Set();
const profiles = (profilesResult.data || []).filter(profile => {
const email = normalizeAnnouncementEmail(profile.email);
if (!email || ANNOUNCEMENT_TEST_EMAILS.has(email) || seenEmails.has(email)) return false;
seenEmails.add(email);
return true;
});

const validProfileEmails = new Set(
profiles.map(profile => normalizeAnnouncementEmail(profile.email))
);
const nextViewedMap = {};

(logsResult.data || []).forEach(log => {
const email = normalizeAnnouncementEmail(log.user_email);
if (!log.record_id || !email || ANNOUNCEMENT_TEST_EMAILS.has(email)) return;
if (!validProfileEmails.has(email)) return;

if (!nextViewedMap[log.record_id]) nextViewedMap[log.record_id] = new Set();
nextViewedMap[log.record_id].add(email);
});

allProfilesList = profiles;
viewedMap = nextViewedMap;
viewedDataLoaded = true;
}

async function loadAnnouncements() {
const { data, error } = await supabase.from('announcements').select('*').order('pinned',{ascending:false}).order('created_at',{ascending:false});
if (error) throw error;
allAnns = data || [];

if (role === 'admin') {
try {
await refreshViewedData();
} catch (refreshError) {
viewedDataLoaded = false;
console.error('Failed to load announcement read status:', refreshError);
showToast('Could not load announcement read status. Please refresh the page.', true);
}
}

renderAnns();

// Record the announcements currently visible to the occupant.
// Admin users and the IKF test account are excluded from read counts.
if (
role !== 'admin' &&
!ANNOUNCEMENT_TEST_EMAILS.has(normalizeAnnouncementEmail(user?.email)) &&
allAnns.length
) {
// Only record announcements that are actually published to occupants.
// A scheduled announcement must not count as read until it has been sent.
const visibleAnnouncements = allAnns.filter(a => {
const isPublished = !a.scheduled_at || a.push_sent === true;
return !a.archived && isPublished;
});
if (visibleAnnouncements.length) {
// Only insert a row for announcements this user hasn't already been
// logged as viewing, so audit_logs doesn't grow a new row every
// single page load (resendAnnouncement() still resets this by
// deleting the user's prior rows for that announcement).
const { data: myLogs } = await supabase
.from('audit_logs')
.select('record_id')
.eq('action', 'ANNOUNCEMENT_VIEWED')
.eq('user_email', user.email)
.in('record_id', visibleAnnouncements.map(a => a.id));
const alreadyViewed = new Set((myLogs || []).map(l => l.record_id));
for (const a of visibleAnnouncements) {
if (!alreadyViewed.has(a.id)) {
await logActivity('ANNOUNCEMENT_VIEWED', a.id);
}
}
}
}
}

function normalizeText(value) {
return String(value || '')
.replace(/ /g, ' ')
.replace(/\s+/g, ' ')
.trim()
.toLowerCase();
}

function renderAnnouncementContent(a) {
const raw = a.content || '';
const hasHTML = /<[a-z][\s\S]*>/i.test(raw);
const titleText = normalizeText(a.title);

if (!hasHTML) {
const text = raw.trim();
if (titleText) {
const lines = text.split(/\r?\n/);
if (lines.length && normalizeText(lines[0]) === titleText) {
return lines.slice(1).join('\n')
.replace(/&/g,'&amp;')
.replace(/</g,'&lt;')
.replace(/>/g,'&gt;')
.replace(/\n/g,'<br>');
}
}
return text
.replace(/&/g,'&amp;')
.replace(/</g,'&lt;')
.replace(/>/g,'&gt;')
.replace(/\n/g,'<br>');
}

try {
const holder = document.createElement('div');
holder.innerHTML = raw;

if (titleText) {
// The announcement content can itself be a complete email-style
// table with a blue title/header row. The page already supplies the
// title once, so remove only that first header row while preserving
// the rest of the table and all body content.
const topTables = Array.from(holder.children).filter(el => el.tagName === 'TABLE');

for (const table of topTables.slice(0, 3)) {
const rows = Array.from(table.querySelectorAll(':scope > tbody > tr, :scope > tr'));
if (!rows.length) continue;

const firstRow = rows[0];
const firstRowText = normalizeText(firstRow.textContent);

if (firstRowText.startsWith(titleText)) {
firstRow.remove();
break;
}

// Some editors add a wrapper table before the actual notice table.
const nestedTables = Array.from(table.querySelectorAll('table'));
for (const nested of nestedTables.slice(0, 4)) {
const nestedRows = Array.from(nested.querySelectorAll(':scope > tbody > tr, :scope > tr'));
if (!nestedRows.length) continue;

const nestedFirstRow = nestedRows[0];
if (normalizeText(nestedFirstRow.textContent).startsWith(titleText)) {
nestedFirstRow.remove();
break;
}
}

if (!holder.querySelector(`table`)) break;
}
}

return holder.innerHTML;
} catch (e) {
return raw;
}
}

function formatAttachmentSize(bytes) {
const n = Number(bytes || 0);
if (!n) return '';
if (n < 1024) return `${n} B`;
if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function categoryLabel(category) {
const map = { urgent:'Urgent', maintenance:'Maintenance', meeting:'Meeting', reminder:'Reminder', general:'General' };
return map[category] || 'General';
}

function attachmentsHtml(a) {
const files = Array.isArray(a.attachments) ? a.attachments : [];
if (!files.length) return '';

return `<div class="ann-side-card ann-attachment-card">
<div class="ann-side-title ann-attachment-heading">
<span class="ann-paperclip">📎</span>
<span>Attachments (${files.length})</span>
<span class="ann-attachment-chip">📄 ${files.length} file${files.length > 1 ? 's' : ''} attached</span>
</div>
<div class="ann-attachment-list">
${files.map((att, idx) => {
const type = att.type === 'application/pdf' ? 'pdf' : 'image';
const safeName = String(att.name || `Attachment ${idx + 1}`).replace(/'/g, '&#39;');
const meta = `${type === 'pdf' ? 'PDF document' : 'Image'}${att.size ? ` · ${formatAttachmentSize(att.size)}` : ''}`;
if (type === 'pdf') {
return `<a class="ann-attachment" href="${att.url}" onclick="openAttachModal('${String(att.url || '').replace(/'/g,"\\'")}','pdf','${safeName}');return false;" title="Open ${safeName}">
<span class="ann-pdf-icon">📄</span>
<span style="min-width:0;flex:1">
<span class="ann-attachment-name">${safeName}</span>
<span class="ann-attachment-size">${meta}</span>
</span>
<span class="ann-download">↓</span>
</a>`;
}
return `<a class="ann-attachment" href="${att.url}" onclick="openAttachModal('${String(att.url || '').replace(/'/g,"\\'")}','image','${safeName}');return false;" title="Open ${safeName}">
<span style="width:48px;height:54px;flex-shrink:0;overflow:hidden;border-radius:8px;background:#f1f5f9;border:1px solid #dbeafe;display:flex;align-items:center;justify-content:center"><img src="${att.url}" alt="${safeName}" style="width:100%;height:100%;object-fit:cover"></span>
<span style="min-width:0;flex:1">
<span class="ann-attachment-name">${safeName}</span>
<span class="ann-attachment-size">${meta}</span>
</span>
<span class="ann-download">↓</span>
</a>`;
}).join('')}
</div>
</div>`;
}

function announcementInfoHtml(a) {
const scheduled = a.scheduled_at && !a.push_sent;
const status = scheduled ? 'Scheduled' : (a.archived ? 'Archived' : 'Active');
const posted = new Date(a.created_at).toLocaleDateString('en-AU', {
day:'numeric', month:'long', year:'numeric', timeZone:'Australia/Sydney'
});
const statusHtml = status === 'Active'
? `<span style="display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;background:#dcfce7;color:#166534;font-size:14px;font-weight:800"><span style="width:10px;height:10px;border-radius:50%;background:#16a34a;display:inline-block"></span>Active</span>`
: `<span style="font-weight:800">${status}</span>`;

return `<div class="ann-side-card ann-details-card">
<div class="ann-side-title"><span class="ann-details-icon">i</span><span>Announcement Details</span></div>
<div class="ann-info-row"><span class="ann-info-label">Category</span><span class="ann-info-value">${CAT_EMOJI[a.category] || '📌'} &nbsp;${categoryLabel(a.category)}</span></div>
<div class="ann-info-row"><span class="ann-info-label">Status</span><span class="ann-info-value">${statusHtml}</span></div>
<div class="ann-info-row"><span class="ann-info-label">Posted</span><span class="ann-info-value">${posted}</span></div>
<div class="ann-info-row"><span class="ann-info-label">Sent To</span><span class="ann-info-value">All occupants</span></div>
</div>`;
}

function adminActionsHtml(a) {
if (role !== 'admin') return '';
const json = JSON.stringify(a).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const alreadySent = a.push_sent === true;
const sentBadge = alreadySent
? `<div class="wide" style="grid-column:1/-1;display:flex;align-items:center;gap:7px;padding:9px 11px;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;color:#166534;font-size:12px;font-weight:800">✓ Already sent to all occupants</div>`
: '';
return `<div class="ann-side-card">
<div class="ann-admin-title">⚙️ Management</div>
<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:11px">
<span style="font-size:14px;color:#475569;font-weight:800">Read status</span>
<button class="btn-secondary" style="min-height:40px !important;font-size:14px !important;font-weight:700 !important;padding:8px 11px !important" onclick="openViewedModal('${a.id}');event.stopPropagation();">👀 ${viewedDataLoaded ? (viewedMap[a.id]?.size || 0) : '—'}/${viewedDataLoaded ? allProfilesList.length : '—'} Read</button>
</div>
<div class="ann-admin-actions">
${sentBadge}
<button class="btn-secondary ann-resend-btn" onclick="sendAnnouncementToAll('${a.id}');event.stopPropagation();">${alreadySent ? '📢 Resend to All' : '📢 Send to All'}</button>
<button class="btn-secondary" onclick="openEditAnn(${json});event.stopPropagation();">✏️ Edit</button>
<div class="ann-resend-warning">⚠️ Save only stores the announcement. Use "Send to All" when you are ready to email and notify all occupants.</div>
<button class="btn-danger wide" style="min-height:48px !important;font-size:15px !important;font-weight:800 !important" onclick="confirmDeleteAnn('${a.id}');event.stopPropagation();">Delete Announcement</button>
</div>
<div class="ann-test-box" onclick="event.stopPropagation();">
<div style="font-size:12px;color:var(--muted);margin-bottom:8px;font-weight:700">🧪 Test send</div>
<input type="text" id="testEmail_${a.id}" placeholder="Your email (default)" style="font-size:13px">
<button class="btn-secondary" onclick="testAnnouncement('${a.id}');event.stopPropagation();">Send test</button>
</div>
</div>`;
}

function activeAnnouncementHtml(a) {
const isScheduled = a.scheduled_at && !a.push_sent;
const dateText = isScheduled
? `⏳ Scheduled — ${formatSydneyTime(a.scheduled_at)}`
: new Date(a.created_at).toLocaleDateString('en-AU',{
weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Sydney'
});
const badge = `${CAT_EMOJI[a.category] || '📌'} ${a.category || 'general'}`;

return `<div class="ann-active-shell">
<div class="ann-main-card">
<div class="ann-hero">
<div class="ann-hero-left">
<div class="ann-hero-icon">${CAT_EMOJI[a.category] || '📌'}</div>
<div style="min-width:0">
<div class="ann-hero-title">${a.title}</div>
<div class="ann-hero-meta">${dateText}</div>
</div>
</div>
<div class="ann-hero-badge">${badge}</div>
</div>
<div class="ann-body-wrap">
<div class="ann-body">${renderAnnouncementContent(a)}</div>
</div>
</div>
<div class="ann-side">
${attachmentsHtml(a)}
${announcementInfoHtml(a)}
${adminActionsHtml(a)}
</div>
</div>`;
}

function archivedListHtml(items) {
if (!items.length) return `<div class="ann-archived-empty"><div style="font-size:28px;margin-bottom:8px">📦</div><div style="font-weight:700;color:#475569;margin-bottom:4px">No archived announcements</div><div style="font-size:11px">Archived announcements will appear here as a simple list.</div></div>`;
return `<div class="ann-archived-list">${items.map(a => {
const date = new Date(a.created_at).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'Australia/Sydney'});
return `<div class="ann-archived-row" onclick="openArchivedDetail('${a.id}')">
<div class="ann-archived-icon">${CAT_EMOJI[a.category] || '📌'}</div>
<div class="ann-archived-title">${a.title}</div>
<div class="ann-archived-date">${date}</div>
<div class="ann-archived-arrow">›</div>
</div>`;
}).join('')}</div>`;
}

function updateFilterLabels() {
const activeCount = allAnns.filter(a => !a.archived).length;
const archivedCount = allAnns.filter(a => a.archived).length;
document.getElementById('activeFilterBtn').textContent = `Active (${activeCount})`;
document.getElementById('archivedFilterBtn').textContent = `📦 Archived (${archivedCount})`;
}

function renderAnns() {
const list = document.getElementById('annList');
updateFilterLabels();

if (currentFilter === 'archived') {
const archived = allAnns.filter(a => a.archived);
list.innerHTML = archivedListHtml(archived);
return;
}

const active = allAnns.filter(a => !a.archived);
if (!active.length) {
list.innerHTML = `<div class="ann-archived-empty"><div style="font-size:28px;margin-bottom:8px">📢</div><div style="font-weight:700;color:#475569;margin-bottom:4px">No active announcements</div><div style="font-size:11px">${role==='admin'?'Click "+ New Announcement" to create one.':'Check back later for updates.'}</div></div>`;
return;
}

list.innerHTML = active.map(activeAnnouncementHtml).join('<div style="height:10px"></div>');
}

window.openArchivedDetail = function(id) {
const a = allAnns.find(x => x.id === id);
if (!a) return;
const body = document.getElementById('annDetailBody');
body.innerHTML = `<div class="ann-modal-layout">
<div class="ann-main-card">
<div class="ann-hero">
<div class="ann-hero-left">
<div class="ann-hero-icon">${CAT_EMOJI[a.category] || '📌'}</div>
<div style="min-width:0"><div class="ann-hero-title">${a.title}</div><div class="ann-hero-meta">Archived · ${new Date(a.created_at).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Sydney'})}</div></div>
</div>
</div>
<div class="ann-body-wrap"><div class="ann-body">${renderAnnouncementContent(a)}</div></div>
</div>
<div class="ann-modal-side">${attachmentsHtml(a)}${announcementInfoHtml(a)}${adminActionsHtml(a)}</div>
</div>`;
document.getElementById('annDetailModal').classList.add('open');
};

let expandedAnnId = null;
window.toggleAnnDetail = () => {};

document.querySelectorAll('.filter-btn').forEach(btn => {
btn.addEventListener('click', () => {
currentFilter = btn.dataset.filter;
document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
btn.classList.add('active');
renderAnns();
});
});

document.getElementById('pinToggle').addEventListener('click', () => {
const cb = document.getElementById('annPinned');
setTimeout(() => {
document.getElementById('pinToggle').classList.toggle('on', cb.checked);
document.getElementById('pinLabel').textContent = cb.checked ? '📌 Pinned!' : 'Pin this announcement';
}, 0);
});

document.getElementById('archiveToggle').addEventListener('click', () => {
const cb = document.getElementById('annArchived');
setTimeout(() => {
document.getElementById('archiveToggle').classList.toggle('on', cb.checked);
document.getElementById('archiveLabel').textContent = cb.checked ? '📦 Archived' : '📦 Archive this announcement';
}, 0);
});

// Schedule toggle
document.getElementById('scheduleToggle').addEventListener('click', () => {
const cb = document.getElementById('annScheduled');
setTimeout(() => {
const on = cb.checked;
document.getElementById('scheduleToggle').classList.toggle('on', on);
document.getElementById('scheduleLabel').textContent = on ? '🕐 Scheduled!' : '🕐 Schedule for later';
document.getElementById('scheduleFields').classList.toggle('show', on);
if (on && !document.getElementById('scheduleDate').value) {
// 기본값: 내일 오전 9시 Sydney
const tmr = new Date();
tmr.setDate(tmr.getDate() + 1);
const syd = toSydneyInputValues(tmr.toISOString());
document.getElementById('scheduleDate').value = syd.date;
document.getElementById('scheduleTime').value = '09:00';
updateSchedulePreview();
}
}, 0);
});

['scheduleDate','scheduleTime'].forEach(id => {
document.getElementById(id).addEventListener('change', updateSchedulePreview);
});

function updateSchedulePreview() {
const d = document.getElementById('scheduleDate').value;
const t = document.getElementById('scheduleTime').value;
if (d && t) {
const utc = sydneyInputToUTC(d, t);
document.getElementById('schedulePreview').textContent = '📅 Will send: ' + formatSydneyTime(utc);
}
}

// Sydney timezone helpers
function sydneyInputToUTC(dateStr, timeStr) {
// dateStr: 'YYYY-MM-DD', timeStr: 'HH:MM'
// Sydney local time → UTC using Intl API (browser-timezone independent)
const [year, month, day] = dateStr.split('-').map(Number);
const [hour, minute] = timeStr.split(':').map(Number);
// Binary search for the UTC ms that corresponds to this Sydney local time
// Start with UTC-10 estimate
let utcMs = Date.UTC(year, month - 1, day, hour - 10, minute, 0);
for (let i = 0; i < 3; i++) {
const parts = new Intl.DateTimeFormat('en-AU', {
timeZone: 'Australia/Sydney',
year: 'numeric', month: '2-digit', day: '2-digit',
hour: '2-digit', minute: '2-digit', hour12: false
}).formatToParts(new Date(utcMs));
const get = (t) => parseInt(parts.find(p => p.type === t)?.value || '0');
const diffH = hour - get('hour');
const diffM = minute - get('minute');
utcMs -= (diffH * 60 + diffM) * 60000;
}
return new Date(utcMs).toISOString();
}

function getSydneyOffset(isoString) {
const d = new Date(isoString || Date.now());
const fmt = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', timeZoneName: 'shortOffset' });
const parts = fmt.formatToParts(d);
const tzPart = parts.find(p => p.type === 'timeZoneName')?.value || '+10:00';
const match = tzPart.match(/([+-])(\d+)(?::(\d+))?/);
if (!match) return 10 * 60;
const sign = match[1] === '+' ? 1 : -1;
return sign * (parseInt(match[2]) * 60 + parseInt(match[3] || 0));
}

function toSydneyInputValues(isoString) {
const d = new Date(isoString);
const offsetMins = getSydneyOffset(isoString);
const sydMs = d.getTime() + offsetMins * 60000;
const syd = new Date(sydMs);
const pad = n => String(n).padStart(2,'0');
return {
date: `${syd.getUTCFullYear()}-${pad(syd.getUTCMonth()+1)}-${pad(syd.getUTCDate())}`,
time: `${pad(syd.getUTCHours())}:${pad(syd.getUTCMinutes())}`
};
}

function formatSydneyTime(isoString) {
return new Date(isoString).toLocaleString('en-AU', {
timeZone: 'Australia/Sydney',
weekday:'short', day:'numeric', month:'short',
hour:'2-digit', minute:'2-digit', hour12: true
});
}

document.getElementById('addAnnBtn').addEventListener('click', () => {
document.getElementById('annModalTitle').textContent = 'New Announcement';
document.getElementById('annEditId').value = '';
editWasScheduled = false;
document.getElementById('annTitle').value = '';
setAnnouncementContent('');
document.getElementById('annCategory').value = 'urgent';
document.getElementById('annPinned').checked = false;
document.getElementById('pinToggle').classList.remove('on');
document.getElementById('pinLabel').textContent = 'Pin this announcement';
document.getElementById('annArchived').checked = false;
document.getElementById('archiveToggle').classList.remove('on');
document.getElementById('archiveLabel').textContent = '📦 Archive this announcement';
document.getElementById('annScheduled').checked = false;
document.getElementById('scheduleToggle').classList.remove('on');
document.getElementById('scheduleLabel').textContent = '🕐 Schedule for later';
document.getElementById('scheduleFields').classList.remove('show');
document.getElementById('scheduleDate').value = '';
document.getElementById('scheduleTime').value = '';
document.getElementById('schedulePreview').textContent = '';
document.getElementById('saveAnnBtn').textContent = 'Save →';
document.getElementById('deleteAnnBtn').style.display = 'none';
annFiles = []; existingAttachments = []; annRenderExisting(); annUpdatePreview(); annUpdateButtons();
const te = document.getElementById('annTestEmail'); if (te) te.value = '';
document.getElementById('annModal').classList.add('open');
});

window.openEditAnn = (a) => {
document.getElementById('annDetailModal').classList.remove('open');
document.getElementById('annModalTitle').textContent = 'Edit Announcement';
document.getElementById('annEditId').value = a.id;
document.getElementById('annTitle').value = a.title;
setAnnouncementContent(a.content);
document.getElementById('annCategory').value = a.category||'urgent';
document.getElementById('annPinned').checked = a.pinned;
document.getElementById('pinToggle').classList.toggle('on', a.pinned);
document.getElementById('pinLabel').textContent = a.pinned ? '📌 Pinned!' : 'Pin this announcement';
document.getElementById('annArchived').checked = !!a.archived;
document.getElementById('archiveToggle').classList.toggle('on', !!a.archived);
document.getElementById('archiveLabel').textContent = a.archived ? '📦 Archived' : '📦 Archive this announcement';
// Schedule
const hasSchedule = !!a.scheduled_at && !a.push_sent;
editWasScheduled = hasSchedule;
document.getElementById('annScheduled').checked = hasSchedule;
document.getElementById('scheduleToggle').classList.toggle('on', hasSchedule);
document.getElementById('scheduleLabel').textContent = hasSchedule ? '🕐 Scheduled!' : '🕐 Schedule for later';
document.getElementById('scheduleFields').classList.toggle('show', hasSchedule);
if (hasSchedule) {
const syd = toSydneyInputValues(a.scheduled_at);
document.getElementById('scheduleDate').value = syd.date;
document.getElementById('scheduleTime').value = syd.time;
document.getElementById('schedulePreview').textContent = '📅 ' + formatSydneyTime(a.scheduled_at);
} else {
document.getElementById('scheduleDate').value = '';
document.getElementById('scheduleTime').value = '';
document.getElementById('schedulePreview').textContent = '';
}
document.getElementById('saveAnnBtn').textContent = 'Save →';
document.getElementById('deleteAnnBtn').style.display = 'inline-flex';
// 기존 첨부파일 로드
annFiles = [];
existingAttachments = Array.isArray(a.attachments) ? [...a.attachments] : [];
annRenderExisting();
annUpdatePreview();
annUpdateButtons();
document.getElementById('annModal').classList.add('open');
};

// Attachments
const ANN_MAX_FILES = 10;
const ANN_MAX_SIZE = 10 * 1024 * 1024; // 10MB
let annFiles = [];
let existingAttachments = []; // 기존 첨부파일 (edit 시)
let editWasScheduled = false; // edit 시작 시점에 예약 상태였는지

function annRenderExisting() {
const grid = document.getElementById('annExistingAttach');
if (!grid) return;
grid.innerHTML = '';
existingAttachments.forEach((att, idx) => {
const wrap = document.createElement('div');
wrap.style.cssText = 'position:relative;display:inline-flex;align-items:center;gap:6px;padding:6px 10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;font-size:12px;max-width:180px';
const isPdf = att.type === 'application/pdf';
if (isPdf) {
wrap.innerHTML = `<span style="font-size:16px">📄</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${att.name}</span><button type="button" style="background:none;border:none;cursor:pointer;color:var(--red);font-size:14px;font-weight:700;padding:0;flex-shrink:0">✕</button>`;
} else {
wrap.innerHTML = `<img src="${att.url}" style="width:48px;height:48px;object-fit:cover;border-radius:6px"><button type="button" style="position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:#ef4444;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center">✕</button>`;
}
wrap.querySelector('button').addEventListener('click', () => {
existingAttachments.splice(idx, 1);
annRenderExisting();
annUpdateCount();
});
grid.appendChild(wrap);
});
annUpdateCount();
}

function annUpdateCount() {
const countEl = document.getElementById('annAttachCount');
const total = existingAttachments.length + annFiles.length;
if (total > 0) {
countEl.textContent = `${total} / ${ANN_MAX_FILES} file${total>1?'s':''} attached`;
countEl.style.display = 'block';
} else { countEl.style.display = 'none'; }
}

function annUpdatePreview() {
const grid = document.getElementById('annAttachPreview');
const countEl = document.getElementById('annAttachCount');
grid.innerHTML = '';
annFiles.forEach((file, idx) => {
const isPdf = file.type === 'application/pdf';
const wrap = document.createElement('div');
wrap.style.cssText = 'position:relative;display:inline-flex;align-items:center;gap:6px;padding:6px 10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;font-size:12px;max-width:180px';
if (isPdf) {
wrap.innerHTML = `<span style="font-size:16px">📄</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">${file.name}</span><button type="button" data-idx="${idx}" style="background:none;border:none;cursor:pointer;color:var(--red);font-size:14px;font-weight:700;padding:0;flex-shrink:0">✕</button>`;
} else {
const reader = new FileReader();
reader.onload = e => {
wrap.innerHTML = `<img src="${e.target.result}" style="width:48px;height:48px;object-fit:cover;border-radius:6px"><button type="button" data-idx="${idx}" style="position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:#ef4444;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center">✕</button>`;
wrap.querySelector('button').addEventListener('click', () => { annFiles.splice(idx,1); annUpdatePreview(); annUpdateButtons(); });
};
reader.readAsDataURL(file);
}
if (isPdf) wrap.querySelector('button').addEventListener('click', () => { annFiles.splice(idx,1); annUpdatePreview(); annUpdateButtons(); });
grid.appendChild(wrap);
});
annUpdateCount();
}

function annUpdateButtons() {
const disabled = (existingAttachments.length + annFiles.length) >= ANN_MAX_FILES;
document.getElementById('annCameraBtn').style.opacity = disabled ? '0.4' : '1';
document.getElementById('annFileBtn').style.opacity = disabled ? '0.4' : '1';
document.getElementById('annCameraBtn').disabled = disabled;
document.getElementById('annFileBtn').disabled = disabled;
}

function annHandleFiles(files) {
for (const file of files) {
if (existingAttachments.length + annFiles.length >= ANN_MAX_FILES) { showToast(`Max ${ANN_MAX_FILES} files allowed`, true); break; }
if (file.size > ANN_MAX_SIZE) { showToast(`${file.name} exceeds 10MB`, true); continue; }
annFiles.push(file);
}
annUpdatePreview();
annUpdateButtons();
}

document.getElementById('annCameraBtn').addEventListener('click', () => { if (annFiles.length < ANN_MAX_FILES) document.getElementById('annInputCamera').click(); });
document.getElementById('annFileBtn').addEventListener('click', () => { if (annFiles.length < ANN_MAX_FILES) document.getElementById('annInputFile').click(); });
document.getElementById('annInputCamera').addEventListener('change', e => { annHandleFiles(e.target.files); e.target.value=''; });
document.getElementById('annInputFile').addEventListener('change', e => { annHandleFiles(e.target.files); e.target.value=''; });

document.getElementById('annTestBtn').addEventListener('click', async () => {
const title = document.getElementById('annTitle').value.trim();
const content = getAnnouncementContent();
if (!title || !content) { showToast('Please fill in title and content first', true); return; }

const input = document.getElementById('annTestEmail');
const testEmail = (input && input.value.trim()) ? input.value.trim() : 'sp77249.redmyre@gmail.com';

const btn = document.getElementById('annTestBtn');
btn.disabled = true; btn.textContent = 'Sending…';

try {
let attachments = [...existingAttachments];
for (const file of annFiles) {
const ext = file.name.split('.').pop().toLowerCase();
const fileName = `ann_${Date.now()}_${Math.random().toString(36).slice(2,6)}.${ext}`;
const { error: upErr } = await supabase.storage.from('announcements').upload(fileName, file, { upsert: true });
if (!upErr) {
const { data: urlData } = supabase.storage.from('announcements').getPublicUrl(fileName);
attachments.push({ name: file.name, url: urlData.publicUrl, type: file.type, size: file.size });
}
}

const { data:{ session: pushSession } } = await supabase.auth.getSession();
const emailRes = await fetch('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-announcement', {
method:'POST',
headers:{ 'Content-Type':'application/json','Authorization':`Bearer ${pushSession.access_token}` },
body: JSON.stringify({ title, content, created_at: new Date().toISOString(), attachments, testEmail })
});
const emailJson = await emailRes.json();
console.log('test-announcement response:', emailRes.status, emailJson);
if (emailRes.ok) showToast('Test sent to ' + testEmail + ' ✓');
else showToast('Test failed — check console', true);
} catch(e) { console.error('test failed:', e); showToast('Test failed', true); }
finally { btn.disabled=false; btn.textContent='Send test'; }
});

document.getElementById('saveAnnBtn').addEventListener('click', async () => {
const id = document.getElementById('annEditId').value;
const isScheduled = document.getElementById('annScheduled').checked;
const schedDate = document.getElementById('scheduleDate').value;
const schedTime = document.getElementById('scheduleTime').value;

let scheduledAt = null;
if (isScheduled) {
if (!schedDate || !schedTime) { showToast('Please set date and time for scheduled announcement', true); return; }
scheduledAt = sydneyInputToUTC(schedDate, schedTime);
if (scheduledAt <= new Date().toISOString()) { showToast('Scheduled time must be in the future', true); return; }
}

const existingAnn = id ? allAnns.find(x => x.id === id) : null;

const data = {
title: document.getElementById('annTitle').value.trim(),
content: getAnnouncementContent(),
category: document.getElementById('annCategory').value,
pinned: document.getElementById('annPinned').checked,
archived: document.getElementById('annArchived').checked,
author_id: user.id,
scheduled_at: scheduledAt,
push_sent: isScheduled ? false : (existingAnn ? existingAnn.push_sent : null),
};
if (!data.title||!data.content) { showToast('Please fill in all fields', true); return; }

const btn = document.getElementById('saveAnnBtn');
btn.disabled = true; btn.textContent = 'Saving…';
try {
let attachments = [...existingAttachments];
for (const file of annFiles) {
const ext = file.name.split('.').pop().toLowerCase();
const fileName = `ann_${Date.now()}_${Math.random().toString(36).slice(2,6)}.${ext}`;
const { error: upErr } = await supabase.storage.from('announcements').upload(fileName, file, { upsert: true });
if (upErr) { showToast('File upload failed', true); btn.disabled=false; btn.textContent='Save →'; return; }
const { data: urlData } = supabase.storage.from('announcements').getPublicUrl(fileName);
attachments.push({ name: file.name, url: urlData.publicUrl, type: file.type, size: file.size });
}
data.attachments = attachments;

if (id) {
const { error } = await supabase.from('announcements').update(data).eq('id', id);
if (error) throw error;
} else {
const { error } = await supabase.from('announcements').insert(data);
if (error) throw error;
}

annFiles = [];
annUpdatePreview();
annUpdateButtons();
closeModal('annModal');
await loadAnnouncements();
showToast(id ? 'Announcement updated — not sent ✓' : (isScheduled ? `Scheduled for ${formatSydneyTime(scheduledAt)} ✓` : 'Announcement saved — not sent ✓'));
} catch(e) { showToast(e.message||'Failed to save', true); }
finally { btn.disabled=false; btn.textContent='Save →'; }
});

window.sendAnnouncementToAll = async (id) => {
const a = allAnns.find(x => x.id === id);
if (!a) return;

const isResend = a.push_sent === true;
const confirmMessage = isResend
  ? `Resend this announcement to all occupants?\\n\\nResend includes email and Push notifications.\\n\\n"${a.title}"`
  : `Send this announcement to all occupants?\\n\\nThis will send the email and Push notification.\\n\\n"${a.title}"`;
if (!confirm(confirmMessage)) return;

try {
const { data:{ session: pushSession } } = await supabase.auth.getSession();
if (!pushSession) {
  showToast('Session expired. Please sign in again.', true);
  return;
}

// Keep the same idempotency key after an uncertain response so a retry
// cannot create duplicate messages at Resend.
const dispatchStorageKey = 'bms-announcement-dispatch-' + id;
const dispatchStartedAtKey = dispatchStorageKey + '-started-at';
let idempotencyKey = '';
let dispatchStartedAt = '';
try {
  idempotencyKey = sessionStorage.getItem(dispatchStorageKey) || '';
  dispatchStartedAt = sessionStorage.getItem(dispatchStartedAtKey) || '';

  if (!idempotencyKey) {
    const randomId = window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    idempotencyKey = 'manual-announcement-' + id + '-' + randomId;
    dispatchStartedAt = new Date().toISOString();
    sessionStorage.setItem(dispatchStorageKey, idempotencyKey);
    sessionStorage.setItem(dispatchStartedAtKey, dispatchStartedAt);
  } else if (!dispatchStartedAt) {
    dispatchStartedAt = new Date().toISOString();
    sessionStorage.setItem(dispatchStartedAtKey, dispatchStartedAt);
  }
} catch (storageError) {
  idempotencyKey = 'manual-announcement-' + id + '-' + Date.now().toString(36);
  dispatchStartedAt = new Date().toISOString();
}

let emailJson = null;
let emailRes = null;
try {
  emailRes = await fetch('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-announcement', {
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'Authorization':`Bearer ${pushSession.access_token}`
    },
    body: JSON.stringify({
      announcement_id: id,
      idempotency_key: idempotencyKey,
      title: a.title,
      content: a.content,
      created_at: a.created_at,
      attachments: a.attachments ?? []
    })
  });

  emailJson = await emailRes.json().catch(() => null);
  console.log('email-announcement response:', emailRes.status, emailJson);

  const accepted = Number(emailJson?.acceptedRecipients || 0);
  const total = Number(emailJson?.totalRecipients || 0);
  const emailAccepted = emailRes.ok &&
    emailJson?.success === true &&
    total > 0 &&
    accepted === total;

  if (!emailAccepted) {
    if (emailJson?.retryWithSameIdempotencyKey !== true) {
      try {
  sessionStorage.removeItem(dispatchStorageKey);
  sessionStorage.removeItem(dispatchStartedAtKey);
} catch {}
    }

    const detail = emailJson?.error || emailJson?.message || 'Resend did not confirm all email requests.';
    const progress = total > 0
      ? ` Resend accepted ${accepted} of ${total} recipient emails.`
      : '';
    showToast('Email was not fully confirmed.' + progress + ' ' + detail, true);
    return;
  }
} catch(emailErr) {
  console.error('email-announcement failed:', emailErr);
  showToast('Email result is uncertain. Retry the same operation; do not start a new resend.', true);
  return;
}

const acceptedRecipients = Number(emailJson.acceptedRecipients);

// A resend resets old read records only after Resend confirms the email batch.
// If the database delete fails, keep the old read status and report that clearly.
if (isResend) {
  const { error: resetReadError } = await supabase
    .from('audit_logs')
    .delete()
    .eq('action', 'ANNOUNCEMENT_VIEWED')
    .eq('record_id', id)
    .lt('created_at', dispatchStartedAt);

  if (resetReadError) {
    console.error('Could not reset announcement read history after resend:', resetReadError);
    showToast(
      `Email was accepted by Resend for ${acceptedRecipients} recipient(s), but the old read history could not be reset.`,
      true
    );
    return;
  }
}

let pushSent = 0;
let pushFailed = 0;
let pushError = '';

try {
  const pushRes = await fetch('/api/send-push', {
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'Authorization':`Bearer ${pushSession.access_token}`
    },
    body: JSON.stringify({
      title:`📢 Redmyre House — ${a.title}`,
      message:String(a.content || '').length > 100
        ? String(a.content).substring(0,100) + '…'
        : String(a.content || ''),
      url:'/pages/announcements.html'
    })
  });

  const pushJson = await pushRes.json().catch(() => null);
  console.log('send-push response:', pushRes.status, pushJson);

  if (!pushRes.ok || pushJson?.success !== true) {
    pushError = pushJson?.error || `Push request failed (HTTP ${pushRes.status}).`;
  } else {
    pushSent = Number(pushJson.sent || 0);
    pushFailed = Number(pushJson.failed || 0);
  }
} catch(pushErr) {
  console.error('send-push failed:', pushErr);
  pushError = pushErr?.message || 'Push request failed.';
}

// Email acceptance is the publication result. Residents with Push disabled
// are not treated as email failures.
const { error: statusUpdateError } = await supabase
  .from('announcements')
  .update({ push_sent:true })
  .eq('id', id);

if (statusUpdateError) {
  console.error('Could not update announcement sent status:', statusUpdateError);
  showToast(
    `Resend accepted ${acceptedRecipients} email(s), but BMS could not save the sent status. Check Resend before trying again.`,
    true
  );
  return;
}

try {
  sessionStorage.removeItem(dispatchStorageKey);
  sessionStorage.removeItem(dispatchStartedAtKey);
} catch {}
await loadAnnouncements();

let resultMessage = `Resend accepted ${acceptedRecipients} email(s).`;
if (isResend) resultMessage += ' Previous read status was reset.';
let resultIsError = false;

if (pushError) {
  resultMessage += ' Push result: ' + pushError;
  resultIsError = true;
} else if (pushFailed > 0) {
  resultMessage += ` Push: ${pushSent} sent, ${pushFailed} failed.`;
  resultIsError = true;
} else if (pushSent === 0) {
  resultMessage += ' No active Push subscriptions were available.';
} else {
  resultMessage += ` Push: ${pushSent} sent successfully.`;
}

showToast(resultMessage, resultIsError);
} catch(e) {
console.error('sendAnnouncementToAll failed:', e);
showToast(e.message || 'Failed to send announcement.', true);
}
};

window.confirmDeleteAnn = async (id) => {
if (!confirm('Delete this announcement?')) return;
await supabase.from('announcements').delete().eq('id', id);
await loadAnnouncements();
showToast('Announcement deleted');
};

window.testAnnouncement = async (id) => {
const a = allAnns.find(x => x.id === id);
if (!a) return;
const input = document.getElementById('testEmail_' + id);
const testEmail = (input && input.value.trim()) ? input.value.trim() : 'sp77249.redmyre@gmail.com';
try {
const { data:{ session: pushSession } } = await supabase.auth.getSession();
if (!pushSession) {
  showToast('Session expired. Please sign in again.', true);
  return;
}

const testKey = 'announcement-test-' + (
  window.crypto?.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36)
);

const emailRes = await fetch('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-announcement', {
method:'POST',
headers:{
  'Content-Type':'application/json',
  'Authorization':`Bearer ${pushSession.access_token}`
},
body: JSON.stringify({
  title: a.title,
  content: a.content,
  created_at: a.created_at,
  attachments: a.attachments ?? [],
  testEmail,
  idempotency_key: testKey
})
});

const emailJson = await emailRes.json().catch(() => null);
console.log('test-announcement response:', emailRes.status, emailJson);

if (
  emailRes.ok &&
  emailJson?.success === true &&
  Number(emailJson.acceptedRecipients) === 1
) {
  showToast('Test email accepted by Resend for ' + testEmail + '.');
} else {
  showToast(emailJson?.error || 'Test email was not accepted by Resend.', true);
}
} catch(e) {
console.error('test failed:', e);
showToast(e.message || 'Test email failed.', true);
}
};

window.resendAnnouncement = async (id) => {
  // Use the same verified send flow as the visible Send/Resend button.
  // Read history is reset only after Resend accepts the email batch.
  return window.sendAnnouncementToAll(id);
};

document.getElementById('deleteAnnBtn').addEventListener('click', async () => {
const id = document.getElementById('annEditId').value;
if (!id) return;
await window.confirmDeleteAnn(id);
closeModal('annModal');
});

// Viewed status modal.
// Refresh from Supabase each time it opens so counts do not rely on a stale page-load snapshot.
window.openViewedModal = async function(annId) {
currentViewedAnnId = annId;
currentViewedTab = 'notread';
const a = allAnns.find(x => x.id === annId);
document.getElementById('viewedAnnTitle').textContent = a ? '📢 ' + a.title : '';
document.getElementById('viewedTabNotRead').className = 'btn-pill btn-pill-active';
document.getElementById('viewedTabRead').className = 'btn-pill';
document.getElementById('viewedList').innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">Refreshing read status…</div>';
document.getElementById('viewedReminderWrap').style.display = 'none';
document.getElementById('viewedModal').classList.add('open');

try {
await refreshViewedData();
renderAnns();
renderViewedList();
} catch (error) {
console.error('Failed to refresh announcement read status:', error);
document.getElementById('viewedList').innerHTML = '<div style="padding:20px;text-align:center;color:#b91c1c;font-size:13px">Could not refresh read status. Please close and try again.</div>';
showToast('Could not refresh announcement read status.', true);
}
};

window.switchViewedTab = function(tab) {
currentViewedTab = tab;
document.getElementById('viewedTabNotRead').className = 'btn-pill' + (tab==='notread'?' btn-pill-active':'');
document.getElementById('viewedTabRead').className = 'btn-pill' + (tab==='read'?' btn-pill-active':'');
renderViewedList();
};

function renderViewedList() {
const list = document.getElementById('viewedList');
const reminderWrap = document.getElementById('viewedReminderWrap');
if (!viewedDataLoaded) {
list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">Read status is not available until the data can be refreshed.</div>';
reminderWrap.style.display = 'none';
return;
}
const viewed = viewedMap[currentViewedAnnId] || new Set();
const readUsers = allProfilesList.filter(p => viewed.has(normalizeAnnouncementEmail(p.email)));
const notReadUsers = allProfilesList.filter(p => !viewed.has(normalizeAnnouncementEmail(p.email)));
const items = currentViewedTab === 'read' ? readUsers : notReadUsers;

if (!items.length) {
list.innerHTML = `<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">${currentViewedTab==='read'?'No one has read this yet':'Everyone has read this! 🎉'}</div>`;
reminderWrap.style.display = 'none';
return;
}

list.innerHTML = items.map(p => {
const initials = (p.full_name||'?').split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2);
const roleLabel = p.role.charAt(0).toUpperCase() + p.role.slice(1);
const dotColor = currentViewedTab==='read' ? '#22c55e' : '#ef4444';
return `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:0.5px solid var(--border-light)">
<div style="width:32px;height:32px;border-radius:50%;background:var(--bg);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;color:var(--text);flex-shrink:0">${initials}</div>
<div style="flex:1;min-width:0">
<div style="font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.full_name||p.email}</div>
<div style="font-size:11px;color:var(--muted)">${roleLabel}</div>
</div>
<div style="width:8px;height:8px;border-radius:50%;background:${dotColor};flex-shrink:0"></div>
</div>`;
}).join('');

reminderWrap.style.display = currentViewedTab==='notread' && notReadUsers.length > 0 ? 'block' : 'none';
}

window.sendReminder = async function() {
const a = allAnns.find(x => x.id === currentViewedAnnId);
if (!a) return;

const btn = document.getElementById('sendReminderBtn');
btn.disabled = true;
btn.textContent = 'Refreshing…';

try {
  // Refresh read history immediately before selecting reminder recipients.
  await refreshViewedData();
  renderAnns();
  renderViewedList();

  const viewed = viewedMap[currentViewedAnnId] || new Set();
  const notReadUsers = allProfilesList.filter(p =>
    !viewed.has(normalizeAnnouncementEmail(p.email))
  );

  if (!notReadUsers.length) {
    showToast('Everyone has read this announcement.');
    return;
  }

  if (!confirm(`Send a Push reminder to ${notReadUsers.length} residents who have not read this announcement?`)) {
    return;
  }

  btn.textContent = 'Sending…';

  const { data: { session: pushSession } } = await supabase.auth.getSession();
  if (!pushSession) throw new Error('Session expired. Please sign in again.');

  const { data: targetProfiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, email')
    .neq('role', 'admin')
    .in('email', notReadUsers.map(p => p.email));

  if (profilesError) throw profilesError;

  const targetIds = (targetProfiles || []).map(profile => profile.id);
  if (!targetIds.length) {
    showToast('No eligible resident accounts were found for the reminder.', true);
    return;
  }

  let sentCount = 0;
  let failedCount = 0;
  let unavailableCount = 0;
  const requestErrors = [];

  // Keep the existing one-user-per-request pattern. The API reports whether
  // that user's active Push subscriptions actually accepted the notification.
  for (const uid of targetIds) {
    try {
      const response = await fetch('/api/send-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${pushSession.access_token}`
        },
        body: JSON.stringify({
          user_id: uid,
          title: '📢 Reminder: ' + a.title,
          message: 'Please check the latest announcement',
          url: '/pages/announcements.html'
        })
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.success !== true) {
        failedCount++;
        requestErrors.push(result?.error || `HTTP ${response.status}`);
        continue;
      }

      const sent = Number(result.sent || 0);
      const failed = Number(result.failed || 0);
      sentCount += sent;
      failedCount += failed;

      if (sent === 0 && failed === 0) unavailableCount++;
    } catch (error) {
      failedCount++;
      requestErrors.push(error?.message || 'Network error');
    }
  }

  const summary = `Reminder results: ${sentCount} Push notification(s) sent, ${failedCount} failed, ${unavailableCount} user(s) had no active Push subscription or had Push disabled.`;

  if (failedCount > 0) {
    console.error('Announcement reminder delivery errors:', requestErrors);
    showToast(summary, true);
  } else if (sentCount === 0) {
    showToast(summary, true);
  } else {
    showToast(summary);
  }
} catch (error) {
  console.error('sendReminder failed:', error);
  showToast(error?.message || 'Failed to send reminder.', true);
} finally {
  btn.disabled = false;
  btn.textContent = '🔔 Send Reminder to Unread Users';
}
};

// Push Notifications
const VAPID_PUBLIC_KEY = 'BNyzSuyh9RRzRLNiPq1mngiuEH35QX3smFJoYQGWdOSdu_4koNy4s65I8WUpI1gxanRgJLNU0gDJfhW1PUdxQrI';
function urlBase64ToUint8Array(base64String) {
const padding = '='.repeat((4-base64String.length%4)%4);
const base64 = (base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
const rawData = window.atob(base64);
const outputArray = new Uint8Array(rawData.length);
for (let i=0;i<rawData.length;++i) outputArray[i]=rawData.charCodeAt(i);
return outputArray;
}
let swRegistration = null;
async function initServiceWorker() {
const btn = document.getElementById('enablePushBtn');
if (!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)) {
if (btn) btn.style.display = 'none';
return;
}
try {
swRegistration = await navigator.serviceWorker.register('/sw.js');
const permission = Notification.permission;

if (permission === 'default') {
if (btn) btn.style.display = 'inline-flex';
} else {
if (btn) btn.style.display = 'none';
}

// Never infer that BMS notifications are enabled from browser permission.
// The browser can remain "granted" after the user turns BMS notifications OFF.
// Only restore a subscription when the server explicitly confirms push_enabled=true.
if (permission === 'granted') {
  await subscribeUser();
}
} catch(e) {
if (btn) btn.style.display = 'none';
console.warn('Push service worker initialisation failed:', e);
}
}
async function subscribeUser() {
if (!swRegistration) return;
try {
// Fail closed: a missing profile, a database error, or push_enabled=false
// must never recreate a subscription or turn notifications back on.
const { data: profile, error: profileError } = await supabase
  .from('profiles')
  .select('push_enabled')
  .eq('id', user.id)
  .maybeSingle();

if (profileError) throw profileError;
if (profile?.push_enabled !== true) return;

let sub = await swRegistration.pushManager.getSubscription();
if (!sub) {
  sub = await swRegistration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
  });
}

const { error: subscriptionError } = await supabase
  .from('push_subscriptions')
  .upsert(
    { user_id: user.id, subscription: sub.toJSON() },
    { onConflict: 'user_id' }
  );

if (subscriptionError) throw subscriptionError;
} catch(e) {
console.warn('Push subscription sync skipped:', e);
}
}
initServiceWorker();

window.openAttachModal = function(url, type, name) {
const modal = document.getElementById('attachModal');
const content = document.getElementById('attachContent');
const dl = document.getElementById('attachDownload');
dl.href = url;
dl.download = name;
if (type === 'pdf') {
content.innerHTML = `<iframe src="${url}" style="width:88vw;height:85vh;border:none;border-radius:8px;background:#fff"></iframe>`;
} else {
content.innerHTML = `<img src="${url}" style="max-width:88vw;max-height:85vh;object-fit:contain;border-radius:8px">`;
}
modal.style.display = 'flex';
document.body.style.overflow = 'hidden';
};
window.closeAttachModal = function() {
document.getElementById('attachModal').style.display = 'none';
document.getElementById('attachContent').innerHTML = '';
document.body.style.overflow = '';
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') window.closeAttachModal(); });

await loadAnnouncements();
