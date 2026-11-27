import { Injectable } from '@nestjs/common';

@Injectable()
export class AgentsService {
  async run(message: string): Promise<string> {
    // Implement your logic here
    return `Processed message: ${message}`;
  }
}
