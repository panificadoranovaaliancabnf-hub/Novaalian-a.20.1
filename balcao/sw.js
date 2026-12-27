/* Panificadora Nova Alianca - balcao/ADM - service worker 20261227-impressora-auto
   Atualizacao automatica: versao nova assume (skipWaiting/clients.claim)
   e a pagina recarrega 1x. NUNCA apaga o armazenamento local: sacola, fila
   offline, mesa travada, PIN e config da impressora voltam iguais.
   NUNCA cacheia Firebase/Firestore/pedidos nem POST: pedido e status
   sempre vem da rede; offline, o cardapio abre do cache. */
'use strict';
var CACHE = 'na-balcao-20261227-impressora-auto';
var NUCLEO = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
var NUNCA_CACHEAR = ['firestore.googleapis.com', 'firebaseio.com',
  'identitytoolkit.googleapis.com', 'securetoken.googleapis.com',
  'wa.me', 'api.whatsapp.com'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(NUCLEO.map(function (u) {
      return c.add(u).catch(function () { /* item ausente nao trava */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.filter(function (n) {
      return n.indexOf('na-') === 0 && n !== CACHE;
    }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
function podeCachear(url) {
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') return false;
  for (var i = 0; i < NUNCA_CACHEAR.length; i++) {
    if (url.hostname.indexOf(NUNCA_CACHEAR[i]) !== -1) return false;
  }
  if (/nova_alianca_orders|firestore|pedidos/i.test(url.pathname + url.search)) return false;
  return true;
}
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return; /* POST nunca passa pelo cache */
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (!podeCachear(url)) return; /* Firebase/pedidos: rede direta */
  if (req.mode === 'navigate') {
    /* Pagina: rede primeiro (versao nova entra sozinha); sem rede,
       abre a copia guardada (cardapio/painel offline, mesa preservada). */
    e.respondWith(fetch(req).then(function (resp) {
      if (resp && resp.ok) {
        var copia = resp.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', copia); });
      }
      return resp;
    }).catch(function () {
      return caches.match('./index.html', { ignoreSearch: true })
        .then(function (r) { return r || caches.match('./', { ignoreSearch: true }); });
    }));
    return;
  }
  /* Arquivos (icones/manifest/CDN do visual): cache primeiro, atualiza
     por tras. Dados de pedido nao passam por aqui (ver podeCachear). */
  e.respondWith(caches.match(req, { ignoreSearch: false }).then(function (guardado) {
    var rede = fetch(req).then(function (resp) {
      if (resp && (resp.ok || resp.type === 'opaque')) {
        var copia = resp.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
      }
      return resp;
    }).catch(function () { return guardado; });
    return guardado || rede;
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      if ('focus' in lista[i]) return lista[i].focus();
    }
    if (clients.openWindow) return clients.openWindow('./');
  }));
});
