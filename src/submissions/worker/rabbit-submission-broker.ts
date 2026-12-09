import amqp, {
  type ChannelModel,
  type ConfirmChannel,
  type Channel,
} from 'amqplib';
import { jobMessage, ProcessSubmissionJob } from './process-submission-job';

/** Confirmed durable publishing and manual ack only after DB processing. */
export class RabbitSubmissionBroker {
  private constructor(
    private readonly connection: ChannelModel,
    private readonly publisher: ConfirmChannel,
    private readonly consumer: Channel,
    readonly queue: string
  ) {}
  private failed = false;
  private returned = new Set<string>();
  static async connect(
    url: string,
    queue = 'leetcode.submissions.v1',
    concurrency = 1
  ) {
    if (
      !/^amqps?:\/\//.test(url) ||
      !/^[a-zA-Z0-9._-]{1,100}$/.test(queue) ||
      !Number.isInteger(concurrency) ||
      concurrency < 1 ||
      concurrency > 10
    )
      throw new Error('Invalid broker configuration');
    const connection = await amqp.connect(url, { timeout: 5000 });
    let publisher: ConfirmChannel | undefined;
    let consumer: Channel | undefined;
    try {
      // Attach immediately: connection errors must never be unhandled.
      connection.on('error', () => undefined);
      publisher = await connection.createConfirmChannel();
      publisher.on('error', () => undefined);
      consumer = await connection.createChannel();
      consumer.on('error', () => undefined);
      await publisher.assertQueue(`${queue}.dead`, {
        durable: true,
        arguments: { 'x-queue-type': 'quorum' },
      });
      await publisher.assertQueue(queue, {
        durable: true,
        arguments: {
          'x-queue-type': 'quorum',
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': `${queue}.dead`,
        },
      });
      await consumer.prefetch(concurrency);
      const broker = new RabbitSubmissionBroker(
        connection,
        publisher,
        consumer,
        queue
      );
      const fail = () => {
        broker.failed = true;
      };
      for (const emitter of [connection, publisher, consumer]) {
        emitter.on('close', fail);
        emitter.on('error', fail);
      }
      publisher.on('return', message => {
        if (message.properties.messageId)
          broker.returned.add(message.properties.messageId);
      });
      return broker;
    } catch (error) {
      await connection.close().catch(() => undefined);
      throw error;
    }
  }
  healthy() {
    return !this.failed;
  }
  async publish(jobId: string): Promise<void> {
    if (this.failed) throw new Error('Broker unavailable');
    const content = Buffer.from(JSON.stringify(jobMessage.parse({ jobId })));
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.failed = true;
        reject(new Error('Broker confirmation timed out'));
      }, 5000);
      this.publisher.sendToQueue(
        this.queue,
        content,
        {
          persistent: true,
          messageId: jobId,
          contentType: 'application/json',
          mandatory: true,
        },
        error => {
          clearTimeout(timer);
          const returned = this.returned.delete(jobId);
          if (error || returned)
            reject(new Error('Broker did not confirm routing'));
          else resolve();
        }
      );
    });
  }
  async consume(processor: Pick<ProcessSubmissionJob, 'execute'>) {
    return this.consumer.consume(
      this.queue,
      message => {
        if (!message) {
          this.failed = true;
          return;
        }
        void (async () => {
          let jobId: string;
          try {
            if (message.content.length > 1024)
              throw new Error('Oversized message');
            jobId = jobMessage.parse(
              JSON.parse(message.content.toString('utf8'))
            ).jobId;
          } catch {
            this.consumer.nack(message, false, false);
            return;
          }
          while (this.healthy()) {
            try {
              await processor.execute(jobId);
              this.consumer.ack(message);
              return;
            } catch {
              // Keep this delivery unacked during a DB outage. Repeated channel
              // reconnects would exhaust quorum delivery limits without a claim.
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }
        })().catch(() => {
          this.failed = true;
        });
      },
      { noAck: false }
    );
  }
  async close() {
    this.failed = true;
    await this.connection.close().catch(() => undefined);
  }
}
