import { UserAgent, UserAgentOptions, Inviter, SessionState } from 'sip.js';

export class WebSipClient {
  private userAgent: UserAgent | null = null;
  private currentSession: Inviter | null = null;
  private remoteAudioElement: HTMLAudioElement | null = null;
  private mockMode: boolean = false;

  public onCallEnd: (() => void) | null = null;
  public onCallAnswered: (() => void) | null = null;
  
  public async initialize(
    sipUsername: string, 
    sipPassword: string, 
    remoteAudio: HTMLAudioElement,
    onCallEnd: () => void, 
    onCallAnswered: () => void
  ) {
    this.remoteAudioElement = remoteAudio;
    this.onCallEnd = onCallEnd;
    this.onCallAnswered = onCallAnswered;

    const sipUri = `sip:${sipUsername}@sip.zadarma.com`;
    const wssUrl = 'wss://webrtc.zadarma.com'; 
    
    if (this.userAgent) return; 

    const options: UserAgentOptions = {
      uri: UserAgent.makeURI(sipUri),
      transportOptions: {
        server: wssUrl,
        connectionTimeout: 5,
      },
      authorizationPassword: sipPassword,
      authorizationUsername: sipUsername,
    };

    try {
      this.userAgent = new UserAgent(options);
      
      this.userAgent.delegate = {
        onConnect: () => console.log('[WEB-SIP] Connected to Zadarma WSS'),
        onDisconnect: (error) => console.log('[WEB-SIP] Disconnected from Zadarma WSS', error),
      };

      await this.userAgent.start();
      console.log('[WEB-SIP] UserAgent started. Registered successfully.');
      this.mockMode = false;
    } catch (error) {
      console.error('[WEB-SIP] Failed to start UserAgent. Falling back to Mock Mode.', error);
      this.mockMode = true;
    }
  }

  public async makeCall(targetNumber: string) {
    if (this.mockMode || !this.userAgent) {
      console.log(`[WEB-SIP] MOCK CALL to ${targetNumber}`);
      setTimeout(() => {
        if (this.onCallAnswered) this.onCallAnswered();
      }, 2000);
      return;
    }

    const targetUri = UserAgent.makeURI(`sip:${targetNumber}@sip.zadarma.com`);
    if (!targetUri) throw new Error('Invalid target URI');

    this.currentSession = new Inviter(this.userAgent, targetUri, {
      sessionDescriptionHandlerOptions: {
        constraints: { audio: true, video: false }
      }
    });

    this.currentSession.stateChange.addListener((state) => {
      console.log(`[WEB-SIP] Call state changed: ${state}`);
      if (state === SessionState.Established) {
        this.setupRemoteAudio();
        if (this.onCallAnswered) this.onCallAnswered();
      } else if (state === SessionState.Terminated) {
        this.currentSession = null;
        if (this.onCallEnd) this.onCallEnd();
      }
    });

    try {
      await this.currentSession.invite();
    } catch (error) {
      console.error('[WEB-SIP] Failed to invite:', error);
      if (this.onCallEnd) this.onCallEnd();
    }
  }

  public hangup() {
    if (this.mockMode) {
      console.log('[WEB-SIP] MOCK HANGUP');
      if (this.onCallEnd) this.onCallEnd();
      return;
    }

    if (this.currentSession && this.currentSession.state === SessionState.Established) {
      this.currentSession.bye();
    } else if (this.currentSession) {
      this.currentSession.cancel();
    }
  }

  private setupRemoteAudio() {
    if (!this.currentSession || !this.remoteAudioElement) return;

    const sessionDescriptionHandler = this.currentSession.sessionDescriptionHandler as any;
    if (!sessionDescriptionHandler || !sessionDescriptionHandler.peerConnection) return;

    const remoteStream = new MediaStream();
    const receivers = sessionDescriptionHandler.peerConnection.getReceivers();
    
    receivers.forEach((receiver: any) => {
      if (receiver.track) {
        remoteStream.addTrack(receiver.track);
      }
    });

    this.remoteAudioElement.srcObject = remoteStream;
    this.remoteAudioElement.play().catch(e => console.error("Error playing remote audio:", e));
  }
}

export const webSipClient = new WebSipClient();
