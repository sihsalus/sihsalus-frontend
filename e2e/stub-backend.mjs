// Solo para comprobar la conexión con BrowserStack sin el servidor DEV: responde que nadie inició sesión.
import http from 'node:http';

http
  .createServer((request, response) => {
    const isSession = request.url.includes('/ws/rest/v1/session');
    response.writeHead(isSession ? 200 : 404, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify(
        isSession ? { authenticated: false, locale: 'es', allowedLocales: ['es', 'en'] } : { error: { message: 'stub' } },
      ),
    );
  })
  .listen(8099, '127.0.0.1');
