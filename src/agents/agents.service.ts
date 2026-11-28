import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
@Injectable()
export class AgentsService {
  constructor(private readonly llmService: LlmService) {}

  async run(message: string): Promise<string> {
    const response = await this.llmService.generateResponse(message);
    return response;
  }
}
