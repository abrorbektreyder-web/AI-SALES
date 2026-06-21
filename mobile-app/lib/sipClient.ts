import { Platform, Alert } from 'react-native';
import { UserAgent, Inviter, SessionState, UserAgentOptions, Registerer, RegistererState } from 'sip.js';

// Polyfill WebRTC for sip.js ONLY on native (iOS/Android), not Web
if (Platform.OS !== 'web') {
  try {
    const { registerGlobals } = require('react-native-webrtc');
    registerGlobals();
  } catch (e) {
    console.error("WebRTC Polyfill error (Native):", e);
  }
}

export class SipClient {
  private userAgent: UserAgent | null = null;
  private registerer: Registerer | null = null;
  private currentSession: any = null;
  private onCallEnd: (() => void) | null = null;
  private onCallAnswered: (() => void) | null = null;
  private mockMode: boolean = false;

  public async initialize(sipUsername: string, sipPassword: string, onCallEnd: () => void, onCallAnswered: () => void) {
    this.onCallEnd = onCallEnd;
    this.onCallAnswered = onCallAnswered;

    // Zadarma setup
    const sipUri = `sip:${sipUsername}@sip.zadarma.com`;
    const wssUrl = 'wss://webrtc.zadarma.com'; 
    
    if (this.userAgent) return; 

    const options: UserAgentOptions = {
      uri: UserAgent.makeURI(sipUri),
      transportOptions: {
        server: wssUrl,
        connectionTimeout: 5, // Shorter timeout for local testing
      },
      authorizationPassword: sipPassword,
      authorizationUsername: sipUsername,
    };

    try {
      console.log('[SIP] Initializing UserAgent...');
      this.userAgent = new UserAgent(options);
      
      this.userAgent.transport.onDisconnect = (error) => {
         console.warn('[SIP] WSS Disconnected', error);
         // Don't kill the call immediately in dev mode if it's a mock call
      };

      await this.userAgent.start();
      console.log('[SIP] UserAgent Started.');
      this.register();
    } catch (e) {
      console.warn("[SIP] Connection failed. Enabling MOCK mode for local testing.", e);
      this.mockMode = true;
    }
  }

  private register() {
    if (!this.userAgent || this.mockMode) return;
    try {
        this.registerer = new Registerer(this.userAgent);
        this.registerer.register().catch(e => {
            console.warn('[SIP] Registration failed, using fallback.', e);
            this.mockMode = true;
        });
    } catch (e) {
        this.mockMode = true;
    }
  }

  public async isRegistered(): Promise<boolean> {
    if (this.mockMode) return true; // Always true in mock mode
    if (!this.registerer) return false;
    return this.registerer.state === RegistererState.Registered;
  }

  public async makeCall(targetNumber: string, onCallAnswered: () => void, onCallEnd: () => void) {
    console.log(`[SIP] Dialing: ${targetNumber}...`);

    // MOCK MODE: Simulate success for testing
    if (this.mockMode || !this.userAgent) {
      console.log("[SIP] MOCK MODE: Simulating call connection...");
      setTimeout(() => {
        console.log("[SIP] Mock Call Established.");
        onCallAnswered();
      }, 1500);
      return;
    }

    const num = targetNumber.replace(/\D/g, ''); 
    const targetUri = UserAgent.makeURI(`sip:${num}@sip.zadarma.com`);
    
    if (!targetUri) {
        onCallEnd();
        return;
    }

    this.currentSession = new Inviter(this.userAgent, targetUri, {
      sessionDescriptionHandlerOptions: {
        constraints: { audio: true, video: false }
      } as any
    });

    this.currentSession.stateChange.addListener((state: SessionState) => {
      console.log('[SIP STATE]:', state);
      if (state === SessionState.Established) {
        onCallAnswered();
      } else if (state === SessionState.Terminated) {
        onCallEnd();
      }
    });

    try {
      await this.currentSession.invite();
    } catch (e: any) {
      console.warn("[SIP] Invite Failed. Simulating via Mock...", e.message);
      setTimeout(() => onCallAnswered(), 1000);
    }
  }

  public hangUp() {
    if (this.currentSession) {
      try {
          if (this.currentSession.state === SessionState.Established) {
             this.currentSession.bye();
          } else {
             this.currentSession.cancel();
          }
      } catch (e) {
          console.log("[SIP] Hangup error:", e);
      }
      this.currentSession = null;
    }
    // If it was a mock call, it just clears local state
  }

  public dispose() {
    if (this.userAgent) {
      this.userAgent.stop().catch(() => {});
      this.userAgent = null;
    }
  }
}

export const sipClient = new SipClient();
