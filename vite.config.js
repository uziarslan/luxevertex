import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { handler as contactHandler } from './netlify/functions/contact.mjs';
import { handler as orderHandler } from './netlify/functions/order.mjs';

function localContactFunction() {
  return {
    name: 'local-contact-function',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = new URL(request.url || '/', 'http://localhost').pathname;
        const apiHandlers = { '/api/contact': contactHandler, '/api/order': orderHandler };
        const handler = apiHandlers[pathname];
        if (!handler) return next();

        let body = '';
        try {
          for await (const chunk of request) {
            body += chunk.toString();
            if (body.length > 12_000) {
              response.statusCode = 413;
              response.setHeader('Content-Type', 'application/json; charset=utf-8');
              response.end(JSON.stringify({ error: 'Your message is too long. Please shorten it and try again.' }));
              return;
            }
          }

          const result = await handler({
            httpMethod: request.method,
            headers: request.headers,
            body,
          });
          response.writeHead(result.statusCode, result.headers);
          response.end(result.body);
        } catch (error) {
          console.error('Local contact function failed:', error);
          response.statusCode = 500;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify({ error: 'The local contact service failed. Check the development server log.' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const key of ['MAILTRAP_API_TOKEN', 'MAILTRAP_TEMPLATE_UUID', 'MAILTRAP_FROM_EMAIL', 'CONTACT_TO_EMAIL']) {
    if (!process.env[key] && env[key]) process.env[key] = env[key];
  }

  return {
    plugins: [react(), localContactFunction()],
    server: { host: '127.0.0.1', port: 3000, strictPort: true },
  };
});
