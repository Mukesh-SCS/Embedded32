import http from 'node:http';
import serve from 'serve-handler';
// Bind only to loopback. No network interface enumeration or LAN access needed.
http
  .createServer((request, response) =>
    serve(request, response, {
      public: '.e2e-pages',
      cleanUrls: true,
      directoryListing: false,
      symlinks: false,
    })
  )
  .listen(4173, '127.0.0.1');
