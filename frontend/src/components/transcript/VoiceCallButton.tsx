import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff } from "lucide-react";
import toast from "react-hot-toast";

import { useCartPolling } from "@/hooks/useCartPolling";
import { useOrderPlaced } from "@/hooks/useOrderPlaced";
import { analyticsApi } from "@/api/analytics.api";
import { livekitApi } from "@/api/livekit.api";

import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { setSessionError, withSession } from "@/redux/slices/sessionSlice";
import { fetchCart } from "@/redux/slices/cartSlice";
import { appendEntry, clearTranscript, setStatus } from "@/redux/slices/transcriptSlice";
import { openSignIn } from "@/redux/slices/authSlice";
import { getErrorMessage, isLoginEnded } from "@/lib/errors";
import GuestDetailsDialog from "../order/GuestDetailsDialog";

import type { LocalAudioTrack, RemoteTrack } from "livekit-client";
import { createLocalAudioTrack, Room, RoomEvent, Track } from "livekit-client";

type AnalyticsEndStatus = "completed" | "failed";

// JSON messages the voice agent pushes on the LiveKit data channel, topic "app".
type AppMessage =
  { type: "cart_updated" } | { type: "details_needed" } | { type: "order_placed"; orderId: string };

const APP_TOPIC = "app";
const RECONNECT_TOAST_ID = "livekit-reconnect";
const SIGN_IN_REASON = "Sign in to order by voice";

function parseAppMessage(payload: Uint8Array): AppMessage | null {
  try {
    const data = JSON.parse(new TextDecoder().decode(payload));

    if (data?.type === "cart_updated" || data?.type === "details_needed") {
      return { type: data.type };
    }

    if (data?.type === "order_placed" && typeof data.orderId === "string") {
      return { type: "order_placed", orderId: data.orderId };
    }
  } catch {
    // Not JSON: not ours, ignore.
  }

  return null;
}

