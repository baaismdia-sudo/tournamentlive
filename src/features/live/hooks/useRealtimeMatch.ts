import { useEffect, useState, useCallback, useRef } from "react";
import {foregroundPolling} from "../../../lib/observability/foregroundPolling";
import {newerRow,upsertTimeline} from "./realtimeRows";
import { supabase } from "../../../lib/supabaseClient";

export interface MatchRow {
  id: string;
  updated_at?: string;
  tournament_id: string;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  venue: string | null;
  scheduled_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  home_score: number;
  away_score: number;
  round: string | null;
  weather: string | null;
  attendance: number | null;
}

export interface LiveScoreRow {
  id: string;
  match_id: string;
  home_score: number;
  away_score: number;
  period: string | null;
  time_elapsed: string | null;
  is_live: boolean;
  sport_state: Record<string, unknown>;
  clock_status: "stopped" | "running" | "paused";
  clock_started_at: string | null;
  clock_elapsed_seconds: number;
  added_time_seconds: number;
  updated_at?: string;
}

export interface MatchEventRow {
  id: string;
  match_id: string;
  team_id: string | null;
  player_id: string | null;
  event_type: string;
  minute: number | null;
  description: string | null;
  value: number;
  score_delta?: number | null;
  scoring_team?: string | null;
  undone: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface CommentaryRow {
  id: string;
  match_id: string;
  author_id: string | null;
  message: string;
  minute: number | null;
  is_pinned: boolean;
  is_highlight: boolean;
  created_at: string;
}

/**
 * Single subscription hook covering everything a live match view needs:
 * the match row, its live_scores row, the event timeline, and commentary.
 * Uses Supabase Realtime postgres_changes (already enabled on these four
 * tables in migration 0015/0027) so every connected client — scorekeeper,
 * commentator, or public viewer — gets realtime updates. Foreground polling
 * also recovers changes missed by the subscription.
 * Reconnection is handled by supabase-js itself (the channel resubscribes
 * automatically on network recovery); this hook additionally re-fetches a
 * fresh snapshot on reconnect in case any change was missed while offline.
 */
export function useRealtimeMatch(matchId: string | undefined) {
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [liveScore, setLiveScore] = useState<LiveScoreRow | null>(null);
  const [events, setEvents] = useState<MatchEventRow[]>([]);
  const [commentary, setCommentary] = useState<CommentaryRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const requestVersion = useRef(0);
  const incoming = useRef(0);
  const inFlight = useRef<{id:string;version:number;pending:boolean;promise:Promise<void>} | null>(null);
  const activeMatch = useRef(matchId);
  activeMatch.current = matchId;

  const fetchSnapshot = useCallback(() => {
    if (!matchId) return Promise.resolve();
    const version = requestVersion.current;
    const current = inFlight.current;
    if (current?.id === matchId && current.version === version) {
      current.pending = true;
      return current.promise;
    }
    const entry = { id: matchId, version, pending: false, promise: Promise.resolve() };
    const run = async () => {
      do {
        entry.pending = false;
        const before = incoming.current;
        const [matchRes, scoreRes, eventsRes, commentaryRes] = await Promise.all([
          supabase.from("matches").select("*").eq("id", matchId).maybeSingle(),
          supabase.from("live_scores").select("*").eq("match_id", matchId).maybeSingle(),
          supabase.from("match_events").select("*").eq("match_id", matchId).order("created_at", { ascending: true }),
          supabase.from("commentary").select("*").eq("match_id", matchId).order("created_at", { ascending: false }),
        ]);
        if (activeMatch.current !== matchId || version !== requestVersion.current) return;
        // A newer WAL event arrived while the snapshot was in flight. Never replace it with older data.
        if (before !== incoming.current) { entry.pending = true; continue; }
        if(!matchRes.error&&!matchRes.data){setMatch(null);setLiveScore(null);setEvents([]);setCommentary([]);setIsLoading(false);return;}
        if (matchRes.data) setMatch(matchRes.data as MatchRow);
        if (!scoreRes.error) setLiveScore(scoreRes.data as LiveScoreRow | null);
        if (!eventsRes.error) setEvents((eventsRes.data ?? []) as MatchEventRow[]);
        if (!commentaryRes.error) setCommentary((commentaryRes.data ?? []) as CommentaryRow[]);
        setIsLoading(false);
      } while (entry.pending && activeMatch.current === matchId && version === requestVersion.current);
    };
    entry.promise = run().finally(() => { if (inFlight.current === entry) inFlight.current = null; });
    inFlight.current = entry;
    return entry.promise;
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return;
    ++requestVersion.current;
    setMatch(null);
    setLiveScore(null);
    setEvents([]);
    setCommentary([]);
    setIsLoading(true);
    setIsConnected(false);
    let active = true;
    fetchSnapshot();

    let timer: ReturnType<typeof setTimeout> | undefined;
    // Use already-authorized Postgres Changes records directly. Only re-read
    // on incomplete records, deletes, reconnect, or periodic reconciliation.
    const apply = (table: string, payload: {eventType:string;new:Record<string,unknown>}) => {
      if (!active) return;
      const row = payload.new;
      if (payload.eventType === "DELETE" || !row || typeof row.id !== "string") { refresh(); return; }
      if (table === "matches" ? row.id !== matchId : row.match_id !== matchId) return;
      if ((table === "matches" || table === "live_scores") && (typeof row.home_score !== "number" || typeof row.away_score !== "number")) { refresh(); return; }
      if (table === "live_scores" && (!row.sport_state || typeof row.sport_state !== "object")) { refresh(); return; }
      if ((table === "match_events" || table === "commentary") && typeof row.created_at !== "string") { refresh(); return; }
      ++incoming.current;
      if (table === "matches") setMatch(old => newerRow(old, row as unknown as MatchRow));
      if (table === "live_scores") setLiveScore(old => newerRow(old, row as unknown as LiveScoreRow));
      if (table === "match_events") setEvents(old => upsertTimeline(old,row as unknown as MatchEventRow,true));
      if (table === "commentary") setCommentary(old => upsertTimeline(old,row as unknown as CommentaryRow,false));
    };
    const refresh = () => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (active) void fetchSnapshot(); }, 40);
    };
    const channel = supabase
      .channel(`match:${matchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches", filter: `id=eq.${matchId}` }, payload => apply("matches",payload))
      .on("postgres_changes", { event: "*", schema: "public", table: "live_scores", filter: `match_id=eq.${matchId}` }, payload => apply("live_scores",payload))
      .on("postgres_changes", { event: "*", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` }, payload => apply("match_events",payload))
      .on("postgres_changes", { event: "*", schema: "public", table: "commentary", filter: `match_id=eq.${matchId}` }, payload => apply("commentary",payload))
      .subscribe((status) => {
        if (!active) return;
        setIsConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
      });
    const handleOffline = () => setIsConnected(false);
    const handleOnline = () => refresh();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const stopPolling=foregroundPolling(fetchSnapshot,30000,false);

    return () => {
      active = false;stopPolling();
      ++requestVersion.current;
      clearTimeout(timer);
      void supabase.removeChannel(channel);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [matchId, fetchSnapshot]);

  const stale = !!match && match.id !== matchId;
  return { match: stale ? null : match, liveScore: stale ? null : liveScore, events: stale ? [] : events, commentary: stale ? [] : commentary, isLoading: isLoading || stale, isConnected, refetch: fetchSnapshot };
}
