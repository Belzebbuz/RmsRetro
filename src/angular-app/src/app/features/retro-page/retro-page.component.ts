import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { ApiService } from '../../services/grpc-services/api.service';
import { ActivatedRoute } from '@angular/router';
import { TuiTilesComponent, TuiTile, TuiProgressCircle, TuiProgress } from '@taiga-ui/kit';
import { NewCard } from './new-card/new-card.model';
import { ColumnContentComponent } from './column-content/column-content.component';
import { Subscription } from 'rxjs';
import { MessageHubService } from '../../services/grpc-services/message-hub.service';
import { RoomModel } from '../../services/grpc-services/models/room.model';
import { TimerTickEvent } from '../../../generated/hub_api';
import { TuiButton, tuiDialog, TuiIcon, TuiAppearance } from '@taiga-ui/core';
import { StartVoteDialogComponent } from '../start-vote-dialog/start-vote-dialog.component';
import { StartTimerDialogComponent } from '../start-timer-dialog/start-timer-dialog.component';
import { AuthService } from '../../services/grpc-services/auth.service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MetadataService } from '../../services/metadata.service';
@Component({
  selector: 'app-retro-page',
  templateUrl: './retro-page.component.html',
  styleUrl: './retro-page.component.less',
  imports: [
    TuiTilesComponent,
    TuiTile,
    ColumnContentComponent,
    TuiButton,
    TuiIcon,
    TuiProgress,
    TuiProgressCircle,
    TuiAppearance,
  ],
})
export class RetroPageComponent implements OnInit, OnDestroy {
  api = inject(ApiService);
  auth = inject(AuthService);
  hub = inject(MessageHubService);
  route = inject(ActivatedRoute);
  roomId!: string;
  roomInfo!: RoomModel;
  timer?: string;
  client: HttpClient = inject(HttpClient);
  metadata = inject(MetadataService);
  protected timerSoundOff = false;

  protected timerMaxValue = 0;
  protected timerCurrentValue = 0;
  protected order = new Map();
  protected newCards: NewCard[] = [];
  private subscription!: Subscription;
  private readonly dialogStartVote = tuiDialog(StartVoteDialogComponent, {
    dismissible: true,
    label: 'Начать голосование',
  });
  private readonly dialogStartTimer = tuiDialog(StartTimerDialogComponent, {
    dismissible: true,
    label: 'Поставить таймер',
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.roomId = id;
  }

  async ngOnInit() {
    await this.InitRoomBackend();
    const soundOff = localStorage.getItem('soundOff');
    if (soundOff && soundOff === 'true') {
      this.timerSoundOff = true;
    }
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }

  playTimerSound() {
    if (this.timerSoundOff) return;

    const audio = new Audio('assets/music/timer_music.wav');
    audio.play();
  }

  private async InitRoomBackend() {
    await this.auth.activateUser();
    await this.api.connect(this.roomId);
    this.setupSSEWithHeaders();
    this.roomInfo = await this.api.getRoom(this.roomId);
    this.subscription = this.hub.subscribe(this.roomId).subscribe({
      next: async (message) => {
        if (message.stateChanged) {
          this.roomInfo = await this.api.getRoom(this.roomId);
        }
        if (message.timerTick) {
          this.handleTimertick(message.timerTick);
        }
      },
    });
  }
  private setupSSEWithHeaders() {
    const headers = new HttpHeaders().set('x-player-id', this.metadata.getPlayerId()!);

    this.client
      .get(`https://localhost:5080/events/${this.roomId}`, {
        headers,
        observe: 'events', // Обрабатываем события как поток
        responseType: 'text',
      })
      .subscribe({
        next: (event: any) => {
          console.log(event);
        },
        error: (err) => {
          console.error('SSE connection failed:', err);
        },
        complete: () => {
          console.log('SSE connection closed');
        },
      });
  }
  private handleTimertick(event: TimerTickEvent) {
    if (event.currentValue > 0) {
      this.timer = `${event.currentValue} seconds left`;
      this.timerMaxValue = event.totalValue;
      this.timerCurrentValue = event.currentValue;
    } else {
      if (this.timer) this.playTimerSound();
      this.timer = undefined;
    }
  }

  async startTimer() {
    if (!this.timer) {
      this.dialogStartTimer(this.roomId).subscribe();
    } else {
      await this.api.pauseTimer(this.roomId);
    }
  }

  async startVote() {
    if (this.roomInfo.isVoteStarted) {
      await this.api.stopVote(this.roomId);
    } else {
      this.dialogStartVote(this.roomId).subscribe();
    }
  }

  toggleSound() {
    this.timerSoundOff = !this.timerSoundOff;
    localStorage.setItem('soundOff', this.timerSoundOff ? 'true' : 'false');
  }
}
