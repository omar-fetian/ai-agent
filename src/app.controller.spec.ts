import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DataSource } from 'typeorm';

// Test the root controller on its own without starting the chat API.
describe('AppController', () => {
  let appController: AppController;
  let query: jest.Mock;

  // Create AppController with the AppService it needs.
  beforeEach(async () => {
    query = jest.fn();
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: DataSource, useValue: { query } }],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('reports PostgreSQL as available when the query succeeds', async () => {
      await expect(appController.getHealth()).resolves.toEqual({
        status: 'ok',
        database: 'ok',
      });
    });

    it('returns 503 when PostgreSQL cannot answer the health query', async () => {
      query.mockRejectedValueOnce(new Error('database unavailable'));
      await expect(appController.getHealth()).rejects.toMatchObject({
        status: 503,
      });
    });
  });
});
