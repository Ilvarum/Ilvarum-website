/* ILVARUM · Macht Name und Anschrift in Impressum und Datenschutzerklärung lesbar.
   Im Quelltext stehen sie nur verschlüsselt, damit einfache Sammelprogramme sie nicht finden.
   Ohne dieses Skript zeigt die Seite dieselben Angaben als Grafik. */
(function () {
  'use strict';
  var nodes = document.querySelectorAll('[data-enc]');
  var decoder = window.TextDecoder ? new TextDecoder('utf-8') : null;
  Array.prototype.forEach.call(nodes, function (el) {
    try {
      var raw = window.atob(el.getAttribute('data-enc'));
      var key = el.getAttribute('data-k') || '';
      var bytes = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i) ^ key.charCodeAt(i % key.length);
      var text = decoder ? decoder.decode(bytes) : decodeURIComponent(escape(String.fromCharCode.apply(null, bytes)));
      var span = document.createElement('span');
      span.className = 'enc-text';
      span.textContent = text;
      while (el.firstChild) el.removeChild(el.firstChild);
      el.appendChild(span);
      el.classList.add('is-open');
    } catch (e) {
      /* Dann bleibt die Grafik stehen, die Angaben sind trotzdem lesbar. */
    }
  });
})();
