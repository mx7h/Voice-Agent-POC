import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { TranscriptEntry } from "@/types";

interface TranscriptState {
  entries: TranscriptEntry[];
  // Voice call state: the single source of truth for the mic button, transcript badge and status bar.
  status: "idle" | "connecting" | "listening" | "reconnecting";
}

const initialState: TranscriptState = { entries: [], status: "idle" };

const slice = createSlice({
  name: "transcript",
  initialState,
  reducers: {
    appendEntry(state, action: PayloadAction<TranscriptEntry>) {
      state.entries.push(action.payload);
    },
    setStatus(state, action: PayloadAction<TranscriptState["status"]>) {
      state.status = action.payload;
    },
    clearTranscript(state) {
      state.entries = [];
    },
  },
});

export const { appendEntry, setStatus, clearTranscript } = slice.actions;
export default slice.reducer;
