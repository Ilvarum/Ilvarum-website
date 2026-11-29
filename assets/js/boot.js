/* ILVARUM · läuft vor dem ersten Zeichnen: merkt sich, dass Skripte laufen
   und ob das Gerät um weniger Bewegung bittet. */
(function () {
  var c = document.documentElement.classList;
  c.add('js');
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) c.add('calm');
  } catch (e) {}
})();
