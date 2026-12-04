import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { LlmService } from '../src/llm/llm.service';
import { getDataSourceToken } from '@nestjs/typeorm';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(LlmService)
      .useValue({})
      .overrideProvider(getDataSourceToken())
      .useValue({
        isInitialized: true,
        options: { type: 'postgres' },
        entityMetadatas: [],
        manager: {},
        destroy: jest.fn().mockResolvedValue(undefined),
        getRepository: jest.fn(() => ({})),
        query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  afterEach(async () => {
    await app.close();
  });

  it('checks PostgreSQL without contacting Groq', () =>
    request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok', database: 'ok' }));
});
