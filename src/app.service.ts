import { Injectable } from '@nestjs/common';

// Supply the greeting used by AppController at GET /.
@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }
}
