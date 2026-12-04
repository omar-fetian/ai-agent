import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppService } from './app.service';

// Expose the root route and health check separately from the chat API.
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly dataSource: DataSource,
  ) {}

  // Return the starter greeting from AppService.
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // Check both the HTTP process and PostgreSQL without calling Groq.
  @Get('health')
  async getHealth() {
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'ok', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'unavailable',
      });
    }
  }
}
