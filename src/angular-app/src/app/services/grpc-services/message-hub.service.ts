import { inject, Injectable } from '@angular/core';
import {
  HubApiServiceClient,
  HubApiServiceDefinition,
  NotificationEvent,
  SubscribeRequest,
} from '../../../generated/hub_api';
import { GrpcService } from './grpc.service';
import { catchError, count, defer, delay, from, Observable, retry, retryWhen } from 'rxjs';
import { ClientError } from 'nice-grpc-web';
import { TuiAlertService } from '@taiga-ui/core';

@Injectable({
  providedIn: 'root',
})
export class MessageHubService {
  client: HubApiServiceClient;
  private readonly alerts = inject(TuiAlertService);

  constructor(private readonly grpc: GrpcService) {
    this.client = grpc.getHubClient(HubApiServiceDefinition);
  }

  subscribe(roomId: string): Observable<NotificationEvent> {
    return defer(() => {
      return from(this.getGrpcStream(roomId));
    }).pipe(
      retry({
        count: 5,
        delay: 1000,
        resetOnSuccess: true,
      })
    );
  }

  private getGrpcStream(roomId: string) {
    const request = SubscribeRequest.create();
    request.channelId = roomId;
    const call = this.client.subscribe(request);
    return call;
  }
}
