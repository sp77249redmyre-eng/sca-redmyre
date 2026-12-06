(function (global) {
  global.sanitizeNoteHtml = function (html) {
    const value = html == null ? '' : String(html);

    if (global.DOMPurify && typeof global.DOMPurify.sanitize === 'function') {
      return global.DOMPurify.sanitize(value, {
        ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'span', 'ol', 'ul', 'li'],
        ALLOWED_ATTR: ['style', 'class', 'data-list', 'contenteditable']
      });
    }

    // Fail closed as plain text if the CDN library cannot be loaded.
    return value.replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character]));
  };

  // 2026-12-06 추가: Complaints(입주자 요청) 전용. 본문/답장에 이미지 삽입 기능이
  // 있어서 sanitizeNoteHtml의 허용 태그(이미지 없음)로는 이미지가 지워짐 — 그래서
  // img를 추가로 허용한 별도 함수. 기존 sanitizeNoteHtml(quotes/reports/works가
  // 쓰는 함수)은 한 글자도 안 건드림.
  global.sanitizeRichHtml = function (html) {
    const value = html == null ? '' : String(html);

    if (global.DOMPurify && typeof global.DOMPurify.sanitize === 'function') {
      return global.DOMPurify.sanitize(value, {
        ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'span', 'ol', 'ul', 'li', 'img'],
        ALLOWED_ATTR: ['style', 'class', 'data-list', 'contenteditable', 'src', 'alt', 'width', 'height']
      });
    }

    // Fail closed as plain text if the CDN library cannot be loaded.
    return value.replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character]));
  };
})(window);
