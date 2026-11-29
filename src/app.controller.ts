import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

// Expose the root route and health check separately from the chat API.
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Return the starter greeting from AppService.
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // Let a health probe check that the app is running without calling Groq.
  @Get('health')
  getHealth() {
    return { status: 'ok' };
  }
}