export default function VoiceCallButton() {
  const dispatch = useAppDispatch();
  const onOrderPlaced = useOrderPlaced();

  const sessionId = useAppSelector((s) => s.session.sessionId);
  // One status drives the whole component: everything else is derived from it.
  const status = useAppSelector((s) => s.transcript.status);

  const isOpen = useAppSelector((s) => s.restaurant.current?.isOpen ?? false);
  // Whether the visitor is a guest is not known until then.
  const isReady = useAppSelector((s) => s.auth.isReady);
  const isGuest = useAppSelector((s) => s.auth.user === null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const connecting = status === "connecting";
  const reconnecting = status === "reconnecting";
  const recording = status === "listening" || reconnecting;

  useCartPolling(recording, sessionId);

  const roomRef = useRef<Room | null>(null);
  const localAudioTrackRef = useRef<LocalAudioTrack | null>(null);

  const transcriptSegmentIdsRef = useRef<Set<string>>(new Set());

  // Session of the running voice call. LiveKit callbacks and the unmount cleanup outlive the
  // render that created them, so they need the live value; null means no call is active.
  const sessionIdRef = useRef<string | null>(null);

  const audioElementsRef = useRef<Map<string, HTMLMediaElement>>(new Map());

  const recordAnalyticsTurn = (role: "user" | "assistant", text: string) => {
    const currentSessionId = sessionIdRef.current;
    const transcriptText = text.trim();

    if (!currentSessionId || !transcriptText) {
      return;
    }

    void analyticsApi.recordTurn(currentSessionId, role, transcriptText).catch((error) => {
      console.warn("[ANALYTICS TURN ERROR]", error);
    });
  };

  const appendTranscript = (role: "user" | "assistant", text: string) => {
    const transcriptText = text.trim();

    if (!transcriptText) {
      return;
    }

    dispatch(
      appendEntry({
        role,
        text: transcriptText,
        timestamp: new Date().toISOString(),
      }),
    );

    recordAnalyticsTurn(role, transcriptText);
  };

  const removeRemoteAudioElements = useCallback(() => {
    for (const audioElement of audioElementsRef.current.values()) {
      audioElement.pause();
      audioElement.srcObject = null;
      audioElement.remove();
    }

    audioElementsRef.current.clear();
  }, []);

  // The single teardown for stop, unmount, failed start and connection loss.
  const cleanupLiveKit = useCallback(
    async (analyticsStatus: AnalyticsEndStatus = "completed") => {
      const room = roomRef.current;
      const localAudioTrack = localAudioTrackRef.current;
      const voiceSessionId = sessionIdRef.current;

      roomRef.current = null;
      localAudioTrackRef.current = null;
      sessionIdRef.current = null;

      toast.dismiss(RECONNECT_TOAST_ID);

      try {
        if (localAudioTrack) {
          try {
            if (room?.state === "connected") {
              await room.localParticipant.unpublishTrack(localAudioTrack);
            }
          } catch (error) {
            console.warn("Unable to unpublish microphone:", error);
          }

          localAudioTrack.stop();
        }

        removeRemoteAudioElements();

        if (room) {
          room.removeAllListeners();

          if (room.state !== "disconnected") {
            await room.disconnect(true);
          }
        }
      } catch (error) {
        console.error("LiveKit cleanup error:", error);
      } finally {
        transcriptSegmentIdsRef.current.clear();
        dispatch(setStatus("idle"));

        // The session is kept: the cart built during the call must survive hanging up.
        if (voiceSessionId) {
          try {
            await analyticsApi.end(voiceSessionId, analyticsStatus);
          } catch (error) {
            console.warn("[ANALYTICS END ERROR]", error);
          }
        }
      }
    },
    [dispatch, removeRemoteAudioElements],
  );

  const handleRemoteAudioTrack = (track: RemoteTrack) => {
    if (track.kind !== Track.Kind.Audio) {
      return;
    }

    const existingElement = audioElementsRef.current.get(track.sid as string);

    if (existingElement) {
      return;
    }

    const audioElement = track.attach();

    audioElement.autoplay = true;
    audioElement.controls = false;
    audioElement.setAttribute("playsinline", "true");

    document.body.appendChild(audioElement);

    audioElementsRef.current.set(track.sid as string, audioElement);

    void audioElement.play().catch((error) => {
      console.warn("Remote audio autoplay was blocked:", error);
    });
  };

  const handleRemoteAudioTrackRemoved = (track: RemoteTrack) => {
    const audioElement = audioElementsRef.current.get(track.sid as string);

    if (!audioElement) {
      return;
    }

    track.detach(audioElement);

    audioElement.pause();
    audioElement.srcObject = null;
    audioElement.remove();

    audioElementsRef.current.delete(track.sid as string);
  };

  const registerTranscriptHandler = (room: Room) => {
    room.registerTextStreamHandler("lk.transcription", async (reader, participantInfo) => {
      try {
        const rawText = await reader.readAll();
        const text = String(rawText).trim();

        if (!text) {
          return;
        }

        const attributes = reader.info?.attributes ?? {};

        const isUser = participantInfo.identity === room.localParticipant.identity;

        const role: "user" | "assistant" = isUser ? "user" : "assistant";

        const isFinal = attributes["lk.transcription_final"] === "true";

        if (role === "user" && !isFinal) {
          return;
        }

        const segmentId =
          attributes["lk.segment_id"] ?? reader.info?.id ?? `${participantInfo.identity}-${text}`;

        const uniqueKey = `${role}-${segmentId}-${text}`;

        if (transcriptSegmentIdsRef.current.has(uniqueKey)) {
          return;
        }

        transcriptSegmentIdsRef.current.add(uniqueKey);

        appendTranscript(role, text);
      } catch (error) {
        console.warn("[TRANSCRIPT ERROR]", error);
      }
    });
  };

  const start = async () => {
    if (status !== "idle") {
      return;
    }

    if (isGuest) {
      dispatch(openSignIn(SIGN_IN_REASON));
      return;
    }

    try {
      dispatch(clearTranscript());
      dispatch(setStatus("connecting"));

      const { voiceSessionId, token, url } = await dispatch(
        withSession(async (id) => ({ voiceSessionId: id, ...(await livekitApi.getToken(id)) })),
      );

      sessionIdRef.current = voiceSessionId;

      void analyticsApi.start(voiceSessionId).catch((error) => {
        console.warn("[ANALYTICS START ERROR]", error);
      });

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });

      roomRef.current = room;

      registerTranscriptHandler(room);

      let wasConnected = false;

      room.on(RoomEvent.Connected, () => {
        wasConnected = true;

        dispatch(setStatus("listening"));

        toast.success("Connected to voice agent");
      });

      room.on(RoomEvent.Reconnecting, () => {
        dispatch(setStatus("reconnecting"));

        toast.loading("Reconnecting...", {
          id: RECONNECT_TOAST_ID,
        });
      });

      room.on(RoomEvent.Reconnected, () => {
        dispatch(setStatus("listening"));

        toast.dismiss(RECONNECT_TOAST_ID);
        toast.success("Reconnected");
      });

      room.on(RoomEvent.TrackSubscribed, (track) => {
        handleRemoteAudioTrack(track);
      });

      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        handleRemoteAudioTrackRemoved(track);
      });

      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== APP_TOPIC) {
          return;
        }

        const message = parseAppMessage(payload);

        if (message?.type === "cart_updated") {
          void dispatch(fetchCart(voiceSessionId));
        } else if (message?.type === "order_placed") {
          onOrderPlaced(message.orderId, voiceSessionId, { duringCall: true });
        } else if (message?.type === "details_needed") {
          setDetailsOpen(true);
        }
      });

      room.on(RoomEvent.Disconnected, () => {
        if (sessionIdRef.current !== voiceSessionId) {
          return;
        }

        void cleanupLiveKit("completed");

        if (wasConnected) {
          toast.error("Voice session disconnected");
        }
      });

      await room.connect(url, token);

      const microphoneTrack = await createLocalAudioTrack({
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });

      localAudioTrackRef.current = microphoneTrack;

      await room.localParticipant.publishTrack(microphoneTrack, {
        name: "microphone",
        source: Track.Source.Microphone,
      });
    } catch (error) {
      console.error("LiveKit stream start error:", error);

      await cleanupLiveKit("failed");

      // The sign-in dialog says so.
      if (isLoginEnded(error)) return;

      const message = getErrorMessage(error, "Microphone or connection access denied");

      dispatch(setSessionError(message));

      toast.error(message);
    }
  };

  // Tells the agent, which is waiting for the form, to go on with the order.
  const onDetailsSaved = async () => {
    setDetailsOpen(false);
    await roomRef.current?.localParticipant.publishData(
      new TextEncoder().encode(JSON.stringify({ type: "details_saved" })),
      { reliable: true, topic: APP_TOPIC },
    );
  };

  const stop = async () => {
    await cleanupLiveKit("completed");

    toast.success("Voice session ended");
  };

  useEffect(() => {
    return () => {
      void cleanupLiveKit("completed");
    };
  }, [cleanupLiveKit]);

  const getStatusText = () => {
    if (connecting) {
      return "Connecting to voice agent...";
    }

    if (reconnecting) {
      return "Connection interrupted. Reconnecting...";
    }

    if (recording) {
      return "Listening. Tap to stop";
    }

    if (!isOpen) {
      return "The restaurant is closed right now";
    }

    if (!isReady) {
      return "Loading...";
    }

    if (isGuest) {
      return SIGN_IN_REASON;
    }

    return "Tap to talk to voice agent";
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={connecting || (!recording && (!isOpen || !isReady))}
        className={`inline-flex h-16 w-16 items-center justify-center rounded-full transition ${
          recording
            ? "bg-destructive text-destructive-foreground motion-safe:animate-pulse"
            : "bg-brand text-brand-foreground hover:opacity-90"
        } disabled:cursor-not-allowed disabled:opacity-40`}
        aria-label={recording ? "Stop voice session" : "Start voice session"}
      >
        {connecting ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : recording ? (
          <MicOff className="h-6 w-6" />
        ) : (
          <Mic className="h-6 w-6" />
        )}
      </button>

      <p role="status" className="select-none text-center text-sm text-muted-foreground">
        {getStatusText()}
      </p>
      <p className="text-center text-xs text-muted-foreground">
        Calls are transcribed to take your order and improve the service.
      </p>

      <GuestDetailsDialog
        sessionId={sessionId}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        submitLabel="Save and continue"
        onSaved={onDetailsSaved}
      />
    </div>
  );
}
