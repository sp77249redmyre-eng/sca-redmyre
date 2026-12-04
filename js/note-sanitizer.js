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
})(window);
