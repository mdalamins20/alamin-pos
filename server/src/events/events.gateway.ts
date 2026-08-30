import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' } })
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
  }

  emitLowStockAlert(productName: string, stock: number) {
    this.server.emit('alert', {
      type: 'LOW_STOCK',
      message: `Product ${productName} is low on stock (${stock} left).`,
    });
  }

  emitHighDueAlert(customerName: string, dueAmount: number) {
    this.server.emit('alert', {
      type: 'HIGH_DUE',
      message: `Customer ${customerName} has high due (${dueAmount}).`,
    });
  }
}
