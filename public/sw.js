// Service worker mínimo: permite instalar la app en el celular. No guarda nada en caché (los precios siempre son los actuales).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
