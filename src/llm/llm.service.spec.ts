import { ConfigService } from '@nestjs/config';
import { LlmService } from './llm.service';

// Check provider failures without a live Groq connection.
describe('LlmService response handling', () => {
  const input = [{ role: 'user', content: 'Hello' }] as const;
  let fetchMock: jest.SpyInstance;
  let service: LlmService;

  // Replace fetch so each test controls the provider response.
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
    service = new LlmService(
      new ConfigService({
        GROQ_API_KEY: 'test-key',
        GROQ_BASE_URL: 'https://example.test/openai/v1',
        GROQ_MODEL: 'test-model',
      }),
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('maps provider throttling to an unavailable response without retrying', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { message: 'Provider error' } }, { status: 429 }),
    );

    await expect(
      service.generateResponseWithTools([...input], 'Reply in Egyptian Arabic'),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects an empty model reply', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ model: 'test-model', status: 'completed', output: [] }),
    );

    await expect(
      service.generateResponseWithTools([...input], 'Reply in Egyptian Arabic'),
    ).rejects.toMatchObject({ status: 502 });
  });
});
