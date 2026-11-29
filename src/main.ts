import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

// Build the HTTP app from AppModule.
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Hide the Express header, limit request bodies, and enable graceful shutdown.
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '16kb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '16kb' });
  app.enableShutdownHooks();
  // Use the configured address. The ticket demo supplies a loopback host.
  const port = process.env.PORT ?? 3000;
  const host = process.env.HOST;
  if (host) {
    await app.listen(port, host);
  } else {
    await app.listen(port);
  }
}
// Start the app when Node runs this file.
void bootstrap();
