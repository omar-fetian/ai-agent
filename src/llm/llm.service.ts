import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class LlmService {
  private client: OpenAI;
  private model: string;

  constructor(private readonly configService: ConfigService) {
    this.client = new OpenAI({
      apiKey: this.configService.getOrThrow('GROQ_API_KEY'),
      baseURL: this.configService.getOrThrow('GROQ_BASE_URL'),
    });
    this.model = this.configService.getOrThrow('GROQ_MODEL');
  }

  async generateResponse(message: string, instruction: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: message }
      ],
    });

    return response.choices[0]?.message?.content ?? '';
  }
}
