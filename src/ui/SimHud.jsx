import { useEffect, useState } from "react";
import "./simhud.css";
import {
  onSpeechChange,
  getSpeechState,
  setSpeechMuted,
} from "../services/tts/speech";
import { useLiveStore } from "../services/live/liveStore";
import { CameraDock } from "./CameraDock";

export function SimHud() {
  const [speech, setSpeech] = useState(getSpeechState);
  const liveActive = useLiveStore((s) => s.active);

  useEffect(() => onSpeechChange(() => setSpeech(getSpeechState())), []);

  const speaking = !!speech.speakingAgentId;

  return (
    <>
      <div className={`hud-caption ${speaking || liveActive ? "active" : "idle"}`}>
        <button
          type="button"
          className="hud-mute"
          onClick={() => setSpeechMuted(!speech.muted)}
        >
          {speech.muted ? "VOICE OFF" : "VOICE ON"}
        </button>
        {speaking ? (
          <span className="hud-caption-line">
            <b>{speech.agentName}</b>
            <span className="hud-caption-sep">·</span>
            <span>{speech.caption}</span>
          </span>
        ) : null}
      </div>

      <div className={`hud-float cam-float ${liveActive ? "live" : ""}`}>
        <CameraDock />
      </div>
    </>
  );
}
