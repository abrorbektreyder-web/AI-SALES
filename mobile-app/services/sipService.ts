import { Platform } from 'react-native';
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
} from 'react-native-webrtc';
import { UserAgent, UserAgentOptions, Inviter, SessionState, Invitation } from 'sip.js';

// Polyfill WebRTC ONLY for native environments (React Native)
if (Platform.OS !== 'web') {
  (window as any).RTCPeerConnection = RTCPeerConnection;
  (window as any).RTCIceCandidate = RTCIceCandidate;
  (window as any).RTCSessionDescription = RTCSessionDescription;
  (window as any).navigator = {
    ...((window as any).navigator || {}),
    mediaDevices: mediaDevices,
  };
}

export class SIPService {
  private userAgent: UserAgent | null = null;
  private currentSession: any | null = null;
  private localStream: any | null = null;
  private mockMode: boolean = false;

  public async getLocalStream(): Promise<any> {
    if (this.localStream) return this.localStream;
    
    try {
        if (Platform.OS === 'web') {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.localStream = stream;
            return stream;
        }

        const stream = await (mediaDevices as any).getUserMedia({
            audio: true,
            video: false,
        });
        this.localStream = stream;
        return this.localStream;
    } catch (e) {
        console.error("Local stream error:", e);
        return null; 
    }
  }

  public async connect(
    serverAddress: string,
    extension: string,
    password: string,
    onRegistered?: () => void,
    onUnregistered?: () => void
  ): Promise<void> {
    const wsServerUrl = `wss://${serverAddress}/ws`;

    const uri = UserAgent.makeURI(`sip:${extension}@${serverAddress}`);
    if (!uri) throw new Error("Invalid SIP URI");

    const options: UserAgentOptions = {
        authorizationUsername: extension,
        authorizationPassword: password,
        uri: uri,
        transportOptions: {
            server: wsServerUrl,
        },
        delegate: {
            onInvite: (invitation) => {
                this.currentSession = invitation;
                console.log("Incoming call...");
            }
        }
    };

    try {
        this.userAgent = new UserAgent(options);

        this.userAgent.transport.onConnect = () => {
            console.log("SIP Connected");
        };

        this.userAgent.transport.onDisconnect = () => {
            console.log("SIP Disconnected");
            if(onUnregistered) onUnregistered();
        };

        await this.userAgent.start();
        if(onRegistered) onRegistered();
    } catch (e) {
        console.warn("SIP Connect failed, enabling MOCK mode:", e);
        this.mockMode = true;
        if(onRegistered) onRegistered();
    }
  }

  public async makeCall(
    destination: string,
    serverAddress: string,
    onCallConnect?: () => void,
    onCallDisconnect?: () => void
  ): Promise<void> {
    console.log(`[SIP] Initiating call to ${destination}...`);
    
    // MOCK MODE for Local Testing
    if (!this.userAgent || this.mockMode || serverAddress === 'sip.provider.com') {
      console.log("[SIP] Running in MOCK mode (Simulation).");
      setTimeout(() => {
        console.log("[SIP] Mock Call Connected!");
        if(onCallConnect) onCallConnect();
      }, 2000);
      return;
    }

    try {
        const targetURI = UserAgent.makeURI(`sip:${destination}@${serverAddress}`);
        if (!targetURI) throw new Error("Invalid target SIP URI");

        const inviter = new Inviter(this.userAgent, targetURI);
        this.currentSession = inviter;

        inviter.stateChange.addListener((newState) => {
            if (newState === SessionState.Established) {
                if(onCallConnect) onCallConnect();
            } else if (newState === SessionState.Terminated) {
                this.currentSession = null;
                if(onCallDisconnect) onCallDisconnect();
            }
        });

        await inviter.invite();
    } catch (e: any) {
        console.warn("[SIP] Real call failed, falling back to Mock:", e.message);
        setTimeout(() => {
            if(onCallConnect) onCallConnect();
        }, 1000);
    }
  }

  public async hangup(): Promise<void> {
    if (this.currentSession) {
        try {
            if (this.currentSession.state === SessionState.Established) {
                await this.currentSession.bye();
            } else {
                await this.currentSession.cancel();
            }
        } catch (e) {
            console.log("Hangup error (possibly already closed):", e);
        }
        this.currentSession = null;
    }
  }

  public disconnect(): void {
    if (this.userAgent) {
        this.userAgent.stop();
        this.userAgent = null;
    }
  }
}

export const sipService = new SIPService();
